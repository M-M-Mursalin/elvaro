// Real-browser interaction test. BROWSER_DIR must contain puppeteer-core and @sparticuz/chromium.
import { createRequire } from "node:module";
const req = createRequire(process.env.BROWSER_DIR + "/x.js");
const chromium = (await import(req.resolve("@sparticuz/chromium"))).default;
const puppeteer = (await import(req.resolve("puppeteer-core"))).default;
const APP = "http://localhost:3200", API = "http://127.0.0.1:3999/", shots = process.env.SHOTS ?? "/tmp/shots";
const launch = async () => puppeteer.launch({ executablePath: await chromium.executablePath(), headless: true, protocolTimeout: 120000,
  args: [...chromium.args.filter((a) => a !== "--single-process"), "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
let browser = await launch();
const errors = [];
const restart = async () => { await browser.close(); browser = await launch(); page = await newPage(); };
const newPage = async () => { const p = await browser.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text())); return p; };
let page = await newPage();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok, label) => { console.log(ok ? "PASS" : "FAIL", label); if (!ok) failed++; };
const $ = (f) => page.evaluate(f);
const tap = async (sel) => { await page.waitForSelector(sel, { timeout: 15000 }); await page.$eval(sel, (el) => el.click()); };
const chip = (text) => page.evaluate((t) => [...document.querySelectorAll("button.sr-chip")].find((b) => b.textContent.trim() === t)?.click(), text);
const stop = () => $(() => document.querySelector(".sr-root")?.dataset.stop);
const open = async (path, w = 1280, h = 760) => {
  try { await load(path, w, h); } catch (e) { // the software-GPU test browser occasionally crashes: retry once in a new one
    console.log("note: browser restarted:", e.message); await restart();
    await page.setCookie(...(path.startsWith("/preview") ? [{ name: "sb-127-auth-token", value: process.env.COOKIE, domain: "localhost" }] : [{ name: "locale", value: "en", domain: "localhost" }]));
    await load(path, w, h);
  }
};
const load = async (path, w, h) => {
  await page.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 });
  await page.goto(APP + path, { waitUntil: "load", timeout: 90000 });
  await page.waitForFunction(() => document.querySelector(".sr-root[data-mode]") && !document.querySelector(".sr-intro"), { timeout: 60000 });
  await sleep(2500);
};

const call = async (method, path, body) => { const r = await fetch(API + path, { method, body: body && JSON.stringify(body), headers: { authorization: "Bearer " + process.env.TOKEN, "content-type": "application/json" } });
  if (!r.ok) throw new Error(path + " " + r.status); const t = await r.text(); return t ? JSON.parse(t) : null; };
const finish = async () => { check(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : "")); await browser.close(); process.exit(failed ? 1 : 0); };

// every action below is a real mouse or keyboard event on screen
const near = (a, b, tol = 0.08) => !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;
const find = async (fn, arg) => { const h = await page.evaluateHandle(fn, arg); const el = h.asElement(); if (!el) throw new Error("not on screen: " + arg); return el; };
const button = async (text, last) => { const el = await find(([t, l]) => { const a = [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === t && !b.disabled); return (l ? a.at(-1) : a[0]) ?? null; }, [text, !!last]);
  await el.click(); await sleep(600); };
const field = (label, last) => find(([l, z]) => { const a = [...document.querySelectorAll(`[aria-label="${l}"]`)]; return (z ? a.at(-1) : a[0]) ?? null; }, [label, !!last]);
const value = async (label, last) => (await field(label, last)).evaluate((e) => e.parentElement.querySelector("b").textContent);
const choose = async (label, starts, last) => { const el = await field(label, last); const v = await el.evaluate((e, s) => [...e.options].find((o) => o.text.startsWith(s))?.value, starts);
  if (!v) throw new Error("no option " + starts); await el.select(v); await sleep(600); };
