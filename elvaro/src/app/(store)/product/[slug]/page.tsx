import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog, getSettings } from "@/lib/data";
import { publicClient } from "@/lib/supabase/server";
import { ProductView, type Review } from "@/components/store/views/ProductView";
import { SITE_URL } from "@/lib/env";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const p = (await getCatalog()).products.find((x) => x.slug === slug);
  if (!p) return {};
  const description = p.seoDescription || p.description.slice(0, 160);
  return { title: p.seoTitle || p.name, description, alternates: { canonical: `/product/${slug}` }, openGraph: { title: p.name, description, images: p.images.slice(0, 1).map((i) => i.url) } };
}
export default async function ProductPage({ params }: P) {
  const [{ slug }, catalog, { brand }] = await Promise.all([params, getCatalog(), getSettings()]);
  const p = catalog.products.find((x) => x.slug === slug);
  if (!p) notFound();
  const { data } = await publicClient().from("reviews").select("id, author, rating, body, created_at").eq("product_id", p.id).eq("status", "approved").order("created_at", { ascending: false }).limit(50);
  const reviews = (data ?? []) as Review[];
  const abs = (u: string) => (u.startsWith("http") ? u : SITE_URL + u);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, sku: p.sku, description: p.description, image: p.images.map((i) => abs(i.url)), brand: { "@type": "Brand", name: brand.name },
    offers: { "@type": "Offer", priceCurrency: "BDT", price: p.finalPrice, url: `${SITE_URL}/product/${p.slug}`, availability: p.variants.some((v) => v.stock > 0) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
    ...(reviews.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1), reviewCount: reviews.length } } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <ProductView key={p.id} product={p} all={catalog.products} reviews={reviews} />
    </>
  );
}
