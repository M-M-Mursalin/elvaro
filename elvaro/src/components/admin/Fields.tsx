"use client";
import { useEffect, useRef, useState } from "react";
import { listMedia, uploadImage } from "@/app/admin/actions";
import type { Field, Options } from "@/lib/admin/fields";

type V = Record<string, unknown>;
export type FieldCtx = { options: Options };

export function Fields({ fields, value, onChange, ctx, cols = 1 }: { fields: Field[]; value: V; onChange: (v: V) => void; ctx: FieldCtx; cols?: 1 | 2 }) {
  return (
    <div className={`grid gap-3 ${cols === 2 ? "md:grid-cols-2" : ""}`}>
      {fields.map((field) => {
        const wide = ["textarea", "list", "products", "image"].includes(field.type);
        return <div key={field.name} className={wide && cols === 2 ? "md:col-span-2" : ""}><Control field={field} value={value?.[field.name]} onChange={(x) => onChange({ ...value, [field.name]: x })} ctx={ctx} /></div>;
      })}
    </div>
  );
}

function Control({ field: fd, value, onChange, ctx }: { field: Field; value: unknown; onChange: (v: unknown) => void; ctx: FieldCtx }) {
  const text = value === undefined || value === null ? "" : String(value);
  const label = <span className="a-label">{fd.label}{fd.required ? " *" : ""}</span>;
  const select = (options: [string, string][]) => (
    <label className="block">{label}<select className="a-input capitalize" value={text} onChange={(e) => onChange(e.target.value)}><option value="">—</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
  );
  switch (fd.type) {
    case "boolean": return <label className="flex min-h-9 items-center gap-2 text-[13px] font-medium"><input type="checkbox" checked={value === true || value === "true"} onChange={(e) => onChange(e.target.checked)} />{fd.label}</label>;
    case "textarea": return <label className="block">{label}<textarea className="a-input" rows={fd.name === "body" ? 6 : 3} value={text} onChange={(e) => onChange(e.target.value)} /></label>;
    case "select": return select(fd.options ?? []);
    case "ref": return select(ctx.options[fd.ref!] ?? []);
    case "color": return (
      <label className="block">{label}<span className="flex gap-2">
        <input type="color" aria-label={`${fd.label} picker`} className="h-9 w-11 shrink-0 rounded border border-[var(--a-line)] bg-white" value={/^#[0-9a-f]{6}$/i.test(text) ? text : "#ffffff"} onChange={(e) => onChange(e.target.value)} />
        <input className="a-input" value={text} placeholder="theme default" onChange={(e) => onChange(e.target.value)} /></span></label>
    );
    case "datetime": {
      const local = text ? new Date(new Date(text).getTime() - new Date(text).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
      return <label className="block">{label}<input type="datetime-local" className="a-input" value={local} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : "")} /></label>;
    }
    case "image": return <div>{label}<ImagePicker value={text} onChange={onChange} /></div>;
    case "tags": return <TagInput label={label} value={value} onChange={onChange} />;
    case "products": return <div>{label}<ProductPicker value={(value as string[]) ?? []} options={ctx.options.products ?? []} onChange={onChange} /></div>;
    case "list": return <ListEditor field={fd} value={(value as V[]) ?? []} onChange={onChange} ctx={ctx} />;
    default: return <label className="block">{label}<input className="a-input" type={fd.type === "number" ? "number" : fd.type === "password" ? "password" : "text"} step="any" min={fd.min} max={fd.max} value={text} onChange={(e) => onChange(fd.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} /></label>;
  }
}

function TagInput({ label, value, onChange }: { label: React.ReactNode; value: unknown; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(Array.isArray(value) ? value.join(", ") : String(value ?? ""));
  return <label className="block">{label}<input className="a-input" value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(",").map((s) => s.trim()).filter(Boolean)); }} /></label>;
}

