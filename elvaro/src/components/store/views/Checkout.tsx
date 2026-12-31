"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "../StoreProvider";
import { cartStore } from "../state";
import { Qty } from "../Overlays";
import { DISTRICTS } from "@/lib/bd";

type Quote = { subtotal: number; discount: number; shipping: number; tax: number; total: number; zone: string; eta: string; coupon: string | null; coupon_error: string | null };

function useQuote(district: string, coupon: string, phone = "") {
  const lines = cartStore.use();
  const [state, setState] = useState<{ quote?: Quote; error?: string }>({});
  const key = JSON.stringify(lines.map((l) => [l.variantId, l.qty]));
  useEffect(() => {
    if (!lines.length) return;
    const ctl = new AbortController();
    fetch("/api/quote", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })), district, coupon, phone }) })
      .then(async (r) => { const d = await r.json(); setState(r.ok ? { quote: d } : { error: d.error }); }).catch(() => {});
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, district, coupon, phone]);
  return state;
}

function Row({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return <div className={`flex justify-between py-1.5 ${bold ? "border-t border-line pt-3 text-lg font-bold" : "text-sm"}`}><dt>{l}</dt><dd>{v}</dd></div>;
}
function Totals({ q, district }: { q?: Quote; district: boolean }) {
  const { t, fmt } = useStore();
  if (!q) return <div className="skeleton h-28" />;
  return (
    <dl>
      <Row l={t("subtotal")} v={fmt(q.subtotal)} />
      {q.discount > 0 && <Row l={`${t("discount")} (${q.coupon})`} v={`−${fmt(q.discount)}`} />}
      <Row l={district ? `${t("delivery")} · ${q.zone}${q.eta ? ` (${q.eta})` : ""}` : `${t("delivery")} (estimate)`} v={q.shipping ? fmt(q.shipping) : "Free"} />
      {q.tax > 0 && <Row l={t("tax")} v={fmt(q.tax)} />}
      <Row l={t("total")} v={fmt(q.total)} bold />
    </dl>
  );
}

function Coupon({ value, onApply, q }: { value: string; onApply: (v: string) => void; q?: Quote }) {
  const { t } = useStore();
  const [text, setText] = useState(value);
  return (
    <div className="my-4">
      <div className="flex gap-2"><input className="field uppercase" placeholder={t("coupon")} aria-label={t("coupon")} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onApply(text.trim()); } }} /><button type="button" className="btn btn-outline" onClick={() => onApply(text.trim())}>{t("apply")}</button></div>
      <p role="status" className="mt-1 text-xs text-accent">{q?.coupon_error ?? (q?.coupon ? `${q.coupon} applied` : "")}</p>
    </div>
  );
}

const couponStore = { get: () => { try { return sessionStorage.getItem("elvaro.coupon") ?? ""; } catch { return ""; } }, set: (v: string) => { try { sessionStorage.setItem("elvaro.coupon", v); } catch {} } };
const useCoupon = () => {
  const [c, setC] = useState("");
  useEffect(() => { const s = couponStore.get(); if (s) queueMicrotask(() => setC(s)); }, []);
  return [c, (v: string) => { couponStore.set(v); setC(v); }] as const;
};

export function CartView() {
  const { t, fmt } = useStore();
  const lines = cartStore.use();
  const [coupon, setCoupon] = useCoupon();
  const { quote, error } = useQuote("", coupon);
  const update = (id: string, qty: number) => cartStore.set((l) => (qty < 1 ? l.filter((x) => x.variantId !== id) : l.map((x) => (x.variantId === id ? { ...x, qty: Math.min(qty, x.max, 20) } : x))));
  if (!lines.length) return <div className="wrap py-24 text-center"><h1 className="h2">{t("emptyBag")}</h1><Link href="/shop" className="btn mt-8">{t("continueShopping")}</Link></div>;
  return (
    <div className="wrap py-10">
      <h1 className="h2">{t("yourBag")}.</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_380px]">
        <ul>
          {lines.map((l) => (
            <li key={l.variantId} className="flex gap-4 border-b border-line py-5">
              <Link href={`/product/${l.slug}`} className="relative size-28 shrink-0 bg-surface">{l.image && <Image src={l.image} alt="" fill sizes="112px" className="object-contain p-2" />}</Link>
              <div className="flex-1"><Link href={`/product/${l.slug}`} className="font-bold">{l.name}</Link><p className="text-xs text-muted">{l.color} · {l.size} · {fmt(l.price)}</p>
                <div className="mt-3 flex items-center gap-4"><Qty value={l.qty} max={l.max} onChange={(q) => update(l.variantId, q)} label={l.name} /><button type="button" className="text-xs underline" onClick={() => update(l.variantId, 0)}>{t("remove")}</button></div></div>
              <p className="font-bold">{fmt(l.price * l.qty)}</p>
            </li>
          ))}
        </ul>
        <aside className="h-fit bg-surface/70 p-6">
          <Coupon key={coupon} value={coupon} onApply={setCoupon} q={quote} />
          {error ? <p role="alert" className="text-sm text-accent">{error}</p> : <Totals q={quote} district={false} />}
          <Link href="/checkout" className="btn mt-5 w-full">{t("checkout")}</Link>
        </aside>
      </div>
    </div>
  );
}

