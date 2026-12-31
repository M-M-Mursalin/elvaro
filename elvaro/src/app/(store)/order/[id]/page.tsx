import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { serviceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { OrderSummary } from "@/components/store/OrderSummary";

export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string; placed?: string }> }) {
  const [{ id }, q, session, { store }] = await Promise.all([params, searchParams, getSession(), getSettings()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = serviceClient();
  const { data: o } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  // Guests need the unguessable token from their confirmation link; signed-in customers can open their own.
  if (!o || !(q.token === o.access_token || (session && o.user_id === session.id))) notFound();
  const [items, events] = await Promise.all([db.from("order_items").select("*").eq("order_id", id), db.from("order_events").select("*").eq("order_id", id).order("id")]);
  const failed = o.payment_status === "failed";
  return (
    <div className="wrap py-10">
      <h1 className="h2">{failed ? "Payment not completed." : q.placed ? "Thank you. Order received." : "Your order."}</h1>
      <p className="mt-3 text-muted">{failed ? "No order will be shipped. You can place it again with another payment method." : q.placed ? `Keep your order number ${o.number}. We will call ${o.phone} if we need anything.` : ""}</p>
      <div className="mt-8"><OrderSummary order={o} items={items.data ?? []} events={events.data ?? []} symbol={store.currency} /></div>
      <Link href="/shop" className="btn mt-10">Continue shopping</Link>
    </div>
  );
}
