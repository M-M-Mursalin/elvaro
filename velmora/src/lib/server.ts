/** Server-only helpers. The secret key must never be imported into a client component. */
import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";

export function service() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}
/** false when this caller has made too many attempts. Vercel sets x-forwarded-for. */
export async function allowed(action: string, max: number, seconds: number, who?: string) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const { data, error } = await service().rpc("hit_limit", { p_key: `${action}:${who ?? ip}`, p_max: max, p_seconds: seconds });
  return !error && data === true;
}
export async function strings(lang: string): Promise<(k: string) => string> {
  const { data } = await service().rpc("get_ui_strings", { p_locale: lang });
  return (k) => data?.[k] ?? k;
}
