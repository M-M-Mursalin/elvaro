import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { paisa } from "@/lib/catalog";

async function save(f: FormData) {
  "use server";
  const { db } = await requireAdmin();
  const s = (k: string) => String(f.get(k) ?? "").trim();
  let error;
  if (f.get("form") === "store") {
    const rate = Math.round(Number(s("vat")) * 100);
    ({ error } = await db.from("store_settings").update({ tax_rate_bps: rate, prices_include_tax: f.has("included"), tax_label: s("label") || "VAT",
      business_name: s("business_name"), business_address: s("business_address"), business_phone: s("business_phone"), email_delivery: f.has("email_delivery") }).eq("id", true));
  } else if (f.get("form") === "cod") {
    ({ error } = await db.from("payment_providers").update({ is_enabled: f.has("enabled"), fee_minor: paisa(f.get("fee")) ?? 0,
      min_order_minor: paisa(f.get("min")), max_order_minor: paisa(f.get("max")) }).eq("code", "cod"));
  } else {
    ({ error } = await db.from("delivery_statuses").update({ label: s("label"), i18n: s("bn") ? { bn: { label: s("bn") } } : {} }).eq("code", s("code")));
  }
  redirect(`/admin/store?${error ? "error=1" : "saved=1"}`);
}

export default async function Store({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const note = await searchParams;
  const [{ data: s }, { data: cod }, { data: statuses }] = await Promise.all([db.from("store_settings").select("*").single(),
    db.from("payment_providers").select("*").eq("code", "cod").single(), db.from("delivery_statuses").select("*").order("sort_order")]);
  const text = (name: string, label: string, value: unknown) => <label className="block text-sm">{label}<input name={name} defaultValue={value == null ? "" : String(value)} /></label>;
  const check = (name: string, label: string, on: boolean) => <label className="flex gap-2"><input type="checkbox" name={name} defaultChecked={on} className="w-auto" />{label}</label>;
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">Store, tax and COD</h1>
      {note.saved && <p role="status">Saved.</p>}{note.error && <p role="alert" className="text-red-700">Could not save. Check the values.</p>}
      <form action={save} id="store" className="space-y-2 rounded-lg bg-white p-4"><input type="hidden" name="form" value="store" />
        {text("vat", "VAT rate (%)", s.tax_rate_bps / 100)}{text("label", "Tax label", s.tax_label)}{check("included", "Prices already include VAT", s.prices_include_tax)}
        {text("business_name", "Business name (packing slip)", s.business_name)}{text("business_address", "Business address", s.business_address)}{text("business_phone", "Business phone", s.business_phone)}
        {check("email_delivery", "Email delivery is working (opens registration and password reset)", s.email_delivery)}
        <p className="text-sm text-stone-500">Tick only after your SMTP provider is set up in Supabase and a real test email has arrived.</p>
        <button>Save store settings</button></form>
      <form action={save} id="cod" className="space-y-2 rounded-lg bg-white p-4"><input type="hidden" name="form" value="cod" />
        {check("enabled", "Cash on delivery enabled", cod.is_enabled)}{text("fee", "COD charge ৳", cod.fee_minor / 100)}
        {text("min", "Minimum order ৳", cod.min_order_minor == null ? "" : cod.min_order_minor / 100)}{text("max", "Maximum order ৳", cod.max_order_minor == null ? "" : cod.max_order_minor / 100)}
        <button>Save COD</button></form>
      <h2 className="font-semibold">Delivery status labels</h2>
      {statuses?.map((d) => (
        <form key={d.code} action={save} className="flex gap-2"><input type="hidden" name="form" value="status" /><input type="hidden" name="code" value={d.code} />
          <input name="label" defaultValue={d.label} required /><input name="bn" lang="bn" defaultValue={d.i18n?.bn?.label} placeholder="বাংলা" /><button>Save</button></form>
      ))}
    </div>
  );
}
