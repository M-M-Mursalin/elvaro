import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { stats } from "@/lib/admin/stats";

// Prefix formula characters so spreadsheet apps do not execute customer-supplied text.
const cell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
const csv = (rows: Record<string, unknown>[]) => (rows.length ? [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))].map((r) => r.map(cell).join(",")).join("\r\n") : "");

export async function GET(req: Request) {
  const url = new URL(req.url), type = url.searchParams.get("type") ?? "";
  const need = ({ sales: "dashboard", orders: "orders", customers: "customers", inventory: "products", backup: "logs" } as Record<string, string>)[type];
  const s = await getSession();
  if (!need || !s?.permissions.includes(need)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const db = await userClient();
  const stamp = new Date().toISOString().slice(0, 10);
  const file = (body: string, name: string, mime: string) => new NextResponse(body, { headers: { "content-type": `${mime}; charset=utf-8`, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });

  if (type === "backup") {
    const tables = ["content_drafts", "content_published", "categories", "collections", "products", "product_variants", "product_collections", "looks", "look_hotspots", "coupons", "discounts", "shipping_zones", "banners", "popups", "blog_posts", "orders", "order_items", "profiles", "newsletter_subscribers"];
    const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of tables) {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from(t).select("*").range(from, from + 999);
        if (error) return NextResponse.json({ error: `${t}: ${error.message}` }, { status: 500 });
        rows.push(...data); if (data.length < 1000) break;
      }
      out[t] = rows;
    }
    return file(JSON.stringify(out, null, 2), `elvaro-backup-${stamp}.json`, "application/json");
  }
  let rows: Record<string, unknown>[] = [];
  if (type === "sales") rows = (await stats(Math.min(365, Number(url.searchParams.get("days")) || 30))).series ?? [];
  if (type === "orders") rows = (await db.from("orders").select("number, created_at, name, phone, email, district, city, status, payment_method, payment_status, subtotal, discount, shipping, tax, total").order("created_at", { ascending: false }).limit(5000)).data ?? [];
  if (type === "customers") rows = (await db.from("profiles").select("full_name, email, phone, status, marketing_opt_in, created_at").is("role_id", null).limit(5000)).data ?? [];
  if (type === "inventory") rows = ((await db.from("product_variants").select("sku, size, color, stock, low_stock, products(name)").order("sku").limit(5000)).data ?? []).map((v) => ({ product: (v.products as unknown as { name: string })?.name, sku: v.sku, size: v.size, color: v.color, stock: v.stock, low_stock: v.low_stock }));
  return file("\ufeff" + csv(rows), `elvaro-${type}-${stamp}.csv`, "text/csv");
}
