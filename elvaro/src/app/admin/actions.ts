"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { serviceClient, userClient } from "@/lib/supabase/server";
import { STORE_TAG } from "@/lib/data";
import { RESOURCES } from "@/lib/admin/resources";
import { clean, Invalid } from "@/lib/admin/clean";
import { log } from "@/lib/admin/log";
import { PAGE_FIELDS, SECTIONS, SETTINGS, STYLE_FIELDS, ANIM_FIELDS } from "@/lib/admin/content-schema";
import { slugify } from "@/lib/format";
import type { PageDoc, Section } from "@/lib/types";

export type Result = { ok?: boolean; error?: string; id?: string; message?: string };
const uuid = z.uuid();

async function run(fn: () => Promise<Result>): Promise<Result> {
  try { return await fn(); } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    if (e && typeof e === "object" && "digest" in e) throw e; // redirects
    console.error(e); return { error: "Something went wrong. Nothing was saved." };
  }
}
const dbError = (e: { code?: string; message: string }) =>
  new Invalid(e.code === "23505" ? "That value is already in use (slug, code, SKU or email)." : e.code === "23514" ? "A value is outside the allowed range." : e.code === "42501" ? "You do not have permission for that." : e.message);
function changed() { updateTag(STORE_TAG); revalidatePath("/admin", "layout"); }

/* ---------- generic records ---------- */
export async function saveRow(resource: string, id: string | null, values: Record<string, unknown>, extra?: { hotspots?: { product_id: string; x: number; y: number }[] }) {
  return run(async () => {
    const r = RESOURCES[resource]; if (!r) throw new Invalid("Unknown record type");
    const s = await requireStaff(r.permission);
    if (!id && r.create === false) throw new Invalid("These cannot be created here");
    const data = clean(r.fields, values, "row");
    if (resource === "coupons") data.code = String(data.code).trim().toUpperCase();
    for (const k of Object.keys(data)) {
      const type = r.fields.find((x) => x.name === k)!.type;
      if (data[k] === "" && ["number", "datetime"].includes(type)) data[k] = null;
      if (data[k] === undefined) data[k] = null;
    }
    // columns with database defaults must not be forced to null
    for (const k of ["sort", "value", "min_subtotal", "delay_seconds", "frequency_days"]) if (data[k] === null) delete data[k];
    const db = await userClient();
    const q = id ? db.from(r.table).update(data).eq("id", uuid.parse(id)) : db.from(r.table).insert(data);
    const { data: row, error } = await q.select("id").single();
    if (error) throw dbError(error);
    if (resource === "looks" && extra?.hotspots) {
      const spots = z.array(z.object({ product_id: uuid, x: z.number().min(0).max(100), y: z.number().min(0).max(100) })).max(12).parse(extra.hotspots);
      await db.from("look_hotspots").delete().eq("look_id", row.id);
      if (spots.length) { const { error: e } = await db.from("look_hotspots").insert(spots.map((x, sort) => ({ ...x, sort, look_id: row.id }))); if (e) throw dbError(e); }
    }
    await log(s, id ? "update" : "create", r.table, row.id);
    changed();
    return { ok: true, id: row.id, message: "Saved" };
  });
}

export async function deleteRow(resource: string, id: string) {
  return run(async () => {
    const r = RESOURCES[resource]; if (!r || r.remove === false) throw new Invalid("Cannot delete this");
    const s = await requireStaff(r.permission);
    const { data, error } = await (await userClient()).from(r.table).delete().eq("id", uuid.parse(id)).select("id");
    if (error) throw dbError(error);
    if (!data?.length) throw new Invalid("Nothing was deleted");
    await log(s, "delete", r.table, id);
    changed();
    return { ok: true };
  });
}

/* ---------- products ---------- */
const variant = z.object({ id: uuid.optional(), size: z.string().trim().min(1).max(20), color: z.string().trim().min(1).max(40), color_hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), sku: z.string().trim().min(1).max(60), stock: z.number().int().min(0), low_stock: z.number().int().min(0), price: z.number().min(0).nullable(), active: z.boolean() });
const product = z.object({
  name: z.string().trim().min(1, "Name is required").max(150), name_bn: z.string().max(150), slug: z.string().max(100), description: z.string().max(10000), description_bn: z.string().max(10000), material: z.string().max(200),
  price: z.number({ message: "Price is required" }).min(0), sale_price: z.number().min(0).nullable(), sku: z.string().max(60), category_id: uuid.nullable(), tags: z.array(z.string().max(40)).max(30),
  images: z.array(z.object({ url: z.string().regex(/^(https?:\/\/|\/(?!\/))/, "Invalid image URL"), alt: z.string().max(200).optional() })).max(12),
  status: z.enum(["draft", "active", "archived"]), featured: z.boolean(), seo_title: z.string().max(150), seo_description: z.string().max(300),
  collections: z.array(uuid), variants: z.array(variant).min(1, "Add at least one variant (size/colour)").max(100),
});
export type ProductInput = z.input<typeof product>;

