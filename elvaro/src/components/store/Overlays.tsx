"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import Lenis from "lenis";
import { useStore } from "./StoreProvider";
import { cartStore, compareStore } from "./state";
import { Close, Search } from "./Icons";
import { Buy } from "./Buy";

function useModal(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key); document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, close]);
}
const Backdrop = ({ onClick }: { onClick: () => void }) => <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClick} className="absolute inset-0 bg-black/40" />;

function CartDrawer() {
  const { drawer, setDrawer, t, fmt } = useStore();
  const lines = cartStore.use();
  useModal(drawer, () => setDrawer(false));
  const update = (id: string, qty: number) => cartStore.set((l) => (qty < 1 ? l.filter((x) => x.variantId !== id) : l.map((x) => (x.variantId === id ? { ...x, qty: Math.min(qty, x.max, 20) } : x))));
  return (
    <AnimatePresence>
      {drawer && (
        <div className="fixed inset-0 z-[65]">
          <Backdrop onClick={() => setDrawer(false)} />
          <motion.aside role="dialog" aria-modal="true" aria-label={t("yourBag")} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} className="absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col bg-bg">
            <div className="flex items-center justify-between border-b border-line p-5"><h2 className="text-lg font-bold">{t("yourBag")} ({lines.reduce((n, l) => n + l.qty, 0)})</h2><button type="button" autoFocus onClick={() => setDrawer(false)} aria-label={t("close")}><Close /></button></div>
            <ul className="flex-1 overflow-auto px-5">
              <AnimatePresence initial={false}>
                {lines.map((l) => (
                  <motion.li key={l.variantId} layout initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} className="flex gap-4 border-b border-line py-4">
                    <Link href={`/product/${l.slug}`} onClick={() => setDrawer(false)} className="relative size-24 shrink-0 bg-surface">{l.image && <Image src={l.image} alt="" fill sizes="96px" className="object-contain p-2" />}</Link>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{l.name}</p><p className="text-xs text-muted">{l.color} · {l.size}</p><p className="mt-1 text-sm font-bold">{fmt(l.price * l.qty)}</p>
                      <div className="mt-2 flex items-center gap-3">
                        <Qty value={l.qty} max={l.max} onChange={(q) => update(l.variantId, q)} label={l.name} />
                        <button type="button" onClick={() => update(l.variantId, 0)} className="text-xs underline">{t("remove")}</button>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!lines.length && <li className="py-16 text-center text-muted">{t("emptyBag")}</li>}
            </ul>
            <div className="border-t border-line p-5">
              {lines.length ? <>
                <div className="mb-4 flex justify-between font-bold"><span>{t("subtotal")}</span><span>{fmt(lines.reduce((s, l) => s + l.price * l.qty, 0))}</span></div>
                <Link href="/checkout" onClick={() => setDrawer(false)} className="btn w-full">{t("checkout")}</Link>
                <Link href="/cart" onClick={() => setDrawer(false)} className="btn btn-outline mt-2 w-full">{t("viewBag")}</Link>
              </> : <Link href="/shop" onClick={() => setDrawer(false)} className="btn w-full">{t("continueShopping")}</Link>}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
export function Qty({ value, max, onChange, label }: { value: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="inline-flex items-center border border-line">
      <button type="button" className="size-8" onClick={() => onChange(value - 1)} aria-label={`Decrease quantity of ${label}`}>−</button>
      <span className="w-7 text-center text-xs font-bold" aria-live="polite">{value}</span>
      <button type="button" className="size-8 disabled:opacity-30" disabled={value >= Math.min(max, 20)} onClick={() => onChange(value + 1)} aria-label={`Increase quantity of ${label}`}>+</button>
    </span>
  );
}

type Hit = { slug: string; name: string; price: string; image: string; category: string };
function SearchOverlay() {
  const { search, setSearch, t } = useStore();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  useModal(search, () => setSearch(false));
  useEffect(() => {
    if (!search) return;
    const ctl = new AbortController();
    const id = setTimeout(() => { fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal }).then((r) => r.json()).then((d) => setHits(d.results)).catch(() => {}); }, 160);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [q, search]);
  return (
    <AnimatePresence>
      {search && (
        <div className="fixed inset-0 z-[65]">
          <Backdrop onClick={() => setSearch(false)} />
          <motion.div role="dialog" aria-modal="true" aria-label={t("search")} initial={{ y: "-100%" }} animate={{ y: 0 }} exit={{ y: "-100%" }} className="absolute inset-x-0 top-0 max-h-[90svh] overflow-auto bg-bg">
            <div className="wrap py-6">
              <form action="/search" onSubmit={() => setSearch(false)} className="flex items-center gap-3 border-b-2 border-ink pb-2">
                <Search /><input autoFocus name="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} aria-label={t("search")} className="min-w-0 flex-1 bg-transparent py-2 text-xl font-bold outline-none" />
                <button type="button" onClick={() => setSearch(false)} aria-label={t("close")}><Close /></button>
              </form>
              <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-6">
                {hits?.map((h) => (
                  <motion.li key={h.slug} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <Link href={`/product/${h.slug}`} onClick={() => setSearch(false)} className="fx block"><span className="relative block aspect-square bg-surface">{h.image && <Image src={h.image} alt="" fill sizes="180px" className="object-contain p-3" />}</span><span className="mt-2 block truncate text-xs font-semibold">{h.name}</span><span className="text-xs text-muted">{h.price}</span></Link>
                  </motion.li>
                ))}
              </ul>
              {hits && !hits.length && <p className="py-8 text-center text-muted">{t("noResults")}</p>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function QuickView() {
  const { quick: p, setQuick, t, pick } = useStore();
  useModal(!!p, () => setQuick(null));
  return (
    <AnimatePresence>
      {p && (
        <div className="fixed inset-0 z-[65] flex items-end justify-center md:items-center md:p-6">
          <Backdrop onClick={() => setQuick(null)} />
          <motion.div role="dialog" aria-modal="true" aria-label={p.name} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} className="relative grid max-h-[92svh] w-full max-w-3xl overflow-auto bg-bg md:grid-cols-2">
            <button type="button" autoFocus onClick={() => setQuick(null)} aria-label={t("close")} className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-bg"><Close /></button>
            <div className="relative aspect-square bg-surface md:aspect-auto">{p.images[0] && <Image src={p.images[0].url} alt={p.name} fill sizes="400px" className="object-contain p-8" />}</div>
            <div className="p-6">
              <p className="eyebrow">{p.categoryName}</p><h2 className="mt-1 pr-8 text-2xl">{pick(p.name, p.nameBn)}</h2><p className="mt-1 text-xs text-muted">{p.material}</p>
              <Buy product={p} />
              <Link href={`/product/${p.slug}`} onClick={() => setQuick(null)} className="link mt-4">{t("viewDetails")} <span>→</span></Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export type PopupData = { id: string; title: string; body: string; image: string; href: string; cta: string; delay_seconds: number; frequency_days: number };
function Popup({ popup }: { popup: PopupData }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const blocked = /^\/(checkout|cart|login|register|account|order)/.test(path);
  useEffect(() => {
    if (blocked) return;
    const key = `elvaro.popup.${popup.id}`;
    try { if (Date.now() - Number(localStorage.getItem(key) ?? 0) < popup.frequency_days * 864e5) return; } catch { return; }
    const id = setTimeout(() => { setOpen(true); try { localStorage.setItem(key, String(Date.now())); } catch {} }, popup.delay_seconds * 1000);
    return () => clearTimeout(id);
  }, [popup, blocked]);
  return (
    <AnimatePresence>
      {open && !blocked && (
        <motion.div role="dialog" aria-label={popup.title} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} className="fixed bottom-4 right-4 z-[60] w-[min(340px,calc(100vw-2rem))] border border-line bg-bg p-5 shadow-2xl">
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute right-3 top-3"><Close className="size-4" /></button>
          {popup.image && <span className="relative mb-3 block h-40"><Image src={popup.image} alt="" fill sizes="300px" className="object-contain" /></span>}
          <p className="pr-6 text-lg font-bold">{popup.title}</p><p className="mt-1 text-sm text-muted">{popup.body}</p>
          {popup.href && <Link href={popup.href} onClick={() => setOpen(false)} className="btn mt-4">{popup.cta || "Shop"}</Link>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CompareBar() {
  const { t } = useStore();
  const list = compareStore.use();
  const path = usePathname();
  if (!list.length || path === "/compare" || path === "/checkout") return null;
  return <div className="no-print fixed bottom-4 left-4 z-40 flex items-center gap-3 rounded-full bg-ink px-4 py-2 text-xs text-bg"><Link href="/compare" className="font-bold">{t("compare")} ({list.length})</Link><button type="button" onClick={() => compareStore.set([])} aria-label={t("remove")}><Close className="size-3.5" /></button></div>;
}

function SmoothScroll() {
  const { anim } = useStore();
  useEffect(() => {
    if (!anim.enabled || !anim.smoothScroll || window.matchMedia("(prefers-reduced-motion: reduce), (pointer: coarse)").matches) return;
    const lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: true, prevent: (n) => !!n.closest("[role=dialog]") });
    return () => lenis.destroy();
  }, [anim.enabled, anim.smoothScroll]);
  return null;
}

export function Overlays({ popup }: { popup: PopupData | null }) {
  return <><CartDrawer /><SearchOverlay /><QuickView />{popup && <Popup popup={popup} />}<CompareBar /><SmoothScroll /></>;
}
