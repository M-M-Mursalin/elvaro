"use client";
import Image from "next/image";
import Link from "next/link";
import { useStore } from "../StoreProvider";
import { ProductTile } from "../ProductTile";
import { compareStore } from "../state";
import type { Product } from "@/lib/types";

export function WishlistView({ products }: { products: Product[] }) {
  const { wish, t } = useStore();
  const list = products.filter((p) => wish.includes(p.id));
  return (
    <div className="wrap py-10">
      <h1 className="h2">{t("wishlist")}.</h1>
      <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">{list.map((p) => <ProductTile key={p.id} product={p} reveal="always" />)}</div>
      {!list.length && <div className="py-20 text-center"><p className="text-muted">Nothing saved yet.</p><Link href="/shop" className="btn mt-5">{t("continueShopping")}</Link></div>}
    </div>
  );
}

export function CompareView({ products }: { products: Product[] }) {
  const { t, fmt, setQuick } = useStore();
  const slugs = compareStore.use();
  const list = slugs.map((s) => products.find((p) => p.slug === s)).filter((p): p is Product => !!p);
  const rows: [string, (p: Product) => string][] = [
    ["Price", (p) => fmt(p.finalPrice)], ["Category", (p) => p.categoryName], ["Material", (p) => p.material],
    [t("color"), (p) => [...new Set(p.variants.map((v) => v.color))].join(", ")],
    [t("size"), (p) => [...new Set(p.variants.filter((v) => v.stock > 0).map((v) => v.size))].join(", ") || t("soldOut")],
  ];
  return (
    <div className="wrap py-10">
      <h1 className="h2">{t("compare")}.</h1>
      {list.length ? (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[560px] table-fixed text-sm">
            <thead><tr><th className="w-28" />{list.map((p) => <th key={p.id} className="px-3 pb-3 text-left align-bottom"><span className="relative block aspect-square bg-surface">{p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="240px" className="object-contain p-4" />}</span><Link href={`/product/${p.slug}`} className="mt-2 block font-bold">{p.name}</Link><button type="button" className="text-xs font-normal underline" onClick={() => compareStore.set((l) => l.filter((x) => x !== p.slug))}>{t("remove")}</button></th>)}</tr></thead>
            <tbody>
              {rows.map(([label, f]) => <tr key={label} className="border-t border-line"><th scope="row" className="eyebrow py-3 text-left">{label}</th>{list.map((p) => <td key={p.id} className="px-3 py-3 align-top">{f(p)}</td>)}</tr>)}
              <tr className="border-t border-line"><th />{list.map((p) => <td key={p.id} className="px-3 py-4"><button type="button" className="btn w-full" onClick={() => setQuick(p)}>{t("addToBag")}</button></td>)}</tr>
            </tbody>
          </table>
        </div>
      ) : <div className="py-20 text-center"><p className="text-muted">Choose up to four pieces to compare.</p><Link href="/shop" className="btn mt-5">{t("continueShopping")}</Link></div>}
    </div>
  );
}
