import { NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { serviceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getSettings, STORE_TAG } from "@/lib/data";
import { availableMethods, GATEWAYS } from "@/lib/server/payments";
import { checkout, firstError } from "@/lib/server/schemas";
import { limit } from "@/lib/server/request";
import { notifyOrder } from "@/lib/server/email";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (req.headers.get("origin") && new URL(req.headers.get("origin")!).host !== req.headers.get("host")) return fail("Bad origin", 403);
  const body = checkout.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(firstError(body.error));
  const input = body.data;
  if (!(await limit("checkout", 10, 600))) return fail("Too many orders from this connection. Please wait a few minutes.", 429);
  const settings = await getSettings();
  if (!availableMethods(settings.payments).some((m) => m.id === input.payment_method)) return fail("That payment method is not available");

  const user = await getSession();
  const db = serviceClient();
  const { data: order, error } = await db.rpc("place_order", { payload: { ...input, user_id: user?.id ?? "" }, p_commit: true });
  if (error) return fail(error.message);
  revalidateTag(STORE_TAG, { expire: 0 });
  const confirmation = `/order/${order.id}?token=${order.token}&placed=1`;

  if (input.payment_method !== "cod") {
    const { data: row } = await db.from("orders").select("*").eq("id", order.id).single();
    try {
      const session = await GATEWAYS[input.payment_method].start!(row);
      await db.from("payments").insert({ order_id: order.id, provider: input.payment_method, amount: order.total, provider_ref: session.ref, raw: session.raw });
      return NextResponse.json({ url: session.url, external: true });
    } catch (e) {
      console.error("Payment start failed", e);
      await db.from("orders").update({ status: "cancelled", payment_status: "failed" }).eq("id", order.id);
      return fail("We could not reach the payment provider. No money was taken — try again or choose cash on delivery.", 502);
    }
  }
  after(() => notifyOrder(order, input.email, input.name));
  return NextResponse.json({ url: confirmation });
}
