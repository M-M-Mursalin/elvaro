import "server-only";
import { getSettings } from "../data";
import { SITE_URL } from "../env";
import { money } from "../format";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function send(to: string, subject: string, html: string) {
  if (!emailConfigured() || !to) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html }),
  });
  if (!res.ok) console.error("Email send failed", res.status, await res.text());
}

export async function notifyOrder(o: { id: string; number: string; token: string; total: number }, email: string, name: string) {
  const { notifications: n, brand, store } = await getSettings();
  const link = `${SITE_URL}/order/${o.id}?token=${o.token}`;
  const jobs: Promise<void>[] = [];
  if (n.emailCustomer) jobs.push(send(email, `${brand.name} order ${o.number}`, `<p>Hi ${esc(name)},</p><p>We received your order <b>${o.number}</b> (${money(o.total, store.currency)}).</p><p><a href="${link}">View your order</a></p>`));
  if (n.emailAdmin && n.adminEmail) jobs.push(send(n.adminEmail, `New order ${o.number}`, `<p>${esc(name)} placed ${o.number} for ${money(o.total, store.currency)}.</p><p><a href="${SITE_URL}/admin/orders/${o.id}">Open in admin</a></p>`));
  await Promise.allSettled(jobs);
}
