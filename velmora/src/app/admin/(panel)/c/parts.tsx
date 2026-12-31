import { requireAdmin } from "@/lib/auth";
import { entities, labelColumn, messages } from "@/lib/catalog";
import { adjustStock, destroy, save, saveVariant } from "./actions";
import { Form } from "./ui";

type Row = Record<string, any>;
const box = "rounded border border-stone-300 bg-white p-2 w-full";

export function Notice({ error, saved }: { error?: string; saved?: string }) {
  if (error) return <p role="alert" className="text-red-700">{messages[error] ?? "Could not save. Please try again."}</p>;
  return saved ? <p role="status" className="text-emerald-800">Saved.</p> : null;
}

export async function RecordForm({ name, row, back, fixed = {}, open }:
  { name: string; row?: Row; back: string; fixed?: Row; open?: boolean }) {
  const { db } = await requireAdmin();
  const e = entities[name];
  const options: Record<string, Row[]> = {};
  for (const f of e.fields) {
    if (f.n in fixed) continue;
    if (f.t === "ref") {
      let q = db.from(f.ref!).select("*").order(labelColumn[f.ref!]).limit(1000);
      if (f.n === "option_value_id") {
        const { data: color } = await db.from("option_types").select("id").eq("kind", "color");
        q = q.in("option_type_id", color?.map((c) => c.id) ?? []);
      }
      options[f.n] = (await q).data?.map((r) => ({ id: r.id, text: r[labelColumn[f.ref!]] })) ?? [];
    }
    if (f.t === "media" || f.t === "medias") {
      const { data } = await db.from("media_assets").select("id,file_name,path").eq("kind", f.ref === "video" ? "video" : "image").order("created_at", { ascending: false }).limit(1000);
      options[f.n] = data?.map((m) => ({ id: m.id, text: m.file_name, url: db.storage.from("media").getPublicUrl(m.path).data.publicUrl })) ?? [];
    }
  }
  const bnValue = (k: string) => (e.bnIn ? row?.i18n?.bn?.[e.bnIn]?.[k] : row?.i18n?.bn?.[k]);
  const fallback: Row = { scale: 1, width: 2, sort_order: 0, pos_y: 1.6, pos_z: 6, pos_x: 0, target_x: 0, target_y: 1.4, target_z: 0, fov: 50, intensity: 1,
    hold_ms: 800, duration_ms: 900, delay_ms: 0, exposure: 1, room_width: 8, room_depth: 16, room_height: 3.4,
    wall_color: "#eadbcb", floor_color: "#e6cfb4", wood_color: "#3d130f", curtain_color: "#10392b", color: "#fff1e0", button_label: "View product" };
  return (
    <div className="space-y-2">
      <Form key={JSON.stringify(row ?? null)} action={save} className="grid gap-3 md:grid-cols-2">
        <input type="hidden" name="entity" value={name} /><input type="hidden" name="back" value={back} />
        {row && <input type="hidden" name="id" value={row.id} />}{open && <input type="hidden" name="open" value="1" />}
        {e.fields.map((f) => {
          if (f.n in fixed) return <input key={f.n} type="hidden" name={f.n} value={fixed[f.n]} />;
          const stored = f.in ? row?.[f.in]?.[f.n] : row?.[f.n];
          const shown = stored != null && (f.t === "money" || f.t === "percent") ? stored / 100 : stored;
          const v = shown ?? (f.n === "is_enabled" ? ["bays", "outfit_collections", "page_sections", "navigation_items", "environments", "lights", "coupons"].includes(name) : fallback[f.n]) ?? (f.t === "medias" ? [] : "");
          if (f.t === "check") return <label key={f.n} className="flex gap-2"><input type="checkbox" name={f.n} defaultChecked={!!v} className="w-auto" />{f.l}</label>;
          const current = f.t === "media" ? options[f.n].find((o) => o.id === v) : undefined;
          return (
            <label key={f.n} className="block text-sm">{f.l}
              {f.t === "medias" ? (
                <select name={f.n} multiple size={5} defaultValue={v} className={box}>
                  {options[f.n].map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
                </select>
              ) : f.t === "area" ? <textarea name={f.n} defaultValue={v} rows={3} className={box} />
                : f.t === "ref" || f.t === "media" || f.t === "enum" ? (
                  <select name={f.n} defaultValue={v || (f.t === "enum" ? f.opt![0] : "")} required={f.req} className={box}>
                    {f.t !== "enum" && <option value="">—</option>}
                    {f.t === "enum" ? f.opt!.map((o) => <option key={o}>{o}</option>)
                      : options[f.n].map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
                  </select>
                ) : <input name={f.n} defaultValue={v} required={f.req} type={f.t === "num" ? "number" : "text"} step="any" />}
              {current && <img src={current.url} alt="" className="mt-1 h-20 object-contain" />}
            </label>
          );
        })}
        {e.bn?.map((k) => (
          <label key={k} className="block text-sm">{e.fields.find((f) => f.n === k)?.l} (বাংলা)
            {/description|body/.test(k) ? <textarea name={`bn_${k}`} lang="bn" rows={3} defaultValue={bnValue(k)} className={box} />
              : <input name={`bn_${k}`} lang="bn" defaultValue={bnValue(k)} />}
          </label>
        ))}
        <div className="md:col-span-2"><button>{row ? "Save" : "Add"}</button></div>
      </Form>
      {row && (
        <details><summary>Delete</summary>
          <Form action={destroy}>
            <input type="hidden" name="entity" value={name} /><input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="back" value={open ? `/admin/c/${name}` : back} />
            <button className="bg-red-700">Confirm delete</button>
          </Form>
        </details>
      )}
    </div>
  );
}

export function StockForm({ variant, stock, back }: { variant: string; stock?: Row; back: string }) {
  const low = stock && stock.on_hand - stock.reserved <= stock.low_stock_threshold;
  return (
    <Form key={JSON.stringify(stock)} action={adjustStock} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="variant" value={variant} /><input type="hidden" name="back" value={back} />
      <span className={low ? "font-semibold text-red-700" : ""}>In stock {stock?.on_hand ?? 0}, reserved {stock?.reserved ?? 0}</span>
      <input name="delta" type="number" step="1" placeholder="+10 or -2" required className="!w-28" aria-label="Stock change" />
      <input name="reason" placeholder="Reason" required className="!w-40" aria-label="Reason" />
      <button>Adjust stock</button>
    </Form>
  );
}

export async function Variants({ product, back }: { product: string; back: string }) {
  const { db } = await requireAdmin();
  const [{ data: variants }, { data: types }] = await Promise.all([
    db.from("product_variants").select("*, variant_option_values(option_value_id), variant_prices(*), inventory(*)").eq("product_id", product).order("sku"),
    db.from("option_types").select("*, option_values(id,label,sort_order)").order("sort_order"),
  ]);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Sizes, colors, prices and stock</h2>
      {[...(variants ?? []), null].map((v) => {
        const price = [v?.variant_prices].flat()[0];
        const chosen = new Set(v?.variant_option_values.map((x: Row) => x.option_value_id));
        return (
          <div key={v?.id ?? `new-${variants?.length}`} className="space-y-2 rounded-lg bg-white p-3 shadow-sm">
            <Form key={JSON.stringify(v)} action={saveVariant} className="grid items-end gap-2 md:grid-cols-6">
              <input type="hidden" name="id" value={v?.id ?? ""} /><input type="hidden" name="product_id" value={product} />
              <input type="hidden" name="back" value={back} />
              <label className="text-sm">SKU<input name="sku" defaultValue={v?.sku} required /></label>
              {types?.map((t) => (
                <label key={t.id} className="text-sm">{t.name}
                  <select name={`v_${t.id}`} defaultValue={t.option_values.find((o: Row) => chosen.has(o.id))?.id ?? ""} className={box}>
                    <option value="">—</option>
                    {t.option_values.sort((a: Row, b: Row) => a.sort_order - b.sort_order).map((o: Row) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
              ))}
              <label className="text-sm">Regular price ৳<input name="regular" inputMode="decimal" required defaultValue={price ? (price.compare_at_minor ?? price.price_minor) / 100 : ""} /></label>
              <label className="text-sm">Sale price ৳<input name="sale" inputMode="decimal" defaultValue={price?.compare_at_minor ? price.price_minor / 100 : ""} /></label>
              <label className="flex gap-1 text-sm"><input type="checkbox" name="active" defaultChecked={v?.is_active ?? true} className="w-auto" />Active</label>
              <button>{v ? "Save variant" : "Add variant"}</button>
            </Form>
            {v && <StockForm variant={v.id} stock={[v.inventory].flat()[0]} back={back} />}
            {v && (
              <details><summary className="text-sm">Delete variant</summary>
                <Form action={destroy}>
                  <input type="hidden" name="entity" value="variants" /><input type="hidden" name="id" value={v.id} />
                  <input type="hidden" name="back" value={back} /><button className="bg-red-700">Confirm delete</button>
                </Form>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
