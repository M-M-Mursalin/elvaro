"use server";
import { service } from "@/lib/server";
export async function getStrings(lang: string): Promise<Record<string, string>> {
  return (await service().rpc("get_ui_strings", { p_locale: lang === "bn" ? "bn" : "en" })).data ?? {};
}
