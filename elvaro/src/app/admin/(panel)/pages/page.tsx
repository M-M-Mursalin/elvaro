import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { NewPage, DeletePage } from "@/components/admin/PageControls";
import { Badge, Title } from "@/components/admin/ui";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Pages" };
export default async function Pages() {
  await requireStaff("content");
  const db = await userClient();
  const [{ data: drafts }, { data: live }] = await Promise.all([
    db.from("content_drafts").select("key, data, publish_at, updated_at").like("key", "page:%"),
    db.from("content_published").select("key, data").like("key", "page:%"),
  ]);
  const keys = [...new Set([...(drafts ?? []), ...(live ?? [])].map((r) => r.key))].sort((a, b) => (a === "page:home" ? -1 : b === "page:home" ? 1 : a.localeCompare(b)));
  return (
    <>
      <Title sub="Build the homepage, policy pages and landing pages from sections.">Pages &amp; builder</Title>
      <NewPage />
      <div className="a-card mt-4 overflow-x-auto"><table className="a-table"><thead><tr><th>Page</th><th>Address</th><th>State</th><th>Edited</th><th /></tr></thead><tbody>
        {keys.map((k) => {
          const slug = k.slice(5), d = drafts?.find((x) => x.key === k), l = live?.find((x) => x.key === k);
          const href = slug === "home" ? "/" : `/${slug}`;
          return <tr key={k}>
            <td><Link className="font-semibold underline" href={`/admin/pages/${slug}`}>{(d?.data as { title?: string })?.title ?? (l?.data as { title?: string })?.title ?? slug}</Link></td>
            <td>{l ? <a href={href} target="_blank" className="underline">{href}</a> : href}</td>
            <td><Badge v={d?.publish_at ? "scheduled" : l ? "published" : "draft"} /></td>
            <td>{d ? dateTime(d.updated_at) : "—"}</td>
            <td className="text-right">{slug !== "home" && <DeletePage slug={slug} />}</td>
          </tr>;
        })}
      </tbody></table></div>
    </>
  );
}
