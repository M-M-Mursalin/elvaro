"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "./StoreProvider";
import { Heart, Scale } from "./Icons";
import { Qty } from "./Overlays";
import type { Product } from "@/lib/types";

/** Colour + size + quantity picker used by product page and quick view. */
export function Buy({ product: p, full = false, onColor }: { product: Product; full?: boolean; onColor?: (c: string) => void }) {
  const { t, fmt, add, wish, toggleWish, compare, toggleCompare, setQuick } = useStore();
  const router = useRouter();
  const colors = [...new Map(p.variants.map((v) => [v.color, v.hex]))];
  const [color, setColor] = useState(colors.find(([c]) => p.variants.some((v) => v.color === c && v.stock > 0))?.[0] ?? colors[0]?.[0] ?? "");
  const options = p.variants.filter((v) => v.color === color);
  const [id, setId] = useState(options.length === 1 ? options[0].id : "");
  const [qty, setQty] = useState(1);
  const [error, setError] = useState(false);
  const v = options.find((x) => x.id === id);
  const price = v?.price ?? p.finalPrice;
  const soldOut = p.variants.every((x) => x.stock < 1);
  const run = (buy: boolean) => {
    if (!v) return setError(true);
    add(p, v, qty, !buy);
    if (buy) { setQuick(null); router.push("/checkout"); }
  };
  return (
    <div className="mt-4">
      <p className="text-xl font-bold">{fmt(price)} {price < p.price && <s className="ml-2 text-sm font-medium text-muted">{fmt(p.price)}</s>}</p>
      <fieldset className="mt-5"><legend className="label">{t("color")}: {color}</legend>
        <div className="flex gap-2">{colors.map(([c, hex]) => <button key={c} type="button" aria-label={c} aria-pressed={c === color} onClick={() => { setColor(c); setId(""); setQty(1); onColor?.(c); }} className={`size-8 rounded-full border-2 p-0.5 ${c === color ? "border-ink" : "border-transparent"}`}><span className="block size-full rounded-full border border-black/10" style={{ background: hex }} /></button>)}</div>
      </fieldset>
      <fieldset className="mt-5"><legend className="label">{t("size")}</legend>
        <div className="flex flex-wrap gap-2">{options.map((x) => <button key={x.id} type="button" disabled={x.stock < 1} aria-pressed={x.id === id} onClick={() => { setId(x.id); setQty(1); setError(false); }} className={`h-11 min-w-12 border px-3 text-xs font-bold transition-colors disabled:line-through disabled:opacity-35 ${x.id === id ? "border-ink bg-ink text-bg" : "border-line hover:border-ink"}`}>{x.size}</button>)}</div>
      </fieldset>
      <p role="status" className="mt-2 min-h-5 text-xs text-accent">{error && !v ? t("selectSize") : v && v.stock <= 5 ? t("lowStock", { n: v.stock }) : v ? t("inStock") : ""}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Qty value={qty} max={v?.stock ?? 20} onChange={(n) => setQty(Math.max(1, n))} label={p.name} />
        <button type="button" className="btn flex-1" disabled={soldOut} onClick={() => run(false)}>{soldOut ? t("soldOut") : t("addToBag")}</button>
      </div>
      {full && <>
        <button type="button" className="btn btn-accent mt-2 w-full" disabled={soldOut} onClick={() => run(true)}>{t("buyNow")}</button>
        <div className="mt-4 flex gap-6 text-xs font-semibold">
          <button type="button" aria-pressed={wish.includes(p.id)} onClick={() => toggleWish(p.id)} className="flex items-center gap-2"><Heart className="size-4" filled={wish.includes(p.id)} />{t("wishlist")}</button>
          <button type="button" aria-pressed={compare.includes(p.slug)} onClick={() => toggleCompare(p.slug)} className="flex items-center gap-2"><Scale className="size-4" />{t("compare")}</button>
        </div>
      </>}
    </div>
  );
}
