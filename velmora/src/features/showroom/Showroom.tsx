"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { addToCart } from "./cart";
import CartView from "@/features/shop/CartView";
import { anim, baysOf, buildStops, entryEnvironment, fileUrl, itemsOf, tr } from "./model";

const Scene = dynamic(() => import("./Scene"), { ssr: false });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Showroom({ doc, lang, prices, preview }: { doc: any; lang: "en" | "bn"; prices: any[]; preview?: boolean }) {
  const env = entryEnvironment(doc);
  const t = (k: string) => doc.ui?.[lang]?.[k] ?? k;
  const stops = useMemo(() => buildStops(doc, env), [doc, env]);
  const outfits = useMemo(() => {
    const cols = doc.outfitCollections.filter((c: any) => c.environment_id === env.id).sort((a: any, b: any) => a.sort_order - b.sort_order);
    return cols.flatMap((c: any) => doc.outfits.filter((o: any) => o.collection_id === c.id).sort((a: any, b: any) => a.sort_order - b.sort_order));
  }, [doc, env]);

  const [mode, setMode] = useState<"check" | "3d" | "simple">("check");
  const [index, setIndex] = useState(0);
  const shown = useRef(0); shown.current = index; // the selected view, readable inside the running tour
  const [sel, setSel] = useState<{ product: string; placement?: string } | null>(null);
  const [turns, setTurns] = useState(0);
  const [fitting, setFitting] = useState<number | null>(null);
  const [curtain, setCurtain] = useState<{ closed: boolean; ms: number }>({ closed: false, ms: 0 });
  const [intro, setIntro] = useState(true);
  const [veil, setVeil] = useState(() => !!anim(doc, "intro_unzip", 1800).ms); // hides controls through jacket and camera glide
  const [skipped, setSkipped] = useState(false);
  const skip = () => { setSkipped(true); setIntro(false); setVeil(false); };
  const [touring, setTouring] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [count, setCount] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const run = useRef(0);
  // the tour advances when a view has been drawn, not when a timer says it should have been
  const drawn = useRef("");
  const waiting = useRef<{ id: string; done: () => void } | null>(null);
  const onArrive = (id: string) => { drawn.current = id; if (waiting.current?.id === id) { waiting.current.done(); waiting.current = null; } };
  const arrival = (id: string) => new Promise<void>((done) => { if (drawn.current === id) done(); else waiting.current = { id, done }; });
  const release = () => { waiting.current?.done(); waiting.current = null; };

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(calm);
    const gl = document.createElement("canvas").getContext("webgl2");
    const weak = ((navigator as any).deviceMemory ?? 8) <= 2;
    setMode(!gl || weak || new URLSearchParams(location.search).has("simple") ? "simple" : "3d");
    if (calm || !anim(doc, "intro_unzip", 1800).ms) { setIntro(false); setVeil(false); }
  }, [doc]);
  const unzip = anim(doc, "intro_unzip", 1800);
  const introParams = doc.animations?.intro_unzip?.params ?? {};

  // never let a slow device sit behind the jacket
  useEffect(() => { if (mode === "3d" && veil) { const id = setTimeout(skip, unzip.delay + unzip.ms + 7000); return () => clearTimeout(id); }
    if (mode === "simple") setVeil(false); }, [mode, veil, unzip.delay, unzip.ms]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Close the curtain, change what is behind it, hold, open. */
  async function curtainTo(change: () => void, outfitMs?: number | null) {
    const c = anim(doc, "curtain_close", 500), h = anim(doc, "curtain_hold", 400), o = anim(doc, "curtain_open", 600);
    const k = reduced ? 0 : outfitMs ? outfitMs / (c.ms + h.ms + o.ms || 1) : 1;
    setCurtain({ closed: true, ms: c.ms * k }); await wait(c.ms * k);
    change(); await wait(h.ms * k);
    setCurtain({ closed: false, ms: o.ms * k }); await wait(o.ms * k);
  }
  const stopTour = () => { run.current++; release(); setTouring(false); };
  const go = (i: number) => { setIndex((i + stops.length) % stops.length); setSel(null); };
  const showOutfit = (i: number) => curtainTo(() => { setFitting(i); setSel(null); }, outfits[i]?.curtain_duration_ms);

  async function tour() {
    if (touring) return stopTour();
    const me = ++run.current; setTouring(true); setSel(null); setFitting(null);
    const custom = doc.tourSteps.filter((s: any) => s.environment_id === env.id);
    const steps: any[] = custom.length ? custom : [
      ...stops.map((s) => ({ action: "move", camera_stop_id: s.id, hold_ms: 900 })),
      ...outfits.map((o: any) => ({ action: "curtain", outfit_id: o.id, hold_ms: 1600 })),
    ];
    for (const s of steps) {
      if (run.current !== me) return;
      if (s.action === "curtain") {
        const i = outfits.findIndex((o: any) => o.id === s.outfit_id);
        if (i >= 0) await showOutfit(i);
      } else {
        const stopId = s.camera_stop_id ?? stops.find((x) => itemsOf(doc, x.bayId ?? "").some((p: any) => p.placement.id === s.placement_id))?.id;
        const i = stops.findIndex((x) => x.id === stopId || (x.bayId && baysOf(doc, env).find((b) => b.id === x.bayId)?.camera_stop_id === stopId));
        setFitting(null);
        if (i >= 0) {
          if (shown.current !== i) { drawn.current = ""; setIndex(i); } // a new move: wait for it to be drawn
          await arrival(stops[i].id);
          if (run.current !== me) return;
        }
        if (s.action === "spin") { const pl = doc.placements.find((p: any) => p.id === s.placement_id); if (pl) { setSel({ product: pl.product_id, placement: pl.id }); setTurns((n) => n + 2); } }
      }
      await wait(s.hold_ms);
    }
    if (run.current === me) setTouring(false);
  }

  const stop = stops[Math.min(index, stops.length - 1)];
  const here = stop.bayId ? itemsOf(doc, stop.bayId) : [];
  const outfit = fitting === null ? null : outfits[fitting];
  const pieces = outfit ? doc.outfitProducts.filter((p: any) => p.outfit_id === outfit.id)
    .map((p: any) => doc.products.find((x: any) => x.id === p.product_id)).filter(Boolean) : [];
  const product = sel ? doc.products.find((p: any) => p.id === sel.product) : null;
  const choose = (p: string, placement?: string) => { stopTour(); setSel({ product: p, placement }); setTurns(0); };

  if (mode === "check") return <div className="sr-root grid place-items-center" data-veil={veil || undefined}>{t("showroom.loading")}</div>;
  return (
    <section className="sr-root" aria-label="VELMORA showroom" data-mode={mode} data-veil={veil || undefined} data-stop={stop.name} style={{ ["--curtain" as any]: env.curtain_color, ["--wood" as any]: env.wood_color }}>
      {mode === "3d" ? (
        <>
          <Scene doc={doc} env={env} stop={stop} sel={sel?.placement} turns={turns} spinMs={anim(doc, "product_spin", 1000).ms} instant={reduced}
            onTouch={stopTour} loading={t("showroom.loading")} intro={intro ? { ms: unzip.ms, delay: unzip.delay, color: introParams.color || "#0f5138", dolly: Number(introParams.dolly ?? 2.5) } : null} onIntroDone={() => setIntro(false)} skipped={skipped} onSettled={() => setVeil(false)} paused={fitting !== null} onArrive={onArrive}
            onSelect={(bay, placement) => { const i = stops.findIndex((s) => s.bayId === bay); if (i >= 0) setIndex(i);
              const pl = doc.placements.find((p: any) => p.id === placement); choose(pl.product_id, placement); }} />
        </>
      ) : (
        <div className="absolute inset-0 overflow-y-auto p-4 pb-24">
          {baysOf(doc, env).filter((b) => itemsOf(doc, b.id).length).map((b) => (
            <div key={b.id}><h2 className="my-2 font-semibold">{b.name}</h2>
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">{itemsOf(doc, b.id).map(({ product: p, placement }: any) => (
                <li key={placement.id}><button className="sr-card" onClick={() => choose(p.id)}>
                  <img src={fileUrl(doc, p.front_media_id)!} alt="" loading="lazy" className="aspect-[4/5] w-full object-contain" />{tr(p, "name", lang)}</button></li>
              ))}</ul>
            </div>
          ))}
        </div>
      )}

      {outfit && (
        <div className="sr-fitting">
          <ul className="sr-grid">{outfits.map((o: any, i: number) => (
            <li key={o.id}><button aria-label={tr(o, "name", lang)} aria-pressed={i === fitting} onClick={() => { stopTour(); showOutfit(i); }}>
              <img src={fileUrl(doc, o.model_media_id)!} alt="" loading="lazy" /></button></li>
          ))}</ul>
          <img className="sr-model" src={fileUrl(doc, outfit.model_media_id)!} alt={tr(outfit, "name", lang)} />
          <div className="sr-info">
            <h2 className="text-2xl font-semibold">{tr(outfit, "name", lang)}</h2>
            <p className="text-sm">{tr(outfit, "description", lang)}</p>
            <ul>{pieces.map((p: any) => <li key={p.id}><button className="sr-link" onClick={() => choose(p.id)}>{tr(p, "name", lang)}</button></li>)}</ul>
            {outfit.button_url && <a className="sr-btn" href={outfit.button_url}>{tr(outfit, "button_label", lang)}</a>}
          </div>
        </div>
      )}

      {product && <Panel key={product.id} doc={doc} lang={lang} product={product} prices={prices} preview={preview} t={t}
        onClose={() => setSel(null)} onRotate={sel?.placement && mode === "3d" ? () => setTurns((n) => n + 1) : undefined} onCount={(n) => { setCount(n); setSel(null); setDrawer(true); }}
        onSpin={() => setTurns((n) => n + 2)} />}

      {drawer && !product && (
        <aside className="sr-panel" role="dialog" aria-label={t("cart.title")}>
          <button className="float-right !bg-transparent !px-2 !text-stone-900" aria-label="Close" onClick={() => setDrawer(false)}>✕</button>
          <h2 className="text-xl font-semibold">{t("cart.title")}</h2>
          <CartView lang={lang} onCount={setCount} />
        </aside>
      )}

      <div className="sr-hud">
        {!outfit && mode === "3d" && here.length > 0 && !product && (
          <div className="flex flex-wrap justify-center gap-2">{here.map(({ product: p, placement }: any) => (
            <button key={placement.id} className="sr-chip" onClick={() => choose(p.id, placement.id)}>{tr(p, "name", lang)}</button>))}</div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {!outfit && mode === "3d" && <>
            <button className="sr-chip" data-act="prev" onClick={() => { stopTour(); go(index - 1); }}>← {t("showroom.prev")}</button>
            <button className="sr-chip" data-act="next" onClick={() => { stopTour(); go(index + 1); }}>{t("showroom.next")} →</button>
            <button className="sr-chip" data-act="tour" onClick={tour}>{touring ? t("showroom.stop") : t("showroom.tour")}</button></>}
          {outfits.length > 0 && <button className="sr-chip" data-act="fitting"
            onClick={() => { stopTour(); if (outfit) curtainTo(() => { setFitting(null); setSel(null); }); else showOutfit(0); }}>
            {outfit ? t("showroom.back") : t("showroom.fitting")}</button>}
          <button className="sr-chip" data-act="mode" onClick={() => { stopTour(); setMode(mode === "3d" ? "simple" : "3d"); }}>
            {mode === "3d" ? t("showroom.simple") : t("showroom.3d")}</button>
          <button className="sr-chip" data-act="cart" onClick={() => { setSel(null); setDrawer(true); }}>{t("cart.title")}{count > 0 ? `: ${count}` : ""}</button>
        </div>
        {preview && <code className="sr-badge">stop: {stop.name} · camera {stop.pos.map((n) => n.toFixed(1)).join(", ")} → {stop.target.map((n) => n.toFixed(1)).join(", ")}</code>}
      </div>

      <div className={`sr-curtain ${curtain.closed ? "closed" : ""}`} style={{ ["--ms" as any]: `${curtain.ms}ms` }} aria-hidden>
        {Array.from({ length: 18 }, (_, i) => {
          const left = i < 9, n = left ? i : 17 - i; // pleats gather towards their own side
          return <i key={i} style={{ ["--x" as any]: `${i * 5.5}%`, ["--out" as any]: left ? `${-6 + n * 0.55}%` : `${101 - n * 0.55}%`, ["--d" as any]: (8 - n) / 8 }} />;
        })}
      </div>
      {veil && mode === "3d" && <button className="sr-intro" onClick={skip}>{t("showroom.skip")} →</button>}
    </section>
  );
}

