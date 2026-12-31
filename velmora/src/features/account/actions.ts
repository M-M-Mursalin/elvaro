"use server";
/** All customer authentication lives here, so another method (mobile OTP) can be added beside it. */
import { redirect } from "next/navigation";
import { z } from "zod";
import { allowed, service } from "@/lib/server";
import { supabase } from "@/lib/supabase";

const lang = (f: FormData) => (f.get("lang") === "bn" ? "bn" : "en");
const go = (f: FormData, code: string, path = "account"): never => redirect(`/${lang(f)}/${path}?m=${code}`);
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim().slice(0, 200);
const email = z.email().transform((e) => e.toLowerCase());
const password = z.string().min(10).max(72);
export async function emailEnabled() {
  return !!(await service().from("store_settings").select("email_delivery").single()).data?.email_delivery;
}
async function guard(f: FormData, action: string, max = 8) {
  if (!(await allowed(action, max, 600))) go(f, "err.limit");
}
async function needsEmail(f: FormData, action: string) {
  if (!(await emailEnabled())) go(f, "auth.email_off");
  await guard(f, action, 6);
}
async function signedIn(f: FormData) {
  const db = await supabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) go(f, "auth.unconfirmed");
  return { db, user: user! };
}

export async function register(f: FormData) {
  await needsEmail(f, "register");
  const e = email.safeParse(text(f, "email")), p = password.safeParse(f.get("password"));
  if (!e.success || !p.success) go(f, "err.details");
  const { error } = await (await supabase()).auth.signUp({ email: e.data!, password: p.data!,
    options: { data: { locale: lang(f), full_name: text(f, "name"), phone: text(f, "phone") } } });
  go(f, error ? "auth.send_failed" : "auth.check_email");
}
export async function resend(f: FormData) {
  await needsEmail(f, "resend");
  const e = email.safeParse(text(f, "email"));
  if (!e.success) go(f, "err.details");
  const { error } = await (await supabase()).auth.resend({ type: "signup", email: e.data! });
  go(f, error ? "auth.send_failed" : "auth.check_email");
}
export async function forgot(f: FormData) {
  await needsEmail(f, "forgot");
  const e = email.safeParse(text(f, "email"));
  if (!e.success) go(f, "err.details");
  const { error } = await (await supabase()).auth.resetPasswordForEmail(e.data!);
  go(f, error ? "auth.send_failed" : "auth.check_email");
}
export async function login(f: FormData) {
  const address = text(f, "email").toLowerCase();
  await guard(f, "login", 10);
  if (!(await allowed("login-email", 10, 600, address))) go(f, "err.limit");
  const db = await supabase();
  const { data, error } = await db.auth.signInWithPassword({ email: address, password: String(f.get("password")) });
  // the code is not present in every server response, so the message is checked too
  if (error) go(f, error.code === "email_not_confirmed" || /not confirmed/i.test(error.message) ? "auth.unconfirmed" : "auth.bad_login");
  await db.rpc("claim_customer");
  const meta = data.user!.user_metadata ?? {};
  const { data: me } = await db.from("customers").select("full_name,phone").eq("id", data.user!.id).maybeSingle();
  await db.from("customers").update({ full_name: me?.full_name || meta.full_name || "", phone: me?.phone || meta.phone || null, locale: lang(f) }).eq("id", data.user!.id);
  go(f, "auth.saved");
}
/** The link is only consumed when the person presses the button, so mail scanners cannot use it up. */
export async function confirmLink(f: FormData) {
  await guard(f, "confirm", 10);
  const type = z.enum(["email", "recovery", "email_change"]).safeParse(f.get("type"));
  if (!type.success) go(f, "auth.bad_link");
  const db = await supabase();
  const { error } = await db.auth.verifyOtp({ type: type.data!, token_hash: text(f, "token_hash") });
  if (error) go(f, "auth.bad_link");
  if (type.data === "recovery") go(f, "auth.new_password", "reset-password");
  await db.rpc("claim_customer");
  go(f, "auth.saved");
}
export async function setPassword(f: FormData) {
  const db = await supabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) go(f, "auth.bad_link");
  const p = password.safeParse(f.get("password"));
  if (!p.success) go(f, "err.details", "reset-password");
  const { error } = await db.auth.updateUser({ password: p.data! });
  go(f, error ? "err.generic" : "auth.saved", error ? "reset-password" : "account");
}
export async function changePassword(f: FormData) {
  const { db, user } = await signedIn(f);
  await guard(f, "password", 5);
  const p = password.safeParse(f.get("password"));
  if (!p.success) go(f, "err.details");
  if ((await db.auth.signInWithPassword({ email: user.email!, password: String(f.get("current")) })).error) go(f, "auth.bad_login");
  go(f, (await db.auth.updateUser({ password: p.data! })).error ? "err.generic" : "auth.saved");
}
export async function changeEmail(f: FormData) {
  await needsEmail(f, "email-change");
  const { db } = await signedIn(f);
  const e = email.safeParse(text(f, "email"));
  if (!e.success) go(f, "err.details");
  go(f, (await db.auth.updateUser({ email: e.data! })).error ? "auth.send_failed" : "auth.check_email");
}
export async function logout(f: FormData) {
  await (await supabase()).auth.signOut({ scope: "global" });
  redirect(`/${lang(f)}/account`);
}
export async function saveProfile(f: FormData) {
  const { db, user } = await signedIn(f);
  const { error } = await db.from("customers").update({ full_name: text(f, "name"), phone: text(f, "phone") || null }).eq("id", user.id);
  go(f, error ? "err.generic" : "auth.saved");
}
export async function addAddress(f: FormData) {
  const { db, user } = await signedIn(f);
  const { error } = await db.from("customer_addresses").insert({ customer_id: user.id, line1: text(f, "line1"), city: text(f, "city"), district: text(f, "district"), is_default: true });
  go(f, error ? "err.details" : "auth.saved");
}
export async function removeAddress(f: FormData) {
  const { db } = await signedIn(f);
  await db.from("customer_addresses").delete().eq("id", text(f, "id"));
  go(f, "auth.saved");
}
export async function claimOrder(f: FormData) {
  const { db } = await signedIn(f);
  await guard(f, "claim", 8);
  const { data } = await db.rpc("claim_order", { p_number: Number(text(f, "number").replace(/\D/g, "")) || 0, p_phone: text(f, "phone") });
  go(f, data ? "auth.saved" : "auth.not_found");
}
export async function requestDeletion(f: FormData) {
  const { db, user } = await signedIn(f);
  await db.from("customers").update({ deletion_requested_at: new Date().toISOString() }).eq("id", user.id);
  go(f, "auth.saved");
}
