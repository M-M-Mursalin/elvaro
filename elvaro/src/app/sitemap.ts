import type { MetadataRoute } from "next";
import { getCatalog, listPageSlugs } from "@/lib/data";
import { publicClient } from "@/lib/supabase/server";
import { SITE_URL, configured } from "@/lib/env";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!configured()) return [];
  const [c, pages, posts] = await Promise.all([getCatalog(), listPageSlugs(), publicClient().from("blog_posts").select("slug")]);
  const paths = ["", "/shop", "/collections", "/blog", "/track",
    ...c.products.map((p) => `/product/${p.slug}`), ...c.categories.map((x) => `/category/${x.slug}`), ...c.collections.map((x) => `/collections/${x.slug}`),
    ...pages.filter((s) => s !== "home").map((s) => `/${s}`), ...(posts.data ?? []).map((p) => `/blog/${p.slug}`)];
  return paths.map((p) => ({ url: SITE_URL + p }));
}
