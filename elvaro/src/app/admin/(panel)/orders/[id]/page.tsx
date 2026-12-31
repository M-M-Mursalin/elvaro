import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { NoteForm, OrderControls } from "@/components/admin/Controls";
import { Badge, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

export const metadata = { title: "Order" };
export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("orders");
  const { id } = await params;
  const db = await userClient();
  const { data: o } = await db.from("orders").select("*, order_items(*), order_events(*), order_notes(*), payments(*), returns(*)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const row = (l: string, v: number) => <div className="flex justify-between"><span>{l}</span><span className="tabular-nums">{money(v)}</span></div>;
  return (
    <>
      <Title sub={dateTime(o.created_at)} actions={<><Link className="a-btn" href="/admin/orders">Back to orders</Link><a className="a-btn" href={`/admin/invoice/${o.id}`} target="_blank">Invoice / print</a><a className="a-btn" href={`/admin/invoice/${o.id}?download=1`}>Download invoice</a></>}>Order {o.number}</Title>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="grid min-w-0 content-start gap-4">
          <section className="a-card overflow-x-auto">
            <table className="a-table"><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th className="text-right">Total</th></tr></thead><tbody>
              {o.order_items.map((i: { id: string; name: string; size: string; color: string; sku: string; qty: number; unit_price: number; line_total: number }) => <tr key={i.id}><td>{i.name}<br /><span className="text-xs text-[var(--a-muted)]">{i.size} / {i.color} · {money(i.unit_price)}</span></td><td className="text-xs">{i.sku}</td><td>{i.qty}</td><td className="text-right">{money(i.line_total)}</td></tr>)}
            </tbody></table>
            <div className="ml-auto mt-3 grid max-w-xs gap-1">{row("Subtotal", o.subtotal)}{Number(o.discount) > 0 && row(`Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, -o.discount)}{row(`Delivery (${o.zone_name})`, o.shipping)}{Number(o.tax) > 0 && row("Tax", o.tax)}<div className="border-t border-[var(--a-line)] pt-1 font-bold">{row("Total", o.total)}</div></div>
          </section>
          <section className="a-card grid gap-4 md:grid-cols-2">
            <div><h2>Customer</h2><p>{o.name}<br /><a className="underline" href={`tel:${o.phone}`}>{o.phone}</a><br />{o.email}</p>{o.user_id && <Link className="underline" href={`/admin/customers/${o.user_id}`}>View account</Link>}</div>
            <div><h2>Delivery</h2><p>{o.address}<br />{o.city}, {o.district}</p>{o.notes && <p className="mt-1 text-[var(--a-muted)]">Customer note: {o.notes}</p>}</div>
          </section>
          {o.payments.length > 0 && <section className="a-card"><h2 className="mb-2">Payment attempts</h2>{o.payments.map((p: { id: string; provider: string; status: string; amount: number; provider_ref: string; created_at: string }) => <p key={p.id} className="text-[13px]"><span className="uppercase">{p.provider}</span> <Badge v={p.status} /> {money(p.amount)} {p.provider_ref} · {dateTime(p.created_at)}</p>)}</section>}
          {o.returns.length > 0 && <section className="a-card"><h2 className="mb-2">Returns and exchanges</h2>{o.returns.map((r: { id: string; type: string; status: string; reason: string }) => <p key={r.id}><Link className="underline capitalize" href={`/admin/returns/${r.id}`}>{r.type}</Link> <Badge v={r.status} /> {r.reason}</p>)}</section>}
          <section className="a-card"><h2 className="mb-2">History</h2>{o.order_events.sort((a: { id: number }, b: { id: number }) => a.id - b.id).map((e: { id: number; label: string; created_at: string }) => <p key={e.id} className="text-[13px]">{e.label} <span className="text-[var(--a-muted)]">· {dateTime(e.created_at)}</span></p>)}</section>
        </div>
        <aside className="grid content-start gap-4">
          <OrderControls key={o.updated_at} id={o.id} initial={{ status: o.status, payment_status: o.payment_status, courier: o.courier, tracking_code: o.tracking_code }} />
          <section className="a-card"><h2>Internal notes</h2>{o.order_notes.map((n: { id: string; body: string; created_at: string }) => <p key={n.id} className="border-b border-[var(--a-line)] py-2 text-[13px]">{n.body}<br /><span className="text-xs text-[var(--a-muted)]">{dateTime(n.created_at)}</span></p>)}<NoteForm kind="order" id={o.id} /></section>
        </aside>
      </div>
    </>
  );
}
