import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { loadSetting } from "@/lib/admin/content";
import { SETTINGS } from "@/lib/admin/content-schema";
import { SettingEditor } from "@/components/admin/SettingEditor";
import { Badge, Title } from "@/components/admin/ui";
import { GATEWAYS } from "@/lib/server/payments";
import { SITE_URL } from "@/lib/env";

export const metadata = { title: "Settings" };
const TABS = ["store", "payments", "notifications", "i18n", "maintenance"];
export default async function Settings({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  // Language wording is content; the rest needs the settings permission.
  const wanted = (await searchParams).tab ?? "";
  const tab = TABS.includes(wanted) ? wanted : "store";
  await requireStaff(tab === "i18n" ? "content" : "settings");
  const { data, state } = await loadSetting(tab);
  const set = (k: string) => Boolean(process.env[k]);
  return (
    <>
      <Title actions={TABS.map((t) => <Link key={t} href={`?tab=${t}`} className={`a-btn ${t === tab ? "a-primary" : ""}`}>{SETTINGS[t].label}</Link>)}>Settings</Title>
      {tab === "payments" && (
        <section className="a-card mb-4 max-w-4xl">
          <h2 className="mb-1">Gateway credentials</h2>
          <p className="mb-2 text-[var(--a-muted)]">Secrets are read from server environment variables and are never stored in the database or shown here. An online method appears at checkout only when it is switched on below and fully configured. “Configured” does not mean tested: run a sandbox payment before going live.</p>
          <table className="a-table"><tbody>{Object.entries(GATEWAYS).filter(([id]) => id !== "cod").map(([id, g]) => (
            <tr key={id}><td className="font-semibold">{g.label}</td><td>{g.env.map((k) => <code key={k} className="mr-2 text-xs">{k} {set(k) ? "✓" : "✗"}</code>)}</td><td>{!g.start ? <Badge v="Adapter not built" /> : <Badge v={g.env.every(set) ? "configured" : "needs credentials"} />}</td></tr>
          ))}</tbody></table>
          <p className="mt-2 text-xs text-[var(--a-muted)]">Gateway callbacks use {SITE_URL}/api/payments/&lt;provider&gt;</p>
        </section>
      )}
      {tab === "notifications" && <p className="a-card mb-4 max-w-4xl">Order emails: {set("RESEND_API_KEY") && set("EMAIL_FROM") ? "sending is configured." : "not configured. Set RESEND_API_KEY and EMAIL_FROM; until then no order email is sent."}</p>}
      <SettingEditor key={tab} name={tab} initial={data} state={state} options={{}} />
    </>
  );
}
