// Exercises the bKash and SSLCommerz adapters against a local MOCK gateway.
// This proves our request/verify logic, not that the real gateways accept it.
// Start the app with:
//   SSLCOMMERZ_BASE_URL=http://127.0.0.1:4545 SSLCOMMERZ_STORE_ID=mock SSLCOMMERZ_STORE_PASSWORD=mock \
//   BKASH_BASE_URL=http://127.0.0.1:4545 BKASH_APP_KEY=mock BKASH_APP_SECRET=mock BKASH_USERNAME=mock BKASH_PASSWORD=mock npm start
import http from "node:http";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const orders = new Map(); let tamper = false;
const mock = http.createServer(async (req, res) => {
  let raw = ""; for await (const c of req) raw += c;
  const url = new URL(req.url, "http://x");
  const send = (b) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
  if (url.pathname === "/gwprocess/v4/api.php") { const f = new URLSearchParams(raw); orders.set(f.get("tran_id"), f); return send({ status: "SUCCESS", GatewayPageURL: "http://127.0.0.1:4545/pay", sessionkey: `sk-${f.get("tran_id")}` }); }
  if (url.pathname === "/validator/api/validationserverAPI.php") { const n = url.searchParams.get("val_id"); const f = orders.get(n); return send({ status: "VALID", tran_id: n, currency_type: "BDT", currency_amount: tamper ? "1.00" : f.get("total_amount") }); }
  const body = raw ? JSON.parse(raw) : {};
  if (url.pathname.endsWith("/token/grant")) return send({ id_token: "mock-token" });
  if (url.pathname.endsWith("/create")) { orders.set(`pay-${body.merchantInvoiceNumber}`, body); return send({ bkashURL: "http://127.0.0.1:4545/pay", paymentID: `pay-${body.merchantInvoiceNumber}` }); }
  if (url.pathname.endsWith("/execute")) { const o = orders.get(body.paymentID); return send({ transactionStatus: "Completed", merchantInvoiceNumber: o.merchantInvoiceNumber, amount: o.amount, trxID: "TRX1" }); }
  send({});
});
await new Promise((r) => mock.listen(4545, "127.0.0.1", r));

const { data: variant } = await db.from("product_variants").select("id, stock").gt("stock", 5).limit(1).single();
let n = 0;
async function order(method) {
  const res = await fetch(`${BASE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `10.1.1.${++n}` }, body: JSON.stringify({ name: "Pay Test", phone: "01712345678", email: "pay@elvaro.test", district: "Dhaka", city: "Dhaka", address: "House 1, Road 1", payment_method: method, items: [{ variant_id: variant.id, qty: 1 }] }) });
  const out = await res.json();
  assert.equal(res.status, 200, JSON.stringify(out)); assert.equal(out.url, "http://127.0.0.1:4545/pay");
  return (await db.from("orders").select("*").order("created_at", { ascending: false }).limit(1).single()).data;
}
const row = async (id) => (await db.from("orders").select("status, payment_status").eq("id", id).single()).data;
const cb = (o, p, q) => fetch(`${BASE}/api/payments/${p}?order=${o.id}&token=${o.access_token}&${q}`, { redirect: "manual" });
const stock = async () => (await db.from("product_variants").select("stock").eq("id", variant.id).single()).data.stock;
let passed = 0, failed = 0;
async function step(name, fn) { try { await fn(); passed++; console.log("PASS", name); } catch (e) { failed++; console.log("FAIL", name, e.message); } }

await step("SSLCommerz: validated payment confirms the order", async () => {
  const o = await order("sslcommerz"); await cb(o, "sslcommerz", `result=success&val_id=${o.number}`);
  assert.deepEqual(await row(o.id), { status: "confirmed", payment_status: "paid" });
});
await step("SSLCommerz: wrong amount is rejected and stock released", async () => {
  const before = await stock(); tamper = true;
  const o = await order("sslcommerz"); await cb(o, "sslcommerz", `result=success&val_id=${o.number}`); tamper = false;
  assert.deepEqual(await row(o.id), { status: "cancelled", payment_status: "failed" });
  assert.equal(await stock(), before);
});
await step("bKash: executed payment confirms the order", async () => {
  const o = await order("bkash"); await cb(o, "bkash", `status=success&paymentID=pay-${o.number}`);
  assert.deepEqual(await row(o.id), { status: "confirmed", payment_status: "paid" });
});
await step("bKash: forged payment id is not accepted", async () => {
  const o = await order("bkash"); await cb(o, "bkash", "status=success&paymentID=forged");
  assert.equal((await row(o.id)).payment_status, "failed");
});
await step("callback with a wrong access token changes nothing", async () => {
  const o = await order("bkash");
  const r = await fetch(`${BASE}/api/payments/bkash?order=${o.id}&token=00000000-0000-0000-0000-000000000000&status=success&paymentID=pay-${o.number}`, { redirect: "manual" });
  assert.equal(r.status, 404); assert.equal((await row(o.id)).payment_status, "pending");
});
await step("cron: needs the secret; publishes scheduled content; expires abandoned payments", async () => {
  assert.equal((await fetch(`${BASE}/api/cron`)).status, 401);
  const o = await order("bkash");
  await db.from("orders").update({ created_at: new Date(Date.now() - 7200_000).toISOString() }).eq("id", o.id);
  await db.from("content_drafts").upsert({ key: "page:cron-test", data: { title: "Cron test", sections: [] }, publish_at: new Date(Date.now() - 1000).toISOString() });
  const r = await (await fetch(`${BASE}/api/cron`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json();
  assert.ok(r.published >= 1 && r.expired >= 1, JSON.stringify(r));
  assert.deepEqual(await row(o.id), { status: "cancelled", payment_status: "failed" });
  assert.equal((await fetch(`${BASE}/cron-test`)).status, 200);
});
mock.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
