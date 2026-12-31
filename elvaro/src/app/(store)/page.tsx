import type { Metadata } from "next";
import { getCatalog, getPage, getSettings } from "@/lib/data";
import { SectionRenderer } from "@/components/store/SectionRenderer";
import { configured, SITE_URL } from "@/lib/env";
import { publicClient } from "@/lib/supabase/server";
import { Banners, type BannerRow } from "@/components/store/Banners";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage("home");
  return { title: { absolute: page?.seoTitle || "ELVARO" }, description: page?.seoDescription, alternates: { canonical: "/" } };
}
export default async function Home() {
  const [page, catalog, { brand, footer }] = await Promise.all([getPage("home"), getCatalog(), getSettings()]);
  // RLS only returns banners that are active and inside their date window.
  const banners = configured() ? ((await publicClient().from("banners").select("*").order("sort")).data ?? []) as BannerRow[] : [];
  const ld = { "@context": "https://schema.org", "@type": "ClothingStore", name: brand.name, url: SITE_URL, sameAs: footer.social.map((s) => s.url) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <Banners banners={banners} />
      <SectionRenderer sections={page?.sections ?? []} catalog={catalog} />
    </>
  );
}
