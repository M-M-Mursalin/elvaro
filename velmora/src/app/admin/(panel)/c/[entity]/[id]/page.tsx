import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { entities } from "@/lib/catalog";
import { duplicate, move } from "../../actions";
import { unpublishItem } from "../../../publishing/actions";
import { Notice, RecordForm, Variants } from "../../parts";

export default async function Edit({ params, searchParams }: { params: Promise<{ entity: string; id: string }>;
  searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const { entity, id } = await params;
  const e = entities[entity];
  if (!e?.label) notFound();
  const { data: row } = await db.from(e.table).select("*").eq("id", id).maybeSingle();
  if (!row) notFound();
  const back = `/admin/c/${entity}/${id}`;
  return (
    <div className="space-y-6">
      <Link href={`/admin/c/${entity === "option_values" ? "option_types" : entity}`} className="underline">← Back</Link>
      <h1 className="text-2xl font-semibold">{row[e.label]}</h1>
      <Notice {...await searchParams} />
      {["products", "outfits", "pages"].includes(entity) && (
        <form action={unpublishItem} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="kind" value={entity} /><input type="hidden" name="id" value={id} />
          <button className="bg-amber-700">Unpublish now</button>
          <span className="text-sm">Takes it off the live site without publishing other drafts. Other edits go live from <Link href="/admin/publishing" className="underline">Publishing</Link>.</span>
        </form>
      )}
      <RecordForm name={entity} row={row} back={back} open />
      {entity === "products" && <Variants product={id} back={back} />}
      {e.children?.map(async ([child, fk]) => {
        const { data } = await db.from(entities[child].table).select("*").eq(fk, id).order(["product_color_media", "seo", "lights", "camera_transitions"].includes(child) ? "id" : "sort_order");
        return (
          <section key={child} className="space-y-3">
            <h2 className="text-lg font-semibold">{entities[child].title}</h2>
            {[...(data ?? []), ...(child === "seo" && data?.length ? [] : [undefined])].map((r) => (
              <div key={r?.id ?? `new-${data?.length}`} className="rounded-lg bg-white p-3 shadow-sm">
                <RecordForm name={child} row={r} back={back} fixed={{ [fk]: id }} />
                {r && child === "page_sections" && (
                  <div className="mt-2 flex gap-2">
                    {([["up", "↑ Move up"], ["down", "↓ Move down"]] as const).map(([dir, text]) => (
                      <form key={dir} action={move}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="page" value={id} />
                        <input type="hidden" name="dir" value={dir} /><button>{text}</button></form>
                    ))}
                    <form action={duplicate}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="page" value={id} /><button>Duplicate</button></form>
                  </div>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
