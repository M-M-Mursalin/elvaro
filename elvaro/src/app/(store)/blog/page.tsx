import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { publicClient } from "@/lib/supabase/server";
import { date } from "@/lib/format";
import { configured } from "@/lib/env";

export const metadata: Metadata = { title: "Journal", alternates: { canonical: "/blog" } };
export default async function Blog() {
  await connection(); // read posts per request, never at build time
  if (!configured()) return null; // the layout shows setup instructions
  const { data } = await publicClient().from("blog_posts").select("slug, title, excerpt, cover, published_at").order("published_at", { ascending: false }).limit(60);
  return (
    <div className="wrap py-10">
      <h1 className="h2">Journal.</h1>
      <div className="mt-8 grid gap-8 md:grid-cols-3">
        {data?.map((p) => <Link key={p.slug} href={`/blog/${p.slug}`} className="fx block"><span className="relative block aspect-[4/3] bg-surface">{p.cover && <Image src={p.cover} alt="" fill sizes="(max-width: 768px) 92vw, 440px" className="object-contain p-6" />}</span><span className="eyebrow mt-3 block">{p.published_at && date(p.published_at)}</span><span className="text-lg font-bold">{p.title}</span><span className="mt-1 block text-sm text-muted">{p.excerpt}</span></Link>)}
      </div>
      {!data?.length && <p className="py-16 text-muted">Nothing published yet.</p>}
    </div>
  );
}
