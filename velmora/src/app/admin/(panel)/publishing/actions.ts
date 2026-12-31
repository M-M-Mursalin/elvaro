"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

async function run(fn: string, args: Record<string, unknown>, back: string) {
  const { db } = await requireAdmin();
  const { error } = await db.rpc(fn, args); // the database re-checks the caller's permission
  if (error) redirect(`${back}?error=${error.code}`);
  updateTag("site");
  redirect(`${back}?saved=1`);
}
export async function publish(form: FormData) {
  await run("publish_site", { p_note: String(form.get("note") ?? "").slice(0, 200) || null }, "/admin/publishing");
}
export async function unpublishSite() { await run("unpublish_site", {}, "/admin/publishing"); }
export async function restore(form: FormData) { await run("rollback_to", { p_release: Number(form.get("release")) }, "/admin/publishing"); }
export async function unpublishItem(form: FormData) {
  const kind = String(form.get("kind")), id = String(form.get("id"));
  if (!["products", "outfits", "pages"].includes(kind) || !/^[0-9a-f-]{36}$/.test(id)) redirect("/admin");
  await run("unpublish_item", { p_kind: kind, p_id: id }, `/admin/c/${kind}/${id}`);
}
