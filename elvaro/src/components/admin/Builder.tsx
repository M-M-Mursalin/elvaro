"use client";
import { useMemo, useState } from "react";
import { saveDraft } from "@/app/admin/actions";
import { ANIM_FIELDS, PAGE_FIELDS, SECTIONS, STYLE_FIELDS } from "@/lib/admin/content-schema";
import type { Options } from "@/lib/admin/fields";
import type { PageDoc, Section } from "@/lib/types";
import { Fields, move } from "./Fields";
import { PublishBar, type ContentState } from "./Publish";
import { Preview } from "./Preview";

type Saved = Section & { name?: string };
const newId = () => crypto.randomUUID().slice(0, 8);
const titleOf = (s: Saved) => String(s.name || s.props.heading || SECTIONS[s.type]?.label || s.type);

export function Builder({ slug, initial, state, options, reusable }: { slug: string; initial: PageDoc; state: ContentState; options: Options; reusable: Saved[] }) {
  const [page, setPage] = useState<PageDoc>({ ...initial, sections: initial.sections ?? [] });
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<"content" | "style" | "animation">("content");
  const [drag, setDrag] = useState<number | null>(null);
  const [library, setLibrary] = useState(reusable);
  const [note, setNote] = useState("");
  const sections = page.sections;
  const update = (next: Partial<PageDoc>) => { setPage((p) => ({ ...p, ...next })); setDirty(true); };
  const setSections = (s: Section[]) => update({ sections: s });
  const patch = (id: string, p: Partial<Section>) => setSections(sections.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const add = (s: Section) => { setSections([...sections, s]); setOpen(s.id); setTab("content"); };
  const payload = useMemo(() => ({ sections: page.sections, editing: open }), [page.sections, open]);

  async function saveLibrary(items: Saved[], message: string) {
    const r = await saveDraft("setting:reusable", { items });
    if (r.error) return setNote(r.error);
    setLibrary(items); setNote(message);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
      <div className="grid min-w-0 content-start gap-3">
        <PublishBar contentKey={`page:${slug}`} data={page} dirty={dirty} state={state} onSaved={() => setDirty(false)} />
        <details className="a-card !p-3"><summary className="cursor-pointer font-semibold">Page settings and SEO</summary><div className="mt-3"><Fields fields={PAGE_FIELDS} value={page as unknown as Record<string, unknown>} onChange={(v) => update(v as unknown as Partial<PageDoc>)} ctx={{ options }} /></div></details>
        <ol className="grid gap-2">
          {sections.map((s, i) => (
            <li key={s.id} className={`a-card !p-0 ${open === s.id ? "!border-[#171615]" : ""} ${drag === i ? "opacity-40" : ""}`}
              onDragOver={(e) => drag !== null && e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag !== null) setSections(move(sections, drag, i)); setDrag(null); }}>
              <div className="flex items-center gap-1 p-2" draggable onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.id); }} onDragEnd={() => setDrag(null)}>
                <span aria-hidden className="cursor-grab px-1 text-[var(--a-muted)]">⠿</span>
                <button type="button" className={`min-w-0 flex-1 truncate text-left ${s.hidden ? "opacity-50" : ""}`} aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <span className="font-semibold">{titleOf(s)}</span><span className="block text-[11px] text-[var(--a-muted)]">{SECTIONS[s.type]?.label}{s.hidden ? " · hidden" : ""}</span>
                </button>
                <button type="button" className="a-btn a-icon" disabled={i === 0} aria-label="Move up" onClick={() => setSections(move(sections, i, i - 1))}>↑</button>
                <button type="button" className="a-btn a-icon" disabled={i === sections.length - 1} aria-label="Move down" onClick={() => setSections(move(sections, i, i + 1))}>↓</button>
              </div>
              {open === s.id && SECTIONS[s.type] && (
                <div className="border-t border-[var(--a-line)] p-3">
                  <div className="mb-3 flex flex-wrap gap-1">
                    <button type="button" className="a-btn a-icon" onClick={() => patch(s.id, { hidden: !s.hidden })}>{s.hidden ? "Show" : "Hide"}</button>
                    <button type="button" className="a-btn a-icon" onClick={() => { const copy = { ...structuredClone(s), id: newId() }; setSections([...sections.slice(0, i + 1), copy, ...sections.slice(i + 1)]); setOpen(copy.id); }}>Duplicate</button>
                    <button type="button" className="a-btn a-icon" onClick={() => { const name = prompt("Name this reusable section", titleOf(s)); if (name) saveLibrary([...library, { ...structuredClone(s), id: newId(), name }], "Saved to reusable sections"); }}>Save as reusable</button>
                    <button type="button" className="a-btn a-icon a-danger ml-auto" onClick={() => confirm("Remove this section?") && setSections(sections.filter((x) => x.id !== s.id))}>Remove</button>
                  </div>
                  <div className="mb-3 flex gap-1">{(["content", "style", "animation"] as const).map((t) => <button key={t} type="button" className={`a-btn a-icon capitalize ${tab === t ? "a-primary" : ""}`} onClick={() => setTab(t)}>{t}</button>)}</div>
                  {tab === "content" && <Fields fields={SECTIONS[s.type].fields} value={s.props} onChange={(props) => patch(s.id, { props })} ctx={{ options }} />}
                  {tab === "style" && <Fields fields={STYLE_FIELDS} value={(s.style ?? {}) as Record<string, unknown>} onChange={(style) => patch(s.id, { style: style as Section["style"] })} ctx={{ options }} />}
                  {tab === "animation" && <Fields fields={ANIM_FIELDS} value={(s.animation ?? {}) as Record<string, unknown>} onChange={(a) => patch(s.id, { animation: a as Section["animation"] })} ctx={{ options }} />}
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="a-card grid gap-2 !p-3">
          <select className="a-input" aria-label="Add section" value="" onChange={(e) => { const type = e.target.value; if (type) add({ id: newId(), type, props: structuredClone(SECTIONS[type].defaults), style: {}, animation: {} }); }}>
            <option value="">+ Add a section…</option>{Object.entries(SECTIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          {library.length > 0 && <>
            <select className="a-input" aria-label="Add reusable section" value="" onChange={(e) => { const s = library[Number(e.target.value)]; if (s) add({ ...structuredClone(s), id: newId() }); }}>
              <option value="">+ Add a reusable section…</option>{library.map((s, i) => <option key={s.id} value={i}>{titleOf(s)}</option>)}
            </select>
            <details><summary className="cursor-pointer text-xs text-[var(--a-muted)]">Manage reusable sections</summary>{library.map((s, i) => <div key={s.id} className="flex items-center justify-between py-1 text-xs"><span>{titleOf(s)}</span><button type="button" className="a-btn a-icon a-danger" onClick={() => saveLibrary(library.filter((_, n) => n !== i), "Removed")}>Delete</button></div>)}</details>
          </>}
          <p role="status" className="text-xs">{note}</p>
        </div>
      </div>
      <div className="xl:sticky xl:top-4 xl:self-start"><Preview slug={slug} payload={payload} /></div>
    </div>
  );
}
