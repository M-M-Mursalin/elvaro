"use client";
import { useState, useTransition } from "react";
import { placeOrder, quote, type Details } from "./actions";
import { taka } from "./CartView";

export default function Checkout({ lang, s, districts, methods, initial }: { lang: "en" | "bn"; s: Record<string, string>;
  districts: { name: string; i18n: any }[]; methods: any[]; initial: Partial<Details> }) {
  const t = (k: string) => s[k] ?? k;
  const [d, setD] = useState<Details>({ fullName: "", email: "", phone: "", line1: "", city: "", district: "", method: "", coupon: "", ...initial });
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [idempotency] = useState(() => crypto.randomUUID());
  const area = d.district ? (d.district === "Dhaka" ? "inside_dhaka" : "outside_dhaka") : "";
  const options = methods.filter((m) => m.area === area);
  const set = (k: keyof Details, v: string) => { setD((x) => ({ ...x, [k]: v, ...(k === "district" ? { method: "" } : {}) })); setResult(null); setError(""); };
  const field = (k: keyof Details, label: string, type = "text", auto = "") => (
    <label className="block">{label}<input name={k} type={type} autoComplete={auto} value={d[k]} onChange={(e) => set(k, e.target.value)} required /></label>
  );
  const row = (label: string, n: number) => <p className="flex justify-between"><span>{label}</span><span>{taka(n, lang)}</span></p>;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
      if (!result) { const r = await quote(d); setError(r.error ?? ""); setResult(r.quote ?? null); return; }
      const r = await placeOrder(lang, d, result.total, idempotency); if (r?.error) { setError(r.error); setResult(null); }
    }); }}>
      {field("fullName", t("shop.name"), "text", "name")}
      {field("email", t("shop.email"), "email", "email")}
      {field("phone", t("checkout.phone"), "tel", "tel")}
      {field("line1", t("shop.address"), "text", "street-address")}
      {field("city", t("shop.city"), "text", "address-level2")}
      <label className="block">{t("checkout.district")}
        <select name="district" value={d.district} onChange={(e) => set("district", e.target.value)} required className="w-full rounded border bg-white p-2">
          <option value="">{t("shop.choose")}</option>
          {districts.map((x) => <option key={x.name} value={x.name}>{(lang === "bn" && x.i18n?.bn?.name) || x.name}</option>)}
        </select></label>
      {area && (
        <fieldset className="space-y-1"><legend>{t("shop.delivery")}</legend>
          {options.map((m) => (
            <label key={m.id} className="flex gap-2"><input type="radio" name="method" className="w-auto" required checked={d.method === m.id} onChange={() => set("method", m.id)} />
              {(lang === "bn" && m.i18n?.bn?.name) || m.name} — {taka(m.price_minor, lang)}</label>
          ))}
          {!options.length && <p role="alert">{t("shop.no_delivery")}</p>}
        </fieldset>
      )}
      <label className="block">{t("shop.coupon")}<input name="coupon" value={d.coupon} onChange={(e) => set("coupon", e.target.value)} /></label>
      <p>{t("shop.cod")}</p>
      {result && (
        <div className="rounded-lg bg-white p-3" data-total={result.total}>
          {result.lines.map((l: any) => <p key={l.variantId} className="flex justify-between"><span>{(lang === "bn" && l.i18n?.bn?.name) || l.name} {l.label} × {l.quantity}</span><span>{taka(l.lineTotal, lang)}</span></p>)}
          {row(t("shop.subtotal"), result.subtotal)}{result.discount > 0 && row(t("shop.discount"), -result.discount)}
          {row(t("shop.delivery"), result.shipping)}{result.fee > 0 && row(t("shop.fee"), result.fee)}
          {result.tax > 0 && row(`${t("shop.tax")} (${result.taxRate / 100}%)`, result.tax)}
          <strong>{row(t("checkout.total"), result.total)}</strong>
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{t(error)}</p>}
      <button disabled={busy || !methods.length} className="w-full">{result ? t("checkout.place_order") : t("shop.apply")}</button>
    </form>
  );
}
