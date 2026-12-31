import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMobile, DISTRICTS } from "../../src/lib/bd.ts";
import { money, slugify } from "../../src/lib/format.ts";
import { safePath } from "../../src/lib/safe-path.ts";
import { themeCss } from "../../src/lib/theme.ts";
import { segment } from "../../src/lib/admin/segments.ts";
import { theme, animation } from "../../src/lib/defaults.mjs";

test("Bangladesh mobile numbers", () => {
  for (const ok of ["01712345678", "+8801712345678", "8801912345678", "017-1234 5678"]) assert.match(normalizeMobile(ok) ?? "", /01[3-9]\d{8}$/, ok);
  for (const bad of ["01212345678", "0171234567", "+441234567890", ""]) assert.equal(normalizeMobile(bad), null, bad);
});
test("all 64 districts", () => assert.equal(new Set(DISTRICTS).size, 64));
test("money and slugs", () => {
  assert.equal(money(125000), "৳1,25,000");
  assert.equal(slugify("  Eid Drop — Édition 2 "), "eid-drop-edition-2");
});
test("redirects stay on this site", () => {
  assert.equal(safePath("/account/orders"), "/account/orders");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", null]) assert.equal(safePath(bad), "/account");
});
test("theme values cannot inject CSS", () => {
  const css = themeCss({ ...theme, bg: "red;}body{display:none", accent: "url(javascript:x)" }, 96, animation);
  assert.ok(!css.includes("display:none") && !css.includes("javascript"));
});
test("customer segments", () => {
  const now = new Date().toISOString(), old = "2020-01-01T00:00:00Z";
  assert.equal(segment(old, []).segment, "No orders");
  assert.equal(segment(now, []).segment, "New");
  assert.equal(segment(old, [{ total: 20000, status: "delivered", created_at: now }]).segment, "VIP");
  assert.equal(segment(old, [{ total: 500, status: "delivered", created_at: old }]).segment, "Inactive");
  assert.equal(segment(old, [{ total: 500, status: "cancelled", created_at: now }]).count, 0);
});
