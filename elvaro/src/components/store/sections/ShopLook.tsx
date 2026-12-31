"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { seconds, useStore } from "../StoreProvider";
import { Arrow, Back, Close, Pause, Play, Plus } from "../Icons";
import type { Look, Product, Props } from "@/lib/types";

/* Offsets from the focused model, in % of the stage width (measured from the reference). */
const DESK: Record<number, number> = { [-2]: -32, [-1]: -16, 0: 0, 1: 20, 2: 33.5 };
const PHONE: Record<number, number> = { [-2]: -86, [-1]: -43, 0: 0, 1: 43, 2: 86 };

export function ShopLook({ props, looks, products }: { props: Props; looks: Look[]; products: Product[] }) {
  const { t, fmt, anim, add, pick, toast, setQuick } = useStore();
  const n = looks.length;
  const [active, setActive] = useState(Math.min(Number(props.start) || 0, Math.max(n - 1, 0)));
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [phone, setPhone] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const [width, setWidth] = useState(1100);
  const [height, setHeight] = useState(560);
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = rail.current; if (!el) return;
    const ro = new ResizeObserver(() => { setWidth(el.clientWidth); setHeight(el.clientHeight); });
    ro.observe(el); return () => ro.disconnect();
  }, [n]);
  const inView = useInView(ref, { amount: 0.45 });
  const running = anim.enabled && anim.lookAutoplaySeconds > 0 && !paused && !hover && !open && !full && inView && n > 1;

  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const f = () => setPhone(m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f);
  }, []);
  const go = (i: number) => { setActive(((i % n) + n) % n); setOpen(null); };

  if (!n) return null;
  const look = looks[active];
  const pieces = look.hotspots.map((h) => ({ ...h, p: products.find((p) => p.slug === h.product) })).filter((h): h is typeof h & { p: Product } => !!h.p);
  const total = pieces.reduce((s, h) => s + h.p.finalPrice, 0);
  const offset = (i: number) => { let k = (i - active + n) % n; if (k > n / 2) k -= n; return k; };

  return (
    <div id="lookbook" ref={ref} className="wrap scroll-mt-[var(--header)]">
      <div className="grid gap-x-8 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_350px]">
        <div className="min-w-0">
          <p className="eyebrow mb-3 !text-accent">{pick(props.eyebrow, props.eyebrow_bn)}</p>
          <h2 className="h2">{pick(props.heading, props.heading_bn)}</h2>
          <p className="mt-3 text-xs leading-6 text-muted">{pick(props.body, props.body_bn)}</p>

          <div ref={rail} style={{ "--look-w": `${((height - 16) * 760) / 1800}px` } as React.CSSProperties} className="relative mt-2 h-[clamp(420px,calc(100svh-var(--header)-270px),600px)] touch-pan-y overflow-hidden"
            onMouseEnter={() => setHover(true)} onMouseLeave={() => { setHover(false); setOpen(null); }}
            onPointerDown={(e) => { swipe.current = e.clientX; }}
            onPointerUp={(e) => { const dx = e.clientX - (swipe.current ?? e.clientX); swipe.current = null; if (Math.abs(dx) > 50) go(active - Math.sign(dx)); }}>
            {looks.map((l, i) => {
              const k = offset(i); const on = k === 0; const x = (phone ? PHONE : DESK)[Math.max(-2, Math.min(2, k))];
              return (
                <motion.div key={l.id} className="absolute bottom-2 top-2" style={{ left: phone ? "50%" : "46%", aspectRatio: "760 / 1800", marginLeft: "calc(var(--look-w) / -2)", zIndex: on ? 10 : 5 - Math.abs(k) }}
                  initial={false} animate={{ opacity: Math.abs(k) > 2 ? 0 : on ? 1 : 0.34, filter: on ? "blur(0px)" : "blur(6px)", x: (x * width) / 100 }}
                  transition={{ duration: seconds(anim, anim.duration * 1.35), delay: seconds(anim, 160) }}>
                  <Image src={l.image} alt={on ? `${l.name} look` : ""} fill sizes="(max-width: 768px) 60vw, 320px" draggable={false} className="select-none object-contain" />
                  <span className="floor !bottom-0" />
                  {!on && <button type="button" onClick={() => go(i)} aria-label={`Show look ${i + 1}: ${l.name}`} className="absolute inset-0" />}
                  <AnimatePresence>
                    {on && pieces.map((h, j) => {
                      const shown = open === h.id || hot === h.id;
                      return (
                        <motion.div key={h.id} className="absolute" style={{ left: `${h.x}%`, top: `${h.y}%`, zIndex: shown ? 30 : 20 }}
                          initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0 }} transition={{ delay: seconds(anim, 500 + j * 110), duration: seconds(anim, 260) }}>
                          <button type="button" aria-label={`${h.p.name}, ${fmt(h.p.finalPrice)}`} aria-expanded={open === h.id}
                            onClick={(e) => { e.stopPropagation(); setOpen(open === h.id ? null : h.id); }} onMouseEnter={() => setHot(h.id)} onMouseLeave={() => setHot(null)}
                            onFocus={() => setHot(h.id)} onBlur={() => setHot(null)}
                            className={`absolute -left-4 -top-4 grid size-8 place-items-center rounded-full ${anim.hotspotPulse ? "pulse" : ""}`}>
                            <span className="grid size-6 place-items-center rounded-full bg-white text-ink shadow-md"><Plus className={`size-3.5 transition-transform ${open === h.id ? "rotate-45" : ""}`} /></span>
                          </button>
                          <AnimatePresence>
                            {shown && open !== h.id && (
                              <motion.span initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute left-4 top-[-9px] flex items-center whitespace-nowrap">
                                <span className="h-px w-10 bg-ink/50" /><span className="bg-bg/90 px-2 py-0.5 text-[11px] font-semibold">{h.p.name}</span>
                              </motion.span>
                            )}
                            {open === h.id && (
                              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onPointerDown={(e) => e.stopPropagation()}
                                className="absolute left-1/2 top-6 w-52 -translate-x-1/2 border border-line bg-bg p-3 text-left shadow-xl">
                                <button type="button" aria-label={t("close")} onClick={() => setOpen(null)} className="absolute right-2 top-2"><Close className="size-3.5" /></button>
                                <p className="pr-5 text-xs font-bold">{pick(h.p.name, h.p.nameBn)}</p>
                                <p className="mt-1 text-xs text-muted">{fmt(h.p.finalPrice)}</p>
                                <div className="mt-3 flex gap-2">
                                  <button type="button" onClick={() => { setOpen(null); setQuick(h.p); }} className="btn !min-h-8 !px-3 !text-[11px]">{t("quickView")}</button>
                                  <Link href={`/product/${h.p.slug}`} className="link !text-[11px]">{t("viewDetails")}</Link>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center gap-3 md:gap-6">
            <button type="button" onClick={() => go(active - 1)} aria-label="Previous look" className="grid size-10 place-items-center"><Back /></button>
            <div className="flex min-w-0 flex-1 gap-2 md:gap-6">
              {looks.map((l, i) => (
                <button key={l.id} type="button" onClick={() => go(i)} aria-current={i === active} className="relative flex-1 pt-3 text-left text-[10px] uppercase tracking-[0.16em] md:flex-none md:aria-[current=true]:w-36 md:w-10">
                  <span className="absolute inset-x-0 top-0 h-px bg-line" />
                  {i === active && <span key={`${active}-${running}`} className="absolute left-0 top-0 h-0.5 bg-accent" style={running ? { animation: `lookbar ${anim.lookAutoplaySeconds}s linear forwards` } : { width: "100%" }} onAnimationEnd={() => go(active + 1)} />}
                  <span className={i === active ? "font-bold" : "text-muted"}>{String(i + 1).padStart(2, "0")}<span className="hidden md:inline">{i === active ? ` ${l.name}` : ""}</span></span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play looks" : "Pause looks"} className="grid size-10 place-items-center">{paused ? <Play className="size-4" /> : <Pause className="size-4" />}</button>
            <button type="button" onClick={() => go(active + 1)} aria-label="Next look" className="grid size-10 place-items-center"><Arrow /></button>
          </div>
        </div>

        <aside className="mt-10 flex flex-col lg:mt-0">
          <div className="mb-4 flex items-baseline justify-between"><h3 className="text-base font-bold">{t("inThisLook")}</h3><span className="eyebrow">{pieces.length} {t("pieces")}</span></div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.ul key={look.id} initial="hide" animate="show" exit="hide" variants={{ show: { transition: { staggerChildren: seconds(anim, 70) } }, hide: { transition: { staggerChildren: seconds(anim, 50) } } }}>
              {pieces.map((h) => (
                <motion.li key={h.id} variants={{ hide: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }} transition={{ duration: seconds(anim, 160) }} onMouseEnter={() => setHot(h.id)} onMouseLeave={() => setHot(null)}
                  className={`flex items-center gap-4 border-b border-line py-3 transition-colors ${hot === h.id ? "bg-surface/60" : ""}`}>
                  <Link href={`/product/${h.p.slug}`} className="relative size-[84px] shrink-0 bg-surface">{h.p.images[0] && <Image src={h.p.images[0].url} alt="" fill sizes="84px" className="object-contain p-1.5" />}</Link>
                  <Link href={`/product/${h.p.slug}`} className="min-w-0 flex-1">
                    <span className="eyebrow block !text-[9px]">{h.p.categoryName}</span>
                    <span className="block truncate text-sm font-semibold">{pick(h.p.name, h.p.nameBn)}</span>
                    <span className="text-xs text-muted">{fmt(h.p.finalPrice)}</span>
                  </Link>
                  <button type="button" onClick={() => setQuick(h.p)} aria-label={`${t("quickView")} ${h.p.name}`} className="grid size-10 place-items-center"><Plus className="size-4" /></button>
                </motion.li>
              ))}
            </motion.ul>
          </AnimatePresence>
          <div className="mt-auto pt-8">
            <p className="text-sm font-bold">{t("completeLook")}</p>
            <p className="mb-3 text-xs text-muted">{t("total")}: {fmt(total)}</p>
            <button type="button" onClick={() => setFull(true)} className="btn btn-accent w-full justify-between">{t("addLook")} <Arrow className="size-4" /></button>
          </div>
        </aside>
      </div>
      <AnimatePresence>{full && <LookSizes pieces={pieces.map((h) => h.p)} onClose={() => setFull(false)} onAdd={(list) => { list.forEach(({ p, v }) => add(p, v, 1, false)); setFull(false); toast("Look added to your bag"); }} />}</AnimatePresence>
      <style>{`@keyframes lookbar { from { width: 0 } to { width: 100% } }`}</style>
    </div>
  );
}

/** Sizes must be chosen per piece before a full look goes in the bag. */
function LookSizes({ pieces, onClose, onAdd }: { pieces: Product[]; onClose: () => void; onAdd: (l: { p: Product; v: Product["variants"][number] }[]) => void }) {
  const { t, fmt } = useStore();
  const [pick, setPick] = useState<Record<string, string>>(() => Object.fromEntries(pieces.filter((p) => p.variants.length === 1).map((p) => [p.id, p.variants[0].id])));
  const chosen = pieces.map((p) => ({ p, v: p.variants.find((v) => v.id === pick[p.id] && v.stock > 0)! }));
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] grid place-items-end bg-black/40 md:place-items-center" onClick={onClose}>
      <motion.div role="dialog" aria-modal="true" aria-label={t("addLook")} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()} className="max-h-[85svh] w-full overflow-auto bg-bg p-6 md:w-[460px]">
        <div className="mb-4 flex justify-between"><h3 className="text-lg font-bold">{t("selectSize")}</h3><button type="button" onClick={onClose} aria-label={t("close")}><Close /></button></div>
        {pieces.map((p) => (
          <label key={p.id} className="flex items-center gap-4 border-b border-line py-3">
            <span className="relative size-14 shrink-0 bg-surface">{p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="56px" className="object-contain p-1" />}</span>
            <span className="flex-1 text-sm font-semibold">{p.name}<span className="block text-xs font-normal text-muted">{fmt(p.finalPrice)}</span></span>
            <select className="field !w-28" value={pick[p.id] ?? ""} onChange={(e) => setPick({ ...pick, [p.id]: e.target.value })} aria-label={`${t("size")} ${p.name}`}>
              <option value="">{t("size")}</option>
              {p.variants.map((v) => <option key={v.id} value={v.id} disabled={v.stock < 1}>{v.size}{v.stock < 1 ? ` — ${t("soldOut")}` : ""}</option>)}
            </select>
          </label>
        ))}
        <button type="button" className="btn btn-accent mt-5 w-full" disabled={chosen.some((c) => !c.v)} onClick={() => onAdd(chosen)}>{t("addToBag")}</button>
      </motion.div>
    </motion.div>
  );
}
