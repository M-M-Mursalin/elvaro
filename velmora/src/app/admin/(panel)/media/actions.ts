"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";

const file = z.object({
  id: z.uuid().optional(), folder: z.uuid().nullable(), name: z.string().min(1).max(200),
  path: z.string().regex(/^(image|video|model|font)\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/),
  width: z.number().int().positive().nullable(), height: z.number().int().positive().nullable(),
});

/** Records an uploaded file, or swaps the file behind an existing asset (replace). */
export async function record(input: z.infer<typeof file>) {
  const { db } = await requireAdmin();
  const f = file.parse(input);
  const bucket = db.storage.from("media");
  const { data: info, error } = await bucket.info(f.path); // size and type come from storage, not the browser
  if (error) return "Upload was not found.";
  const row = { kind: f.path.split("/")[0], path: f.path, file_name: f.name, width: f.width, height: f.height,
    mime_type: info.contentType, size_bytes: info.size };
  const old = f.id ? (await db.from("media_assets").select("path,kind").eq("id", f.id).single()).data : null;
  if (f.id && old?.kind !== row.kind) { await bucket.remove([f.path]); return "Replace with the same kind of file."; }
  const res = f.id
    ? await db.from("media_assets").update(row).eq("id", f.id)
    : await db.from("media_assets").insert({ ...row, folder_id: f.folder });
  if (res.error) { await bucket.remove([f.path]); return res.error.message; }
  if (old) { // keep the old file if any published release may still point to it
    const { count } = await db.from("release_media").select("*", { count: "exact", head: true }).eq("media_id", f.id!);
    if (count === 0) await bucket.remove([old.path]);
  }
  revalidatePath("/admin/media");
  return "";
}

export async function saveAlt(form: FormData) {
  const { db } = await requireAdmin();
  const bn = String(form.get("bn")).trim();
  await db.from("media_assets").update({ alt_text: String(form.get("en")).trim(), i18n: bn ? { bn: { alt_text: bn } } : {} })
    .eq("id", String(form.get("id"))).throwOnError();
  revalidatePath("/admin/media");
}

export async function remove(form: FormData) {
  const { db } = await requireAdmin();
  const { data, error } = await db.from("media_assets").delete().eq("id", String(form.get("id"))).select("path").single();
  if (error) redirect("/admin/media?error=in-use");
  await db.storage.from("media").remove([data.path]);
  revalidatePath("/admin/media");
}

export async function addFolder(form: FormData) {
  const { db } = await requireAdmin();
  const name = String(form.get("name")).trim().slice(0, 80);
  if (name) await db.from("media_folders").insert({ name }).throwOnError();
  revalidatePath("/admin/media");
}

export async function signUpload(path: string) {
  const { db } = await requireAdmin();
  if (!file.shape.path.safeParse(path).success) return null;
  const { data } = await db.storage.from("media").createSignedUploadUrl(path);
  return data?.token ?? null;
}
