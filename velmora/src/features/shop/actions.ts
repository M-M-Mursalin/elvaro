"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { allowed, service } from "@/lib/server";
import { supabase } from "@/lib/supabase";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cartId = async () => { const v = (await cookies()).get("cart")?.value; return v && uuid.test(v) ? v : null; };
const key = (message: string) => (/stock|no longer|unavailable/.test(message) ? "err.stock" : /coupon/.test(message) ? "err.coupon"
  : /prices changed/.test(message) ? "err.price" : /incomplete/.test(message) ? "err.details" : "err.generic");

export async function getCart(): Promise<any[]> {
  const id = await cartId();
  return id ? ((await service().rpc("get_cart", { p_cart: id })).data ?? []) : [];
}
export async function setQuantity(variant: string, qty: number) {
  const id = await cartId();
  if (!id || !uuid.test(variant) || !Number.isInteger(qty) || qty > 99) return { lines: await getCart(), error: "err.generic" };
  if (!(await allowed("cart", 60, 60))) return { lines: await getCart(), error: "err.limit" };
  const { error } = await service().rpc("cart_set_item", { p_cart: id, p_variant: variant, p_qty: qty });
  return { lines: await getCart(), error: error ? key(error.message) : "" };
}

export type Details = { fullName: string; email: string; phone: string; line1: string; city: string; district: string; method: string; coupon: string };

export async function quote(d: Details) {
  const id = await cartId();
  if (!id) return { error: "cart.empty" };
  if (!(await allowed("quote", 40, 60))) return { error: "err.limit" };
  const { data, error } = await service().rpc("quote_cart", { p_cart: id, p_method: d.method || null, p_district: d.district || null,
    p_coupon: d.coupon || null, p_email: d.email.trim() || null, p_provider: "cod" });
  if (error) return { error: key(error.message) };
  const names = new Map((await getCart()).map((l) => [l.variantId, l.i18n]));
  return { quote: { ...data, lines: data.lines.map((l: any) => ({ ...l, i18n: names.get(l.variantId) })) } };
}

export async function placeOrder(lang: string, d: Details, total: number, idempotency: string) {
  const id = await cartId();
  if (!id || !uuid.test(idempotency) || !uuid.test(d.method)) return { error: "err.details" };
  if (!(await allowed("order", 6, 600)) || !(await allowed("order-phone", 5, 3600, d.phone.replace(/\D/g, "").slice(-11)))) return { error: "err.limit" };
  const { data: { user } } = await (await supabase()).auth.getUser(); // guests simply have none
  const { data, error } = await service().rpc("place_order", { p_cart: id, p_provider: "cod", p_method: d.method,
    p_contact: { fullName: d.fullName.trim(), email: d.email.trim(), phone: d.phone.replace(/[\s-]/g, "") },
    p_address: { line1: d.line1.trim(), city: d.city.trim(), district: d.district },
    p_coupon: d.coupon || null, p_idempotency: idempotency, p_expected_total: total, p_user: user?.email_confirmed_at ? user.id : null });
  if (error) return { error: key(error.message) };
  redirect(`/${lang === "bn" ? "bn" : "en"}/order/${data.orderNumber}?t=${data.accessToken}`);
}