export type Prefill = { name: string; email: string; phone: string; district: string; city: string; address: string };

export function CheckoutView({ methods, prefill }: { methods: { id: string; label: string }[]; prefill: Prefill }) {
  const { t, fmt, signedIn } = useStore();
  const router = useRouter();
  const lines = cartStore.use();
  const [district, setDistrict] = useState(prefill.district);
  const [phone, setPhone] = useState(prefill.phone);
  const [coupon, setCoupon] = useCoupon();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { quote, error: quoteError } = useQuote(district, coupon, phone.length >= 11 ? phone : "");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, coupon: quote?.coupon ?? "", items: lines.map((l) => ({ variant_id: l.variantId, qty: l.qty })) }) });
      const out = await res.json();
      if (!res.ok) { setError(out.error || "Something went wrong"); setBusy(false); return; }
      setDone(true); cartStore.set([]); couponStore.set("");
      if (out.external) window.location.assign(out.url); else router.push(out.url);
    } catch { setError("Network problem. Check your connection and try again."); setBusy(false); }
  }

  if (done) return <div className="wrap py-24 text-center" role="status">Placing your order…</div>;
  if (!lines.length) return <div className="wrap py-24 text-center"><h1 className="h2">{t("emptyBag")}</h1><Link href="/shop" className="btn mt-8">{t("continueShopping")}</Link></div>;

  return (
    <div className="wrap py-8">
      <h1 className="h2">{t("checkout")}.</h1>
      {!signedIn && <p className="mt-3 text-sm text-muted">Guest checkout, or <Link href="/login?next=/checkout" className="underline">{t("signIn")}</Link>.</p>}
      <form onSubmit={submit} className="mt-8 grid gap-10 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <h2 className="text-lg">{t("delivering")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {Field({ name: "name", label: t("name"), defaultValue: prefill.name, autoComplete: "name" })}
            {Field({ name: "phone", label: t("mobile"), type: "tel", inputMode: "tel", placeholder: "01XXXXXXXXX", value: phone, onChange: (e) => setPhone(e.target.value), autoComplete: "tel" })}
          </div>
          {Field({ name: "email", label: t("email"), type: "email", defaultValue: prefill.email, autoComplete: "email" })}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="label">{t("district")}</span><select name="district" required className="field" value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">—</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select></label>
            {Field({ name: "city", label: t("city"), defaultValue: prefill.city })}
          </div>
          {Field({ name: "address", label: t("address"), defaultValue: prefill.address, autoComplete: "street-address" })}
          <label className="block"><span className="label">{t("notes")}</span><textarea name="notes" rows={2} maxLength={500} className="field" /></label>
          <fieldset className="pt-4"><legend className="mb-3 text-lg font-bold">{t("payment")}</legend>
            {methods.map((m, i) => <label key={m.id} className="mb-2 flex cursor-pointer items-center gap-3 border border-line p-4 text-sm font-semibold has-[:checked]:border-ink"><input type="radio" name="payment_method" value={m.id} defaultChecked={i === 0} required />{m.label}</label>)}
            {!methods.length && <p className="text-sm text-accent">No payment method is configured.</p>}
          </fieldset>
        </div>
        <aside className="h-fit bg-surface/70 p-6 lg:sticky lg:top-[calc(var(--header)+1rem)]">
          <ul className="max-h-72 overflow-auto">{lines.map((l) => <li key={l.variantId} className="flex items-center gap-3 border-b border-line py-3"><span className="relative size-14 shrink-0 bg-bg">{l.image && <Image src={l.image} alt="" fill sizes="56px" className="object-contain p-1" />}</span><span className="flex-1 text-xs font-semibold">{l.name}<span className="block font-normal text-muted">{l.size} × {l.qty}</span></span><span className="text-sm">{fmt(l.price * l.qty)}</span></li>)}</ul>
          <Coupon key={coupon} value={coupon} onApply={setCoupon} q={quote} />
          <Totals q={quote} district={!!district} />
          <p role="alert" className="mt-3 text-sm text-accent">{error || quoteError}</p>
          <button className="btn btn-accent mt-2 w-full" disabled={busy || !methods.length || !!quoteError}>{busy ? "Placing order…" : t("placeOrder")}</button>
        </aside>
      </form>
    </div>
  );
}

// Called as a function, not rendered as a component, so inputs keep focus between renders.
function Field({ name, label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string }) {
  return <label className="block"><span className="label">{label}</span><input name={name} className="field" required {...rest} /></label>;
}
