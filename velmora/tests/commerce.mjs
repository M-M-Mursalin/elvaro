import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const req = createRequire(process.env.BROWSER_DIR + "/x.js");
const chromium = (await import(req.resolve("@sparticuz/chromium"))).default, puppeteer = (await import(req.resolve("puppeteer-core"))).default;
const APP = "http://localhost:3200", GW = "http://127.0.0.1:4000", API = "http://127.0.0.1:3999/";
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 90000,
  args: chromium.args.filter((a) => a !== "--single-process") });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0, ip = 1; const errors = [];
const check = (ok, label) => { console.log(ok ? "PASS" : "FAIL", label); if (!ok) failed++; };
const db = (path, init = {}) => fetch(API + path, { ...init, headers: { authorization: "Bearer " + process.env.TOKEN, "content-type": "application/json" } }).then(async (r) => { const t = await r.text(); if (!r.ok) throw new Error(path + " " + t); return t ? JSON.parse(t) : null; });
/** A separate browser profile per person, each with its own client address for rate limiting. */
const person = async () => { const c = await browser.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: 1100, height: 800 });
  await p.setExtraHTTPHeaders({ "x-forwarded-for": `10.0.0.${ip++}` }); p.on("pageerror", (e) => errors.push(e.message)); return p; };
const go = (p, path) => p.goto(APP + path, { waitUntil: "networkidle0", timeout: 60000 });
const fill = async (p, scope, values) => { for (const [name, v] of Object.entries(values)) { const el = await p.waitForSelector(`${scope} [name="${name}"]`);
  if (await el.evaluate((e) => e.tagName === "SELECT")) await el.select(v); else { await el.click({ count: 3 }); await el.type(String(v)); } } };
/** Click and wait for the page to show the result. */
const press = async (p, selector) => { await Promise.all([p.waitForNavigation({ waitUntil: "networkidle0", timeout: 30000 }).catch(() => {}), p.click(selector)]); await sleep(600); };
const byText = async (p, text) => { const h = await p.waitForFunction((t) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === t && !b.disabled), { timeout: 20000 }, text); await h.asElement().click(); await sleep(900); };
const has = (p, text) => p.evaluate((t) => document.body.textContent.includes(t), text);
const message = (p) => p.evaluate(() => document.querySelector("[data-message]")?.dataset.message);
const mails = () => fetch(GW + "/__mail").then((r) => r.json());
const mailTo = async (to, after = 0) => { for (let i = 0; i < 40; i++) { const m = (await mails()).filter((x) => x.to === to); if (m.length > after) return m.at(-1).body; await sleep(250); } throw new Error("no mail to " + to); };
const linkIn = (body) => body.match(/href="([^"]+)"/)[1].replace(/&amp;/g, "&").replace(APP, "");
const follow = async (p, body) => { await go(p, linkIn(body)); await press(p, "#confirm button"); };
const submit = (p, id, values) => fill(p, "#" + id, { ...values }).then(() => press(p, `#${id} button`));
const register = (p, lang, email, password, name = "Rahim", phone = "01711111111") => go(p, `/${lang}/account`).then(() => submit(p, "register", { name, phone, email, password }));
const login = (p, email, password, lang = "en") => go(p, `/${lang}/account`).then(() => submit(p, "login", { email, password }));
const stock = async () => (await db("inventory?variant_id=eq." + process.env.VARIANT))[0];

const addToCart = async (p) => { await go(p, "/en?simple=1"); await p.waitForSelector(".sr-card", { timeout: 60000 }); await p.waitForFunction(() => !document.querySelector("[data-veil]"), { timeout: 30000 });
  await p.click(".sr-card"); await p.waitForSelector('[data-act="add"]:not([disabled])'); await p.click('[data-act="add"]'); await p.waitForSelector('[aria-label="Cart"] [data-line]', { timeout: 20000 }); };
const checkoutFields = { fullName: "Karim Uddin", email: "karim@example.test", phone: "01712345678", line1: "Road 5", city: "Dhanmondi", district: "Dhaka" };
const checkout = async (p, values, coupon) => { await go(p, "/en/checkout"); await fill(p, "form", values); await p.click('input[name="method"]'); if (coupon) await fill(p, "form", { coupon });
  await byText(p, "Calculate total"); };

