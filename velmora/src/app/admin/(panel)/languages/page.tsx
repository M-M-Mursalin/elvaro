import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";

async function save(form: FormData) {
  "use server";
  const { db } = await requireAdmin();
  const key = form.get("key");
  if (key) {
    const bn = String(form.get("bn")).trim();
    await db.from("ui_strings").update({ en: String(form.get("en")).trim(), bn, bn_approved: form.has("ok") && !!bn })
      .eq("key", String(key)).throwOnError();
  } else {
    await db.from("store_settings").update({ default_locale: form.get("locale") === "bn" ? "bn" : "en" })
      .eq("id", true).throwOnError();
  }
  revalidatePath("/admin/languages");
}

export default async function Languages() {
  const { db } = await requireAdmin();
  const [{ data: s }, { data: rows }] = await Promise.all([
    db.from("store_settings").select("default_locale").single(),
    db.from("ui_strings").select("*").order("key"),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Languages</h1>
      <form action={save} className="flex items-center gap-2">
        <label>Default language <select name="locale" defaultValue={s?.default_locale} className="rounded border p-2">
          <option value="en">English</option><option value="bn">বাংলা</option></select></label>
        <button>Save</button>
      </form>
      <p>Bengali is used only when “Approved” is ticked. Changes reach the site when you publish.</p>
      {rows?.map((r) => (
        <form key={r.key + r.en + r.bn + r.bn_approved} action={save} className="grid gap-2 md:grid-cols-[160px_1fr_1fr_auto_auto] md:items-center">
          <input type="hidden" name="key" value={r.key} />
          <code className="text-sm">{r.key}</code>
          <input name="en" defaultValue={r.en} aria-label={`${r.key} English`} required />
          <input name="bn" lang="bn" defaultValue={r.bn} aria-label={`${r.key} Bengali`} />
          <label className="flex gap-1"><input type="checkbox" name="ok" defaultChecked={r.bn_approved} className="w-auto" />Approved</label>
          <button>Save</button>
        </form>
      ))}
    </div>
  );
}
