import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { segment } from "@/lib/admin/segments";
import { BlockToggle, NoteForm } from "@/components/admin/Controls";
import { Badge, Empty, Stat, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

export const metadata = { title: "Customer" };
export default async function Customer({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("customers");
  const { id } = await params;
  const db = await userClient();
  const [{ data: p }, { data: orders }, { data: addresses }, { data: notes }] = await Promise.all([
    db.from("profiles").select("*").eq("id", id).maybeSingle(),
    db.from("orders").select("id, number, total, status, created_at").eq("user_id", id).order("created_at", { ascending: false }),
    db.from("addresses").select("*").eq("user_id", id),
    db.from("customer_notes").select("*").eq("customer_id", id).order("created_at", { ascending: false }),
  ]);
  if (!p) notFound();
  const s = segment(p.created_at, orders ?? []);
  return (
    <>
      <Title sub={`${p.email} · joined ${dateTime(p.created_at)}`} actions={<><Link className="a-btn" href="/admin/customers">Back</Link>{!p.role_id && <BlockToggle id={p.id} blocked={p.status === "blocked"} />}</>}>{p.full_name || p.email}</Title>
      <div className="grid gap-3 md:grid-cols-4"><Stat label="Segment" value={s.segment} /><Stat label="Orders" value={s.count} /><Stat label="Spent" value={money(s.spent)} /><Stat label="Mobile" value={p.phone || "—"} note={p.marketing_opt_in ? "Accepts marketing" : "No marketing consent"} /></div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-4">
          <section className="a-card"><h2 className="mb-2">Order history</h2>{!orders?.length ? <Empty>No orders visible.</Empty> : <table className="a-table"><tbody>{orders.map((o) => <tr key={o.id}><td><Link className="underline" href={`/admin/orders/${o.id}`}>{o.number}</Link></td><td>{dateTime(o.created_at)}</td><td><Badge v={o.status} /></td><td className="text-right">{money(o.total)}</td></tr>)}</tbody></table>}</section>
          <section className="a-card"><h2 className="mb-2">Addresses</h2>{!addresses?.length ? <Empty>None saved.</Empty> : addresses.map((a) => <p key={a.id} className="mb-2">{a.label}: {a.name}, {a.phone}, {a.line1}, {a.city}, {a.district}</p>)}</section>
        </div>
        <section className="a-card h-fit"><h2>Notes</h2>{notes?.map((n) => <p key={n.id} className="border-b border-[var(--a-line)] py-2 text-[13px]">{n.body}<br /><span className="text-xs text-[var(--a-muted)]">{dateTime(n.created_at)}</span></p>)}<NoteForm kind="customer" id={p.id} /></section>
      </div>
    </>
  );
}