try {
  // ── staff: sign in through the real login page and set up the shop ──
  const admin = await person(); await go(admin, "/admin/login"); await fill(admin, "form", { email: "owner@velmora.test", password: "owner-password-1" }); await press(admin, "button");
  check(admin.url().endsWith("/admin"), "admin signs in through real Supabase Auth");
  await go(admin, "/admin/store"); await fill(admin, "#store", { vat: "5", business_address: "Gulshan, Dhaka" }); await press(admin, "#store button");
  await admin.click('#cod [name="enabled"]'); await press(admin, "#cod button");
  check((await db("store_settings"))[0].tax_rate_bps === 500 && (await db("payment_providers?code=eq.cod"))[0].is_enabled, "admin saves VAT and enables COD");

  // ── media upload with the session cookie hidden from scripts ──
  writeFileSync("/tmp/shots7/upload.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
  await go(admin, "/admin/media");
  const before = (await db("media_assets?select=id")).length;
  await (await admin.$('input[type="file"]')).uploadFile("/tmp/shots7/upload.png");
  await admin.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((e) => e.textContent === "Done"), { timeout: 30000 }).catch(() => {});
  const added = await db("media_assets?file_name=eq.upload.png");
  check(added.length === 1 && added[0].size_bytes > 0 && (await db("media_assets?select=id")).length === before + 1, "admin media upload works through a signed upload link");


  const guest = await person(); await go(guest, "/en/account");
  check(await guest.evaluate(() => !!document.querySelector("[data-email-off]") && document.querySelector('#register button').disabled && document.querySelector('#forgot button').disabled), "with email off, registration and reset are closed with a clear message");
  await addToCart(guest);
  check(true, "add to cart from the showroom opens the cart drawer");
  await guest.screenshot({ path: "/tmp/shots7/drawer.png" });
  await go(guest, "/en/cart"); await guest.waitForSelector("[data-qty]"); await guest.click('[aria-label="Quantity +"]'); await sleep(1500);
  check((await guest.$eval("[data-qty]", (e) => e.textContent)) === "2", "cart quantity can be changed");
  for (let i = 0; i < 4; i++) { await guest.click('[aria-label="Quantity +"]'); await sleep(900); }
  check((await guest.$eval("[data-qty]", (e) => e.textContent)) === "5" && (await has(guest, "Not enough stock")), "cannot exceed the stock");
  for (let i = 0; i < 3; i++) { await guest.click('[aria-label="Quantity −"]'); await sleep(900); }
  await checkout(guest, { ...checkoutFields, district: "Pabna" });
  check((await guest.$eval("[data-total]", (e) => +e.dataset.total)) === 213000, "outside Dhaka: ৳2000 + ৳130 delivery");
  await checkout(guest, checkoutFields, "SAVE10");
  check((await guest.$eval("[data-total]", (e) => +e.dataset.total)) === 187000 && (await has(guest, "VAT (5%)")), "inside Dhaka with coupon: ৳1870, VAT shown");
  await guest.setViewport({ width: 390, height: 1300 }); await go(guest, "/bn/checkout"); await fill(guest, "form", checkoutFields); await guest.click('input[name="method"]'); await press(guest, "form button");
  await sleep(1500); await guest.screenshot({ path: "/tmp/shots7/checkout-bn.png" });
  check(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Bengali checkout fits a phone screen");
  check(await has(guest, "ওয়াশড টি"), "Bengali product name appears in the checkout summary");
  await guest.setViewport({ width: 1100, height: 800 }); await checkout(guest, checkoutFields, "SAVE10");
  await byText(guest, "Place order"); await guest.waitForFunction(() => location.pathname.includes("/order/"), { timeout: 30000 });
  const tracking = guest.url().replace(APP, "");
  let order = (await db("orders?order=order_number"))[0];
  check(order.total_minor === 187000 && order.payment_method === "cod" && order.email === "karim@example.test", "guest COD order placed without an account");
  check((await stock()).reserved === 2 && (await stock()).on_hand === 5, "stock reserved");
  await go(guest, "/en/order/" + order.order_number + "?t=00000000-0000-0000-0000-000000000000");
  check(await has(guest, "404"), "order page needs the private token");

  // ── staff fulfil the order ──
  await go(admin, "/admin/orders"); check(await has(admin, "Karim Uddin"), "order appears in admin");
  await go(admin, "/admin/orders/" + order.id);
  for (const b of ["confirmed", "shipped"]) await press(admin, `button[value="${b}"]`);
  await fill(admin, "form", {}); await admin.select('select[name="delivery"]', "out_for_delivery"); await fill(admin, "body", { carrier: "Pathao", tracking: "TRK9" }); await byText(admin, "Add delivery update");
  await press(admin, 'button[value="delivered"]'); await press(admin, 'button[value="cod"]');
  order = (await db("orders?order=order_number"))[0];
  check(order.status === "delivered" && order.payment_status === "paid" && (await stock()).on_hand === 3 && (await stock()).reserved === 0, "confirm → ship → deliver → COD collected, stock deducted");
  await go(guest, tracking); check((await has(guest, "Delivered")) && (await has(guest, "TRK9")), "customer tracking shows delivery and courier number");

  // ── blocked phone ──
  await db("blocked_phones", { method: "POST", body: JSON.stringify({ phone: "01799999999" }) });
  const bad = await person(); await addToCart(bad); await checkout(bad, { ...checkoutFields, phone: "01799999999" }); await byText(bad, "Place order"); await sleep(1500);
  check(bad.url().includes("/checkout") && (await db("orders?select=id")).length === 1, "blocked phone number cannot order");

  // ── email switched on (captured mailbox stands in for SMTP) ──
  await go(admin, "/admin/store"); await admin.click('#store [name="email_delivery"]'); await press(admin, "#store button");
  const k = await person(); await register(k, "en", "karim@example.test", "karim-password-1", "Karim Uddin", "01712345678");
  check((await message(k)) === "auth.check_email", "registration accepted");
  const first = await mailTo("karim@example.test");
  check(first.includes("Confirm your email") && first.includes("/en/confirm?token_hash="), "verification email uses the English template");
  await login(k, "karim@example.test", "karim-password-1"); check((await message(k)) === "auth.unconfirmed", "cannot sign in before verifying");
  await follow(k, first); check((await message(k)) === "auth.saved", "verification link confirms the account and signs in");
  const uid = (await db("customers?user_id=not.is.null"))[0];
  check(uid.id === uid.user_id && uid.email === "karim@example.test", "customer ID is the Auth user UUID");
  check((await k.$eval("[data-orders]", (e) => e.children.length)) === 0, "matching email alone does not attach the guest order");
  await go(k, linkIn(first)); await press(k, "#confirm button"); check((await message(k)) === "auth.bad_link", "a used link is refused");
  const cookies = await k.cookies();
  check(cookies.filter((c) => c.name.startsWith("sb-")).length > 0 && cookies.filter((c) => c.name.startsWith("sb-")).every((c) => c.httpOnly) && !(await k.evaluate(() => document.cookie)).includes("sb-"), "session cookies cannot be read by page scripts");
  await go(k, "/en/account");
  await submit(k, "claim", { number: order.order_number, phone: "01800000000" }); check((await message(k)) === "auth.not_found", "wrong mobile number does not link the order");
  await submit(k, "claim", { number: order.order_number, phone: "01712345678" }); check((await k.$eval("[data-orders]", (e) => e.children.length)) === 1, "order number plus mobile links the guest order");

  // ── another customer sees nothing of it ──
  const o = await person(); await register(o, "bn", "other@example.test", "other-password-1", "Other", "01712345678");
  const bn = await mailTo("other@example.test"); check(bn.includes("আপনার ইমেইল নিশ্চিত করুন") && bn.includes("/bn/confirm"), "Bengali verification email");
  await follow(o, bn); await go(o, "/en/account"); await submit(o, "claim", { number: order.order_number, phone: "01712345678" });
  check((await message(o)) === "auth.not_found" && (await o.$eval("[data-orders]", (e) => e.children.length)) === 0, "a different account cannot claim or see the order");

  // ── resend ──
  const n = await person(); await register(n, "en", "new@example.test", "newuser-password-1"); await mailTo("new@example.test");
  await sleep(1500); await go(n, "/en/account"); await submit(n, "resend", { email: "new@example.test" });
  const again = await mailTo("new@example.test", 1); await follow(n, again);
  check((await message(n)) === "auth.saved", "resent link works");

  // ── forgot and reset ──
  const r = await person(); await go(r, "/en/account"); await submit(r, "forgot", { email: "karim@example.test" });
  const reset = await mailTo("karim@example.test", 1); await follow(r, reset);
  check(r.url().includes("/reset-password"), "reset link opens the new-password screen (in a different browser)");
  await submit(r, "reset", { password: "karim-password-2" });
  const s = await person(); await login(s, "karim@example.test", "karim-password-1"); check((await message(s)) === "auth.bad_login", "old password no longer works");
  await login(s, "karim@example.test", "karim-password-2"); check(await has(s, "karim@example.test"), "new password works");
  await submit(s, "profile", { name: "Karim U", phone: "01712345678" });
  await fill(s, "#address", { line1: "Road 9", city: "Mirpur", district: "Dhaka" }); await press(s, "#address button");
  check((await db("customer_addresses?select=line1")).some((a) => a.line1 === "Road 9"), "profile and address saved");
  await go(s, "/en/checkout"); check((await s.$eval('[name="email"]', (e) => e.value)) === "karim@example.test", "checkout is prefilled for a signed-in customer");
  await go(s, "/en/account"); await press(s, "#logout button"); await go(s, "/en/account"); check(!!(await s.$("#login")), "sign out");

  await login(k, "karim@example.test", "karim-password-2"); await k.setViewport({ width: 390, height: 1300 }); await go(k, "/en/account"); await k.screenshot({ path: "/tmp/shots7/account.png" }); await k.setViewport({ width: 1100, height: 800 });
  // ── email change, deletion request ──
  const ec = await person(); await login(ec, "karim@example.test", "karim-password-2"); await go(ec, "/en/account");
  const had = (await mails()).filter((m) => m.to === "karim@example.test").length;
  await submit(ec, "email", { email: "karim.new@example.test" });
  const toNew = await mailTo("karim.new@example.test"), toOld = await mailTo("karim@example.test", had);
  await follow(ec, toOld); await follow(ec, toNew);
  const moved = (await db("customers?user_id=eq." + uid.id))[0];
  check(moved.email === "karim.new@example.test" && moved.id === uid.id, "email change needs both links, and the customer ID stays the same");
  await go(ec, "/en/account"); check((await ec.$eval("[data-orders]", (e) => e.children.length)) === 1, "order history survives the email change");
  await submit(ec, "delete", {});
  check(!!(await db("customers?user_id=eq." + uid.id))[0].deletion_requested_at && (await db("orders?select=id")).length >= 1, "deletion request is recorded and orders are kept");
  await go(admin, "/admin/customers/" + uid.id); check(await has(admin, "Account deletion requested"), "staff see the deletion request");

  // ── coupon editing and packing slip ──
  await go(admin, "/admin/c/coupons"); await admin.click("details summary");
  await fill(admin, "details", { code: "eid25", type: "percent", percent_bps: "25" }); await press(admin, "details form button");
  const coupon = (await db("coupons?code=eq.EID25"))[0];
  check(coupon && coupon.percent_bps === 2500, "coupon created from the admin form");
  if (coupon) { await go(admin, "/admin/c/coupons/" + coupon.id); await fill(admin, "main form", { percent_bps: "15" }); await press(admin, "main form button");
    check((await db("coupons?code=eq.EID25"))[0].percent_bps === 1500, "coupon edited from the admin form"); }
  await go(admin, "/admin/orders/" + order.id); await admin.emulateMediaType("print");
  check(await admin.evaluate(() => { const shown = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
    return !shown("aside") && !shown('button[value="note"]') && shown('[aria-label="Packing slip"]') && document.body.innerText.includes("Gulshan"); }), "printing an order gives a clean packing slip");
  await admin.pdf({ path: "/tmp/shots7/slip.pdf" }); await admin.emulateMediaType("screen");

  // ── expired link, send failure, rate limit ──
  const x = await person(); await go(x, "/en/account"); const seen = (await mails()).filter((m) => m.to === "new@example.test").length;
  await submit(x, "forgot", { email: "new@example.test" }); const old = await mailTo("new@example.test", seen);
  await sleep(27000); await follow(x, old); check((await message(x)) === "auth.bad_link", "expired link is refused");
  await fetch(GW + "/__fail/on"); await go(x, "/en/account"); await submit(x, "forgot", { email: "other@example.test" });
  check((await message(x)) === "auth.send_failed", "a failed send is reported, not hidden"); await fetch(GW + "/__fail/off");
  for (let i = 0; i < 7; i++) { await go(x, "/en/account"); await submit(x, "resend", { email: "nobody@example.test" }); }
  check((await message(x)) === "err.limit", "repeated requests are rate limited");

  check((await fetch(APP + "/api/cron/cleanup")).status === 401 && (await fetch(APP + "/api/cron/cleanup", { headers: { authorization: "Bearer test-cron" } })).status === 200, "cleanup job needs its secret");
  for (const path of ["/admin/customers", "/admin/customers/" + uid.id, "/admin/c/shipping_methods", "/admin/c/coupons", "/admin/store", "/admin"]) {
    const res = await go(admin, path); check(res.status() === 200 && !!(await admin.$("h1")), "admin screen loads: " + path.split("/").slice(0, 3).join("/")); }
  await go(k, "/admin"); check(k.url().includes("/admin/login"), "a customer account has no admin access");
  check(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
} catch (e) { console.log("FAIL crashed:", e.message.slice(0, 300), errors.slice(0, 3)); failed++; }
await browser.close(); process.exit(failed ? 1 : 0);
