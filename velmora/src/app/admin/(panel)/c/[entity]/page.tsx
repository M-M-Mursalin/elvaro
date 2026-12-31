import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { entities } from "@/lib/catalog";
import { Notice, RecordForm } from "../parts";

const top = ["products", "categories", "option_types", "outfit_collections", "outfits", "bays", "pages", "navigation_items", "environments", "animation_settings", "shipping_methods", "coupons"];

export default async function List({ params, searchParams }: { params: Promise<{ entity: string }>;
  searchParams: Promise<{ q?: string; page?: string; error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const { entity } = await params;
  if (!top.includes(entity)) notFound();
  const { q = "", page = "1", ...note } = await searchParams;
  const e = entities[entity], label = e.label!, n = Math.max(1, Number(page) || 1);
  let query = db.from(e.table).select("*", { count: "exact" }).order(entity === "pages" ? "title" : entity === "animation_settings" ? "key" : entity === "coupons" ? "code" : "sort_order").order(label).range((n - 1) * 50, n * 50 - 1);
  if (q) query = query.ilike(label, `%${q}%`);
  const [{ data, count }, { data: site }] = await Promise.all([query, db.rpc("get_published_site")]);
  const live = new Set<string>((site?.[entity] ?? []).map((x: { id: string }) => x.id));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{e.title}</h1>
      <Notice {...note} />
      {entity !== "animation_settings" && <details className="rounded-lg bg-white p-3"><summary>Add new</summary>
        <RecordForm name={entity} back={`/admin/c/${entity}`} open />
      </details>}
      <form className="flex max-w-md gap-2"><input name="q" defaultValue={q} placeholder="Search" /><button>Search</button></form>
      <ul className="divide-y rounded-lg bg-white">
        {data?.map((r) => (
          <li key={r.id} className="flex justify-between gap-3 p-3">
            <Link href={`/admin/c/${entity}/${r.id}`} className="underline">{r[label]}</Link>
            <span className="text-sm text-stone-500">
              {[["products", "outfits", "pages"].includes(entity) && (live.has(r.id) ? "Live" : "Not live"), r.is_enabled === false && "Hidden", r.is_featured && "Featured", r.is_new_arrival && "New", r.sort_order !== undefined && `#${r.sort_order}`].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
      {!data?.length && <p>Nothing here yet.</p>}
      <div className="flex gap-4">
        {n > 1 && <Link href={{ query: { q, page: n - 1 } }}>Previous</Link>}
        {n * 50 < (count ?? 0) && <Link href={{ query: { q, page: n + 1 } }}>Next</Link>}
      </div>
    </div>
  );
}
