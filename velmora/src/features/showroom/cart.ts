"use server";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { allowed } from "@/lib/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function addToCart(variant: string, lang: string): Promise<{ count: number } | { error: true }> {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!uuid.test(variant) || !secret) return { error: true };
  if (!(await allowed("cart", 60, 60))) return { error: true };
  const jar = await cookies();
  const cart = jar.get("cart")?.value;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, secret, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("cart_add", { p_cart: cart && uuid.test(cart) ? cart : null, p_variant: variant, p_locale: lang });
  if (error) return { error: true };
  jar.set("cart", data.cart, { httpOnly: true, sameSite: "lax", secure: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https"), path: "/", maxAge: 60 * 60 * 24 * 30 });
  return { count: data.count };
}
