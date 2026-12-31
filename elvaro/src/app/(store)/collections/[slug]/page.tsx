import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/data";
import { ShopView, type Filters } from "@/components/store/views/ShopView";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<Filters> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const item = (await getCatalog()).collections.find((c) => c.slug === slug);
  return item ? { title: item.seo_title || item.name, description: item.seo_description || item.description, alternates: { canonical: `/collections/${slug}` } } : {};
}
export default async function Page({ params, searchParams }: P) {
  const [{ slug }, c, q] = await Promise.all([params, getCatalog(), searchParams]);
  const item = c.collections.find((x) => x.slug === slug);
  if (!item) notFound();
  return <ShopView key={slug} title={`${item.name}.`} intro={item.description} products={c.products.filter((p) => p.collections.includes(slug))} categories={c.categories} collections={c.collections} initial={{ ...q, collection: undefined }} locked={["collection"]} />;
}
