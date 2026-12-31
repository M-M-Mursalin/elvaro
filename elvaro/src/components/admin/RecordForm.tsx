"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRow, saveRow } from "@/app/admin/actions";
import { RESOURCES } from "@/lib/admin/resources";
import type { Options } from "@/lib/admin/fields";
import { Fields, Reorder } from "./Fields";

type Spot = { product_id: string; x: number; y: number };
export function RecordForm({ resource, id, initial, options, hotspots, products }: { resource: string; id: string | null; initial: Record<string, unknown>; options: Options; hotspots: Spot[]; products: string[][] }) {
  const r = RESOURCES[resource];
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [spots, setSpots] = useState(hotspots);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const [busy, start] = useTransition();
  const save = () => start(async () => {
    const res = await saveRow(resource, id, value, resource === "looks" ? { hotspots: spots.filter((s) => s.product_id) } : undefined);
    if (res.error) return setMsg({ error: res.error });
    setMsg({ ok: res.message });
    if (!id) router.replace(`/admin/${resource}/${res.id}`);
    router.refresh();
  });
  const remove = () => confirm(`Delete this ${r.one}? This cannot be undone.`) && start(async () => {
    const res = await deleteRow(resource, id!);
    if (res.error) return setMsg({ error: res.error });
    router.push(`/admin/${resource}`); router.refresh();
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4">
      <div className="a-card"><Fields fields={r.fields} value={value} onChange={setValue} ctx={{ options }} cols={2} /></div>
      {resource === "looks" && <Hotspots image={String(value.image ?? "")} spots={spots} onChange={setSpots} products={products} />}
      <div className="flex flex-wrap items-center gap-3">
        <button className="a-btn a-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {id && r.remove !== false && <button type="button" className="a-btn a-danger" disabled={busy} onClick={remove}>Delete</button>}
        <p role="status" className={msg.error ? "a-danger" : "text-green-700"}>{msg.error ?? msg.ok}</p>
      </div>
    </form>
  );
}

function Hotspots({ image, spots, onChange, products }: { image: string; spots: Spot[]; onChange: (s: Spot[]) => void; products: string[][] }) {
  const [active, setActive] = useState<number | null>(null);
  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - box.left) / box.width) * 1000) / 10, y = Math.round(((e.clientY - box.top) / box.height) * 1000) / 10;
    if (active !== null && spots[active]) onChange(spots.map((s, i) => (i === active ? { ...s, x, y } : s)));
    else { onChange([...spots, { product_id: "", x, y }]); setActive(spots.length); }
  };
  return (
    <section className="a-card grid gap-4 md:grid-cols-[320px_1fr]">
      <div>
        <h2>Hotspots</h2><p className="mb-2 text-xs text-[var(--a-muted)]">Click the photo to add a point. Select a point, then click to move it.</p>
        {image ? <div className="relative inline-block cursor-crosshair bg-[#ede7dd]" onClick={place}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Look" className="block max-h-[460px] w-auto max-w-full" />
          {spots.map((s, i) => <button key={i} type="button" aria-label={`Point ${i + 1}`} onClick={(e) => { e.stopPropagation(); setActive(active === i ? null : i); }} className={`absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white text-[11px] font-bold text-white ${active === i ? "bg-blue-600" : "bg-[#7a1521]"}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}>{i + 1}</button>)}
        </div> : <p className="text-[var(--a-muted)]">Add an image first.</p>}
      </div>
      <div className="space-y-2">
        {spots.map((s, i) => <div key={i} className="flex items-center gap-2"><strong className="w-5">{i + 1}</strong>
          <select className="a-input" aria-label={`Product for point ${i + 1}`} value={s.product_id} onFocus={() => setActive(i)} onChange={(e) => onChange(spots.map((y, n) => (n === i ? { ...y, product_id: e.target.value } : y)))}><option value="">Choose a product…</option>{products.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <Reorder i={i} list={spots} onChange={(l) => { setActive(null); onChange(l); }} />
        </div>)}
      </div>
    </section>
  );
}
