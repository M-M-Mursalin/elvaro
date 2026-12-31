"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userClient } from "@/lib/supabase/server";
import { getSession, requireUser } from "@/lib/auth";
import { SITE_URL } from "@/lib/env";
import { firstError, mobile } from "@/lib/server/schemas";
import { safePath } from "@/lib/safe-path";
import { limit } from "@/lib/server/request";
import { DISTRICTS } from "@/lib/bd";

export type State = { ok?: boolean; message?: string };
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const password = z.string().min(8, "Use at least 8 characters").max(72);

export async function signIn(_: State, f: FormData): Promise<State> {
  if (!(await limit("signin", 20, 600))) return { message: "Too many attempts. Wait a few minutes." };
  const db = await userClient();
  const { data, error } = await db.auth.signInWithPassword({ email: str(f, "email"), password: String(f.get("password")) });
  if (error) return { message: error.code === "email_not_confirmed" ? "Please confirm your email first — check your inbox." : "Email or password is incorrect." };
  const { data: p } = await db.from("profiles").select("status, role_id").eq("id", data.user.id).single();
  if (p?.status !== "active") { await db.auth.signOut(); return { message: "This account is disabled. Contact support." }; }
  redirect(safePath(f.get("next"), p.role_id ? "/admin" : "/account"));
}

export async function register(_: State, f: FormData): Promise<State> {
  const data = z.object({ full_name: z.string().min(2, "Enter your name").max(100), email: z.email("Enter a valid email"), phone: mobile, password })
    .safeParse({ full_name: str(f, "full_name"), email: str(f, "email"), phone: str(f, "phone"), password: String(f.get("password")) });
  if (!data.success) return { message: firstError(data.error) };
  if (!(await limit("register", 10, 3600))) return { message: "Please try again later." };
  const { full_name, phone, email } = data.data;
  const db = await userClient();
  const { error, data: res } = await db.auth.signUp({ email, password: data.data.password, options: { data: { full_name, phone }, emailRedirectTo: `${SITE_URL}/auth/confirm` } });
  if (error) return { message: error.message };
  if (res.session) redirect("/account");
  return { ok: true, message: "Check your email and follow the link to activate your account." };
}

export async function signOut() { await (await userClient()).auth.signOut(); redirect("/"); }

export async function forgotPassword(_: State, f: FormData): Promise<State> {
  const email = z.email().safeParse(str(f, "email"));
  if (!email.success) return { message: "Enter a valid email address." };
  if (!(await limit("forgot", 5, 3600))) return { message: "Please try again later." };
  await (await userClient()).auth.resetPasswordForEmail(email.data, { redirectTo: `${SITE_URL}/auth/confirm?next=/reset-password` });
  return { ok: true, message: "If that email has an account, a reset link is on its way." };
}

export async function resetPassword(_: State, f: FormData): Promise<State> {
  const p = password.safeParse(String(f.get("password")));
  if (!p.success) return { message: firstError(p.error) };
  if (p.data !== f.get("confirm")) return { message: "Passwords do not match." };
  const db = await userClient();
  if (!(await db.auth.getUser()).data.user) return { message: "Your reset link has expired. Request a new one." };
  const { error } = await db.auth.updateUser({ password: p.data });
  return error ? { message: error.message } : { ok: true, message: "Password updated." };
}

export async function saveProfile(_: State, f: FormData): Promise<State> {
  const s = await requireUser();
  const data = z.object({ full_name: z.string().min(2, "Enter your name").max(100), phone: mobile }).safeParse({ full_name: str(f, "full_name"), phone: str(f, "phone") });
  if (!data.success) return { message: firstError(data.error) };
  const { error } = await (await userClient()).from("profiles").update({ ...data.data, marketing_opt_in: f.get("marketing_opt_in") === "on" }).eq("id", s.id);
  revalidatePath("/account", "layout");
  return error ? { message: error.message } : { ok: true, message: "Saved." };
}

