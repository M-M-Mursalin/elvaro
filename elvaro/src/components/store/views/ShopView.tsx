"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ProductTile } from "../ProductTile";
import { useStore } from "../StoreProvider";
import { Filter } from "../Icons";
import { search } from "@/lib/search";
import type { Category, Collection, Product } from "@/lib/types";

export type Filters = { category?: string; collection?: string; size?: string; color?: string; min?: string; max?: string; stock?: string; sale?: string; sort?: string; q?: string };
const PER = 24;

export function ShopView({ title, intro, products, categories, collections, initial, locked = [] }: { title: string; intro?: string; products: Product[]; categories: Category[]; collections: Collection[]; initial: Filters; locked?: string[] }) {
  const { t } = useStore();
  const path = usePathname();
  const [f, setF] = useState<Filters>(initial);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(PER);
  const set = (patch: Filters) => {
    const next = { ...f, ...patch };
    setF(next); setShown(PER);
    const q = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !locked.includes(k)) as [string, string][]).toString();
    window.history.replaceState(null, "", q ? `${path}?${q}` : path);
  };
  const sizes = [...new Set(products.flatMap((p) => p.variants.map((v) => v.size)))];
  const colors = [...new Map(products.flatMap((p) => p.variants.map((v) => [v.color, v.hex] as const)))];

  let list = search(products, f.q ?? "").filter((p) => {
    const vs = p.variants.filter((v) => (!f.size || v.size === f.size) && (!f.color || v.color === f.color) && (!f.stock || v.stock > 0));
    return vs.length > 0 && (!f.category || p.category === f.category) && (!f.collection || p.collections.includes(f.collection))
      && (!f.min || p.finalPrice >= Number(f.min)) && (!f.max || p.finalPrice <= Number(f.max)) && (!f.sale || p.finalPrice < p.price);
  });
  const sorts: Record<string, (a: Product, b: Product) => number> = {
    new: (a, b) => b.createdAt.localeCompare(a.createdAt), "price-asc": (a, b) => a.finalPrice - b.finalPrice,
    "price-desc": (a, b) => b.finalPrice - a.finalPrice, popular: (a, b) => b.sold - a.sold, name: (a, b) => a.name.localeCompare(b.name),
  };
  if (f.sort && sorts[f.sort]) list = [...list].sort(sorts[f.sort]);
  const active = (Object.keys(f) as (keyof Filters)[]).filter((k) => f[k] && k !== "sort" && !locked.includes(k)).length;

  return (
    <div className="wrap py-8 md:py-12">
      <h1 className="h2">{title}</h1>
      {intro && <p className="mt-3 max-w-lg text-sm text-muted">{intro}</p>}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center gap-2 text-xs font-bold"><Filter className="size-4" />{t("filters")}{active ? ` (${active})` : ""}</button>
        <span className="text-xs text-muted" aria-live="polite">{list.length} {t("pieces")}</span>
        <label className="flex items-center gap-2 text-xs font-bold">{t("sort")}
          <select className="border border-line bg-transparent px-2 py-1.5" value={f.sort ?? ""} onChange={(e) => set({ sort: e.target.value })}>
            <option value="">Featured</option><option value="new">Newest</option><option value="popular">Best selling</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name</option>
          </select></label>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid grid-cols-2 gap-4 border-b border-line py-5 md:grid-cols-4 lg:grid-cols-6">
              {!locked.includes("category") && <Select label="Category" value={f.category} onChange={(x) => set({ category: x })} options={categories.map((c) => [c.slug, c.name])} />}
              {!locked.includes("collection") && <Select label="Collection" value={f.collection} onChange={(x) => set({ collection: x })} options={collections.map((c) => [c.slug, c.name])} />}
              <Select label={t("size")} value={f.size} onChange={(x) => set({ size: x })} options={sizes.map((s) => [s, s])} />
              <Select label={t("color")} value={f.color} onChange={(x) => set({ color: x })} options={colors.map(([c]) => [c, c])} />
              <label><span className="label">Min price</span><input className="field" type="number" min={0} value={f.min ?? ""} onChange={(e) => set({ min: e.target.value })} /></label>
              <label><span className="label">Max price</span><input className="field" type="number" min={0} value={f.max ?? ""} onChange={(e) => set({ max: e.target.value })} /></label>
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={!!f.stock} onChange={(e) => set({ stock: e.target.checked ? "1" : "" })} />{t("inStock")}</label>
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={!!f.sale} onChange={(e) => set({ sale: e.target.checked ? "1" : "" })} />On sale</label>
              <button type="button" className="link justify-self-start" onClick={() => { const keep = Object.fromEntries(locked.map((k) => [k, f[k as keyof Filters]])); setF(keep); window.history.replaceState(null, "", path); }}>Clear all</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
        {list.slice(0, shown).map((p) => <motion.div key={p.id} layout="position" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}><ProductTile product={p} reveal="always" /></motion.div>)}
      </div>
      {!list.length && <p className="py-20 text-center text-muted">{t("noResults")}</p>}
      {shown < list.length && <div className="mt-10 text-center"><button type="button" className="btn btn-outline" onClick={() => setShown(shown + PER)}>Load more</button></div>}
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value?: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <label><span className="label">{label}</span><select className="field" value={value ?? ""} onChange={(e) => onChange(e.target.value)}><option value="">All</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}
