"use client";
import Image from "next/image";
import Link from "next/link";
import { useStore } from "./StoreProvider";
import { Bag, Eye, Heart, Scale } from "./Icons";
import type { Product } from "@/lib/types";

export function ProductTile({ product: p, reveal = "hover" }: { product: Product; reveal?: "hover" | "always" }) {
  const { fmt, pick, t, settings, setQuick, wish, toggleWish, compare, toggleCompare } = useStore();
  const soldOut = p.variants.every((v) => v.stock < 1);
  const boxed = settings.theme.cardStyle === "boxed";
  const second = p.images[1];
  const caption = reveal === "hover"
    ? "opacity-100 md:translate-y-1 md:opacity-0 md:transition-all md:duration-200 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100"
    : "";
  return (
    <article className="group relative">
      <div className={`fx relative ${boxed ? "bg-surface" : ""}`} style={{ aspectRatio: settings.theme.imageRatio }}>
        <Link href={`/product/${p.slug}`} aria-label={p.name} className="absolute inset-0">
          {p.images[0] && <Image src={p.images[0].url} alt={p.images[0].alt || p.name} fill sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 230px" className={`p-3 ${second ? "group-hover:opacity-0" : ""} ${settings.theme.imageFit === "cover" ? "object-cover" : "object-contain"}`} />}
          {second && <Image src={second.url} alt="" fill sizes="230px" className="object-contain p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />}
          <span className="floor" />
        </Link>
        {(soldOut || p.finalPrice < p.price) && <span className="absolute left-1 top-1 text-[10px] font-bold uppercase tracking-widest text-accent">{soldOut ? t("soldOut") : `-${Math.round((1 - p.finalPrice / p.price) * 100)}%`}</span>}
        <div className="absolute right-0 top-0 flex flex-col gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <Act label={`${t("wishlist")}: ${p.name}`} on={wish.includes(p.id)} onClick={() => toggleWish(p.id)}><Heart className="size-4" filled={wish.includes(p.id)} /></Act>
          <Act label={`${t("quickView")}: ${p.name}`} onClick={() => setQuick(p)}><Eye className="size-4" /></Act>
          <span className="hidden md:block"><Act label={`${t("compare")}: ${p.name}`} on={compare.includes(p.slug)} onClick={() => toggleCompare(p.slug)}><Scale className="size-4" /></Act></span>
          {!soldOut && <Act label={`${t("addToBag")}: ${p.name}`} onClick={() => setQuick(p)}><Bag className="size-4" /></Act>}
        </div>
      </div>
      <div className="border-t border-line pt-3 text-center">
        <div className={caption}>
          <Link href={`/product/${p.slug}`} className="block truncate text-xs font-semibold">{pick(p.name, p.nameBn)}</Link>
          <p className="mt-0.5 text-xs text-muted">{fmt(p.finalPrice)} {p.finalPrice < p.price && <s className="ml-1">{fmt(p.price)}</s>}</p>
        </div>
      </div>
    </article>
  );
}
function Act({ children, label, onClick, on }: { children: React.ReactNode; label: string; onClick: () => void; on?: boolean }) {
  return <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} className={`grid size-9 place-items-center rounded-full transition-colors ${on ? "bg-ink text-bg" : "bg-bg/80 hover:bg-ink hover:text-bg"}`}>{children}</button>;
}