export async function saveProduct(id: string | null, input: ProductInput) {
  return run(async () => {
    const s = await requireStaff("products");
    const parsed = product.safeParse(input);
    if (!parsed.success) throw new Invalid(`${parsed.error.issues[0].path.join(" ")}: ${parsed.error.issues[0].message}`);
    const { variants, collections, ...row } = parsed.data;
    row.slug = slugify(row.slug || row.name);
    if (!row.slug) throw new Invalid("Enter a URL slug using English letters");
    if (row.sale_price !== null && row.sale_price >= row.price) throw new Invalid("Sale price must be lower than the price");
    if (new Set(variants.map((v) => `${v.size}|${v.color}`)).size !== variants.length) throw new Invalid("Two variants have the same size and colour");
    const db = await userClient();
    const q = id ? db.from("products").update(row).eq("id", uuid.parse(id)) : db.from("products").insert(row);
    const { data, error } = await q.select("id").single();
    if (error) throw dbError(error);
    const pid = data.id as string;

    const { data: existing } = await db.from("product_variants").select("id, stock").eq("product_id", pid);
    const keep = new Set(variants.map((v) => v.id).filter(Boolean));
    const gone = (existing ?? []).filter((e) => !keep.has(e.id)).map((e) => e.id);
    if (gone.length) await db.from("product_variants").delete().in("id", gone);
    for (const v of variants) {
      const { id: vid, ...values } = v;
      const before = existing?.find((e) => e.id === vid);
      if (vid && before) {
        const { error: e } = await db.from("product_variants").update(values).eq("id", vid).eq("product_id", pid);
        if (e) throw dbError(e);
        if (before.stock !== values.stock) await db.from("inventory_movements").insert({ variant_id: vid, delta: values.stock - before.stock, reason: "Edited in product", actor: s.id });
      } else {
        const { error: e } = await db.from("product_variants").insert({ ...values, product_id: pid });
        if (e) throw dbError(e);
      }
    }
    await db.from("product_collections").delete().eq("product_id", pid);
    if (collections.length) await db.from("product_collections").insert(collections.map((collection_id) => ({ collection_id, product_id: pid })));
    await log(s, id ? "update" : "create", "products", pid, { name: row.name });
    changed();
    return { ok: true, id: pid, message: "Product saved" };
  });
}

export async function duplicateProduct(id: string) {
  return run(async () => {
    const s = await requireStaff("products");
    const db = await userClient();
    const { data: p } = await db.from("products").select("*, product_variants(*), product_collections(collection_id)").eq("id", uuid.parse(id)).single();
    if (!p) throw new Invalid("Product not found");
    const { id: _id, created_at, updated_at, sold_count, product_variants, product_collections, ...row } = p;
    void _id; void created_at; void updated_at; void sold_count;
    const tag = Date.now().toString(36).slice(-4);
    const { data, error } = await db.from("products").insert({ ...row, name: `${row.name} (copy)`, slug: `${row.slug}-${tag}`, status: "draft" }).select("id").single();
    if (error) throw dbError(error);
    await db.from("product_variants").insert(product_variants.map((v: Record<string, unknown>) => ({ product_id: data.id, size: v.size, color: v.color, color_hex: v.color_hex, sku: `${v.sku}-${tag}`, stock: 0, low_stock: v.low_stock, price: v.price, active: v.active })));
    if (product_collections.length) await db.from("product_collections").insert(product_collections.map((c: { collection_id: string }) => ({ ...c, product_id: data.id })));
    await log(s, "duplicate", "products", data.id);
    changed();
    return { ok: true, id: data.id };
  });
}

export async function deleteProduct(id: string) {
  return run(async () => {
    const s = await requireStaff("products");
    const { data, error } = await (await userClient()).from("products").delete().eq("id", uuid.parse(id)).select("name");
    if (error) throw dbError(error);
    if (!data?.length) throw new Invalid("Nothing was deleted");
    await log(s, "delete", "products", id, data[0]);
    changed();
    return { ok: true };
  });
}

