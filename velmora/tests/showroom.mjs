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
  await open("/en");
  check(await $(() => !!document.querySelector("canvas")), "3D canvas renders and intro finishes");
  await page.screenshot({ path: shots + "/1-entrance.png" });
  const before = await $(() => window.__camera);
  await tap('[data-act="next"]'); await sleep(2500);
  check((await stop()) === "Left 1" && JSON.stringify(await $(() => window.__camera)) !== JSON.stringify(before), "camera moves to the first bay");
  await page.screenshot({ path: shots + "/2-bay.png" });
  const box = await (await page.$("canvas")).boundingBox();
  let hit = false;
  for (const [fx, fy] of [[0.38, 0.5], [0.62, 0.5], [0.4, 0.6], [0.6, 0.4]]) {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await sleep(800);
    if ((hit = await $(() => !!document.querySelector(".sr-panel")))) break;
  }
  check(hit, "clicking a garment in 3D opens its details");
  if (!hit) await chip("Zip Jacket");
  await page.waitForSelector(".sr-panel");
  check(await $(() => /৳/.test(document.querySelector("[data-price]")?.textContent)), "live BDT price shown");
  await $(() => [...document.querySelectorAll(".sr-option")].find((b) => b.textContent === "L").click()); await sleep(200);
  check(await $(() => document.querySelector("[data-price]").textContent.includes("1,990")), "size selection changes the price");
  await tap('[data-act="rotate"]'); await sleep(1800);
  check(await $(() => document.querySelector(".sr-photo").dataset.side === "back"), "garment rotates to its back");
  await page.screenshot({ path: shots + "/3-product.png" });
  await tap('[data-act="add"]'); await sleep(2000);
  check(await $(() => !!document.querySelector('[aria-label="Cart"] [data-line]') && document.body.textContent.includes("Cart: 1")), "add to cart works from the showroom and opens the cart");
  await tap('.sr-panel [aria-label="Close"]');
  await tap('[data-act="tour"]'); const a = await stop(); await sleep(4500);
  check((await stop()) !== a, "automatic tour moves the camera");
  await tap('[data-act="tour"]');
  await tap('[data-act="fitting"]'); await sleep(200);
  check(await $(() => document.querySelector(".sr-curtain").classList.contains("closed")), "curtain closes");
  await sleep(2200);
  check(await $(() => !document.querySelector(".sr-curtain").classList.contains("closed") && document.querySelector(".sr-model")?.alt === "Look One"), "curtain opens on the fitting room");
  await page.screenshot({ path: shots + "/4-fitting.png" });
  await tap('.sr-grid button[aria-label="Look Two"]'); await sleep(2400);
  check(await $(() => document.querySelector(".sr-model").alt === "Look Two"), "outfit switches behind the curtain");
  await restart();
  await open("/en", 390, 800);
  check(await $(() => document.documentElement.scrollWidth <= window.innerWidth && !!document.querySelector("canvas")), "mobile: 3D fits without sideways scroll");
  await page.screenshot({ path: shots + "/5-mobile.png" });
  await tap('[data-act="fitting"]'); await sleep(2500);
  await page.screenshot({ path: shots + "/6-mobile-fitting.png" });
  check(await $(() => document.querySelector(".sr-model").getBoundingClientRect().height > 250), "mobile: model is clearly visible");
  await restart();
  await open("/bn?simple=1");
  check(await $(() => document.querySelector(".sr-root").dataset.mode === "simple" && !document.querySelector("canvas") && document.body.textContent.includes("জিপ জ্যাকেট")), "simple fallback works, with Bengali names");
  // draft versus published, and camera settings persisting
  const call = (method, path, body) => fetch(API + path, { method, body: JSON.stringify(body), headers: { authorization: "Bearer " + process.env.TOKEN, "content-type": "application/json" } }).then((r) => { if (!r.ok) throw new Error(path + " " + r.status); });
  await call("POST", "camera_stops", { environment_id: process.env.ENV_ID, name: "Custom entrance", pos_x: 1, pos_y: 2, pos_z: 6, target_x: 0, target_y: 1, target_z: 0, is_default: true });
  await call("PATCH", "products?id=eq." + process.env.PRODUCT, { name: "Draft Name" });
  await open("/en");
  check((await stop()) !== "Custom entrance" && !(await $(() => document.body.innerHTML.includes("Draft Name"))), "draft camera and product changes stay private");
  check(errors.length === 0, "no browser errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
} catch (e) { console.log("FAIL crashed:", e.message, errors.slice(0, 3)); failed++; }
await browser.close(); process.exit(failed ? 1 : 0);
