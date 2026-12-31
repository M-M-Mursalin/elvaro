"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion";
import { EASINGS, seconds, useStore } from "../StoreProvider";
import type { Product, Props } from "@/lib/types";

/* Rail slots, measured from the reference (1440x900 frame). k = item index - active index.
   x, y = centre as % of the stage; w = width as % of the active item; o = opacity. */
type Slot = { x: number; y: number; w: number; o: number };
const DESKTOP: [number, Slot][] = [
  [-3, { x: -14, y: 84, w: 0.5, o: 0 }], [-2, { x: 1.5, y: 79, w: 0.56, o: 0.6 }], [-1, { x: 36, y: 77, w: 0.57, o: 1 }],
  [0, { x: 52, y: 52, w: 1, o: 1 }],
  [1, { x: 66, y: 32, w: 0.56, o: 0.92 }], [2, { x: 78.5, y: 21, w: 0.44, o: 0.85 }], [3, { x: 88, y: 12.5, w: 0.27, o: 0.6 }], [4, { x: 95, y: 9, w: 0.26, o: 0.5 }], [5, { x: 108, y: 4, w: 0.2, o: 0 }],
];
const MOBILE: [number, Slot][] = [
  [-3, { x: -40, y: 80, w: 0.4, o: 0 }], [-2, { x: -18, y: 74, w: 0.45, o: 0 }], [-1, { x: 6, y: 68, w: 0.48, o: 0.75 }],
  [0, { x: 50, y: 57, w: 1, o: 1 }],
  [1, { x: 94, y: 44, w: 0.48, o: 0.75 }], [2, { x: 118, y: 38, w: 0.4, o: 0 }], [3, { x: 130, y: 32, w: 0.3, o: 0 }], [4, { x: 140, y: 28, w: 0.3, o: 0 }], [5, { x: 150, y: 24, w: 0.2, o: 0 }],
];
function at(table: [number, Slot][], k: number): Slot {
  if (k <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [b, sb] = table[i];
    if (k <= b) {
      const [a, sa] = table[i - 1]; const t = (k - a) / (b - a);
      const mix = (u: number, v: number) => u + (v - u) * t;
      return { x: mix(sa.x, sb.x), y: mix(sa.y, sb.y), w: mix(sa.w, sb.w), o: mix(sa.o, sb.o) };
    }
  }
  return table[table.length - 1][1];
}

function RailItem({ product, index, pos, mobile, size, onPick, active }: { product: Product; index: number; pos: MotionValue<number>; mobile: boolean; size: number; onPick: () => void; active: boolean }) {
  const table = mobile ? MOBILE : DESKTOP;
  const left = useTransform(pos, (p) => `${at(table, index - p).x}%`);
  const top = useTransform(pos, (p) => `${at(table, index - p).y}%`);
  const scale = useTransform(pos, (p) => at(table, index - p).w);
  const opacity = useTransform(pos, (p) => at(table, index - p).o);
  const zIndex = useTransform(pos, (p) => Math.round(20 - Math.abs(index - p)));
  return (
    <motion.div className="absolute" style={{ left, top, opacity, zIndex, width: 0, height: 0 }}>
      <motion.button type="button" tabIndex={active ? -1 : 0} onClick={onPick} aria-label={active ? product.name : `Show ${product.name}`}
        className="relative block" style={{ scale, width: size, height: size * 1.11, x: -size / 2, y: -size * 0.555 }}>
        {product.images[0] && <Image src={product.images[0].url} alt={product.images[0].alt || product.name} fill sizes="(max-width: 640px) 70vw, 340px" priority={Math.abs(index - 3) < 3} draggable={false} className="floaty select-none object-contain" />}
        <span className="floor" />
      </motion.button>
    </motion.div>
  );
}

