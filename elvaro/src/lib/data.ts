import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { publicClient, serviceClient, userClient } from "./supabase/server";
import * as D from "./defaults.mjs";
import { configured } from "./env";
import type { Catalog, Category, Collection, Look, PageDoc, Product, Settings } from "./types";

export const STORE_TAG = "store";
const REVALIDATE = 60;

async function publishDue() {
  // Scheduled content: applied on the next cache refresh (or by /api/cron/publish).
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  await serviceClient().rpc("publish_due_content");
}

const publishedAll = unstable_cache(async () => {
  await publishDue();
  const { data, error } = await publicClient().from("content_published").select("key, data");
  if (error) throw new Error(`Could not load site content: ${error.message}`);
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.data])) as Record<string, unknown>;
}, ["content"], { tags: [STORE_TAG], revalidate: REVALIDATE });

function buildSettings(rows: Record<string, unknown>): Settings {
  const merge = <T extends object>(key: string, fallback: T) => ({ ...fallback, ...((rows[`setting:${key}`] as Partial<T>) ?? {}) });
  return {
    brand: merge("brand", D.brand), theme: merge("theme", D.theme), animation: merge("animation", D.animation),
    header: merge("header", D.header), footer: merge("footer", D.footer), store: merge("store", D.store),
    payments: merge("payments", D.payments), notifications: merge("notifications", D.notifications),
    i18n: merge("i18n", D.i18n), maintenance: merge("maintenance", D.maintenance),
  };
}

export const getSettings = cache(async (): Promise<Settings> => buildSettings(configured() ? await publishedAll() : {}));

export async function getPage(slug: string): Promise<PageDoc | null> {
  if (!configured()) return null;
  return ((await publishedAll())[`page:${slug}`] as PageDoc) ?? null;
}
export async function listPageSlugs() {
  return configured() ? Object.keys(await publishedAll()).filter((k) => k.startsWith("page:")).map((k) => k.slice(5)) : [];
}

/** Draft content for preview. RLS only returns rows to staff with permission. */
export async function getDrafts() {
  const db = await userClient();
  const [{ data: drafts }, published] = await Promise.all([db.from("content_drafts").select("key, data"), publishedAll()]);
  const rows = { ...published, ...Object.fromEntries((drafts ?? []).map((r) => [r.key, r.data])) };
  return { settings: buildSettings(rows), page: (slug: string) => (rows[`page:${slug}`] as PageDoc) ?? null };
}

type DiscountRow = { type: string; value: number; scope: string; target_slug: string; starts_at: string | null; ends_at: string | null };

const catalogCached = unstable_cache(async (): Promise<Catalog> => {
  const db = publicClient();
  const [p, v, cat, col, pc, looks, spots, disc] = await Promise.all([
    db.from("products").select("*").eq("status", "active").order("created_at", { ascending: false }).order("name").limit(1000),
    db.from("product_variants").select("*").eq("active", true).limit(5000),
    db.from("categories").select("*").eq("visible", true).order("sort"),
    db.from("collections").select("*").eq("visible", true).order("sort"),
    db.from("product_collections").select("*").limit(5000),
    db.from("looks").select("*").eq("visible", true).order("sort"),
    db.from("look_hotspots").select("*").order("sort"),
    db.from("discounts").select("*").eq("active", true),
  ]);
  const failed = [p, v, cat, col, pc, looks, spots, disc].find((r) => r.error);
  if (failed?.error) throw new Error(`Could not load the catalogue: ${failed.error.message}`);
  const catById = new Map((cat.data ?? []).map((c) => [c.id, c]));
  const colById = new Map((col.data ?? []).map((c) => [c.id, c]));
  const sizeOrder = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];
  const now = Date.now();
  const discounts = ((disc.data ?? []) as DiscountRow[]).filter((d) => (!d.starts_at || Date.parse(d.starts_at) <= now) && (!d.ends_at || Date.parse(d.ends_at) > now));
  const products: Product[] = (p.data ?? []).map((row) => {
    const category = catById.get(row.category_id);
    const collections = (pc.data ?? []).filter((x) => x.product_id === row.id).map((x) => colById.get(x.collection_id)?.slug).filter(Boolean) as string[];
    const base = Number(row.sale_price ?? row.price);
    // Mirrors discounted_price() in SQL, which is authoritative at checkout.
    const price = (b: number) => Math.max(0, b - discounts.reduce((best, d) => {
      const hit = d.scope === "all" || (d.scope === "product" && d.target_slug === row.slug) || (d.scope === "category" && d.target_slug === category?.slug) || (d.scope === "collection" && collections.includes(d.target_slug));
      return hit ? Math.max(best, d.type === "percent" ? Math.round(b * d.value) / 100 : Number(d.value)) : best;
    }, 0));
    const variants = (v.data ?? []).filter((x) => x.product_id === row.id)
      .sort((a, b) => sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size))
      .map((x) => ({ id: x.id, size: x.size, color: x.color, hex: x.color_hex, stock: x.stock, sku: x.sku, price: price(Number(x.price ?? base)) }));
    return {
      id: row.id, slug: row.slug, name: row.name, nameBn: row.name_bn, material: row.material, description: row.description, descriptionBn: row.description_bn,
      price: Number(row.price), finalPrice: price(base), images: row.images ?? [], category: category?.slug ?? "", categoryName: category?.name ?? "",
      collections, tags: row.tags, featured: row.featured, sold: row.sold_count, createdAt: row.created_at, sku: row.sku,
      seoTitle: row.seo_title, seoDescription: row.seo_description, variants,
    };
  });
  const categories: Category[] = (cat.data ?? []).map((c) => ({ ...c, count: products.filter((x) => x.category === c.slug).length }));
  const collections: Collection[] = (col.data ?? []).map((c) => ({ ...c, count: products.filter((x) => x.collections.includes(c.slug)).length }));
  const slugById = new Map(products.map((x) => [x.id, x.slug]));
  const lookList: Look[] = (looks.data ?? []).map((l) => ({
    id: l.id, name: l.name, image: l.image,
    hotspots: (spots.data ?? []).filter((s) => s.look_id === l.id && slugById.has(s.product_id)).map((s) => ({ id: s.id, x: Number(s.x), y: Number(s.y), product: slugById.get(s.product_id)! })),
  }));
  return { products, categories, collections, looks: lookList };
}, ["catalog"], { tags: [STORE_TAG], revalidate: REVALIDATE });

export const getCatalog = cache(async (): Promise<Catalog> => (configured() ? catalogCached() : { products: [], categories: [], collections: [], looks: [] }));
