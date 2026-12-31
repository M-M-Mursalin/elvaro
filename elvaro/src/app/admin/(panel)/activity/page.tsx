import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { Empty, Pager, Title } from "@/components/admin/ui";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Activity log" };
export default async function Activity({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireStaff("logs");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { data, count } = await (await userClient()).from("admin_activity_logs").select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * 50, page * 50 - 1);
  return (
    <>
      <Title sub="Every change made in the admin. Entries cannot be edited.">Activity log</Title>
      <div className="a-card overflow-x-auto">
        {!data?.length ? <Empty>No activity yet.</Empty> : <table className="a-table"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Details</th></tr></thead><tbody>
          {data.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{dateTime(l.created_at)}</td><td>{l.actor_email}</td><td className="capitalize">{l.action}</td><td>{l.entity} <span className="text-xs text-[var(--a-muted)]">{l.entity_id}</span></td><td className="max-w-xs truncate text-xs">{l.details ? JSON.stringify(l.details) : ""}</td></tr>)}
        </tbody></table>}
        <Pager page={page} total={count ?? 0} per={50} base={{}} />
      </div>
    </>
  );
}
