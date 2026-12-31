import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { segment, SEGMENTS } from "@/lib/admin/segments";
import { Badge, Empty, Pager, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

export const metadata = { title: "Customers" };
export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string; segment?: string; page?: string }> }) {
  const s = await requireStaff("customers");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 60);
  const db = await userClient();
  const [{ data: people }, { data: orders }] = await Promise.all([
    db.from("profiles").select("id, full_name, email, phone, status, created_at").is("role_id", null).order("created_at", { ascending: false }).limit(5000),
    db.from("orders").select("user_id, total, status, created_at").limit(10000),
  ]);
  const rows = (people ?? []).map((p) => ({ ...p, ...segment(p.created_at, (orders ?? []).filter((o) => o.user_id === p.id)) }))
    .filter((p) => (!sp.segment || p.segment === sp.segment) && (!q || `${p.full_name} ${p.email} ${p.phone}`.toLowerCase().includes(q)));
  return (
    <>
      <Title sub="Registered accounts. Guest orders appear under Orders." actions={<a download className="a-btn" href="/api/admin/export?type=customers">CSV</a>}>Customers</Title>
      {!s.permissions.includes("orders") && <p className="mb-3 text-[var(--a-muted)]">Order totals need the Orders permission.</p>}
      <div className="a-card overflow-x-auto">
        <form className="mb-3 flex flex-wrap gap-2"><input className="a-input !w-64" name="q" defaultValue={q} placeholder="Name, email or mobile" aria-label="Search" /><select className="a-input !w-40" name="segment" defaultValue={sp.segment ?? ""} aria-label="Segment"><option value="">All segments</option>{SEGMENTS.map((x) => <option key={x}>{x}</option>)}</select><button className="a-btn">Filter</button></form>
        {!rows.length ? <Empty>No customers match.</Empty> : <table className="a-table"><thead><tr><th>Customer</th><th>Segment</th><th>Orders</th><th>Spent</th><th>Joined</th><th>Status</th></tr></thead><tbody>
          {rows.slice((page - 1) * 30, page * 30).map((p) => <tr key={p.id}><td><Link className="font-semibold underline" href={`/admin/customers/${p.id}`}>{p.full_name || p.email}</Link><br /><span className="text-xs text-[var(--a-muted)]">{p.email} {p.phone}</span></td><td>{p.segment}</td><td>{p.count}</td><td>{money(p.spent)}</td><td>{dateTime(p.created_at)}</td><td><Badge v={p.status} /></td></tr>)}
        </tbody></table>}
        <Pager page={page} total={rows.length} per={30} base={{ ...(q && { q }), ...(sp.segment && { segment: sp.segment }) }} />
      </div>
    </>
  );
}
