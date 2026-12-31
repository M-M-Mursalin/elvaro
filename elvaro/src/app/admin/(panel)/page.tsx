import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { stats } from "@/lib/admin/stats";
import { Bars, Series } from "@/components/admin/Charts";
import { Badge, Empty, Stat, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

export const metadata = { title: "Dashboard" };
export default async function Dashboard() {
  await requireStaff("dashboard");
  const db = await userClient();
  const [s, { data: recent }, { data: low }] = await Promise.all([
    stats(30),
    db.from("orders").select("id, number, name, total, status, payment_status, created_at").order("created_at", { ascending: false }).limit(8),
    db.from("product_variants").select("id, size, color, stock, low_stock, products!inner(name, status)").eq("products.status", "active").order("stock").limit(40),
  ]);
  const lowRows = (low ?? []).filter((v) => v.stock <= v.low_stock).slice(0, 8);
  return (
    <>
      <Title sub="Sales exclude cancelled and returned orders. Days follow Dhaka time.">Dashboard</Title>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total revenue" value={money(s.revenue)} note="Paid or delivered" />
        <Stat label="Sales today" value={money(s.sales_today)} />
        <Stat label="Sales this month" value={money(s.sales_month)} />
        <Stat label="Average order" value={money(s.average_order)} />
        <Stat label="Total orders" value={s.orders} href="/admin/orders" />
        <Stat label="Pending orders" value={s.pending} href="/admin/orders?status=pending" />
        <Stat label="Completed" value={s.completed} />
        <Stat label="Cancelled" value={s.cancelled} href="/admin/orders?status=cancelled" />
        <Stat label="Customers" value={s.customers} href="/admin/customers" />
        <Stat label="New customers" value={s.new_customers} note="Last 30 days" />
        <Stat label="Products" value={s.products} href="/admin/products" />
        <Stat label="Low-stock variants" value={s.low_stock} href="/admin/inventory?low=1" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Series data={s.series ?? []} metric="sales" label="Revenue, last 30 days" prefix="৳" />
        <Series data={s.series ?? []} metric="orders" label="Orders, last 30 days" />
        <Bars title="Orders by status" rows={Object.entries(s.by_status ?? {}).map(([name, value]) => ({ name, value }))} />
        <Bars title="Best-selling products" rows={(s.best_sellers ?? []).map((b) => ({ name: b.name, value: Number(b.qty), note: money(b.total) }))} />
        <section className="a-card overflow-x-auto">
          <h2 className="mb-2">Recent orders</h2>
          {!recent?.length ? <Empty>No orders yet.</Empty> : <table className="a-table"><tbody>{recent.map((o) => <tr key={o.id}><td><Link className="font-semibold underline" href={`/admin/orders/${o.id}`}>{o.number}</Link><br /><span className="text-xs text-[var(--a-muted)]">{dateTime(o.created_at)}</span></td><td>{o.name}</td><td><Badge v={o.status} /></td><td className="text-right tabular-nums">{money(o.total)}</td></tr>)}</tbody></table>}
        </section>
        <section className="a-card">
          <h2 className="mb-2">Low stock</h2>
          {!lowRows.length ? <Empty>Everything is stocked.</Empty> : <table className="a-table"><tbody>{lowRows.map((v) => <tr key={v.id}><td>{(v.products as unknown as { name: string }).name}</td><td>{v.size} / {v.color}</td><td className="text-right font-semibold">{v.stock}</td></tr>)}</tbody></table>}
        </section>
      </div>
    </>
  );
}
