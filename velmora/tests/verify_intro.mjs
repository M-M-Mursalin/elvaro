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

// samples what is on screen every 80 ms from the very first paint
const monitor = () => { window.__log = []; const vis = (s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).visibility !== "hidden"; };
  setInterval(() => { if (!document.querySelector(".sr-root")) return; window.__log.push({ t: Math.round(performance.now()), css: getComputedStyle(document.querySelector(".sr-root")).position === "relative", paint: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1), veil: !!document.querySelector("[data-veil]"), jacket: !!document.querySelector(".sr-intro"),
    header: vis("body > header"), hud: vis(".sr-hud"), badge: vis(".sr-badge") }); }, 80); };
try {
  const entrance = (await call("GET", "camera_stops?is_default=eq.true"))[0];
  for (const [name, w, h, mobile] of [["desktop", 1280, 800, false], ["mobile", 390, 844, true]]) {
    for (const how of ["finishes", "skipped"]) {
      await restart(); await page.setViewport({ width: w, height: h, isMobile: mobile, hasTouch: mobile });
      await page.evaluateOnNewDocument(monitor);
      await page.goto(APP + "/en", { waitUntil: "domcontentloaded", timeout: 90000 });
      await page.waitForSelector(".sr-intro", { timeout: 60000 });
      if (how === "skipped") { await sleep(600); await page.click(".sr-intro"); } // short pause so several samples exist; a screenshot here can outlast the intro
      else { await sleep(300); await page.screenshot({ path: `${shots}/${name}-during.png` }); }
      await page.waitForFunction(() => !document.querySelector("[data-veil]"), { timeout: 90000 }); await sleep(1500);
      const all = await $(() => window.__log);
      // samples taken before the stylesheet loads are not on screen: the browser cannot paint until it has
      const log = all.filter((x) => x.css);
      check(all.filter((x) => !x.css).every((x) => x.paint === -1), `${name}, intro ${how}: nothing was painted before the styles loaded`);
      const during = log.slice(0, log.findIndex((x) => !x.veil)), after = log.at(-1);
      const leaks = during.filter((x) => x.header || x.hud || x.badge).length;
      console.log("note", name, how, "samples", during.length, "leaks", leaks);
      check(during.length > 3 && leaks === 0, `${name}, intro ${how}: controls hidden in all ${during.length} samples taken during the intro`);
      check(after.header && after.hud && !after.jacket, `${name}, intro ${how}: controls visible afterwards`);
      await page.screenshot({ path: `${shots}/${name}-${how}-after.png` });
      if (how === "finishes") { const cam = await $(() => window.__camera);
        check(Math.abs(cam[2] - +entrance.pos_z) < 0.15, `${name}: controls appear only once the camera glide has arrived (z ${cam[2]})`); }
    }
  }
} catch (e) { console.log("FAIL crashed:", e.message, errors.slice(0, 3)); failed++; }
await finish();