export async function adjustStock(variantId: string, delta: number, reason: string) {
  return run(async () => {
    const s = await requireStaff("products");
    const d = z.number().int().min(-10000).max(10000).refine((n) => n !== 0, "Enter a change").safeParse(delta);
    if (!d.success) throw new Invalid("Enter a whole number other than 0");
    const { error } = await (await userClient()).rpc("adjust_stock", { p_variant: uuid.parse(variantId), p_delta: d.data, p_reason: reason.slice(0, 200) || "Manual adjustment" });
    if (error) throw error.code === "23514" ? new Invalid("Stock cannot go below zero") : dbError(error);
    await log(s, "stock", "product_variants", variantId, { delta: d.data });
    changed();
    return { ok: true };
  });
}

/* ---------- media ---------- */
export async function uploadImage(form: FormData): Promise<Result & { url?: string }> {
  const s = await requireStaff();
  if (!s.permissions.some((p) => p === "content" || p === "products")) return { error: "You do not have permission to upload" };
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose an image" };
  if (file.size > 5 * 1024 * 1024) return { error: "Images must be 5 MB or smaller" };
  const bytes = Buffer.from(await file.arrayBuffer());
  // Check the file's real signature, not the browser-supplied type.
  const type = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? ["image/jpeg", "jpg"]
    : bytes.subarray(1, 4).toString() === "PNG" ? ["image/png", "png"]
      : bytes.subarray(8, 12).toString() === "WEBP" ? ["image/webp", "webp"]
        : bytes.subarray(4, 12).toString() === "ftypavif" ? ["image/avif", "avif"] : null;
  if (!type) return { error: "Only JPG, PNG, WEBP or AVIF images are allowed" };
  const db = await userClient();
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${type[1]}`;
  const { error } = await db.storage.from("media").upload(path, bytes, { contentType: type[0] });
  if (error) return { error: error.message };
  const url = db.storage.from("media").getPublicUrl(path).data.publicUrl;
  await db.from("media").insert({ url, path, name: file.name.slice(0, 200), size: file.size, mime: type[0] });
  await log(s, "upload", "media", path);
  return { ok: true, url };
}
export async function listMedia() {
  await requireStaff();
  const { data } = await (await userClient()).from("media").select("id, url, name").order("created_at", { ascending: false }).limit(200);
  const seed = ["bone-hoodie", "marrow-hoodie", "washed-tee", "bone-tee", "marrow-crew", "curb-crew", "night-cargo", "marrow-sweatpant", "bone-sweatpant", "garage-cap", "marrow-cap", "canvas-tote", "look-curb", "look-marrow", "look-bone", "look-sand", "look-white"];
  return [...(data ?? []), ...seed.map((n) => ({ id: n, url: `/media/seed/${n}.webp`, name: n }))];
}
export async function deleteMedia(id: string) {
  return run(async () => {
    const s = await requireStaff();
    const db = await userClient();
    const { data } = await db.from("media").select("path").eq("id", uuid.parse(id)).single();
    if (!data) throw new Invalid("Not found, or you do not have permission");
    const { error } = await db.storage.from("media").remove([data.path]);
    if (error) throw new Invalid(error.message);
    await db.from("media").delete().eq("id", id);
    await log(s, "delete", "media", data.path);
    revalidatePath("/admin/media");
    return { ok: true };
  });
}

/* ---------- content: drafts, publishing, history ---------- */
const KEY = /^(page|setting):[a-z0-9-]+$/;
const permissionFor = (key: string) => (["setting:store", "setting:payments", "setting:notifications", "setting:maintenance"].includes(key) ? "settings" : "content");

function cleanContent(key: string, data: unknown): unknown {
  if (key.startsWith("setting:")) {
    const name = key.slice(8);
    if (name === "reusable") return { items: (((data as { items?: Section[] })?.items) ?? []).slice(0, 50).map(cleanSection) };
    const schema = SETTINGS[name]; if (!schema) throw new Invalid("Unknown setting");
    return clean(schema.fields, data as Record<string, unknown>);
  }
  const page = data as PageDoc;
  return { ...clean(PAGE_FIELDS, page as unknown as Record<string, unknown>), sections: (page.sections ?? []).slice(0, 60).map(cleanSection) };
}
function cleanSection(s: Section) {
  const def = SECTIONS[s.type]; if (!def) throw new Invalid(`Unknown section type: ${s.type}`);
  const name = (s as Section & { name?: string }).name;
  return {
    id: String(s.id).slice(0, 40), type: s.type, hidden: !!s.hidden, props: clean(def.fields, s.props ?? {}),
    style: clean(STYLE_FIELDS, s.style ?? {}), animation: clean(ANIM_FIELDS, s.animation ?? {}), ...(name ? { name: String(name).slice(0, 80) } : {}),
  };
}

export async function saveDraft(key: string, data: unknown) {
  return run(async () => {
    if (!KEY.test(key)) throw new Invalid("Bad key");
    const s = await requireStaff(permissionFor(key));
    const { error } = await (await userClient()).from("content_drafts").upsert({ key, data: cleanContent(key, data), publish_at: null, updated_at: new Date().toISOString() });
    if (error) throw dbError(error);
    await log(s, "save-draft", "content", key);
    return { ok: true, message: "Draft saved" };
  });
}
export async function publish(key: string, data: unknown) {
  return run(async () => {
    const saved = await saveDraft(key, data); if (saved.error) return saved;
    const s = await requireStaff(permissionFor(key));
    const { error } = await (await userClient()).rpc("publish_content", { p_key: key });
    if (error) throw dbError(error);
    await log(s, "publish", "content", key);
    changed();
    return { ok: true, message: "Published — it is live now" };
  });
}
export async function schedule(key: string, data: unknown, at: string) {
  return run(async () => {
    const when = new Date(at);
    if (!(when.getTime() > Date.now())) throw new Invalid("Choose a time in the future");
    const saved = await saveDraft(key, data); if (saved.error) return saved;
    const s = await requireStaff(permissionFor(key));
    const { error } = await (await userClient()).from("content_drafts").update({ publish_at: when.toISOString() }).eq("key", key);
    if (error) throw dbError(error);
    await log(s, "schedule", "content", key, { at: when.toISOString() });
    return { ok: true, message: "Scheduled" };
  });
}
export async function history(key: string) {
  if (!KEY.test(key)) return [];
  await requireStaff(permissionFor(key));
  const { data } = await (await userClient()).from("content_versions").select("id, version, created_at").eq("key", key).order("version", { ascending: false }).limit(30);
  return data ?? [];
}
/** Loads an old version into the draft. Publishing it is a separate, deliberate step. */
export async function restoreVersion(key: string, versionId: number) {
  return run(async () => {
    const s = await requireStaff(permissionFor(key));
    const db = await userClient();
    const { data } = await db.from("content_versions").select("data, version").eq("id", versionId).eq("key", key).single();
    if (!data) throw new Invalid("Version not found");
    const { error } = await db.from("content_drafts").upsert({ key, data: data.data, publish_at: null, updated_at: new Date().toISOString() });
    if (error) throw dbError(error);
    await log(s, "restore", "content", key, { version: data.version });
    return { ok: true, message: `Version ${data.version} restored to the draft. Publish to make it live.` };
  });
}
export async function createPage(title: string, slugInput: string) {
  return run(async () => {
    const s = await requireStaff("content");
    const slug = slugify(slugInput || title);
    const reserved = ["home", "shop", "cart", "checkout", "account", "admin", "api", "auth", "blog", "collections", "category", "product", "search", "wishlist", "compare", "login", "register", "track", "order", "preview", "forgot-password", "reset-password"];
    if (!title.trim() || !slug) throw new Invalid("Enter a title (and an English slug)");
    if (reserved.includes(slug)) throw new Invalid("That address is reserved");
    const { error } = await (await userClient()).from("content_drafts").insert({ key: `page:${slug}`, data: { title: title.trim(), seoTitle: "", seoDescription: "", sections: [] } });
    if (error) throw dbError(error);
    await log(s, "create", "content", `page:${slug}`);
    revalidatePath("/admin/pages");
    return { ok: true, id: slug };
  });
}
export async function deletePage(slug: string) {
  return run(async () => {
    const s = await requireStaff("content");
    if (slug === "home") throw new Invalid("The homepage cannot be deleted");
    const db = await userClient();
    const key = `page:${slugify(slug)}`;
    const { data, error } = await db.from("content_drafts").delete().eq("key", key).select("key");
    if (error || !data?.length) throw new Invalid("Could not delete the page");
    // Published rows are only writable by the database functions; remove with the server key after the check above.
    await serviceClient().from("content_published").delete().eq("key", key);
    await log(s, "delete", "content", key);
    changed();
    return { ok: true };
  });
}

/* ---------- orders ---------- */
const orderPatch = z.object({
  status: z.enum(["pending", "confirmed", "processing", "shipped", "delivered", "completed", "cancelled", "returned"]),
  payment_status: z.enum(["unpaid", "pending", "paid", "failed", "refunded", "partially_refunded"]),
  courier: z.string().max(80), tracking_code: z.string().max(80),
}).partial();
export async function updateOrder(id: string, patch: z.input<typeof orderPatch>) {
  return run(async () => {
    const s = await requireStaff("orders");
    const data = orderPatch.parse(patch);
    const { data: row, error } = await (await userClient()).from("orders").update(data).eq("id", uuid.parse(id)).select("number").single();
    if (error) throw dbError(error);
    await log(s, "update", "orders", id, { number: row.number, ...data });
    changed();
    return { ok: true, message: "Order updated" };
  });
}
export async function addOrderNote(orderId: string, body: string) {
  return run(async () => {
    const s = await requireStaff("orders");
    if (!body.trim()) throw new Invalid("Write a note");
    const { error } = await (await userClient()).from("order_notes").insert({ order_id: uuid.parse(orderId), author_id: s.id, body: body.slice(0, 2000) });
    if (error) throw dbError(error);
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true };
  });
}

/* ---------- customers and staff ---------- */
export async function setCustomerStatus(id: string, status: "active" | "blocked") {
  return run(async () => {
    const s = await requireStaff("customers");
    const { error } = await (await userClient()).from("profiles").update({ status: z.enum(["active", "blocked"]).parse(status) }).eq("id", uuid.parse(id));
    if (error) throw dbError(error);
    await log(s, "status", "profiles", id, { status });
    changed();
    return { ok: true };
  });
}
export async function addCustomerNote(customerId: string, body: string) {
  return run(async () => {
    const s = await requireStaff("customers");
    if (!body.trim()) throw new Invalid("Write a note");
    const { error } = await (await userClient()).from("customer_notes").insert({ customer_id: uuid.parse(customerId), author_id: s.id, body: body.slice(0, 2000) });
    if (error) throw dbError(error);
    revalidatePath(`/admin/customers/${customerId}`);
    return { ok: true };
  });
}
export async function setRole(userId: string, role: string | null) {
  return run(async () => {
    const s = await requireStaff("staff");
    const { data, error } = await (await userClient()).from("profiles").update({ role_id: role || null }).eq("id", uuid.parse(userId)).select("id");
    if (error) throw dbError(error);
    if (!data?.length) throw new Invalid("Not updated");
    await log(s, "role", "profiles", userId, { role });
    changed();
    return { ok: true };
  });
}
export async function createStaff(input: { email: string; full_name: string; password: string; role: string }) {
  return run(async () => {
    const s = await requireStaff("staff");
    const d = z.object({ email: z.email(), full_name: z.string().min(2), password: z.string().min(10, "Use at least 10 characters"), role: z.string().min(1) }).safeParse(input);
    if (!d.success) throw new Invalid(d.error.issues[0].message);
    if (d.data.role === "owner" && s.role !== "owner") throw new Invalid("Only an owner can add another owner");
    const admin = serviceClient();
    const { data, error } = await admin.auth.admin.createUser({ email: d.data.email, password: d.data.password, email_confirm: true, user_metadata: { full_name: d.data.full_name } });
    if (error) throw new Invalid(error.message);
    const r = await setRole(data.user.id, d.data.role);
    if (r.error) { await admin.auth.admin.deleteUser(data.user.id); return r; }
    return { ok: true, message: "Staff account created. Share the password securely; they can change it in Account settings." };
  });
}
export async function setRolePermission(role: string, permission: string, on: boolean) {
  return run(async () => {
    const s = await requireStaff("staff");
    if (role === "owner") throw new Invalid("The owner role always has full access");
    if (role === s.role) throw new Invalid("You cannot change your own role's permissions");
    const db = await userClient();
    const { error } = on ? await db.from("role_permissions").upsert({ role_id: role, permission_id: permission }) : await db.from("role_permissions").delete().eq("role_id", role).eq("permission_id", permission);
    if (error) throw dbError(error);
    await log(s, on ? "grant" : "revoke", "roles", role, { permission });
    revalidatePath("/admin/staff");
    return { ok: true };
  });
}
