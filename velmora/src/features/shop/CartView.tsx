"use client";
import { useEffect, useState, useTransition } from "react";
import { getStrings } from "./strings";
import { getCart, setQuantity } from "./actions";
import { taka } from "./money";

export { taka };

/** Used both as the drawer over the showroom and as the cart page. */
export default function CartView({ lang, onCount }: { lang: "en" | "bn"; onCount?: (n: number) => void }) {
  const [lines, setLines] = useState<any[] | null>(null);
  const [s, setS] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const t = (k: string) => s[k] ?? "";
  const apply = (rows: any[]) => { setLines(rows); onCount?.(rows.reduce((n, l) => n + l.qty, 0)); };
  useEffect(() => { void Promise.all([getStrings(lang), getCart()]).then(([strings, rows]) => { setS(strings); apply(rows); }); }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (v: string, q: number) => start(async () => { const r = await setQuantity(v, q); apply(r.lines); setError(r.error); });
  if (!lines) return <p role="status">…</p>;
  if (!lines.length) return <p>{t("cart.empty")}</p>;
  return (
    <div className="space-y-3">
      <ul className="divide-y">
        {lines.map((l) => (
          <li key={l.variantId} className="space-y-1 py-2" data-line>
            <p className="font-semibold">{(lang === "bn" && l.i18n?.bn?.name) || l.name} <span className="font-normal text-stone-500">{l.label}</span></p>
            {!l.available && <p className="text-red-700">{t("shop.unavailable")}</p>}
            <div className="flex items-center gap-2">
              <button disabled={busy} aria-label={`${t("shop.qty")} −`} onClick={() => change(l.variantId, l.qty - 1)}>−</button>
              <span data-qty>{l.qty}</span>
              <button disabled={busy} aria-label={`${t("shop.qty")} +`} onClick={() => change(l.variantId, l.qty + 1)}>+</button>
              <span className="ml-auto">{l.price ? taka(l.price * l.qty, lang) : ""}</span>
              <button disabled={busy} className="!bg-transparent !px-1 !text-red-700" onClick={() => change(l.variantId, 0)}>{t("cart.remove")}</button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-red-700">{t(error)}</p>}
      <p className="flex justify-between font-semibold"><span>{t("shop.subtotal")}</span><span>{taka(lines.reduce((n, l) => n + (l.price ?? 0) * l.qty, 0), lang)}</span></p>
      <a className="sr-btn block" href={`/${lang}/checkout`}>{t("shop.checkout")}</a>
    </div>
  );
}