export async function saveAddress(_: State, f: FormData): Promise<State> {
  const s = await requireUser();
  const data = z.object({ label: z.string().max(40), name: z.string().min(2, "Enter a name"), phone: mobile, district: z.enum(DISTRICTS as [string, ...string[]], { message: "Choose a district" }), city: z.string().min(2, "Enter city or thana"), line1: z.string().min(8, "Enter the full address"), postal: z.string().max(10) })
    .safeParse(Object.fromEntries(["label", "name", "phone", "district", "city", "line1", "postal"].map((k) => [k, str(f, k)])));
  if (!data.success) return { message: firstError(data.error) };
  const db = await userClient();
  const is_default = f.get("is_default") === "on";
  if (is_default) await db.from("addresses").update({ is_default: false }).eq("user_id", s.id);
  const id = str(f, "id");
  const { error } = id ? await db.from("addresses").update({ ...data.data, is_default }).eq("id", id) : await db.from("addresses").insert({ ...data.data, is_default, user_id: s.id });
  revalidatePath("/account/addresses");
  return error ? { message: error.message } : { ok: true, message: "Address saved." };
}
export async function deleteAddress(f: FormData) {
  await requireUser();
  await (await userClient()).from("addresses").delete().eq("id", str(f, "id"));
  revalidatePath("/account/addresses");
}

export async function requestReturn(_: State, f: FormData): Promise<State> {
  const s = await requireUser();
  const data = z.object({ order_id: z.uuid(), type: z.enum(["return", "exchange", "refund"]), reason: z.string().min(5, "Tell us what happened").max(1000) })
    .safeParse({ order_id: str(f, "order_id"), type: str(f, "type"), reason: str(f, "reason") });
  if (!data.success) return { message: firstError(data.error) };
  const db = await userClient();
  const { count } = await db.from("returns").select("id", { count: "exact", head: true }).eq("order_id", data.data.order_id).in("status", ["requested", "approved", "received"]);
  if (count) return { message: "A request for this order is already open." };
  const { error } = await db.from("returns").insert({ ...data.data, user_id: s.id });
  revalidatePath(`/account/orders/${data.data.order_id}`);
  return error ? { message: "Returns can be requested once an order is delivered." } : { ok: true, message: "Request sent. We will contact you." };
}

export async function addReview(_: State, f: FormData): Promise<State> {
  const s = await requireUser();
  const data = z.object({ product_id: z.uuid(), rating: z.coerce.number().int().min(1).max(5), body: z.string().min(3, "Write a few words").max(2000) })
    .safeParse({ product_id: str(f, "product_id"), rating: f.get("rating"), body: str(f, "body") });
  if (!data.success) return { message: firstError(data.error) };
  const { error } = await (await userClient()).from("reviews").insert({ ...data.data, user_id: s.id, author: s.name || "Customer" });
  return error ? { message: error.code === "23505" ? "You have already reviewed this piece." : error.message } : { ok: true, message: "Thank you. Your review will appear once approved." };
}

export async function toggleWishlist(productId: string, on: boolean) {
  const s = await getSession(); if (!s || !z.uuid().safeParse(productId).success) return;
  const db = await userClient();
  if (on) await db.from("wishlists").upsert({ user_id: s.id, product_id: productId });
  else await db.from("wishlists").delete().eq("user_id", s.id).eq("product_id", productId);
}
export async function syncWishlist(local: string[]) {
  const s = await getSession(); if (!s) return null;
  const db = await userClient();
  const ids = local.filter((x) => z.uuid().safeParse(x).success).slice(0, 200);
  if (ids.length) await db.from("wishlists").upsert(ids.map((product_id) => ({ user_id: s.id, product_id })), { ignoreDuplicates: true });
  const { data } = await db.from("wishlists").select("product_id");
  return (data ?? []).map((r) => r.product_id as string);
}