export function HeroDrop({ props, products }: { props: Props; products: Product[] }) {
  const { t, fmt, anim, add, pick, settings } = useStore();
  const items = (props.products as string[] ?? []).map((s) => products.find((p) => p.slug === s)).filter(Boolean) as Product[];
  const n = items.length;
  const start = Math.min(Math.max(Number(props.start) || 0, 0), Math.max(n - 1, 0));
  const pos = useMotionValue(start);
  const [index, setIndex] = useState(start);
  const [size, setSize] = useState("");
  const [box, setBox] = useState({ w: 1440, h: 900 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; per: number; moved: boolean } | null>(null);
  const wheel = useRef(0);

  useEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  useMotionValueEvent(pos, "change", (v) => { const i = Math.min(Math.max(Math.round(v), 0), n - 1); if (i !== index) { setIndex(i); setSize(""); } });

  const go = (i: number) => animate(pos, Math.min(Math.max(i, 0), n - 1), { duration: seconds(anim), ease: EASINGS[anim.easing] ?? EASINGS.smooth });
  useEffect(() => {
    if (!anim.enabled || !anim.heroAutoplaySeconds || n < 2) return;
    const id = setInterval(() => { if (!drag.current) go((Math.round(pos.get()) + 1) % n); }, anim.heroAutoplaySeconds * 1000);
    return () => clearInterval(id);
  });

  if (!n) return null;
  const mobile = box.w < 768;
  const itemSize = mobile ? Math.min(box.w * 0.66, box.h * 0.36) : Math.min(box.w * (box.w < 1100 ? 0.3 : 0.225), box.h * 0.4);
  const p = items[index] ?? items[0];
  const sizes = [...new Set(p.variants.map((v) => v.size))];
  const chosen = p.variants.find((v) => v.size === size);
  const two = (i: number) => String(i + 1).padStart(2, "0");

  const down = (e: React.PointerEvent, per: number) => { drag.current = { x: e.clientX, from: pos.get(), per, moved: false }; pos.stop(); };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6 && !d.moved) { d.moved = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    if (d.moved) pos.set(Math.min(Math.max(d.from + dx / d.per, -0.25), n - 0.75));
  };
  const up = () => {
    const d = drag.current; drag.current = null; if (!d?.moved) return;
    const delta = pos.get() - d.from;
    go(Math.abs(delta) > 0.12 ? Math.round(d.from + Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta)))) : Math.round(d.from));
  };

  return (
    <div ref={stage} className="relative h-[calc(100svh-var(--header))] min-h-[560px] max-h-[1000px] touch-pan-y select-none overflow-hidden outline-none"
      tabIndex={0} aria-roledescription="carousel" aria-label="Featured pieces"
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(index + 1); if (e.key === "ArrowLeft") go(index - 1); }}
      onWheel={(e) => { if (Math.abs(e.deltaX) < Math.abs(e.deltaY) || Date.now() - wheel.current < 500 || Math.abs(e.deltaX) < 20) return; wheel.current = Date.now(); go(index + Math.sign(e.deltaX)); }}
      onPointerDown={(e) => down(e, -(mobile ? box.w * 0.6 : box.w * 0.22))} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {items.map((item, i) => <RailItem key={item.id} product={item} index={i} pos={pos} mobile={mobile} size={itemSize} active={i === index} onPick={() => { if (!drag.current?.moved) go(i); }} />)}

      <div className="pointer-events-none absolute left-[var(--gutter)] top-4 z-30 md:top-[7%]" aria-live="polite">
        <p className="eyebrow mb-4">{two(index)} / {two(n - 1)}</p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={p.id} initial="hide" animate="show" exit="out" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
            <h1 className="hero-title max-w-[9ch]">
              {pick(p.name, p.nameBn).split(" ").map((word, i) => (
                <span key={i} className="block overflow-hidden pb-[0.04em]">
                  <motion.span className="block" variants={{ hide: { y: "105%" }, show: { y: 0 }, out: { y: "-105%" } }} transition={{ duration: seconds(anim, anim.duration * 0.5) }}>{word}</motion.span>
                </span>
              ))}
            </h1>
            <motion.div variants={{ hide: { opacity: 0 }, show: { opacity: 1 }, out: { opacity: 0 } }} transition={{ duration: seconds(anim, 180) }}>
              <p className="mt-4 text-xs text-muted">{p.material}</p>
              <p className="mt-4 text-lg font-bold">{fmt(p.finalPrice)} {p.finalPrice < p.price && <s className="ml-2 text-sm font-medium text-muted">{fmt(p.price)}</s>}</p>
              <Link href={`/product/${p.slug}`} onPointerDown={(e) => e.stopPropagation()} className="link pointer-events-auto mt-3">{pick(props.detailsLabel || t("viewDetails"), props.detailsLabel_bn)} <span>→</span></Link>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="absolute bottom-[140px] left-1/2 z-30 w-[min(330px,72vw)] -translate-x-1/2 md:bottom-[5%]">
        <div role="slider" tabIndex={0} aria-label={props.dragLabel || "Drag the drop"} aria-valuemin={1} aria-valuemax={n} aria-valuenow={index + 1}
          className="relative h-8 cursor-grab touch-none rounded-full bg-ink/[0.05] active:cursor-grabbing"
          onPointerDown={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); const per = r.width / Math.max(n - 1, 1); pos.set((e.clientX - r.left) / per); drag.current = { x: e.clientX, from: pos.get(), per, moved: true }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { e.stopPropagation(); move(e); }} onPointerUp={(e) => { e.stopPropagation(); drag.current = null; go(Math.round(pos.get())); }}>
          <Knob pos={pos} n={n} />
        </div>
        <div className="mt-2 flex justify-between text-[10px] uppercase tracking-[0.16em] text-muted"><span>01</span><span>{props.dragLabel}</span><span>{two(n - 1)}</span></div>
      </div>

      {props.showSizes !== false && (
        <div className="absolute inset-x-[var(--gutter)] bottom-4 z-30 md:inset-x-auto md:bottom-[9%] md:right-[var(--gutter)] md:w-[212px]" onPointerDown={(e) => e.stopPropagation()}>
          <div className="mb-2 flex justify-between text-[10px] uppercase tracking-[0.16em] text-muted">
            <span>{t("size")}</span>
            <details className="relative"><summary className="list-none underline">{t("sizeGuide")}</summary>
              <div className="absolute bottom-6 right-0 w-64 whitespace-pre-line border border-line bg-bg p-4 text-[11px] normal-case leading-5 tracking-normal text-ink shadow-xl">{settings.store.sizeGuide}</div></details>
          </div>
          <div className="grid grid-cols-6 gap-px border-y border-line md:grid-cols-3">
            {sizes.map((s) => {
              const v = p.variants.find((x) => x.size === s)!;
              return <button key={s} type="button" disabled={v.stock < 1} aria-pressed={size === s} onClick={() => setSize(s)}
                className={`h-10 text-xs font-semibold transition-colors disabled:line-through disabled:opacity-30 ${size === s ? "bg-ink text-bg" : "hover:bg-surface"} ${sizes.length === 1 ? "col-span-6 md:col-span-3" : ""}`}>{s}</button>;
            })}
          </div>
          <button type="button" disabled={!chosen} onClick={() => chosen && add(p, chosen)} className={`btn mt-2 w-full ${chosen ? "" : "invisible"}`}>{chosen ? `${t("addToBag")} — ${fmt(chosen.price)}` : t("selectSize")}</button>
        </div>
      )}
    </div>
  );
}

function Knob({ pos, n }: { pos: MotionValue<number>; n: number }) {
  const left = useTransform(pos, (p) => `${(Math.min(Math.max(p, 0), n - 1) / Math.max(n - 1, 1)) * 100}%`);
  return <motion.span style={{ left }} className="absolute top-1/2 -ml-1 -mt-1 size-2 rounded-full bg-ink" />;
}
