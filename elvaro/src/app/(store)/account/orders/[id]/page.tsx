import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/data";
import { OrderSummary } from "@/components/store/OrderSummary";
import { ActionForm } from "@/components/store/AuthForm";
import { requestReturn } from "@/app/actions/account";

export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser(`/account/orders/${id}`);
  const db = await userClient();
  const [{ data: o }, items, events, returns, { store }] = await Promise.all([
    db.from("orders").select("*").eq("id", id).eq("user_id", s.id).maybeSingle(), db.from("order_items").select("*").eq("order_id", id),
    db.from("order_events").select("*").eq("order_id", id).order("id"), db.from("returns").select("*").eq("order_id", id).order("created_at"), getSettings(),
  ]);
  if (!o) notFound();
  const canReturn = ["delivered", "completed"].includes(o.status);
  return (
    <>
      <OrderSummary order={o} items={items.data ?? []} events={events.data ?? []} symbol={store.currency} />
      {!!returns.data?.length && <div className="mt-8"><h2 className="text-lg">Return requests</h2><ul className="text-sm">{returns.data.map((r) => <li key={r.id} className="capitalize">{r.type}: <b>{r.status}</b></li>)}</ul></div>}
      {canReturn && <div className="mt-8 max-w-md"><h2 className="mb-3 text-lg">Request a return, exchange or refund</h2><ActionForm action={requestReturn} submit="Send request" hidden={{ order_id: o.id }} fields={[{ name: "type", label: "Type", options: ["return", "exchange", "refund"] }, { name: "reason", label: "Reason", type: "textarea" }]} /></div>}
    </>
  );
}
