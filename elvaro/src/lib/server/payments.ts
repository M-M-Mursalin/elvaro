import "server-only";
import { SITE_URL } from "../env";
import { serviceClient } from "../supabase/server";
import type { PaymentSettings } from "../types";

export type Method = "cod" | "bkash" | "nagad" | "sslcommerz";
type OrderRow = { id: string; number: string; total: number; name: string; email: string; phone: string; address: string; city: string; access_token: string };

type Gateway = {
  label: string; env: string[];
  start?: (o: OrderRow) => Promise<{ url: string; ref: string; raw: unknown }>;
  /** Must confirm the result with the gateway itself — never trust redirect parameters. */
  verify?: (params: URLSearchParams, o: OrderRow, ref: string | null) => Promise<{ paid: boolean; ref: string; raw: unknown }>;
};

const callback = (p: string, o: OrderRow) => `${SITE_URL}/api/payments/${p}?order=${o.id}&token=${o.access_token}`;
const sslBase = () => process.env.SSLCOMMERZ_BASE_URL || (process.env.SSLCOMMERZ_LIVE === "true" ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");
const bkBase = () => process.env.BKASH_BASE_URL || "https://tokenized.sandbox.bka.sh/v1.2.0-beta";

async function bkash(path: string, body: object, headers: Record<string, string>) {
  const res = await fetch(`${bkBase()}/tokenized/checkout/${path}`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...headers }, body: JSON.stringify(body), cache: "no-store" });
  if (!res.ok) throw new Error(`bKash ${path} failed (${res.status})`);
  return res.json();
}
async function bkashAuth() {
  const t = await bkash("token/grant", { app_key: process.env.BKASH_APP_KEY, app_secret: process.env.BKASH_APP_SECRET }, { username: process.env.BKASH_USERNAME!, password: process.env.BKASH_PASSWORD! });
  if (!t.id_token) throw new Error("bKash did not issue a token");
  return { Authorization: t.id_token as string, "X-APP-Key": process.env.BKASH_APP_KEY! };
}

export const GATEWAYS: Record<Method, Gateway> = {
  cod: { label: "Cash on delivery", env: [] },
  sslcommerz: {
    label: "Card / mobile banking (SSLCommerz)", env: ["SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD"],
    async start(o) {
      const cb = callback("sslcommerz", o);
      const body = new URLSearchParams({
        store_id: process.env.SSLCOMMERZ_STORE_ID!, store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD!, total_amount: String(o.total), currency: "BDT", tran_id: o.number,
        success_url: `${cb}&result=success`, fail_url: `${cb}&result=fail`, cancel_url: `${cb}&result=cancel`, ipn_url: `${cb}&result=ipn`,
        cus_name: o.name, cus_email: o.email, cus_phone: o.phone, cus_add1: o.address, cus_city: o.city, cus_country: "Bangladesh",
        shipping_method: "NO", product_name: `Order ${o.number}`, product_category: "Apparel", product_profile: "physical-goods",
      });
      const data = await (await fetch(`${sslBase()}/gwprocess/v4/api.php`, { method: "POST", body, cache: "no-store" })).json();
      if (data.status !== "SUCCESS" || !data.GatewayPageURL) throw new Error(data.failedreason || "SSLCommerz rejected the request");
      return { url: data.GatewayPageURL, ref: data.sessionkey, raw: { sessionkey: data.sessionkey } };
    },
    async verify(params, o) {
      const valId = params.get("val_id");
      if (!valId) return { paid: false, ref: "", raw: { result: params.get("result") } };
      const q = new URLSearchParams({ val_id: valId, store_id: process.env.SSLCOMMERZ_STORE_ID!, store_passwd: process.env.SSLCOMMERZ_STORE_PASSWORD!, format: "json" });
      const d = await (await fetch(`${sslBase()}/validator/api/validationserverAPI.php?${q}`, { cache: "no-store" })).json();
      const paid = ["VALID", "VALIDATED"].includes(d.status) && d.tran_id === o.number && d.currency_type === "BDT" && Math.abs(Number(d.currency_amount) - Number(o.total)) < 0.01;
      return { paid, ref: valId, raw: { status: d.status, tran_id: d.tran_id, amount: d.currency_amount, bank_tran_id: d.bank_tran_id } };
    },
  },
  bkash: {
    label: "bKash", env: ["BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD"],
    async start(o) {
      const d = await bkash("create", { mode: "0011", payerReference: o.phone, callbackURL: callback("bkash", o), amount: Number(o.total).toFixed(2), currency: "BDT", intent: "sale", merchantInvoiceNumber: o.number }, await bkashAuth());
      if (!d.bkashURL) throw new Error(d.statusMessage || "bKash rejected the request");
      return { url: d.bkashURL, ref: d.paymentID, raw: { paymentID: d.paymentID } };
    },
    async verify(params, o, ref) {
      const paymentID = params.get("paymentID") ?? "";
      if (params.get("status") !== "success" || !paymentID || paymentID !== ref) return { paid: false, ref: paymentID, raw: { status: params.get("status") } };
      const d = await bkash("execute", { paymentID }, await bkashAuth());
      const paid = d.transactionStatus === "Completed" && d.merchantInvoiceNumber === o.number && Math.abs(Number(d.amount) - Number(o.total)) < 0.01;
      return { paid, ref: d.trxID || paymentID, raw: { status: d.transactionStatus, trxID: d.trxID, amount: d.amount } };
    },
  },
  // Slot only. Nagad needs RSA-signed requests built from the merchant kit; add start/verify here once you have it.
  nagad: { label: "Nagad", env: ["NAGAD_MERCHANT_ID", "NAGAD_MERCHANT_PRIVATE_KEY", "NAGAD_PUBLIC_KEY"] },
};

export const gatewayStatus = (m: Method) => ({
  implemented: m === "cod" || !!GATEWAYS[m].start,
  missing: GATEWAYS[m].env.filter((k) => !process.env[k]),
});
export function availableMethods(s: PaymentSettings) {
  const enabled: Record<Method, boolean> = { cod: s.codEnabled, bkash: s.bkashEnabled, nagad: s.nagadEnabled, sslcommerz: s.sslcommerzEnabled };
  return (Object.keys(GATEWAYS) as Method[]).filter((m) => enabled[m] && gatewayStatus(m).implemented && !gatewayStatus(m).missing.length)
    .map((m) => ({ id: m, label: m === "cod" ? s.codLabel : GATEWAYS[m].label }));
}

/** Cancel unpaid online orders (restores stock). Run from cron. */
export async function expireUnpaid(minutes = 60) {
  const db = serviceClient();
  const { data } = await db.from("orders").update({ status: "cancelled", payment_status: "failed" })
    .eq("status", "pending").eq("payment_status", "pending").neq("payment_method", "cod")
    .lt("created_at", new Date(Date.now() - minutes * 60_000).toISOString()).select("id");
  return data?.length ?? 0;
}
