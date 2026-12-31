import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { userClient } from "@/lib/supabase/server";
import { dateTime, money } from "@/lib/format";

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A self-contained HTML invoice: print it, save it as PDF from the print dialog, or download the file. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.permissions.includes("orders")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const { data: o } = await (await userClient()).from("orders").select("*, order_items(*)").eq("id", (await params).id).maybeSingle();
  if (!o) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { brand, footer } = await getSettings();
  const download = new URL(req.url).searchParams.has("download");
  const row = (l: string, v: number) => `<tr><td colspan="3">${esc(l)}</td><td class="r">${money(v)}</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${esc(o.number)}</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#1b1616}table{width:100%;border-collapse:collapse;margin:24px 0}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}.r{text-align:right}h1{letter-spacing:.2em;margin:0}header{display:flex;justify-content:space-between;gap:16px}button{padding:8px 16px}@media print{button{display:none}}</style></head><body>
<header><div><h1>${esc(brand.wordmark)}</h1><div>${esc(footer.address)}<br>${esc(footer.phone)} · ${esc(footer.email)}</div></div><div class="r"><strong>Invoice ${esc(o.number)}</strong><br>${esc(dateTime(o.created_at))}<br>${esc(o.payment_method.toUpperCase())} · ${esc(o.payment_status)}</div></header>
<p><strong>Deliver to</strong><br>${esc(o.name)}, ${esc(o.phone)}<br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.district)}</p>
<table><tr><th>Item</th><th>Qty</th><th class="r">Price</th><th class="r">Total</th></tr>
${o.order_items.map((i: { name: string; size: string; color: string; qty: number; unit_price: number; line_total: number }) => `<tr><td>${esc(i.name)} — ${esc(i.size)} / ${esc(i.color)}</td><td>${i.qty}</td><td class="r">${money(i.unit_price)}</td><td class="r">${money(i.line_total)}</td></tr>`).join("")}
${row("Subtotal", o.subtotal)}${Number(o.discount) ? row("Discount", -o.discount) : ""}${row("Delivery", o.shipping)}${Number(o.tax) ? row("Tax", o.tax) : ""}<tr><th colspan="3">Total</th><th class="r">${money(o.total)}</th></tr></table>
${download ? "" : '<button id="p">Print or save as PDF</button><script>document.getElementById("p").onclick=()=>print()</script>'}</body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...(download && { "content-disposition": `attachment; filename="invoice-${o.number}.html"` }) } });
}
