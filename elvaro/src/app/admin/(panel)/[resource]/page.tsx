import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { RESOURCES } from "@/lib/admin/resources";
import { Badge, Empty, Pager, Title } from "@/components/admin/ui";
import { dateTime, money } from "@/lib/format";

type Props = { params: Promise<{ resource: string }>; searchParams: Promise<{ q?: string; page?: string }> };
export async function generateMetadata({ params }: Props) { return { title: RESOURCES[(await params).resource]?.title }; }

export default async function List({ params, searchParams }: Props) {
  const { resource } = await params;
  const r = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : null;
  if (!r) notFound();
  await requireStaff(r.permission);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").replace(/[%,()"\\*]/g, " ").trim().slice(0, 60);
  let query = (await userClient()).from(r.table).select("*", { count: "exact" }).order(r.order[0], { ascending: r.order[1] }).range((page - 1) * 30, page * 30 - 1);
  if (q) query = query.or(r.search.map((c) => `${c}.ilike.%${q}%`).join(","));
  const { data, count, error } = await query;
  const show = (col: string, v: unknown) => {
    if (v === null || v === undefined || v === "") return "—";
    if (["status", "type"].includes(col) || typeof v === "boolean") return <Badge v={v as string} />;
    if (col.endsWith("_at")) return dateTime(String(v));
    if (["fee", "free_over", "refund_amount"].includes(col)) return money(Number(v));
    return String(v).slice(0, 80);
  };
  return (
    <>
      <Title sub={r.help} actions={r.create !== false && <Link className="a-btn a-primary" href={`/admin/${resource}/new`}>Add {r.one}</Link>}>{r.title}</Title>
      <div className="a-card overflow-x-auto">
        <form className="mb-3 flex max-w-sm gap-2"><input className="a-input" name="q" defaultValue={q} placeholder="Search" aria-label="Search" /><button className="a-btn">Search</button></form>
        {error ? <p className="a-danger">{error.message}</p> : !data?.length ? <Empty>Nothing here yet.</Empty> : (
          <table className="a-table"><thead><tr>{r.columns.map((c) => <th key={c}>{c.replace(/_/g, " ")}</th>)}<th /></tr></thead>
            <tbody>{data.map((row) => <tr key={row.id}>{r.columns.map((c) => <td key={c}>{show(c, row[c])}</td>)}<td className="text-right"><Link className="a-btn a-icon" href={`/admin/${resource}/${row.id}`}>Open</Link></td></tr>)}</tbody></table>
        )}
        <Pager page={page} total={count ?? 0} per={30} base={q ? { q } : {}} />
      </div>
    </>
  );
}
