import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { ProductForm } from "@/components/admin/ProductForm";
import { Title } from "@/components/admin/ui";

export const metadata = { title: "Product" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("products");
  const { id } = await params;
  const db = await userClient();
  const isNew = id === "new";
  const [{ data: p }, { data: cats }, { data: cols }] = await Promise.all([
    isNew ? Promise.resolve({ data: null }) : db.from("products").select("*, product_variants(*), product_collections(collection_id)").eq("id", id).maybeSingle(),
    db.from("categories").select("id, name").order("sort"), db.from("collections").select("id, name").order("sort"),
  ]);
  if (!isNew && !p) notFound();
  const order = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return (
    <>
      <Title actions={<><Link className="a-btn" href="/admin/products">Back to products</Link>{p?.status === "active" && <a className="a-btn" href={`/product/${p.slug}`} target="_blank">View in store</a>}</>}>{p ? p.name : "New product"}</Title>
      <ProductForm key={p?.updated_at ?? "new"} id={p?.id ?? null} categories={cats ?? []} collections={cols ?? []} initial={{
        name: p?.name ?? "", name_bn: p?.name_bn ?? "", slug: p?.slug ?? "", description: p?.description ?? "", description_bn: p?.description_bn ?? "", material: p?.material ?? "",
        price: num(p?.price), sale_price: num(p?.sale_price), sku: p?.sku ?? "", category_id: p?.category_id ?? null, tags: p?.tags ?? [], images: p?.images ?? [],
        status: p?.status ?? "draft", featured: p?.featured ?? false, seo_title: p?.seo_title ?? "", seo_description: p?.seo_description ?? "",
        collections: p?.product_collections.map((c: { collection_id: string }) => c.collection_id) ?? [],
        variants: (p?.product_variants ?? []).sort((a: { size: string }, b: { size: string }) => order.indexOf(a.size) - order.indexOf(b.size))
          .map((v: Record<string, unknown>) => ({ id: v.id, size: v.size, color: v.color, color_hex: v.color_hex, sku: v.sku, stock: v.stock, low_stock: v.low_stock, price: num(v.price), active: v.active })),
      }} />
    </>
  );
}
