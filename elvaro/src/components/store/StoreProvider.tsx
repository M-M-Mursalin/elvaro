"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { translator, type Key, type Locale } from "@/lib/i18n";
import { money } from "@/lib/format";
import type { Animation, Product, Settings, Variant } from "@/lib/types";
import { cartStore, compareStore, wishStore } from "./state";
import { syncWishlist, toggleWishlist } from "@/app/actions/account";

type Ctx = {
  settings: Settings; locale: Locale; t: (k: Key, v?: Record<string, string | number>) => string; fmt: (n: number) => string;
  anim: Animation; signedIn: boolean;
  drawer: boolean; setDrawer: (v: boolean) => void; search: boolean; setSearch: (v: boolean) => void;
  quick: Product | null; setQuick: (p: Product | null) => void;
  add: (p: Product, v: Variant, qty?: number, open?: boolean) => void;
  wish: string[]; toggleWish: (id: string) => void; compare: string[]; toggleCompare: (slug: string) => void;
  toast: (msg: string) => void; pick: (en: string, bn?: string) => string;
};
const C = createContext<Ctx | null>(null);
export const useStore = () => { const c = useContext(C); if (!c) throw new Error("StoreProvider missing"); return c; };

export const EASINGS: Record<string, [number, number, number, number]> = { smooth: [0.22, 0.8, 0.24, 1], snappy: [0.3, 0.9, 0.2, 1], gentle: [0.4, 0, 0.2, 1], linear: [0, 0, 1, 1] };
export const seconds = (a: Animation, ms = a.duration) => (a.enabled ? ms / 1000 / (a.speed || 1) : 0);

export function StoreProvider({ settings, locale, signedIn, children }: { settings: Settings; locale: Locale; signedIn: boolean; children: React.ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [quick, setQuick] = useState<Product | null>(null);
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wish = wishStore.use();
  const compare = compareStore.use();
  const anim = settings.animation;
  const t = useMemo(() => translator(locale, settings.i18n.overrides), [locale, settings.i18n.overrides]);

  const toast = useCallback((m: string) => { setMessage(m); clearTimeout(timer.current); timer.current = setTimeout(() => setMessage(""), 2600); }, []);

  useEffect(() => {
    if (!signedIn) return;
    syncWishlist(wishStore.get()).then((ids) => { if (ids) wishStore.set(ids); });
  }, [signedIn]);

  const value: Ctx = {
    settings, locale, t, anim, signedIn, drawer, setDrawer, search, setSearch, quick, setQuick, wish, compare, toast,
    fmt: (n) => money(n, settings.store.currency),
    pick: (en, bn) => (locale === "bn" && bn ? bn : en),
    add: (p, v, qty = 1, open = true) => {
      if (v.stock < 1) return toast(t("soldOut"));
      cartStore.set((lines) => {
        const found = lines.find((l) => l.variantId === v.id);
        if (found) return lines.map((l) => (l === found ? { ...l, qty: Math.min(l.qty + qty, v.stock, 20), max: v.stock, price: v.price } : l));
        return [...lines, { variantId: v.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? "", size: v.size, color: v.color, price: v.price, qty: Math.min(qty, v.stock, 20), max: v.stock }];
      });
      if (open) { setQuick(null); setDrawer(true); }
    },
    toggleWish: (id) => {
      const on = !wishStore.get().includes(id);
      wishStore.set((w) => (on ? [...w, id] : w.filter((x) => x !== id)));
      if (signedIn) toggleWishlist(id, on);
      toast(on ? "Saved to wishlist" : "Removed from wishlist");
    },
    toggleCompare: (slug) => {
      const list = compareStore.get();
      if (list.includes(slug)) compareStore.set(list.filter((x) => x !== slug));
      else if (list.length >= 4) toast("You can compare up to 4 pieces");
      else { compareStore.set([...list, slug]); toast("Added to compare"); }
    },
  };

  return (
    <C.Provider value={value}>
      <MotionConfig reducedMotion={anim.enabled ? "user" : "always"} transition={{ duration: seconds(anim), ease: EASINGS[anim.easing] ?? EASINGS.smooth }}>
        {children}
        <AnimatePresence>
          {message && (
            <motion.div role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              className="fixed bottom-5 left-1/2 z-[80] -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-5 py-3 text-xs font-semibold text-bg">{message}</motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    </C.Provider>
  );
}
