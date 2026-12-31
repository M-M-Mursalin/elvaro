import type { Product } from "./types";

export function search(products: Product[], q: string) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products
    .map((p) => {
      const name = `${p.name} ${p.nameBn}`.toLowerCase();
      const all = `${name} ${p.categoryName} ${p.tags.join(" ")} ${p.material} ${p.sku} ${p.variants.map((v) => v.color).join(" ")}`.toLowerCase();
      return { p, score: words.every((w) => all.includes(w)) ? words.filter((w) => name.includes(w)).length + 1 : 0 };
    })
    .filter((x) => x.score).sort((a, b) => b.score - a.score).map((x) => x.p);
}
