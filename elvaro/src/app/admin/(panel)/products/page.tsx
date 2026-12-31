import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { Badge, Empty, Pager, Title } from "@/components/admin/ui";
import { money } from "@/lib/format";

export const metadata = { title: "Products" };
export default async function Products({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  await requireStaff("products");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()"\\*]/g, " ").trim().slice(0, 60);
  let query = (await userClient()).from("products").select("id, name, slug, sku, price, sale_price, status, featured, images, categories(name), product_variants(stock)", { count: "exact" }).order("created_at", { ascending: false }).order("name").range((page - 1) * 30, page * 30 - 1);
  if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,slug.ilike.%${q}%`);
  if (sp.status) query = query.eq("status", sp.status);
  const { data, count } = await query;
  return (
    <>
      <Title actions={<Link className="a-btn a-primary" href="/admin/products/new">Add product</Link>}>Products</Title>
      <div className="a-card overflow-x-auto">
        <form className="mb-3 flex flex-wrap gap-2"><input className="a-input !w-64" name="q" defaultValue={q} placeholder="Search name or SKU" aria-label="Search" />
          <select className="a-input !w-40" name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">All statuses</option><option>active</option><option>draft</option><option>archived</option></select><button className="a-btn">Filter</button></form>
        {!data?.length ? <Empty>No products match.</Empty> : <table className="a-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th /></tr></thead><tbody>
          {data.map((p) => (
            <tr key={p.id}>
              <td><span className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.images?.[0]?.url ?? "/icon.svg"} alt="" className="size-11 rounded bg-[#ede7dd] object-contain" />
                <span><Link href={`/admin/products/${p.id}`} className="font-semibold underline">{p.name}</Link><br /><span className="text-xs text-[var(--a-muted)]">{p.sku}{p.featured ? " · Featured" : ""}</span></span></span></td>
              <td>{(p.categories as unknown as { name: string } | null)?.name ?? "—"}</td>
              <td>{money(Number(p.sale_price ?? p.price))}{p.sale_price !== null && <s className="ml-1 text-xs text-[var(--a-muted)]">{money(Number(p.price))}</s>}</td>
              <td>{p.product_variants.reduce((n: number, v: { stock: number }) => n + v.stock, 0)}</td>
              <td><Badge v={p.status} /></td>
              <td className="text-right">{p.status === "active" && <a className="a-btn a-icon" href={`/product/${p.slug}`} target="_blank">View</a>}</td>
            </tr>
          ))}
        </tbody></table>}
        <Pager page={page} total={count ?? 0} per={30} base={{ ...(q && { q }), ...(sp.status && { status: sp.status }) }} />
      </div>
    </>
  );
}
