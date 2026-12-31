import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { orderAction } from "../actions";

const next: Record<string, string[]> = { pending: ["confirmed", "cancelled"], confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"], shipped: ["delivered", "returned"], delivered: ["returned"] };

export default async function Order({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const { id } = await params;
  const note = await searchParams;
  const { data: o } = await db.from("orders").select("*,order_items(*),order_events(*)").eq("id", id).maybeSingle();
  if (!o) notFound();
  const [{ data: statuses }, { data: biz }] = await Promise.all([db.from("delivery_statuses").select("code,label").eq("is_enabled", true).order("sort_order"),
    db.from("store_settings").select("business_name,business_address,business_phone").single()]);
  const hidden = <input type="hidden" name="id" value={o.id} />;
  const a = o.shipping_address;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Order #{o.order_number} · <span data-order-status>{o.status}</span> · {o.payment_status}</h1>
      {note.error && <p role="alert" className="text-red-700">{note.error}</p>}{note.saved && <p role="status">Saved.</p>}
      <section className="rounded-lg bg-white p-4" aria-label="Packing slip">
        <p className="hidden print:block">{biz?.business_name} · {biz?.business_address} · {biz?.business_phone}</p>
        <p>{o.full_name} · {o.phone} · {o.email}</p><p>{a.line1}, {a.city}, {a.district}</p><p className="text-sm">{o.shipping_method_name}</p>
        <ul className="my-2">{o.order_items.map((i: any) => <li key={i.id} className="flex justify-between"><span>{i.sku} · {i.product_name} {i.variant_label} × {i.quantity}</span><span>৳{i.line_total_minor / 100}</span></li>)}</ul>
        <p>Delivery ৳{o.shipping_minor / 100} · Discount ৳{o.discount_minor / 100} · <strong>Collect ৳{o.total_minor / 100}</strong></p>
        <p className="text-sm print:hidden">Use your browser’s Print for a packing slip.</p>
      </section>
      <div className="space-y-3 print:hidden">
        <form action={orderAction} className="flex flex-wrap gap-2">{hidden}
          {(next[o.status] ?? []).map((s) => <button key={s} name="act" value={s} className={s === "cancelled" ? "bg-red-700" : ""}>Mark {s}</button>)}
          {o.payment_status === "unpaid" && ["shipped", "delivered"].includes(o.status) && <button name="act" value="cod">COD collected</button>}
        </form>
        <form action={orderAction} className="grid gap-2 rounded-lg bg-white p-4 md:grid-cols-5">{hidden}<input type="hidden" name="act" value="delivery" />
          <select name="delivery" className="rounded border p-2">{statuses?.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}</select>
          <input name="carrier" placeholder="Courier" /><input name="tracking" placeholder="Tracking number" /><input name="note" placeholder="Note shown to customer" /><button>Add delivery update</button></form>
        <form action={orderAction} className="flex gap-2">{hidden}<input type="hidden" name="phone" value={o.phone} /><input name="note" placeholder="Internal note / block reason" />
          <button name="act" value="note">Add note</button><button name="act" value="block" className="bg-red-700">Block this phone</button></form>
        <ul className="text-sm">{o.order_events.sort((x: any, y: any) => x.id - y.id).map((e: any) => <li key={e.id}>{new Date(e.created_at).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })} · {e.status ?? "note"} · {e.note}</li>)}</ul>
      </div>
    </div>
  );
}
