// End-to-end test against a running app + local stack (or a disposable Supabase project).
//   npm run build && npm start   then   npm run test:e2e
// It creates accounts, orders and a product: never run it against production.
import { createRequire } from "node:module";
import { readdir, readFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const MAIL = process.env.MAIL_DIR || "/tmp/elvaro-stack/mail";
const SHOTS = process.env.SHOTS_DIR || "test-results";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OWNER = { email: process.env.E2E_OWNER_EMAIL || "owner@elvaro.test", password: process.env.E2E_OWNER_PASSWORD || "OwnerPass!2026" };
const run = Date.now().toString(36).slice(-6);
const customer = { email: `cust-${run}@elvaro.test`, password: "Customer!2026", phone: `017${String(Date.now()).slice(-8)}` };
const service = createClient(URL_, SERVICE, { auth: { persistSession: false } });
await mkdir(SHOTS, { recursive: true });

const results = [], problems = [];
const only = process.env.ONLY;
async function step(name, fn) {
  if (only && !name.includes(only)) return;
  try { await fn(); results.push(["PASS", name]); console.log("PASS", name); }
  catch (e) { results.push(["FAIL", name]); console.log("FAIL", name, "\n   ", e.message.split("\n").slice(0, 6).join("\n    ")); }
}
const browser = await chromium.launch();
async function visitor(viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => problems.push(`${page.url()} — ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) problems.push(`${page.url()} — ${m.text()}`); });
  page.on("dialog", (d) => d.accept(d.type() === "prompt" ? "Reusable test" : undefined));
  return page;
}
const go = async (page, path) => { const r = await page.goto(BASE + path); await page.waitForLoadState("networkidle"); return r; };
async function mailLink(to, type) {
  for (let i = 0; i < 40; i++) {
    for (const f of (await readdir(MAIL)).sort().reverse()) {
      const raw = (await readFile(`${MAIL}/${f}`, "utf8")).replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      const link = raw.match(/href="([^"]*auth\/confirm[^"]*)"/)?.[1]?.replace(/&amp;/g, "&");
      if (raw.includes(to) && link?.includes(`type=${type}`)) { const u = new URL(link); return u.pathname + u.search; }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No ${type} mail for ${to}`);
}
async function login(page, who) {
  await go(page, "/login");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const stockOf = async (slug, size) => (await service.from("product_variants").select("stock, products!inner(slug)").eq("products.slug", slug).eq("size", size).limit(1).single()).data.stock;
async function addToBag(page, slug, size) {
  await go(page, `/product/${slug}`);
  await page.locator("fieldset").filter({ hasText: "Size" }).getByRole("button", { name: size, exact: true }).first().click();
  await page.getByRole("button", { name: /add to bag/i }).first().click();
  await page.getByRole("dialog").waitFor();
}
async function checkout(page, extra = {}) {
  await go(page, "/checkout");
  const v = { name: "Test Customer", phone: customer.phone, email: customer.email, city: "Dhanmondi", address: "House 1, Road 2", ...extra };
  for (const [name, value] of Object.entries(v)) await page.locator(`input[name=${name}]`).fill(value);
  await page.locator("select[name=district]").selectOption("Dhaka");
  await page.getByText("Inside Dhaka", { exact: false }).first().waitFor();
  await page.getByRole("button", { name: /place order/i }).click();
  await page.waitForURL(/\/order\//);
  return (await page.locator("body").innerText()).match(/EL-\d+/)[0];
}

const shop = await visitor();
let guestOrder;
await step("guest: browse, pick a variant, add to bag", async () => {
  await addToBag(shop, "bone-hoodie", "M");
  assert.match(await shop.getByRole("dialog").innerText(), /bone hoodie/i);
});
await step("guest: cash-on-delivery checkout creates an order and reserves stock", async () => {
  const before = await stockOf("bone-hoodie", "M");
  guestOrder = await checkout(shop);
  assert.equal(await stockOf("bone-hoodie", "M"), before - 1);
  const { data } = await service.from("orders").select("*, order_items(*)").eq("number", guestOrder).single();
  assert.equal(Number(data.shipping), 70);
  assert.equal(Number(data.total), Number(data.subtotal) + 70 - Number(data.discount) + Number(data.tax));
});
await step("guest: track order by number and mobile", async () => {
  await go(shop, "/track");
  await shop.getByLabel(/order number/i).fill(guestOrder);
  await shop.getByLabel(/mobile/i).fill(customer.phone);
  await shop.getByRole("button", { name: /track/i }).click();
  await shop.getByText(/pending/i).first().waitFor();
});
await step("server rejects a tampered checkout (bad method, huge quantity)", async () => {
  const { data: v } = await service.from("product_variants").select("id").limit(1).single();
  const post = (body) => fetch(`${BASE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.9.9.9" }, body: JSON.stringify(body) });
  const base = { name: "X Y", phone: "01711111111", email: "x@y.com", district: "Dhaka", city: "Dhaka", address: "Somewhere 1", items: [{ variant_id: v.id, qty: 1 }] };
  assert.equal((await post({ ...base, payment_method: "bkash" })).status, 400);
  assert.equal((await post({ ...base, payment_method: "cod", items: [{ variant_id: v.id, qty: 100000 }] })).status, 400);
});

const cust = await visitor();
await step("account: register, confirm by email link", async () => {
  await go(cust, "/register");
  await cust.getByLabel("Full name").fill("Test Customer");
  await cust.getByLabel("Email").fill(customer.email);
  await cust.getByLabel("Mobile number").fill(customer.phone);
  await cust.getByLabel(/password/i).fill(customer.password);
  await cust.getByRole("button", { name: "Create account" }).click();
  await cust.getByText(/check your email/i).waitFor();
  await go(cust, await mailLink(customer.email, "email"));
  assert.match(cust.url(), /\/account/);
});
await step("account: address book and profile", async () => {
  await go(cust, "/account/addresses");
  const form = cust.locator("form").filter({ has: cust.locator("input[name=line1]") }).last();
  for (const [n, v] of Object.entries({ name: "Test Customer", phone: customer.phone, city: "Gulshan", line1: "Flat 4B, House 9" })) await form.locator(`input[name=${n}]`).fill(v);
  await form.locator("select[name=district]").selectOption("Dhaka");
  await form.locator("button.btn").click();
  await cust.getByText("Flat 4B, House 9").first().waitFor();
});
await step("account: wishlist persists to the database", async () => {
  await go(cust, "/product/washed-tee");
  await cust.getByRole("button", { name: /wishlist/i }).last().click();
  await cust.waitForTimeout(1200);
  const { data: p } = await service.from("profiles").select("id").eq("email", customer.email).single();
  const { count } = await service.from("wishlists").select("*", { count: "exact", head: true }).eq("user_id", p.id);
  assert.equal(count, 1);
});
let custOrder;
await step("account: coupon checkout appears in order history", async () => {
  await addToBag(cust, "washed-tee", "L");
  await addToBag(cust, "washed-tee", "L"); // 2 × ৳1,890 clears the ৳2,000 coupon minimum
  await go(cust, "/cart");
  await cust.getByLabel(/coupon/i).fill("welcome10");
  await cust.getByRole("button", { name: /apply/i }).click();
  await cust.getByText(/WELCOME10 applied/).waitFor();
  custOrder = await checkout(cust);
  const { data } = await service.from("orders").select("discount, coupon_code, user_id").eq("number", custOrder).single();
  assert.ok(Number(data.discount) > 0 && data.user_id);
  await go(cust, "/account/orders");
  await cust.getByText(custOrder).first().waitFor();
});
await step("account: forgot and reset password", async () => {
  const p = await visitor();
  await go(p, "/forgot-password");
  await p.getByLabel("Email").fill(customer.email);
  await p.getByRole("button", { name: /send|reset/i }).click();
  await p.getByText(/on its way/i).waitFor();
  await go(p, await mailLink(customer.email, "recovery"));
  customer.password = "Changed!Pass2026";
  await p.locator("input[name=password]").fill(customer.password);
  await p.locator("input[name=confirm]").fill(customer.password);
  await p.locator("input[name=confirm]").press("Enter");
  await p.getByText(/password updated/i).waitFor();
  const again = await visitor();
  await login(again, customer);
  assert.match(again.url(), /\/account/);
});
await step("storefront: search, filters, hotspots, language, compare", async () => {
  await go(shop, "/search?q=hoodie");
  await shop.getByText(/marrow hoodie/i).first().waitFor();
  await go(shop, "/");
  const look = shop.locator('[data-type="shop-look"]');
  await look.scrollIntoViewIfNeeded(); await shop.waitForTimeout(900);
  const spot = look.locator("button[aria-expanded]").first();
  await spot.click();
  await look.locator('a[href^="/product/"]').first().waitFor();
  await shop.getByRole("button", { name: "বাংলা" }).click();
  await shop.locator("[lang=bn]").first().waitFor();
  await shop.getByRole("button", { name: "English" }).click();
});

const admin = await visitor();
await step("security: signed-out and customer users cannot open admin", async () => {
  const anon = await visitor();
  await go(anon, "/admin"); assert.match(anon.url(), /\/login/);
  await go(cust, "/admin"); assert.doesNotMatch(cust.url(), /\/admin/);
  const res = await cust.context().request.get(`${BASE}/api/admin/export?type=orders`);
  assert.equal(res.status(), 403);
});
await step("admin: sign in and every screen loads", async () => {
  await login(admin, OWNER);
  for (const p of ["", "/reports", "/orders", "/returns", "/customers", "/messages", "/products", "/products/new", "/inventory", "/categories", "/collections", "/pages", "/design", "/design?tab=brand", "/design?tab=header", "/design?tab=footer", "/design?tab=animation", "/looks", "/blog", "/reviews", "/media", "/coupons", "/discounts", "/banners", "/popups", "/subscribers", "/shipping", "/settings", "/settings?tab=payments", "/settings?tab=i18n", "/settings?tab=notifications", "/settings?tab=maintenance", "/staff", "/activity", "/backup"]) {
    const r = await go(admin, `/admin${p}`);
    assert.equal(r.status(), 200, `/admin${p}`);
    assert.ok(!(await admin.getByText(/application error|something went wrong/i).count()), `/admin${p} shows an error`);
  }
  await go(admin, "/admin"); await admin.screenshot({ path: `${SHOTS}/admin-dashboard.png`, fullPage: true });
});
await step("admin: process an order, note it, invoice it", async () => {
  await go(admin, `/admin/orders?q=${custOrder}`);
  await admin.getByRole("main").getByRole("link", { name: custOrder, exact: true }).click();
  await admin.waitForURL(/orders\/[0-9a-f-]{36}/);
  await admin.getByLabel("Order status").selectOption("delivered");
  await admin.getByLabel("Payment status").selectOption("paid");
  await admin.getByLabel("Courier").fill("Pathao");
  await admin.getByRole("button", { name: "Update order" }).click();
  await admin.getByText("Order updated").waitFor();
  await admin.getByLabel("Note").fill("Packed with care");
  await admin.getByRole("button", { name: "Add note" }).click();
  await admin.getByText("Packed with care").first().waitFor();
  const href = await admin.getByRole("link", { name: "Invoice / print" }).getAttribute("href");
  const inv = await admin.context().request.get(BASE + href);
  assert.ok(inv.ok() && (await inv.text()).includes(custOrder));
});
await step("customer: requests a return on the delivered order; admin approves", async () => {
  await login(cust, customer).catch(() => {});
  await go(cust, "/account/orders");
  assert.ok(custOrder, "needs the checkout step");
  await cust.locator("main").getByRole("link", { name: new RegExp(custOrder) }).first().click();
  await cust.waitForURL(/account\/orders\//);
  const form = cust.locator("form").filter({ has: cust.locator("[name=reason]") });
  await form.locator("[name=type]").selectOption("exchange");
  await form.locator("[name=reason]").fill("Size too large");
  await form.locator("button.btn").click();
  await cust.getByText(/request sent/i).waitFor();
  await go(admin, "/admin/returns");
  await admin.getByRole("link", { name: "Open" }).first().click();
  await admin.getByLabel("Status *").selectOption("approved").catch(() => admin.getByLabel(/status/i).selectOption("approved"));
  await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText("Saved").waitFor();
});
await step("admin: cancelling an order restores stock", async () => {
  const before = await stockOf("bone-hoodie", "M");
  const { data } = await service.from("orders").select("id").eq("number", guestOrder).single();
  await go(admin, `/admin/orders/${data.id}`);
  await admin.getByLabel("Order status").selectOption("cancelled");
  await admin.getByRole("button", { name: "Update order" }).click();
  await admin.getByText("Order updated").waitFor();
  assert.equal(await stockOf("bone-hoodie", "M"), before + 1);
});
await step("admin: create a product with an uploaded image; it goes live", async () => {
  await go(admin, "/admin/products/new");
  await admin.getByLabel("Name *").fill(`Test Jacket ${run}`);
  await admin.getByLabel("Price ৳ *").fill("3200");
  await admin.getByLabel("Visibility").selectOption("active");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await admin.locator("input[type=file]").first().setInputFiles({ name: "jacket.png", mimeType: "image/png", buffer: png });
  await admin.locator('img[src*="/storage/v1/object/public/media/"]').first().waitFor();
  await admin.getByRole("button", { name: "Add variants" }).click();
  await admin.getByRole("button", { name: "Save product" }).click();
  await admin.waitForURL(/products\/[0-9a-f-]{36}/);
  const r = await go(shop, `/product/test-jacket-${run}`);
  assert.equal(r.status(), 200);
  await shop.getByText("৳3,200").first().waitFor();
});
await step("admin: duplicate and delete a product; adjust stock", async () => {
  await admin.getByRole("button", { name: "Duplicate" }).click();
  await admin.getByRole("heading", { name: /\(copy\)/ }).waitFor();
  await admin.getByRole("button", { name: "Delete" }).click();
  await admin.waitForURL(/\/admin\/products$/);
  await go(admin, `/admin/inventory?q=test jacket ${run}`);
  const row = admin.locator("tbody tr").first();
  await row.getByLabel("Change").fill("5");
  await row.getByRole("button", { name: "Apply" }).click();
  await admin.getByText(/Manual adjustment/).first().waitFor();
});
await step("admin: create a coupon and reject a bad one", async () => {
  await go(admin, "/admin/coupons/new");
  await admin.getByLabel("Code *").fill(`t${run}`);
  await admin.getByLabel("Type *").selectOption("percent");
  await admin.getByLabel("Value (% or ৳)").fill("150");
  await admin.getByRole("button", { name: "Save" }).click();
  await admin.getByText(/outside the allowed range/i).waitFor();
  await admin.getByLabel("Value (% or ৳)").fill("15");
  await admin.getByRole("button", { name: "Save" }).click();
  await admin.waitForURL(/coupons\/[0-9a-f-]{36}/);
});
await step("admin: theme draft previews, is private, then publishes", async () => {
  await go(admin, "/admin/design");
  const accent = admin.locator("label").filter({ hasText: /^Accent/ }).locator("input:not([type=color])");
  await accent.fill("#0A5C36");
  const frame = admin.frameLocator("iframe[title=Preview]");
  await frame.locator("header").waitFor();
  await admin.waitForTimeout(900);
  assert.match(await frame.locator("style").first().evaluateAll(() => [...document.querySelectorAll("style")].map((s) => s.textContent).join("")), /--accent:#0A5C36/i);
  await admin.getByRole("button", { name: "Save draft" }).click();
  await admin.getByText("Draft saved").waitFor();
  assert.ok(!(await (await fetch(BASE)).text()).includes("--accent:#0A5C36"));
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByText(/it is live now/i).waitFor();
  assert.ok((await (await fetch(BASE)).text()).includes("--accent:#0A5C36"));
  await accent.fill("#7A1521");
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.waitForTimeout(1500);
});
await step("admin: page builder — create, add, reorder, publish, roll back, delete", async () => {
  const slug = `eid-${run}`;
  await go(admin, "/admin/pages");
  await admin.getByLabel("New page title").fill(`Eid ${run}`);
  await admin.getByLabel("Address (optional)").fill(slug);
  await admin.getByRole("button", { name: "Create page" }).click();
  await admin.waitForURL(new RegExp(`pages/${slug}`));
  assert.equal((await go(shop, `/${slug}`)).status(), 404);
  await admin.getByLabel("Add section").selectOption("rich-text");
  await admin.getByLabel("Heading", { exact: true }).fill("Eid collection first");
  await admin.getByLabel("Add section").selectOption("newsletter");
  await admin.getByRole("button", { name: "Move up" }).last().click();
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByText(/it is live now/i).waitFor();
  assert.equal((await go(shop, `/${slug}`)).status(), 200);
  assert.deepEqual(await shop.locator("main section[data-type]").evaluateAll((e) => e.map((x) => x.dataset.type)), ["newsletter", "rich-text"]);
  await admin.screenshot({ path: `${SHOTS}/admin-builder.png` });
  await admin.getByRole("button", { name: /Eid collection first/ }).click().catch(() => {});
  await admin.getByLabel("Heading", { exact: true }).fill("Eid collection second");
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.waitForTimeout(1500);
  await admin.getByText("Schedule and version history").click();
  await admin.getByRole("button", { name: "Restore to draft" }).last().click();
  await admin.waitForLoadState("networkidle"); await admin.waitForTimeout(800);
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByText(/it is live now/i).waitFor();
  await go(shop, `/${slug}`);
  await shop.getByText("Eid collection first").waitFor();
  await go(admin, "/admin/pages");
  await admin.locator("tr", { hasText: slug }).getByRole("button", { name: "Delete" }).click();
  await admin.waitForTimeout(1500);
  assert.equal((await go(shop, `/${slug}`)).status(), 404);
});
await step("admin: banner shows on the homepage", async () => {
  await go(admin, "/admin/banners/new");
  await admin.getByLabel("Title *").fill(`Banner ${run}`);
  await admin.getByRole("button", { name: "Save" }).click();
  await admin.waitForURL(/banners\/[0-9a-f-]{36}/);
  await go(shop, "/");
  await shop.getByText(`Banner ${run}`).waitFor();
  await admin.getByRole("button", { name: "Delete" }).click();
});
await step("admin: add a staff member with a limited role", async () => {
  await go(admin, "/admin/staff");
  await admin.getByLabel("Name", { exact: true }).fill("Ed Itor");
  await admin.getByLabel("Email").fill(`editor-${run}@elvaro.test`);
  await admin.getByLabel("Temporary password").fill("EditorPass!2026");
  await admin.locator("form").getByLabel("Role").selectOption("editor");
  await admin.getByRole("button", { name: "Add staff" }).click();
  await admin.getByText("Staff account created", { exact: false }).waitFor();
  const ed = await visitor();
  await login(ed, { email: `editor-${run}@elvaro.test`, password: "EditorPass!2026" });
  await go(ed, "/admin/orders"); assert.match(ed.url(), /forbidden/);
  await go(ed, "/admin/settings"); assert.match(ed.url(), /forbidden/);
});
await step("security: row level security at the database API", async () => {
  const make = () => createClient(URL_, ANON, { auth: { persistSession: false } });
  const anon = make(), me = make(), ed = make();
  await me.auth.signInWithPassword(customer);
  await ed.auth.signInWithPassword({ email: `editor-${run}@elvaro.test`, password: "EditorPass!2026" });
  for (const [who, db] of [["anon", anon], ["customer", me]]) {
    for (const t of ["content_drafts", "coupons", "admin_activity_logs", "customer_notes", "order_notes", "payments"]) assert.equal((await db.from(t).select("*")).data?.length ?? 0, 0, `${who} can read ${t}`);
    assert.equal((await db.from("products").update({ price: 1 }).eq("slug", "bone-hoodie").select()).data?.length ?? 0, 0, `${who} can edit products`);
    assert.ok((await db.rpc("place_order", { payload: {}, p_commit: true })).error, `${who} can call place_order`);
    assert.ok((await db.rpc("dashboard_stats", { p_days: 7 })).error, `${who} can read stats`);
    assert.ok((await db.rpc("publish_content", { p_key: "page:home" })).error, `${who} can publish`);
  }
  assert.equal((await anon.from("orders").select("*")).data?.length ?? 0, 0);
  assert.equal((await anon.from("profiles").select("*")).data?.length ?? 0, 0);
  assert.ok((await me.from("orders").select("number")).data.every((o) => o.number === custOrder), "customer sees others' orders");
  const uid = (await me.auth.getUser()).data.user.id;
  await me.from("profiles").update({ role_id: "owner" }).eq("id", uid);
  assert.equal((await service.from("profiles").select("role_id").eq("id", uid).single()).data.role_id, null, "customer escalated to owner");
  assert.ok((await ed.from("content_drafts").upsert({ key: "setting:payments", data: {} })).error, "editor can draft payment settings");
  assert.ok((await ed.rpc("publish_content", { p_key: "setting:payments" })).error, "editor can publish payment settings");
  assert.ok((await me.storage.from("media").upload(`x/${run}.png`, Buffer.from("x"), { contentType: "image/png" })).error, "customer can upload");
});

for (const [label, size] of [["phone", { width: 390, height: 844 }], ["tablet", { width: 834, height: 1112 }], ["laptop", { width: 1280, height: 720 }], ["large", { width: 1920, height: 1080 }]]) {
  await step(`responsive: no horizontal overflow on ${label}`, async () => {
    const p = await visitor(size);
    for (const path of ["/", "/shop", "/product/marrow-hoodie", "/collections", "/cart", "/checkout", "/login", "/blog", "/contact", "/faq", "/about", "/wishlist", "/track"]) {
      await go(p, path);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 1, `${path} overflows by ${over}px`);
    }
    await go(p, "/"); await p.screenshot({ path: `${SHOTS}/home-${label}.png` });
    if (label === "phone") {
      await p.getByRole("button", { name: /menu/i }).click(); await p.getByRole("dialog").waitFor();
      const o = await visitor(size); await login(o, OWNER); await go(o, "/admin");
      assert.ok(await o.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 1, "admin overflows");
      await o.screenshot({ path: `${SHOTS}/admin-phone.png` });
    }
  });
}

await browser.close();
const failed = results.filter(([s]) => s === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
const unique = [...new Set(problems)];
console.log(`Browser console errors: ${unique.length}`); unique.slice(0, 25).forEach((p) => console.log("  ", p.slice(0, 260)));
process.exit(failed ? 1 : 0);
