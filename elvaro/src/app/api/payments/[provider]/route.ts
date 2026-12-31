import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { serviceClient } from "@/lib/supabase/server";
import { GATEWAYS, type Method } from "@/lib/server/payments";
import { notifyOrder } from "@/lib/server/email";
import { STORE_TAG } from "@/lib/data";

async function handle(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const gateway = GATEWAYS[provider as Method];
  if (!gateway?.verify) return NextResponse.json({ error: "Unknown provider" }, { status: 404 });
  const q = new URLSearchParams(req.nextUrl.searchParams);
  if (req.method === "POST") (await req.formData().catch(() => new FormData())).forEach((v, k) => { if (typeof v === "string" && !q.has(k)) q.set(k, v); });

  const db = serviceClient();
  const { data: order } = await db.from("orders").select("*").eq("id", q.get("order") ?? "").maybeSingle();
  if (!order || order.access_token !== q.get("token") || order.payment_method !== provider) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const page = new URL(`/order/${order.id}?token=${order.access_token}`, req.url);
  if (order.payment_status === "paid") return NextResponse.redirect(page, 303);

  const { data: payment } = await db.from("payments").select("*").eq("order_id", order.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  try {
    const r = await gateway.verify(q, order, payment?.provider_ref ?? null);
    if (payment) await db.from("payments").update({ status: r.paid ? "paid" : "failed", provider_ref: r.paid ? r.ref : payment.provider_ref, raw: r.raw }).eq("id", payment.id);
    if (r.paid) {
      // A late success on an already-cancelled order is recorded as paid so staff can refund it.
      await db.from("orders").update(order.status === "pending" ? { payment_status: "paid", status: "confirmed" } : { payment_status: "paid" }).eq("id", order.id);
      await notifyOrder({ id: order.id, number: order.number, token: order.access_token, total: order.total }, order.email, order.name);
      page.searchParams.set("placed", "1");
    } else if (order.status === "pending" && q.get("result") !== "ipn") {
      await db.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", order.id);
      revalidateTag(STORE_TAG, { expire: 0 });
    }
  } catch (e) {
    console.error("Payment verification failed", e); // leave the order pending; staff or cron will resolve it
  }
  return NextResponse.redirect(page, 303);
}
export const GET = handle;
export const POST = handle;