export function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next;
}
export function Reorder({ i, list, onChange }: { i: number; list: unknown[]; onChange: (l: never[]) => void }) {
  const l = list as never[];
  return <span className="flex gap-1">
    <button type="button" className="a-btn a-icon" disabled={i === 0} onClick={() => onChange(move(l, i, i - 1))} aria-label="Move up">↑</button>
    <button type="button" className="a-btn a-icon" disabled={i === l.length - 1} onClick={() => onChange(move(l, i, i + 1))} aria-label="Move down">↓</button>
    <button type="button" className="a-btn a-icon a-danger" onClick={() => onChange(l.filter((_, n) => n !== i) as never[])} aria-label="Remove">✕</button>
  </span>;
}

function ListEditor({ field, value, onChange, ctx }: { field: Field; value: V[]; onChange: (v: V[]) => void; ctx: FieldCtx }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <fieldset>
      <legend className="a-label">{field.label}</legend>
      <div className="space-y-2">
        {value.map((item, i) => (
          <div key={i} className="rounded-lg border border-[var(--a-line)]">
            <div className="flex items-center gap-2 p-2">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-[13px] font-medium" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{open === i ? "▾" : "▸"} {String(item.label || item.title || item.q || item.key || item.category || `${field.itemLabel} ${i + 1}`)}</button>
              <Reorder i={i} list={value} onChange={(l) => { setOpen(null); onChange(l); }} />
            </div>
            {open === i && <div className="border-t border-[var(--a-line)] p-3"><Fields fields={field.fields!} value={item} onChange={(x) => onChange(value.map((y, n) => (n === i ? x : y)))} ctx={ctx} /></div>}
          </div>
        ))}
        <button type="button" className="a-btn" onClick={() => { onChange([...value, {}]); setOpen(value.length); }}>+ Add {field.itemLabel?.toLowerCase()}</button>
      </div>
    </fieldset>
  );
}

export function ProductPicker({ value, options, onChange }: { value: string[]; options: [string, string][]; onChange: (v: string[]) => void }) {
  return (
    <div className="space-y-1">
      {value.map((slug, i) => <div key={slug} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--a-line)] px-2 py-1 text-[13px]"><span className="truncate">{i + 1}. {options.find(([v]) => v === slug)?.[1] ?? slug}</span><Reorder i={i} list={value} onChange={onChange} /></div>)}
      <select className="a-input" aria-label="Add product" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])}><option value="">+ Add a product…</option>{options.filter(([v]) => !value.includes(v)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </div>
  );
}

export function ImagePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<{ id: string; url: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) listMedia().then(setItems); }, [open]);
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError("Images must be 5 MB or smaller");
    setBusy(true); setError("");
    const form = new FormData(); form.set("file", file);
    const r = await uploadImage(form);
    setBusy(false); if (input.current) input.current.value = "";
    if (r.url) { onChange(r.url); setOpen(false); } else setError(r.error ?? "Upload failed");
  }
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--a-line)] bg-[#ede7dd]">{value ? <Thumb src={value} /> : <span className="text-[10px] text-[var(--a-muted)]">None</span>}</span>
        <div className="flex flex-wrap gap-1">
          <button type="button" className="a-btn a-icon" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : "Upload"}</button>
          <button type="button" className="a-btn a-icon" onClick={() => setOpen(!open)}>Library</button>
          {value && <button type="button" className="a-btn a-icon a-danger" onClick={() => onChange("")}>Remove</button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="a-danger mt-1 text-xs">{error}</p>}
      {open && <div className="mt-2 grid max-h-56 grid-cols-5 gap-1 overflow-auto rounded-lg border border-[var(--a-line)] p-1">{items.map((m) => <button key={m.id} type="button" title={m.name} onClick={() => { onChange(m.url); setOpen(false); }} className="aspect-square rounded bg-[#ede7dd]"><Thumb src={m.url} alt={m.name} /></button>)}</div>}
    </div>
  );
}

function Thumb({ src, alt = "" }: { src: string; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className="size-full object-contain" />;
}
