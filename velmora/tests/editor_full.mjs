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
try {
  const call = async (method, path, body) => { const r = await fetch(API + path, { method, body: body && JSON.stringify(body), headers: { authorization: "Bearer " + process.env.TOKEN, "content-type": "application/json" } });
    if (!r.ok) throw new Error(path + " " + r.status); const t = await r.text(); return t ? JSON.parse(t) : null; };
  const click = async (text, last) => { await page.evaluate((t, l) => { const all = [...document.querySelectorAll("button")].filter((x) => x.textContent.trim() === t && !x.disabled); const b = l ? all.pop() : all[0]; if (!b) throw new Error("no button " + t); b.click(); }, text, !!last); await sleep(700); };
  const input = async (label, value, last) => { await page.evaluate((l, v, z) => { const all = [...document.querySelectorAll(`[aria-label="${l}"]`)]; const el = z ? all.pop() : all[0];
    const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }, label, String(value), !!last); await sleep(700); };
  const option = (label, text) => page.evaluate((l, t) => [...document.querySelector(`[aria-label="${l}"]`).options].find((o) => o.text.startsWith(t)).value, label, text);
  const status = (text) => page.waitForFunction((t) => document.querySelector('[role="status"]')?.textContent.includes(t), { timeout: 60000 }, text);
  const hidden = (sel) => page.evaluate((s) => { const el = document.querySelector(s); return !!el && getComputedStyle(el).visibility === "hidden"; }, sel);

  // visitor: nothing but the jacket and Skip during the intro
  await page.setViewport({ width: 960, height: 600 });
  await page.goto(APP + "/en", { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector(".sr-intro", { timeout: 60000 });
  check((await hidden("body > header")) && (await hidden(".sr-hud")) && !(await hidden(".sr-intro")), "header and navigation are hidden during the intro; Skip is shown");
  await tap(".sr-intro"); await sleep(1500);
  check(!(await hidden("body > header")) && !(await hidden(".sr-hud")) && !(await page.$(".sr-intro")), "controls appear as soon as the intro is skipped");
  await restart(); await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
  await page.goto(APP + "/en", { waitUntil: "load", timeout: 90000 });
  await page.waitForFunction(() => document.querySelector(".sr-root[data-mode]") && !document.querySelector("[data-veil]"), { timeout: 90000 });
  check(!(await hidden("body > header")) && !(await hidden(".sr-hud")), "controls appear after the intro finishes by itself");
  await tap('[data-act="fitting"]'); await sleep(3000);
  check(await $(() => document.querySelector("[data-paused]").dataset.paused === "true"), "3D drawing pauses behind the fitting room");

  await restart(); await page.setCookie({ name: "sb-127-auth-token", value: process.env.COOKIE, domain: "localhost" });
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto(APP + "/admin/editor", { waitUntil: "load", timeout: 90000 });
  await page.waitForSelector("canvas", { timeout: 60000 }); await sleep(5000);
  const bayId = (await call("GET", "bays?name=eq.Left%201"))[0].id;

  // drag a bay with its arrow
  await click("Bays"); await input("Selected bay", bayId); await click("Go to bay"); await sleep(4000);
  await click("Camera"); await sleep(300); await click("Bays");
  // from in front of a side bay, "Front / back" is the arrow that runs across the screen
  const before = await page.$eval('[aria-label="Front / back"]', (e) => +e.value);
  await page.waitForFunction(() => window.__gizmo?.z, { timeout: 30000 });
  const box = await (await page.$("canvas")).boundingBox(); const g = (await $(() => window.__gizmo)).z;
  const [x0, y0] = [box.x + g.grab[0], box.y + g.grab[1]], [x1, y1] = [box.x + g.far[0], box.y + g.far[1]], len = Math.hypot(x1 - x0, y1 - y0) || 1;
  await page.mouse.move(x0, y0); await sleep(1500); await page.mouse.down(); await sleep(800);
  await page.mouse.move(x0 + ((x1 - x0) / len) * 60, y0 + ((y1 - y0) / len) * 60, { steps: 3 }); await sleep(1500); await page.mouse.up(); await sleep(1000);
  const after = await page.$eval('[aria-label="Front / back"]', (e) => +e.value);
  check(Math.abs(after - before) > 0.05, `dragging the arrow moves the bay (${before} to ${after})`);
  // a brand-new bay is usable before saving
  const cam = await $(() => window.__camera);
  await click("Add bay"); await input("Front / back", -6); await click("Go to bay"); await sleep(5000);
  check(JSON.stringify(cam) !== JSON.stringify(await $(() => window.__camera)), "a newly added bay appears in the preview and can be visited");
  await click("Delete bay"); await input("Selected bay", bayId);

  // product positioning
  await click("Products");
  const product = await option("Add a product", "Forest Tee"); await input("Add a product", product);
  await input("Move sideways", 0.4, true); await input("Move up / down", -0.2, true); await input("Size", 1.3, true); await input("Turn", 20, true);
  // lighting
  await click("Look & lights"); await click("Add light (replaces built-in lighting)");
  await input("Light type", "spot"); await input("Intensity", 7.5); await input("Height", 3); await tap('[aria-label="Casts shadows"]'); await sleep(500);
  // camera views: create, rename, update, reorder, delete
  await click("Camera"); await click("Save current view as new position"); await input("Position name", "Alpha", true);
  await click("Save current view as new position"); await input("Position name", "Beta", true);
  await input("Field of view (zoom)", 35); await sleep(2500); await click("Update from view", true); await click("↑", true);
  await click("Save current view as new position"); await input("Position name", "Temp", true); await click("Delete", true);
  // tour and movement preview
  await click("Moves & tour"); await click("Add transition"); await input("Duration (ms)", 1200);
  const alpha = await option("Add step", "Camera: Alpha"), beta = await option("Add step", "Camera: Beta"), look = await option("Add step", "Outfit: Look One");
  for (const v of [alpha, beta, look]) await input("Add step", v);
  await input("Pause (ms)", 500); await click("↓"); await click("Remove", true);
  await click("Bays"); await click("Go to bay"); await sleep(5000); await click("Moves & tour");
  const cam0 = await $(() => window.__camera);
  await click("Preview move"); await sleep(6000);
  check(JSON.stringify(cam0) !== JSON.stringify(await $(() => window.__camera)), "preview move flies the camera");
  await click("Bays"); await click("Go to bay"); await sleep(5000); await click("Moves & tour");
  const cam1 = await $(() => window.__camera);
  await click("Play camera tour"); await sleep(8000);
  check(JSON.stringify(cam1) !== JSON.stringify(await $(() => window.__camera)), "camera tour preview plays");

  await click("Save draft"); await status("Draft saved");
  const bay = (await call("GET", "bays?id=eq." + bayId))[0];
  check(Math.abs(+bay.pos_z - after) < 0.01, "dragged bay position is saved");
  const pl = (await call("GET", `placements?bay_id=eq.${bayId}&product_id=eq.${product}`))[0];
  check(pl && +pl.offset_x === 0.4 && +pl.offset_y === -0.2 && +pl.scale === 1.3 && +pl.rotation_y === 20, "product added and positioned");
  const light = (await call("GET", "lights?select=*"))[0];
  check(light && light.type === "spot" && +light.intensity === 7.5 && +light.pos_y === 3 && light.cast_shadow, "light added and adjusted");
  const cams = await call("GET", "camera_stops?select=name,fov,sort_order&order=sort_order");
  const names = cams.map((c) => c.name);
  check(!names.includes("Temp") && names.indexOf("Beta") < names.indexOf("Alpha") && Math.round(+cams.find((c) => c.name === "Beta").fov) === 35, "camera views renamed, updated, reordered and deleted");
  const steps = await call("GET", "tour_steps?select=action,hold_ms&order=sort_order");
  check(steps.length === 2 && steps.every((s) => s.action === "move"), "tour steps added, reordered and removed");
  check(!(await call("POST", "rpc/get_published_site", {})).lights.length, "draft stays private until published");
  await click("Save & publish"); await sleep(500);
  if (await page.$eval("body", (b) => [...b.querySelectorAll("button")].some((x) => x.textContent === "Save & publish" && !x.disabled))) await status("Published");
  const live = await call("POST", "rpc/get_published_site", {});
  check(live.lights.length === 1 && live.tourSteps.length === 2 && live.placements.some((p) => p.id === pl.id), "save and publish makes all of it live");
  check(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
} catch (e) { console.log("FAIL crashed:", e.message, errors.slice(0, 3)); failed++; }
await browser.close(); process.exit(failed ? 1 : 0);