function Panel({ doc, lang, product, prices, preview, t, onClose, onRotate, onSpin, onCount }: {
  doc: any; lang: "en" | "bn"; product: any; prices: any[]; preview?: boolean; t: (k: string) => string;
  onClose: () => void; onRotate?: () => void; onSpin?: () => void; onCount: (n: number) => void }) {
  const variants = prices.filter((v) => v.productId === product.id && v.options);
  const types = [...new Set(variants.flatMap((v) => v.options.map((o: any) => o.type)))] as string[];
  const first = variants.find((v) => v.available) ?? variants[0];
  const [pick, setPick] = useState<Record<string, string>>(() => Object.fromEntries((first?.options ?? []).map((o: any) => [o.type, o.valueId])));
  const [back, setBack] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const variant = variants.find((v) => v.options.every((o: any) => pick[o.type] === o.valueId));
  const color = doc.productColorMedia.find((c: any) => c.product_id === product.id && Object.values(pick).includes(c.option_value_id));
  const front = color?.front_media_id ?? product.front_media_id;
  const rear = color ? color.back_media_id : product.back_media_id;
  const gallery = doc.productMedia.filter((m: any) => m.product_id === product.id);
  const [extra, setExtra] = useState<string | null>(null);
  const money = (n: number) => `৳${(n / 100).toLocaleString(lang === "bn" ? "bn-BD" : "en-BD")}`;
  return (
    <aside className="sr-panel" role="dialog" aria-label={tr(product, "name", lang)}>
      <button className="float-right !bg-transparent !px-2 !text-stone-900" aria-label="Close" onClick={onClose}>✕</button>
      <h2 className="text-xl font-semibold">{tr(product, "name", lang)}</h2>
      <div className="sr-photo" data-side={back ? "back" : "front"}>
        <div>
          <img src={fileUrl(doc, extra ?? front)!} alt={tr(product, "name", lang)} />
          {rear && !extra && <img src={fileUrl(doc, rear)!} alt="" />}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {(rear || onRotate) && <button className="sr-chip" data-act="rotate" onClick={() => { setExtra(null); setBack(!back); onRotate?.(); }}>{t("product.rotate")}</button>}
        {onRotate && <button className="sr-chip" data-act="spin" onClick={() => onSpin?.()}>360°</button>}
        {gallery.map((g: any) => <button key={g.id} className="!bg-transparent !p-0" onClick={() => setExtra(g.media_id)}>
          <img src={fileUrl(doc, g.media_id)!} alt="" className="h-10 w-10 object-cover" /></button>)}
      </div>
      {variant && <p className="text-lg font-semibold" data-price>{money(variant.price)} {variant.compareAt && <s className="text-sm opacity-60">{money(variant.compareAt)}</s>}</p>}
      {types.map((type) => {
        const values = [...new Map(variants.flatMap((v) => v.options.filter((o: any) => o.type === type)).map((o: any) => [o.valueId, o])).values()] as any[];
        const typeRow = doc.optionTypes.find((x: any) => x.name === type);
        return (
          <fieldset key={type} className="flex flex-wrap items-center gap-2"><legend className="text-sm">{tr(typeRow, "name", lang) || type}</legend>
            {values.map((o) => (
              <button key={o.valueId} className="sr-option" aria-pressed={pick[type] === o.valueId} onClick={() => { setPick({ ...pick, [type]: o.valueId }); setMessage(""); }}>
                {o.swatch && <i style={{ background: o.swatch }} />}{tr(doc.optionValues.find((v: any) => v.id === o.valueId), "label", lang) || o.label}
              </button>
            ))}
          </fieldset>
        );
      })}
      <p className="text-sm whitespace-pre-line">{tr(product, "description", lang)}</p>
      <button className="sr-btn w-full" data-act="add" disabled={preview || busy || !variant?.available}
        onClick={async () => { setBusy(true); const r = await addToCart(variant.variantId, lang); setBusy(false);
          if ("count" in r) { onCount(r.count); setMessage(t("cart.added")); } else setMessage(t("cart.failed")); }}>
        {!variants.length ? t("product.sold_out") : !variant ? t("product.choose") : variant.available ? t("cart.add") : t("product.sold_out")}
      </button>
      <p role="status" className="text-sm">{message}</p>
    </aside>
  );
}
