import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Notice, StockForm } from "../c/parts";

export default async function Inventory({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const [{ data }, { data: log }] = await Promise.all([
    db.from("product_variants").select("id,sku,product_id,products(name),inventory(*)").order("sku").limit(1000),
    db.from("stock_movements").select("*,product_variants(sku)").order("id", { ascending: false }).limit(20),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Inventory</h1>
      <Notice {...await searchParams} />
      {data?.map((v: any) => (
        <div key={v.id} className="rounded-lg bg-white p-3">
          <Link href={`/admin/c/products/${v.product_id}`} className="underline">{v.products.name} · {v.sku}</Link>
          <StockForm variant={v.id} stock={[v.inventory].flat()[0]} back="/admin/inventory" />
        </div>
      ))}
      <h2 className="font-semibold">Recent changes</h2>
      <ul className="text-sm">{log?.map((m: any) => (
        <li key={m.id}>{new Date(m.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })} · {m.product_variants?.sku} · {m.delta > 0 ? "+" : ""}{m.delta} · {m.reason}</li>
      ))}</ul>
    </div>
  );
}
