"use client";
import { useActionState, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "../StoreProvider";
import { Buy } from "../Buy";
import { ProductTile } from "../ProductTile";
import { recentStore } from "../state";
import { addReview, type State } from "@/app/actions/account";
import { date } from "@/lib/format";
import type { Product } from "@/lib/types";

export type Review = { id: string; author: string; rating: number; body: string; created_at: string };

export function ProductView({ product: p, all, reviews }: { product: Product; all: Product[]; reviews: Review[] }) {
  const { t, pick, signedIn, settings } = useStore();
  const [image, setImage] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [state, action, busy] = useActionState<State, FormData>(addReview, {});
  const recentSlugs = recentStore.use();
  useEffect(() => { recentStore.set((l) => [p.slug, ...l.filter((s) => s !== p.slug)].slice(0, 9)); }, [p.slug]);

  const related = all.filter((x) => x.id !== p.id).map((x) => ({ x, score: (x.category === p.category ? 2 : 0) + x.collections.filter((c) => p.collections.includes(c)).length }))
    .sort((a, b) => b.score - a.score).slice(0, 4).map((r) => r.x);
  const recent = recentSlugs.filter((s) => s !== p.slug).map((s) => all.find((x) => x.slug === s)).filter((x): x is Product => !!x).slice(0, 4);
  const img = p.images[image] ?? p.images[0];
  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  return (
    <div className="wrap py-6 md:py-10">
      <nav aria-label="Breadcrumb" className="eyebrow mb-5"><Link href="/shop">Shop</Link> / <Link href={`/category/${p.category}`}>{p.categoryName}</Link> / {p.name}</nav>
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr] md:gap-14">
        <div className="flex flex-col-reverse gap-3 lg:flex-row">
          {p.images.length > 1 && <div className="no-scrollbar flex gap-2 overflow-x-auto lg:flex-col">{p.images.map((i, n) => <button key={n} type="button" onClick={() => setImage(n)} aria-label={`Image ${n + 1}`} aria-pressed={n === image} className={`relative size-20 shrink-0 bg-surface ${n === image ? "outline outline-1 outline-ink" : ""}`}><Image src={i.url} alt="" fill sizes="80px" className="object-contain p-1" /></button>)}</div>}
          <div className="relative aspect-[9/10] flex-1 overflow-hidden bg-surface/70 md:cursor-zoom-in"
            onPointerMove={(e) => { if (e.pointerType !== "mouse") return; const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}
            onPointerLeave={() => setZoom(null)}>
            <AnimatePresence initial={false}>
              {img && <motion.div key={img.url} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="absolute inset-0">
                <Image src={img.url} alt={img.alt || p.name} fill priority sizes="(max-width: 768px) 92vw, 720px" className="object-contain p-8 transition-transform duration-200" style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
              </motion.div>}
            </AnimatePresence>
          </div>
        </div>
        <div className="md:sticky md:top-[calc(var(--header)+1rem)] md:self-start">
          <p className="eyebrow">{p.categoryName}</p>
          <h1 className="h2 mt-2">{pick(p.name, p.nameBn)}</h1>
          <p className="mt-2 text-sm text-muted">{p.material}</p>
          {reviews.length > 0 && <a href="#reviews" className="mt-2 inline-block text-xs font-semibold">★ {average.toFixed(1)} ({reviews.length})</a>}
          <Buy product={p} full />
          <p className="mt-7 whitespace-pre-line leading-7">{pick(p.description, p.descriptionBn)}</p>
          <details className="mt-6 border-t border-line py-4"><summary className="text-sm font-bold">{t("sizeGuide")}</summary><p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted">{settings.store.sizeGuide}</p></details>
          <details className="border-y border-line py-4"><summary className="text-sm font-bold">{t("delivery")} &amp; returns</summary><p className="mt-3 text-sm leading-6 text-muted">Delivery across Bangladesh. Returns within {settings.store.returnDays} days. <Link href="/shipping-policy" className="underline">Shipping</Link> · <Link href="/returns-policy" className="underline">Returns</Link></p></details>
          <p className="mt-4 text-xs text-muted">SKU {p.sku}</p>
        </div>
      </div>

      <section id="reviews" className="mt-20 scroll-mt-32">
        <h2 className="h2">{t("reviews")}.</h2>
        <div className="mt-6 grid gap-10 md:grid-cols-2">
          <ul>{reviews.map((r) => <li key={r.id} className="border-b border-line py-4"><p className="text-sm font-bold">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span> {r.author}</p><p className="mt-1 text-sm leading-6">{r.body}</p><p className="mt-1 text-xs text-muted">{date(r.created_at)}</p></li>)}{!reviews.length && <li className="text-muted">No reviews yet.</li>}</ul>
          {signedIn ? (
            <form action={action} className="space-y-3">
              <input type="hidden" name="product_id" value={p.id} />
              <label className="block"><span className="label">Rating</span><select name="rating" className="field" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></label>
              <label className="block"><span className="label">Your review</span><textarea name="body" required rows={4} maxLength={2000} className="field" /></label>
              <button className="btn" disabled={busy}>Submit review</button>
              <p role="status" className="text-xs">{state.message}</p>
            </form>
          ) : <p className="text-sm"><Link href={`/login?next=/product/${p.slug}`} className="underline">{t("signIn")}</Link> to write a review.</p>}
        </div>
      </section>

      {[[t("related"), related], [t("recent"), recent]].map(([title, list]) => (list as Product[]).length > 0 && (
        <section key={title as string} className="mt-20">
          <h2 className="h2">{title as string}.</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">{(list as Product[]).map((x) => <ProductTile key={x.id} product={x} reveal="always" />)}</div>
        </section>
      ))}
    </div>
  );
}
