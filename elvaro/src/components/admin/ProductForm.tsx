"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteProduct, duplicateProduct, saveProduct, type ProductInput } from "@/app/admin/actions";
import { ImagePicker, Reorder } from "./Fields";

type Draft = Omit<ProductInput, "price"> & { price: number | null };
type Variant = Draft["variants"][number];

export function ProductForm({ id, initial, categories, collections }: { id: string | null; initial: Draft; categories: { id: string; name: string }[]; collections: { id: string; name: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [tags, setTags] = useState(initial.tags.join(", "));
  const [bulk, setBulk] = useState({ sizes: "S, M, L, XL", color: "Black", hex: "#1b1616", stock: 10 });
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [busy, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, x: Draft[K]) => setV((s) => ({ ...s, [k]: x }));
  const input = (k: "name" | "name_bn" | "slug" | "sku" | "material" | "seo_title", label: string) => <label className="block"><span className="a-label">{label}</span><input className="a-input" value={v[k]} onChange={(e) => set(k, e.target.value)} /></label>;
  const area = (k: "description" | "description_bn" | "seo_description", label: string) => <label className="block"><span className="a-label">{label}</span><textarea className="a-input" rows={3} value={v[k]} onChange={(e) => set(k, e.target.value)} /></label>;
  const price = (k: "price" | "sale_price", label: string) => <label className="block"><span className="a-label">{label}</span><input className="a-input" type="number" min="0" step="0.01" value={v[k] ?? ""} onChange={(e) => set(k, e.target.value === "" ? null : Number(e.target.value))} /></label>;
  const variant = (i: number, patch: Partial<Variant>) => set("variants", v.variants.map((x, n) => (n === i ? { ...x, ...patch } : x)));

  function generate() {
    const base = (v.sku || v.name).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "SKU";
    const add = bulk.sizes.split(",").map((s) => s.trim()).filter((s) => s && !v.variants.some((x) => x.size === s && x.color === bulk.color))
      .map((size) => ({ size, color: bulk.color, color_hex: bulk.hex, sku: `${base}-${bulk.color.slice(0, 3).toUpperCase()}-${size.replace(/\s+/g, "")}`, stock: bulk.stock, low_stock: 5, price: null, active: true }));
    set("variants", [...v.variants, ...add]);
  }
  const save = () => start(async () => {
    const res = await saveProduct(id, { ...v, price: v.price as number, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) });
    if (res.error) return setMsg({ error: res.error });
    setMsg({ ok: res.message });
    if (!id) router.replace(`/admin/products/${res.id}`);
    router.refresh();
  });
  const duplicate = () => start(async () => { const r = await duplicateProduct(id!); if (r.error) setMsg({ error: r.error }); else router.push(`/admin/products/${r.id}`); });
  const remove = () => confirm("Delete this product? Past orders keep their line items.") && start(async () => { const r = await deleteProduct(id!); if (r.error) setMsg({ error: r.error }); else { router.push("/admin/products"); router.refresh(); } });

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <div className="grid min-w-0 gap-4">
        <section className="a-card grid gap-3 md:grid-cols-2">{input("name", "Name *")}{input("name_bn", "Name (বাংলা)")}<div className="md:col-span-2">{area("description", "Description")}</div><div className="md:col-span-2">{area("description_bn", "Description (বাংলা)")}</div>{input("material", "Material")}{input("sku", "Base SKU")}</section>
        <section className="a-card">
          <h2 className="mb-2">Images</h2><p className="mb-3 text-xs text-[var(--a-muted)]">The first image is the cover. Transparent PNG or WEBP cut-outs look closest to the store design.</p>
          <div className="space-y-2">{v.images.map((img, i) => <div key={i} className="flex flex-wrap items-center gap-2"><ImagePicker value={img.url} onChange={(url) => set("images", url ? v.images.map((x, n) => (n === i ? { ...x, url } : x)) : v.images.filter((_, n) => n !== i))} /><input className="a-input !w-52" placeholder="Alt text" value={img.alt ?? ""} onChange={(e) => set("images", v.images.map((x, n) => (n === i ? { ...x, alt: e.target.value } : x)))} /><Reorder i={i} list={v.images} onChange={(l) => set("images", l)} /></div>)}</div>
          <div className="mt-3"><p className="a-label">Add image</p><ImagePicker value="" onChange={(url) => url && set("images", [...v.images, { url }])} /></div>
        </section>
        <section className="a-card">
          <h2 className="mb-2">Variants and stock</h2>
          <div className="mb-3 flex flex-wrap items-end gap-2 rounded-lg bg-[#fafaf9] p-3">
            <label><span className="a-label">Sizes</span><input className="a-input !w-40" value={bulk.sizes} onChange={(e) => setBulk({ ...bulk, sizes: e.target.value })} /></label>
            <label><span className="a-label">Colour</span><input className="a-input !w-28" value={bulk.color} onChange={(e) => setBulk({ ...bulk, color: e.target.value })} /></label>
            <input type="color" aria-label="Colour swatch" className="h-9 w-11" value={bulk.hex} onChange={(e) => setBulk({ ...bulk, hex: e.target.value })} />
            <label><span className="a-label">Stock each</span><input type="number" min="0" className="a-input !w-20" value={bulk.stock} onChange={(e) => setBulk({ ...bulk, stock: Number(e.target.value) })} /></label>
            <button type="button" className="a-btn" onClick={generate}>Add variants</button>
          </div>
          <div className="overflow-x-auto"><table className="a-table min-w-[720px]"><thead><tr><th>Size</th><th>Colour</th><th>SKU</th><th>Stock</th><th>Low at</th><th>Price override</th><th>On</th><th /></tr></thead><tbody>
            {v.variants.map((x, i) => <tr key={x.id ?? `n${i}`}>
              <td><input aria-label="Size" className="a-input !w-20" value={x.size} onChange={(e) => variant(i, { size: e.target.value })} /></td>
              <td><span className="flex gap-1"><input aria-label="Swatch" type="color" className="h-9 w-8" value={x.color_hex} onChange={(e) => variant(i, { color_hex: e.target.value })} /><input aria-label="Colour" className="a-input !w-24" value={x.color} onChange={(e) => variant(i, { color: e.target.value })} /></span></td>
              <td><input aria-label="SKU" className="a-input" value={x.sku} onChange={(e) => variant(i, { sku: e.target.value })} /></td>
              <td><input aria-label="Stock" type="number" min="0" className="a-input !w-20" value={x.stock} onChange={(e) => variant(i, { stock: Number(e.target.value) })} /></td>
              <td><input aria-label="Low stock level" type="number" min="0" className="a-input !w-16" value={x.low_stock} onChange={(e) => variant(i, { low_stock: Number(e.target.value) })} /></td>
              <td><input aria-label="Price override" type="number" min="0" className="a-input !w-24" value={x.price ?? ""} placeholder="—" onChange={(e) => variant(i, { price: e.target.value === "" ? null : Number(e.target.value) })} /></td>
              <td><input aria-label="Active" type="checkbox" checked={x.active} onChange={(e) => variant(i, { active: e.target.checked })} /></td>
              <td><button type="button" aria-label="Remove variant" className="a-btn a-icon a-danger" onClick={() => set("variants", v.variants.filter((_, n) => n !== i))}>✕</button></td>
            </tr>)}
          </tbody></table></div>
        </section>
        <section className="a-card grid gap-3"><h2>Search engine listing</h2>{input("seo_title", "SEO title")}{area("seo_description", "SEO description")}{input("slug", "URL slug (empty = from name)")}</section>
      </div>
      <aside className="grid content-start gap-4">
        <section className="a-card grid gap-3">
          <label><span className="a-label">Visibility</span><select className="a-input" value={v.status} onChange={(e) => set("status", e.target.value as Draft["status"])}><option value="draft">Draft (hidden)</option><option value="active">Active (live)</option><option value="archived">Archived</option></select></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.featured} onChange={(e) => set("featured", e.target.checked)} />Featured</label>
          <button className="a-btn a-primary" disabled={busy}>{busy ? "Saving…" : "Save product"}</button>
          <p role="status" className={msg.error ? "a-danger" : "text-green-700"}>{msg.error ?? msg.ok}</p>
          {id && <div className="flex gap-2"><button type="button" className="a-btn flex-1" disabled={busy} onClick={duplicate}>Duplicate</button><button type="button" className="a-btn a-danger" disabled={busy} onClick={remove}>Delete</button></div>}
        </section>
        <section className="a-card grid gap-3">{price("price", "Price ৳ *")}{price("sale_price", "Sale price ৳")}</section>
        <section className="a-card grid gap-3">
          <label><span className="a-label">Category</span><select className="a-input" value={v.category_id ?? ""} onChange={(e) => set("category_id", e.target.value || null)}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <fieldset><legend className="a-label">Collections</legend>{collections.map((c) => <label key={c.id} className="flex items-center gap-2"><input type="checkbox" checked={v.collections.includes(c.id)} onChange={(e) => set("collections", e.target.checked ? [...v.collections, c.id] : v.collections.filter((x) => x !== c.id))} />{c.name}</label>)}</fieldset>
          <label><span className="a-label">Tags (comma separated)</span><input className="a-input" value={tags} onChange={(e) => setTags(e.target.value)} /></label>
        </section>
      </aside>
    </form>
  );
}
