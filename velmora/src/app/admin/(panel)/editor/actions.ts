"use server";
import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/auth";

export async function saveShowroom(env: string, version: string, payload: unknown, publish: boolean) {
  const { db } = await requireAdmin();
  const { data, error } = await db.rpc("save_showroom", { p_env: env, p_version: version, p: payload });
  if (error) return { error: error.code === "40001" ? "Someone else changed this showroom. Reload before saving." : `Not saved: ${error.message}` };
  if (publish) {
    const res = await db.rpc("publish_site", { p_note: "Published from the showroom editor" });
    if (res.error) return { version: data as string, error: `Saved, but not published: ${res.error.message}` };
    updateTag("site");
  }
  return { version: data as string };
}