const rename = async (name) => { const el = await field("Position name", true); await el.click({ count: 3 }); await el.type(name); await sleep(400); };
const camera = async () => { await page.evaluate(() => scrollTo(0, 0)); return $(() => window.__camera); };
const record = async (ms) => { await page.evaluate(() => scrollTo(0, 0)); const out = []; const end = Date.now() + ms; while (Date.now() < end) { out.push(await $(() => window.__camera)); await sleep(120); } return out; };
const canvasBox = async () => { await page.evaluate(() => scrollTo(0, 0)); return (await page.$("canvas")).boundingBox(); };
const orbit = async (dx, dy) => { const b = await canvasBox(); const x = b.x + b.width / 2, y = b.y + b.height * 0.8; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await sleep(1200); };
const settled = async () => { let last = ""; for (let i = 0; i < 40; i++) { const now = JSON.stringify(await $(() => window.__camera)); if (now === last) return; last = now; await sleep(800); } throw new Error("camera never stopped"); };
const dragBay = async (axis) => { await settled(); const b = await canvasBox(); await page.waitForFunction(() => window.__gizmo, { timeout: 30000 }); await sleep(1500);
  const g = (await $(() => window.__gizmo))[axis]; const [x0, y0] = [b.x + g.grab[0], b.y + g.grab[1]], [x1, y1] = [b.x + g.far[0], b.y + g.far[1]], n = Math.hypot(x1 - x0, y1 - y0) || 1;
  await page.mouse.move(x0, y0); await sleep(1500); await page.mouse.down(); await sleep(800); await page.mouse.move(x0 + ((x1 - x0) / n) * 60, y0 + ((y1 - y0) / n) * 60, { steps: 3 }); await sleep(1500); await page.mouse.up(); await sleep(1000); };
