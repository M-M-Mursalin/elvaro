import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { Badge, Empty, Pager, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

export const metadata = { title: "Orders" };
type SP = { q?: string; status?: string; payment?: string; method?: string; from?: string; to?: string; page?: string };
export default async function Orders({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("orders");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()"\\*]/g, " ").trim().slice(0, 60);
  let query = (await userClient()).from("orders").select("id, number, name, phone, district, total, status, payment_method, payment_status, created_at", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * 30, page * 30 - 1);
  if (q) query = query.or(`number.ilike.%${q}%,name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.payment) query = query.eq("payment_status", sp.payment);
  if (sp.method) query = query.eq("payment_method", sp.method);
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (sp.from && date.test(sp.from)) query = query.gte("created_at", `${sp.from}T00:00:00+06:00`);
  if (sp.to && date.test(sp.to)) query = query.lte("created_at", `${sp.to}T23:59:59+06:00`);
  const { data, count, error } = await query;
  const select = (name: keyof SP, label: string, values: string[]) => <select className="a-input !w-36 capitalize" name={name} defaultValue={sp[name] ?? ""} aria-label={label}><option value="">{label}</option>{values.map((v) => <option key={v} value={v}>{v.replace("_", " ")}</option>)}</select>;
  const base = Object.fromEntries(Object.entries(sp).filter(([k, v]) => k !== "page" && v)) as Record<string, string>;
  return (
    <>
      <Title actions={<a download className="a-btn" href="/api/admin/export?type=orders">CSV</a>}>Orders</Title>
      <div className="a-card overflow-x-auto">
        <form className="mb-3 flex flex-wrap gap-2">
          <input className="a-input !w-56" name="q" defaultValue={q} placeholder="Number, name, mobile, email" aria-label="Search" />
          {select("status", "Any status", ["pending", "confirmed", "processing", "shipped", "delivered", "completed", "cancelled", "returned"])}
          {select("payment", "Any payment", ["unpaid", "pending", "paid", "failed", "refunded", "partially_refunded"])}
          {select("method", "Any method", ["cod", "bkash", "nagad", "sslcommerz"])}
          <input type="date" className="a-input !w-36" name="from" defaultValue={sp.from} aria-label="From" /><input type="date" className="a-input !w-36" name="to" defaultValue={sp.to} aria-label="To" />
          <button className="a-btn">Filter</button><Link className="a-btn" href="/admin/orders">Clear</Link>
        </form>
        {error ? <p className="a-danger">{error.message}</p> : !data?.length ? <Empty>No orders match.</Empty> : <table className="a-table"><thead><tr><th>Order</th><th>Customer</th><th>District</th><th>Status</th><th>Payment</th><th className="text-right">Total</th></tr></thead><tbody>
          {data.map((o) => <tr key={o.id}><td><Link className="font-semibold underline" href={`/admin/orders/${o.id}`}>{o.number}</Link><br /><span className="text-xs text-[var(--a-muted)]">{dateTime(o.created_at)}</span></td><td>{o.name}<br /><span className="text-xs text-[var(--a-muted)]">{o.phone}</span></td><td>{o.district}</td><td><Badge v={o.status} /></td><td><span className="uppercase">{o.payment_method}</span> <Badge v={o.payment_status} /></td><td className="text-right tabular-nums">{money(o.total)}</td></tr>)}
        </tbody></table>}
        <Pager page={page} total={count ?? 0} per={30} base={base} />
      </div>
    </>
  );
}
