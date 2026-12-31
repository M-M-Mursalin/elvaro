import "server-only";
import { userClient } from "../supabase/server";
import type { Options } from "./fields";

export async function loadOptions(): Promise<Options> {
  const db = await userClient();
  const [p, c, col, r] = await Promise.all([db.from("products").select("slug, name").order("name").limit(1000), db.from("categories").select("slug, name").order("sort"), db.from("collections").select("slug, name").order("sort"), db.from("roles").select("id, name")]);
  return {
    products: (p.data ?? []).map((x) => [x.slug, x.name]), categories: (c.data ?? []).map((x) => [x.slug, x.name]),
    collections: (col.data ?? []).map((x) => [x.slug, x.name]), roles: (r.data ?? []).map((x) => [x.id, x.name]),
  };
}
