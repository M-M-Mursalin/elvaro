import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { publicClient } from "@/lib/supabase/server";
import { RichText } from "@/components/store/RichText";
import { date } from "@/lib/format";

const get = cache(async (slug: string) => (await publicClient().from("blog_posts").select("*").eq("slug", slug).maybeSingle()).data);
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params; const p = await get(slug);
  return p ? { title: p.seo_title || p.title, description: p.seo_description || p.excerpt, alternates: { canonical: `/blog/${slug}` }, openGraph: { type: "article", images: p.cover ? [p.cover] : [] } } : {};
}
export default async function Post({ params }: P) {
  const p = await get((await params).slug);
  if (!p) notFound();
  return (
    <article className="wrap py-10"><div className="mx-auto max-w-2xl">
      <Link href="/blog" className="eyebrow">← Journal</Link>
      <h1 className="h2 mt-4">{p.title}</h1>
      <p className="mt-2 text-xs text-muted">{p.published_at && date(p.published_at)}</p>
      {p.cover && <span className="relative my-8 block aspect-[4/3] bg-surface"><Image src={p.cover} alt="" fill priority sizes="672px" className="object-contain p-8" /></span>}
      <RichText text={p.body} />
    </div></article>
  );
}
