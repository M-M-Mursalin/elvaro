import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCatalog, getPage } from "@/lib/data";
import { SectionRenderer } from "@/components/store/SectionRenderer";

type P = { params: Promise<{ slug: string }> };
const load = async (slug: string) => (slug === "home" || !/^[a-z0-9-]+$/.test(slug) ? null : getPage(slug));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  return page ? { title: page.seoTitle ? { absolute: page.seoTitle } : page.title, description: page.seoDescription || undefined, alternates: { canonical: `/${slug}` } } : {};
}
/** About, contact, FAQ, policies and any landing page built in Admin > Pages. */
export default async function ContentPage({ params }: P) {
  const page = await load((await params).slug);
  if (!page) notFound();
  return <SectionRenderer sections={page.sections} catalog={await getCatalog()} />;
}