const status = (text) => page.waitForFunction((t) => document.querySelector('[role="status"]')?.textContent.includes(t), { timeout: 60000 }, text);
const openEditor = async () => { await page.goto(APP + "/admin/editor", { waitUntil: "load", timeout: 90000 }); await page.waitForSelector("canvas", { timeout: 60000 }); await sleep(4000); };
const pos = (c) => [+c.pos_x, +c.pos_y, +c.pos_z];
try {
  await page.setCookie({ name: "sb-127-auth-token", value: process.env.COOKIE, domain: "localhost" });
  await page.setViewport({ width: 1280, height: 900 }); await openEditor();
  const bayId = (await call("GET", "bays?name=eq.Left%201"))[0].id;

  // 1. drag a bay, on both floor axes
  await button("Bays"); await choose("Selected bay", "Left 1"); await button("Go to bay"); await sleep(4000);
  const z0 = +(await value("Front / back")); await dragBay("z"); const z1 = +(await value("Front / back"));
  check(Math.abs(z1 - z0) > 0.05, `bay dragged front/back with the mouse (${z0} → ${z1})`);
  await button("Add bay"); await button("Go to bay"); await sleep(4000);
  const x0 = +(await value("Left / right")); await dragBay("x"); const x1 = +(await value("Left / right"));
  check(Math.abs(x1 - x0) > 0.05, `bay dragged left/right with the mouse (${x0} → ${x1})`);
  // rotating the view across a bay wall must not count as clicking it
  await button("Camera"); await orbit(140, 0);
  check(await $(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Camera").getAttribute("aria-pressed") === "true"), "rotating the view does not jump to another tab");

  // 2. three camera positions from three different places
  for (const [name, bay, dx] of [["View A", "Left 1", 90], ["View B", "Right 2", -90], ["View C", "Left 3", 50]]) {
    await button("Bays"); await choose("Selected bay", bay); await button("Go to bay"); await sleep(3500);
    await button("Camera"); await orbit(dx, 10); await button("Save current view as new position"); await rename(name);
  }
  await button("Save draft"); await status("Draft saved");
  const saved = await call("GET", "camera_stops?name=like.View*&order=name");
  const [A, B, C] = saved.map(pos);
  check(saved.length === 3 && !near(A, B, 1) && !near(B, C, 1) && !near(A, C, 1), `three distinct views saved (${[A, B, C].map((p) => p.join("/")).join("  ")})`);

  // 3. preview moves between different saved positions
  await button("Moves & tour");
  for (const [from, to, P, Q] of [["View A", "View B", A, B], ["View B", "View C", B, C]]) {
    await button("Add transition"); await choose("From", from, true); await choose("To", to, true);
    const slider = await field("Duration (ms)", true); await slider.focus(); await page.keyboard.press("End"); await sleep(400);
    await page.evaluate(() => scrollTo(0, 0)); await button("Preview move", true);
    const path = await record(11000);
    const moving = path.filter((p) => !near(p, P) && !near(p, Q)).length;
    check(path.some((p) => near(p, P)) && near(path.at(-1), Q) && moving > 2, `preview ${from} → ${to}: starts at ${from}, passes ${moving} in-between frames, ends at ${to}`);
  }

  // 4. tour preview across three stops
  for (const n of ["View A", "View B", "View C"]) await choose("Add step", "Camera: " + n);
  await button("Play camera tour"); const tour = await record(26000);
  const at = [A, B, C].map((p) => tour.findIndex((c) => near(c, p)));
  check(at.every((i) => i >= 0) && at[0] < at[1] && at[1] < at[2], `tour preview visits View A, View B, View C in order (samples ${at.join(", ")})`);

  // 5. save, reload the page, everything still there
  await button("Save draft"); await status("Draft saved");
  await openEditor();
  await button("Bays"); await choose("Selected bay", "Left 1"); check(+(await value("Front / back")) === z1, "after reload: dragged front/back position kept");
  await choose("Selected bay", "Bay 7"); check(+(await value("Left / right")) === x1, "after reload: dragged left/right position kept");
  await button("Camera");
  const names = await $(() => [...document.querySelectorAll('[aria-label="Position name"]')].map((e) => e.value));
  check(["View A", "View B", "View C"].every((n) => names.includes(n)), "after reload: saved camera positions listed");
  for (const [n, P] of [["View B", B], ["View C", C]]) {
    const go = await find((name) => [...document.querySelectorAll('[aria-label="Position name"]')].find((e) => e.value === name).parentElement.querySelector("button"), n);
    await go.click(); await page.waitForFunction((q) => window.__camera && Math.hypot(...window.__camera.map((v, i) => v - q[i])) < 0.08, { timeout: 25000 }, P).catch(() => {}); check(near(await camera(), P), `after reload: “Go” flies to the saved ${n}`);
  }
  await button("Moves & tour");
  const steps = () => $(() => [...document.querySelectorAll("p")].map((p) => p.textContent).filter((t) => /^\d\. /.test(t)).join(" | "));
  check((await steps()) === "1. View A | 2. View B | 3. View C", "after reload: tour sequence kept in order");
  check((await call("GET", "camera_transitions?select=id")).length === 2, "after reload: both transitions kept");

  // 6. cancel returns to the last saved state
  await button("Camera"); await rename("Temporary name"); await button("Bays"); await choose("Selected bay", "Left 1"); await button("Go to bay"); await sleep(4000); await dragBay("z");
  check(+(await value("Front / back")) !== z1, "a further unsaved drag is in place before cancelling");
  await button("Cancel"); await choose("Selected bay", "Left 1");
  check(+(await value("Front / back")) === z1, "Cancel restores the last saved bay position");
  await button("Camera");
  check(!(await $(() => [...document.querySelectorAll('[aria-label="Position name"]')].some((e) => e.value === "Temporary name"))), "Cancel restores the last saved names");
  check(+(await call("GET", "bays?id=eq." + bayId))[0].pos_z === z1, "cancelled changes never reached the database");

  // 7. draft stays private, publish makes it public
  const live = () => call("POST", "rpc/get_published_site", {});
  let doc = await live();
  check(!doc.cameraStops.some((c) => c.name.startsWith("View")) && !doc.tourSteps.length && +doc.bays.find((b) => b.id === bayId).pos_z === 2, "Save draft did not change the public site");
  await button("Save & publish"); await status("Published"); doc = await live();
  check(doc.cameraStops.filter((c) => c.name.startsWith("View")).length === 3 && doc.tourSteps.length === 3 && +doc.bays.find((b) => b.id === bayId).pos_z === z1, "Save & publish changed the public site");
  await restart(); await page.setViewport({ width: 1280, height: 800 }); await page.goto(APP + "/en", { waitUntil: "load", timeout: 90000 });
  await page.waitForFunction(() => document.querySelector(".sr-root[data-mode]") && !document.querySelector("[data-veil]"), { timeout: 90000 });
  await page.click('[data-act="tour"]'); const pub = await record(30000);
  const order = [A, B, C].map((p) => pub.findIndex((c) => near(c, p)));
  check(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], `visitor's Auto tour visits the three published views in order (samples ${order.join(", ")})`);
} catch (e) { console.log("FAIL crashed:", e.message, errors.slice(0, 3)); failed++; }
await finish();
