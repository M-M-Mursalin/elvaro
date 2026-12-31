import Image from "next/image";
import { date, dateTime, money } from "@/lib/format";

export function OrderSummary({ order: o, items, events, symbol }: { order: any; items: any[]; events: any[]; symbol: string }) {
  const steps = ["pending", "confirmed", "processing", "shipped", "delivered"];
  const at = o.status === "completed" ? 4 : steps.indexOf(o.status);
  const fmt = (n: number) => money(Number(n), symbol);
  return (
    <div>
      <p className="eyebrow">{o.number} · {date(o.created_at)}</p>
      {at >= 0 ? (
        <ol className="mt-5 grid grid-cols-5 gap-1">{steps.map((s, i) => <li key={s} className={`border-t-2 pt-2 text-[10px] font-bold uppercase tracking-wider ${i <= at ? "border-accent" : "border-line text-muted"}`}>{s}</li>)}</ol>
      ) : <p className="mt-4 font-bold uppercase text-accent">{o.status}</p>}
      {o.tracking_code && <p className="mt-4 text-sm">Courier: {o.courier} — <b>{o.tracking_code}</b></p>}
      <div className="mt-8 grid gap-10 md:grid-cols-2">
        <div>
          <ul>{items.map((i) => <li key={i.id} className="flex gap-4 border-b border-line py-3"><span className="relative size-16 shrink-0 bg-surface">{i.image && <Image src={i.image} alt="" fill sizes="64px" className="object-contain p-1" />}</span><span className="flex-1 text-sm font-semibold">{i.name}<span className="block text-xs font-normal text-muted">{i.color} · {i.size} × {i.qty}</span></span><span className="text-sm">{fmt(i.line_total)}</span></li>)}</ul>
          <dl className="mt-3 space-y-1 text-sm">
            {[["Subtotal", o.subtotal], ["Discount", -o.discount], ["Delivery", o.shipping], ["Tax", o.tax]].filter(([, v]) => Number(v) !== 0).map(([l, v]) => <div key={l as string} className="flex justify-between"><dt>{l}</dt><dd>{fmt(v as number)}</dd></div>)}
            <div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><dt>Total</dt><dd>{fmt(o.total)}</dd></div>
          </dl>
        </div>
        <div className="text-sm leading-6">
          <h2 className="text-base">Delivery to</h2><p>{o.name}<br />{o.phone}<br />{o.address}, {o.city}, {o.district}</p>
          <h2 className="mt-5 text-base">Payment</h2><p className="capitalize">{o.payment_method === "cod" ? "Cash on delivery" : o.payment_method} — {o.payment_status.replace("_", " ")}</p>
          <h2 className="mt-5 text-base">History</h2><ul>{events.map((e) => <li key={e.id} className="capitalize">{e.label} <span className="text-muted">· {dateTime(e.created_at)}</span></li>)}</ul>
        </div>
      </div>
    </div>
  );
}
