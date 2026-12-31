import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { ShopView, type Filters } from "@/components/store/views/ShopView";

export const metadata: Metadata = { title: "Search", robots: { index: false } };
export default async function Search({ searchParams }: { searchParams: Promise<Filters> }) {
  const [c, q] = await Promise.all([getCatalog(), searchParams]);
  return (
    <>
      <form action="/search" className="wrap pt-8"><input name="q" defaultValue={q.q ?? ""} placeholder="Search" aria-label="Search" className="field max-w-md" /></form>
      <ShopView key={JSON.stringify(q)} title={q.q ? `“${String(q.q).slice(0, 60)}”` : "Search."} products={c.products} categories={c.categories} collections={c.collections} initial={q} />
    </>
  );
}
