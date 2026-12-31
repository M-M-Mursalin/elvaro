import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { StockAdjust } from "@/components/admin/Controls";
import { Empty, Pager, Title } from "@/components/admin/ui";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Inventory" };
export default async function Inventory({ searchParams }: { searchParams: Promise<{ q?: string; low?: string; page?: string }> }) {
  await requireStaff("products");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()"\\*]/g, " ").trim().slice(0, 60).toLowerCase();
  const db = await userClient();
  const [{ data }, { data: moves }] = await Promise.all([
    db.from("product_variants").select("id, sku, size, color, stock, low_stock, product_id, products(name)").order("sku").limit(5000),
    db.from("inventory_movements").select("id, delta, reason, created_at, product_variants(sku)").order("created_at", { ascending: false }).limit(15),
  ]);
  const rows = (data ?? []).map((v) => ({ ...v, name: (v.products as unknown as { name: string })?.name ?? "" }))
    .filter((v) => (!sp.low || v.stock <= v.low_stock) && (!q || `${v.name} ${v.sku}`.toLowerCase().includes(q)));
  return (
    <>
      <Title actions={<><Link className={`a-btn ${sp.low ? "a-primary" : ""}`} href={sp.low ? "?" : "?low=1"}>Low stock only</Link><a download className="a-btn" href="/api/admin/export?type=inventory">CSV</a></>}>Inventory</Title>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="a-card overflow-x-auto">
          <form className="mb-3 flex max-w-sm gap-2"><input className="a-input" name="q" defaultValue={q} placeholder="Product or SKU" aria-label="Search" />{sp.low && <input type="hidden" name="low" value="1" />}<button className="a-btn">Search</button></form>
          {!rows.length ? <Empty>No variants match.</Empty> : <table className="a-table"><thead><tr><th>Product</th><th>Variant</th><th>SKU</th><th>Stock</th><th>Adjust</th></tr></thead><tbody>
            {rows.slice((page - 1) * 40, page * 40).map((v) => <tr key={v.id}><td><Link className="underline" href={`/admin/products/${v.product_id}`}>{v.name}</Link></td><td>{v.size} / {v.color}</td><td className="text-xs">{v.sku}</td><td className={`font-semibold ${v.stock <= v.low_stock ? "a-danger" : ""}`}>{v.stock}</td><td><StockAdjust id={v.id} /></td></tr>)}
          </tbody></table>}
          <Pager page={page} total={rows.length} per={40} base={{ ...(q && { q }), ...(sp.low && { low: "1" }) }} />
        </div>
        <section className="a-card h-fit"><h2 className="mb-2">Recent movements</h2>{!moves?.length ? <Empty>None yet.</Empty> : moves.map((m) => <p key={m.id} className="border-b border-[var(--a-line)] py-2 text-[13px]"><strong>{m.delta > 0 ? "+" : ""}{m.delta}</strong> {(m.product_variants as unknown as { sku: string })?.sku}<br /><span className="text-xs text-[var(--a-muted)]">{m.reason} · {dateTime(m.created_at)}</span></p>)}</section>
      </div>
    </>
  );
}
