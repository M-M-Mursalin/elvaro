import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { ShopView, type Filters } from "@/components/store/views/ShopView";

export const metadata: Metadata = { title: "Shop", description: "All pieces.", alternates: { canonical: "/shop" } };
export default async function Shop({ searchParams }: { searchParams: Promise<Filters> }) {
  const [c, q] = await Promise.all([getCatalog(), searchParams]);
  return <ShopView key={JSON.stringify(q)} title="Shop all." products={c.products} categories={c.categories} collections={c.collections} initial={q} />;
}
