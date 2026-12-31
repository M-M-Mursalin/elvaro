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
// Reproduces the skipped first view: frames stop for a moment (slow frame, hidden tab) while the tour's timers keep running.
try {
  const call = (method, path, body) => fetch(API + path, { method, body: body && JSON.stringify(body), headers: { authorization: "Bearer " + process.env.TOKEN, "content-type": "application/json", prefer: "return=representation" } })
    .then(async (r) => { const t = await r.text(); if (!r.ok) throw new Error(path + " " + t); return t ? JSON.parse(t) : null; });
  const views = [["A", [-2, 1.6, 4]], ["B", [2, 1.8, 1]], ["C", [-1, 2, -2]]];
  for (const [i, [name, p]] of views.entries()) {
    const [stop] = await call("POST", "camera_stops", { environment_id: process.env.ENV_ID, name, pos_x: p[0], pos_y: p[1], pos_z: p[2], target_x: 0, target_y: 1.4, target_z: -4, sort_order: i + 10 });
    await call("POST", "tour_steps", { environment_id: process.env.ENV_ID, action: "move", camera_stop_id: stop.id, hold_ms: 1200, sort_order: i });
  }
  await call("POST", "rpc/publish_site", {});
  const near = (c, p) => !!c && Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) < 0.08;
  for (const [label, hold] of [["no interruption", 0], ["frames stop for 3.5 s", 3500], ["frames stop for 8 s", 8000]]) {
    await restart(); await page.setViewport({ width: 960, height: 600 });
    await page.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = 0;
      window.requestAnimationFrame = (cb) => raf(function f(t) { performance.now() < window.__hold ? raf(f) : cb(t); }); });
    await page.goto(APP + "/en", { waitUntil: "load", timeout: 90000 });
    await page.waitForFunction(() => document.querySelector(".sr-root[data-mode]") && !document.querySelector("[data-veil]"), { timeout: 90000 }); await sleep(3000);
    await page.evaluate((ms) => { document.querySelector('[data-act="tour"]').click(); window.__hold = performance.now() + ms; }, hold);
    const seen = []; const end = Date.now() + 14000 + hold;
    while (Date.now() < end) { seen.push(await $(() => window.__camera)); await sleep(120); }
    const at = views.map(([, p]) => seen.findIndex((c) => near(c, p)));
    check(at.every((i) => i >= 0) && at[0] < at[1] && at[1] < at[2], `tour draws all three views in order, ${label} (first seen at samples ${at.join(", ")})`);
  }
  check(errors.length === 0, "no browser errors");
} catch (e) { console.log("FAIL crashed:", e.message, errors.slice(0, 3)); failed++; }
await browser.close(); process.exit(failed ? 1 : 0);
