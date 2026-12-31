"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { entities, paisa, toRow } from "@/lib/catalog";

const safe = (v: FormDataEntryValue | null) => (/^\/admin(\/[\w-]+)*$/.test(String(v)) ? String(v) : "/admin");
const done = (back: string, code?: string): never => redirect(`${back}?${code ? `error=${code}` : "saved=1"}`);

export async function save(form: FormData) {
  const { db } = await requireAdmin();
  const e = entities[String(form.get("entity"))];
  const back = safe(form.get("back"));
  const id = String(form.get("id") ?? "");
  let row;
  try { row = toRow(e, form); } catch { return done(back, "invalid"); }
  const q = id ? db.from(e.table).update(row).eq("id", id) : db.from(e.table).insert(row);
  const { data, error } = await q.select("id").single();
  if (error) done(back, error.code);
  done(!id && form.has("open") ? `/admin/c/${form.get("entity")}/${data!.id}` : back);
}

export async function destroy(form: FormData) {
  const { db } = await requireAdmin();
  const back = safe(form.get("back"));
  const { error } = await db.from(entities[String(form.get("entity"))].table).delete().eq("id", String(form.get("id")));
  done(back, error?.code);
}

export async function saveVariant(form: FormData) {
  const { db } = await requireAdmin();
  const back = safe(form.get("back"));
  let regular, sale;
  try { regular = paisa(form.get("regular")); sale = paisa(form.get("sale")); } catch { return done(back, "invalid"); }
  const values = [...form.entries()].filter(([k, v]) => k.startsWith("v_") && v).map(([, v]) => String(v));
  const { error } = await db.rpc("save_variant", { p_id: form.get("id") || null, p_product: form.get("product_id"),
    p_sku: form.get("sku"), p_values: values, p_regular: regular, p_sale: sale, p_active: form.has("active") });
  done(back, error?.code);
}

export async function adjustStock(form: FormData) {
  const { db } = await requireAdmin();
  const back = safe(form.get("back"));
  const delta = Number(form.get("delta"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!Number.isInteger(delta) || !delta || !reason) done(back, "invalid");
  const { error } = await db.rpc("adjust_stock", { p_variant: form.get("variant"), p_delta: delta, p_reason: reason });
  done(back, error?.code);
}

export async function move(form: FormData) {
  const { db } = await requireAdmin();
  const page = String(form.get("page"));
  const { data } = await db.from("page_sections").select("id").eq("page_id", page).order("sort_order").order("id");
  const ids = data?.map((x) => x.id) ?? [];
  const i = ids.indexOf(String(form.get("id"))), j = form.get("dir") === "up" ? i - 1 : i + 1;
  if (i >= 0 && j >= 0 && j < ids.length) {
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const { error } = await db.rpc("reorder", { p_table: "page_sections", p_ids: ids });
    if (error) done(safe(`/admin/c/pages/${page}`), error.code);
  }
  done(safe(`/admin/c/pages/${page}`));
}

export async function duplicate(form: FormData) {
  const { db } = await requireAdmin();
  const { data } = await db.from("page_sections").select("page_id,type,content,style,i18n,sort_order").eq("id", String(form.get("id"))).single();
  const back = safe(`/admin/c/pages/${form.get("page")}`);
  if (!data) return done(back, "invalid");
  const { error } = await db.from("page_sections").insert({ ...data, is_enabled: false, sort_order: data.sort_order + 1 });
  done(back, error?.code);
}
