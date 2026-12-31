import "server-only";
import { headers } from "next/headers";
import { serviceClient } from "../supabase/server";

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}
/** Database-backed limiter so it works across serverless instances. */
export async function limit(action: string, max: number, seconds: number, key?: string) {
  const { data, error } = await serviceClient().rpc("rate_limit", { p_bucket: `${action}:${key ?? (await clientIp())}`, p_max: max, p_seconds: seconds });
  return error ? true : Boolean(data);
}
