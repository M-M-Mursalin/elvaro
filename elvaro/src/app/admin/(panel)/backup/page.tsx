import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { Title } from "@/components/admin/ui";

export const metadata = { title: "Backup" };
export default async function Backup() {
  await requireStaff("logs");
  return (
    <>
      <Title>Backup and maintenance</Title>
      <div className="grid max-w-3xl gap-4">
        <section className="a-card"><h2>Download a data export</h2><p className="my-2 text-[var(--a-muted)]">A JSON file with catalogue, content, orders and customer profiles. It contains personal data: store it securely. Passwords and uploaded image files are not included.</p><a download className="a-btn a-primary" href="/api/admin/export?type=backup">Download backup</a></section>
        <section className="a-card"><h2>Full database backups</h2><p className="mt-2 text-[var(--a-muted)]">Use Supabase’s scheduled backups or <code>pg_dump</code> for restorable database backups. Restoring from this page is deliberately not offered. See README.md.</p></section>
        <section className="a-card"><h2>Maintenance mode</h2><p className="my-2 text-[var(--a-muted)]">Show visitors a notice while you work. Staff can still browse the store.</p><Link className="a-btn" href="/admin/settings?tab=maintenance">Open setting</Link></section>
      </div>
    </>
  );
}
