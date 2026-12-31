import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { RESOURCES } from "@/lib/admin/resources";
import { loadOptions } from "@/lib/admin/options";
import { RecordForm } from "@/components/admin/RecordForm";
import { Title } from "@/components/admin/ui";
import { dateTime } from "@/lib/format";

export default async function Edit({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource, id } = await params;
  const r = Object.hasOwn(RESOURCES, resource) ? RESOURCES[resource] : null;
  if (!r) notFound();
  await requireStaff(r.permission);
  const db = await userClient();
  const isNew = id === "new";
  if (isNew && r.create === false) notFound();
  let row: Record<string, unknown> = isNew ? { active: true, visible: true, status: r.fields.find((x) => x.name === "status")?.options?.[0][0] } : {};
  if (!isNew) {
    const { data } = await db.from(r.table).select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    row = data;
  }
  const spots = resource === "looks" && !isNew ? (await db.from("look_hotspots").select("product_id, x, y").eq("look_id", id).order("sort")).data ?? [] : [];
  const products = resource === "looks" ? (await db.from("products").select("id, name").order("name")).data ?? [] : [];
  const readOnly = Object.entries(row).filter(([k, v]) => !r.fields.some((x) => x.name === k) && !["id", "user_id", "product_id"].includes(k) && v !== "" && v !== null);
  return (
    <>
      <Title actions={<Link className="a-btn" href={`/admin/${resource}`}>Back to {r.title.toLowerCase()}</Link>}>{isNew ? `New ${r.one}` : `Edit ${r.one}`}</Title>
      <div className="grid max-w-5xl gap-4">
        {!isNew && ["reviews", "returns", "messages"].includes(resource) && (
          <section className="a-card"><dl className="grid gap-2 md:grid-cols-2">{readOnly.map(([k, v]) => <div key={k}><dt className="a-label !mb-0">{k.replace(/_/g, " ")}</dt><dd className="whitespace-pre-wrap">{k.endsWith("_at") ? dateTime(String(v)) : k === "order_id" ? <Link className="underline" href={`/admin/orders/${v}`}>View order</Link> : String(v)}</dd></div>)}</dl></section>
        )}
        <RecordForm resource={resource} id={isNew ? null : id} initial={row} options={await loadOptions()} hotspots={spots.map((s) => ({ product_id: s.product_id, x: Number(s.x), y: Number(s.y) }))} products={products.map((p) => [p.id, p.name])} />
      </div>
    </>
  );
}
