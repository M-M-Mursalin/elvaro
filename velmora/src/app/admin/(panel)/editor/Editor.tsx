"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Scene, { type Pose } from "@/features/showroom/Scene";
import { baysOf, buildStops, moveTiming, type Stop } from "@/features/showroom/model";
import { saveShowroom } from "./actions";

type Row = Record<string, any>;
const EASE = ["power3.inOut", "power2.inOut", "power1.inOut", "power2.out", "sine.inOut", "expo.inOut", "none"];
const TABS = ["Camera", "Bays", "Products", "Moves & tour", "Look & lights", "Intro"];
const uid = () => crypto.randomUUID();
const sorted = (rows: Row[]) => [...rows].sort((a, b) => a.sort_order - b.sort_order);

function Slider({ label, value, min, max, step = 0.05, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return (
    <label className="block text-xs">{label}: <b>{+(+value).toFixed(2)}</b>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="!p-0" /></label>
  );
}
const Small = (p: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...p} className={`!px-2 !py-1 text-xs ${p.className ?? ""}`} />;
function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="block text-xs">{label}
      <select aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="w-full rounded border bg-white p-1">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select></label>
  );
}

export default function Editor({ doc: base, initial, images }: { doc: Row; initial: Row; images: { id: string; name: string }[] }) {
  const [draft, setDraft] = useState<Row>(initial);
  const [saved, setSaved] = useState<Row>(initial);
  const [version, setVersion] = useState<string>(initial.environment.updated_at);
  const [status, setStatus] = useState("");
  const [busy, start] = useTransition();
  const [tab, setTab] = useState(TABS[0]);
  const [bayId, setBayId] = useState<string>("");
  const [introRun, setIntroRun] = useState(0);
  const env = draft.environment;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  // rows added in this session have no environment_id yet; the preview filters on it
  const doc = useMemo(() => { const own = (rows: Row[]) => rows.map((r) => ({ environment_id: env.id, ...r }));
    return { ...base, environments: [env], bays: own(draft.bays), placements: draft.placements, cameraStops: sorted(own(draft.cameraStops)),
    cameraTransitions: draft.cameraTransitions, lights: own(draft.lights), animations: { ...base.animations, intro_unzip: draft.intro } }; }, [base, draft, env]);
  const stops = useMemo(() => buildStops(doc, env), [doc, env]);
  const [view, setView] = useState<{ stop: Stop; instant: boolean }>(() => ({ stop: stops[0], instant: true }));
  const pose = useRef<Pose | null>(null);
  const run = useRef(0);
  const current = (): Pose => pose.current ?? view.stop;
  const fly = (stop: Stop, instant = false) => setView({ stop: { ...stop }, instant });
  useEffect(() => () => { run.current++; }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (key: string, rows: unknown) => setDraft((d) => ({ ...d, [key]: rows }));
  const patch = (key: string, id: string, change: Row) => setDraft((d) => ({ ...d, [key]: d[key].map((r: Row) => (r.id === id ? { ...r, ...change } : r)) }));
  const drop = (key: string, id: string) => set(key, draft[key].filter((r: Row) => r.id !== id));
  const move = (key: string, rows: Row[], id: string, by: number) => {
    const list = sorted(rows), i = list.findIndex((r) => r.id === id), j = i + by;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const pos = new Map(list.map((r, n) => [r.id, n]));
    setDraft((d) => ({ ...d, [key]: d[key].map((r: Row) => (pos.has(r.id) ? { ...r, sort_order: pos.get(r.id) } : r)) }));
  };
  const envSet = (change: Row) => set("environment", { ...env, ...change });
  const look = (change: Row) => envSet({ look: { ...env.look, ...change } });
  const intro = (change: Row) => set("intro", { ...draft.intro, ...change });

  const fromView = () => { const p = current(); return { pos_x: p.pos[0], pos_y: p.pos[1], pos_z: p.pos[2], target_x: p.target[0], target_y: p.target[1], target_z: p.target[2], fov: +p.fov.toFixed(1) }; };
  const newStop = (name: string) => ({ id: uid(), name, ...fromView(), is_default: false, sort_order: draft.cameraStops.length + 1 });
  const removeStop = (id: string) => setDraft((d) => ({ ...d,
    cameraStops: d.cameraStops.filter((c: Row) => c.id !== id),
    bays: d.bays.map((b: Row) => (b.camera_stop_id === id ? { ...b, camera_stop_id: null } : b)),
    cameraTransitions: d.cameraTransitions.filter((t: Row) => t.from_stop_id !== id && t.to_stop_id !== id),
    tourSteps: d.tourSteps.filter((s: Row) => s.camera_stop_id !== id) }));

  const bay = draft.bays.find((b: Row) => b.id === bayId);
  const pickBay = (id: string) => { setBayId(id); if (tab !== "Bays" && tab !== "Products") setTab("Bays"); };
  const stopOptions: [string, string][] = draft.cameraStops.map((c: Row) => [c.id, c.name]);

  async function playTour() {
    const me = ++run.current;
    let from = view.stop.id;
    for (const s of sorted(draft.tourSteps).filter((x) => x.action === "move")) {
      const c = stops.find((x) => x.id === s.camera_stop_id);
      if (me !== run.current || !c) continue;
      const t = moveTiming(doc, from, c.id); from = c.id;
      fly(c);
      await new Promise((r) => setTimeout(r, t.ms + t.delay + s.hold_ms));
    }
  }
  const save = (publish: boolean) => start(async () => {
    setStatus(publish ? "Publishing…" : "Saving…");
    const sent = draft;
    const res = await saveShowroom(env.id, version, sent, publish);
    if (res.version) { setVersion(res.version); setSaved(sent); }
    setStatus(res.error ?? (publish ? "Published." : "Draft saved."));
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">Showroom editor</h1>
        <span role="status" className="text-sm">{status}{dirty && !busy ? " Unsaved changes." : ""}</span>
        <button disabled={busy || !dirty} onClick={() => save(false)}>Save draft</button>
        <button disabled={busy || !dirty} onClick={() => { setDraft(saved); setBayId(""); setStatus("Changes discarded."); }} className="!bg-stone-500">Cancel</button>
        <a href="/preview/en" target="_blank" className="underline">Preview</a>
        <button disabled={busy} onClick={() => save(true)} className="!bg-amber-700">Save &amp; publish</button>
      </div>
      <p className="text-xs text-stone-500">Drag to rotate, right-drag to pan, scroll to zoom. Click a bay to select it, then drag its arrows to move it. Publish releases all site drafts.</p>
      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <div className="relative h-[70vh] overflow-hidden rounded-lg bg-stone-300" data-editor-view={view.stop.name}>
          <Scene key={env.id} doc={doc} env={env} stop={view.stop} turns={0} spinMs={800} instant={view.instant} loading="Loading" onSelect={() => {}} onTouch={() => { run.current++; }}
            intro={introRun ? { ms: draft.intro.duration_ms || 1800, delay: draft.intro.delay_ms, color: draft.intro.params.color || "#0f5138", dolly: 0 } : null} onIntroDone={() => setIntroRun(0)}
            editor={{ editing: 0, stopPose: view.stop, pose, bay: bayId, onBay: pickBay, onBayMove: (id, x, z) => patch("bays", id, { pos_x: x, pos_z: z }) }} />
        </div>
        <div className="max-h-[70vh] space-y-3 overflow-y-auto rounded-lg bg-white p-3">
          <div className="flex flex-wrap gap-1">{TABS.map((t) => <Small key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={tab === t ? "" : "!bg-stone-400"}>{t}</Small>)}</div>

          {tab === "Camera" && (
            <>
              <button onClick={() => set("cameraStops", [...draft.cameraStops, newStop(`View ${draft.cameraStops.length + 1}`)])}>Save current view as new position</button>
              <Slider label="Field of view (zoom)" min={20} max={90} step={1} value={view.stop.fov} onChange={(fov) => fly({ ...view.stop, ...current(), fov }, true)} />
              {sorted(draft.cameraStops).map((c) => (
                <div key={c.id} className="space-y-1 border-t pt-2">
                  <input aria-label="Position name" value={c.name} onChange={(e) => patch("cameraStops", c.id, { name: e.target.value })} />
                  <div className="flex flex-wrap gap-1">
                    <Small onClick={() => fly(stops.find((s) => s.id === c.id)!)}>Go</Small>
                    <Small onClick={() => patch("cameraStops", c.id, fromView())}>Update from view</Small>
                    <Small onClick={() => set("cameraStops", draft.cameraStops.map((x: Row) => ({ ...x, is_default: x.id === c.id })))} disabled={c.is_default}>{c.is_default ? "★ Entrance" : "Set entrance"}</Small>
                    <Small onClick={() => move("cameraStops", draft.cameraStops, c.id, -1)}>↑</Small><Small onClick={() => move("cameraStops", draft.cameraStops, c.id, 1)}>↓</Small>
                    <Small onClick={() => removeStop(c.id)} className="!bg-red-700">Delete</Small>
                  </div>
                </div>
              ))}
            </>
          )}

          {(tab === "Bays" || tab === "Products") && (
            <Select label="Selected bay" value={bayId} options={[["", "Choose a bay"], ...baysOf(doc, env).map((b) => [b.id, b.name] as [string, string])]} onChange={setBayId} />
          )}
          {tab === "Bays" && (
            <>
              <Small onClick={() => { const id = uid(); set("bays", [...draft.bays, { id, name: `Bay ${draft.bays.length + 1}`, template: "rail", pos_x: 0, pos_y: 0, pos_z: 0, rotation_y: 0, width: 2.6, sort_order: draft.bays.length, is_enabled: true, camera_stop_id: null }]); setBayId(id); }}>Add bay</Small>
              {bay && (
                <>
                  <input aria-label="Bay name" value={bay.name} onChange={(e) => patch("bays", bay.id, { name: e.target.value })} />
                  <div className="flex flex-wrap gap-1">
                    <Small onClick={() => fly(stops.find((s) => s.bayId === bay.id)!)}>Go to bay</Small>
                    <Small onClick={() => { if (bay.camera_stop_id) patch("cameraStops", bay.camera_stop_id, fromView()); else { const c = newStop(`${bay.name} view`); setDraft((d) => ({ ...d, cameraStops: [...d.cameraStops, c], bays: d.bays.map((b: Row) => (b.id === bay.id ? { ...b, camera_stop_id: c.id } : b)) })); } }}>Save view for this bay</Small>
                    {bay.camera_stop_id && <Small onClick={() => patch("bays", bay.id, { camera_stop_id: null })}>Automatic view</Small>}
                  </div>
                  <Slider label="Left / right" min={-8} max={8} value={bay.pos_x} onChange={(n) => patch("bays", bay.id, { pos_x: n })} />
                  <Slider label="Front / back" min={-10} max={10} value={bay.pos_z} onChange={(n) => patch("bays", bay.id, { pos_z: n })} />
                  <Slider label="Height" min={-0.5} max={1} value={bay.pos_y} onChange={(n) => patch("bays", bay.id, { pos_y: n })} />
                  <Slider label="Rotation" min={-180} max={180} step={5} value={bay.rotation_y} onChange={(n) => patch("bays", bay.id, { rotation_y: n })} />
                  <Slider label="Width" min={1} max={6} value={bay.width} onChange={(n) => patch("bays", bay.id, { width: n })} />
                  <Select label="Template" value={bay.template} options={[["rail", "Rail"], ["wall", "Wall"], ["table", "Table"]]} onChange={(v) => patch("bays", bay.id, { template: v })} />
                  <label className="flex gap-1 text-xs"><input type="checkbox" className="w-auto" checked={bay.is_enabled} onChange={(e) => patch("bays", bay.id, { is_enabled: e.target.checked })} />Visible</label>
                  <Small className="!bg-red-700" onClick={() => { setDraft((d) => ({ ...d, bays: d.bays.filter((b: Row) => b.id !== bay.id), placements: d.placements.filter((p: Row) => p.bay_id !== bay.id) })); setBayId(""); }}>Delete bay</Small>
                </>
              )}
            </>
          )}
          {tab === "Products" && bay && (
            <>
              <Select label="Add a product" value="" options={[["", "Choose…"], ...base.products.map((p: Row) => [p.id, p.name] as [string, string])]}
                onChange={(id) => id && set("placements", [...draft.placements, { id: uid(), bay_id: bay.id, product_id: id, display: bay.template === "table" ? "folded" : "hanging", offset_x: 0, offset_y: 0, offset_z: 0, rotation_y: 0, scale: 1, sort_order: draft.placements.length }])} />
              {sorted(draft.placements.filter((p: Row) => p.bay_id === bay.id)).map((p) => (
                <div key={p.id} className="space-y-1 border-t pt-2">
                  <p className="text-sm font-semibold">{base.products.find((x: Row) => x.id === p.product_id)?.name}</p>
                  <Slider label="Move sideways" min={-2} max={2} step={0.02} value={p.offset_x} onChange={(n) => patch("placements", p.id, { offset_x: n })} />
                  <Slider label="Move up / down" min={-1} max={1} step={0.02} value={p.offset_y} onChange={(n) => patch("placements", p.id, { offset_y: n })} />
                  <Slider label="Move forward" min={-0.3} max={1} step={0.02} value={p.offset_z} onChange={(n) => patch("placements", p.id, { offset_z: n })} />
                  <Slider label="Size" min={0.4} max={2} value={p.scale} onChange={(n) => patch("placements", p.id, { scale: n })} />
                  <Slider label="Turn" min={-180} max={180} step={5} value={p.rotation_y} onChange={(n) => patch("placements", p.id, { rotation_y: n })} />
                  <div className="flex gap-1">
                    <Small onClick={() => move("placements", draft.placements.filter((x: Row) => x.bay_id === bay.id), p.id, -1)}>←</Small>
                    <Small onClick={() => move("placements", draft.placements.filter((x: Row) => x.bay_id === bay.id), p.id, 1)}>→</Small>
                    <Small className="!bg-red-700" onClick={() => drop("placements", p.id)}>Remove</Small>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === "Moves & tour" && (
            <>
              <h2 className="text-sm font-semibold">Transitions between saved positions</h2>
              <Small disabled={stopOptions.length < 2} onClick={() => {
                const pair = stopOptions.flatMap(([a]) => stopOptions.map(([b]) => [a, b])).find(([a, b]) => a !== b && !draft.cameraTransitions.some((t: Row) => t.from_stop_id === a && t.to_stop_id === b));
                if (pair) set("cameraTransitions", [...draft.cameraTransitions, { id: uid(), from_stop_id: pair[0], to_stop_id: pair[1], duration_ms: 1500, easing: "power3.inOut" }]);
              }}>Add transition</Small>
              {draft.cameraTransitions.map((t: Row) => (
                <div key={t.id} className="space-y-1 border-t pt-2">
                  <Select label="From" value={t.from_stop_id} options={stopOptions} onChange={(v) => patch("cameraTransitions", t.id, { from_stop_id: v })} />
                  <Select label="To" value={t.to_stop_id} options={stopOptions} onChange={(v) => patch("cameraTransitions", t.id, { to_stop_id: v })} />
                  <Slider label="Duration (ms)" min={200} max={6000} step={100} value={t.duration_ms} onChange={(n) => patch("cameraTransitions", t.id, { duration_ms: n })} />
                  <Select label="Easing" value={t.easing} options={EASE.map((e) => [e, e])} onChange={(v) => patch("cameraTransitions", t.id, { easing: v })} />
                  <Small onClick={() => { const a = stops.find((s) => s.id === t.from_stop_id), b = stops.find((s) => s.id === t.to_stop_id); if (a && b) { fly(a, true); requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => fly(b), 250))); } }}>Preview move</Small>
                  <Small className="!bg-red-700" onClick={() => drop("cameraTransitions", t.id)}>Delete</Small>
                </div>
              ))}
              <h2 className="border-t pt-2 text-sm font-semibold">Automatic tour (empty = every bay, then every outfit)</h2>
              <Select label="Add step" value="" options={[["", "Choose…"], ...stopOptions.map(([v, t]) => [`m:${v}`, `Camera: ${t}`] as [string, string]), ...base.outfits.map((o: Row) => [`c:${o.id}`, `Outfit: ${o.name}`] as [string, string])]}
                onChange={(v) => { if (!v) return; const [kind, id] = [v[0], v.slice(2)]; set("tourSteps", [...draft.tourSteps, { id: uid(), action: kind === "m" ? "move" : "curtain", camera_stop_id: kind === "m" ? id : null, outfit_id: kind === "c" ? id : null, hold_ms: 1200, sort_order: draft.tourSteps.length }]); }} />
              {sorted(draft.tourSteps).map((s, n) => (
                <div key={s.id} className="border-t pt-2 text-xs">
                  <p>{n + 1}. {s.action === "curtain" ? base.outfits.find((o: Row) => o.id === s.outfit_id)?.name : draft.cameraStops.find((c: Row) => c.id === s.camera_stop_id)?.name ?? s.action}</p>
                  <Slider label="Pause (ms)" min={0} max={8000} step={100} value={s.hold_ms} onChange={(v) => patch("tourSteps", s.id, { hold_ms: v })} />
                  <Small onClick={() => move("tourSteps", draft.tourSteps, s.id, -1)}>↑</Small> <Small onClick={() => move("tourSteps", draft.tourSteps, s.id, 1)}>↓</Small> <Small className="!bg-red-700" onClick={() => drop("tourSteps", s.id)}>Remove</Small>
                </div>
              ))}
              {draft.tourSteps.length > 0 && <Small onClick={playTour}>Play camera tour</Small>}
              <p className="text-xs text-stone-500">Outfit steps play on the site preview, not here.</p>
            </>
          )}

          {tab === "Look & lights" && (
            <>
              {[["wall_color", "Walls"], ["floor_color", "Floor"], ["wood_color", "Wood"], ["curtain_color", "Curtain"]].map(([k, l]) => (
                <label key={k} className="flex items-center justify-between text-xs">{l}<input type="color" aria-label={l} value={env[k]} onChange={(e) => envSet({ [k]: e.target.value })} className="!h-8 !w-16 !p-0" /></label>
              ))}
              {[["wood_media_id", "Wood texture"], ["floor_media_id", "Floor texture"], ["wall_media_id", "Wall texture"]].map(([k, l]) => (
                <Select key={k} label={l} value={env[k]} options={[["", "Built-in"], ...images.map((i) => [i.id, i.name] as [string, string])]} onChange={(v) => envSet({ [k]: v || null })} />
              ))}
              <Slider label="Brightness" min={0.3} max={2} value={env.exposure} onChange={(n) => envSet({ exposure: n })} />
              <Slider label="Light strength" min={0.2} max={2.5} value={env.look.light ?? 1} onChange={(n) => look({ light: n })} />
              <Slider label="Floor reflection" min={0} max={1} value={env.look.reflect ?? 0.55} onChange={(n) => look({ reflect: n })} />
              <Slider label="Wood roughness" min={0.05} max={1} value={env.look.wood_roughness ?? 0.38} onChange={(n) => look({ wood_roughness: n })} />
              <Slider label="Room width" min={5} max={18} step={0.2} value={env.room_width} onChange={(n) => envSet({ room_width: n })} />
              <Slider label="Room length" min={8} max={30} step={0.5} value={env.room_depth} onChange={(n) => envSet({ room_depth: n })} />
              <Slider label="Room height" min={3} max={6} step={0.1} value={env.room_height} onChange={(n) => envSet({ room_height: n })} />
              <Small onClick={() => set("lights", [...draft.lights, { id: uid(), type: "point", color: "#ffe2c4", intensity: 4, pos_x: 0, pos_y: 2.8, pos_z: 0, cast_shadow: false, is_enabled: true }])}>Add light (replaces built-in lighting)</Small>
              {draft.lights.map((l: Row) => (
                <div key={l.id} className="space-y-1 border-t pt-2">
                  <Select label="Light type" value={l.type} options={["point", "spot", "directional", "hemisphere", "ambient"].map((t) => [t, t])} onChange={(v) => patch("lights", l.id, { type: v })} />
                  <input type="color" aria-label="Light color" value={l.color} onChange={(e) => patch("lights", l.id, { color: e.target.value })} className="!h-8 !p-0" />
                  <Slider label="Intensity" min={0} max={20} step={0.1} value={l.intensity} onChange={(n) => patch("lights", l.id, { intensity: n })} />
                  {([["cast_shadow", "Casts shadows"], ["is_enabled", "Switched on"]] as const).map(([k, t]) => (
                    <label key={k} className="flex gap-1 text-xs"><input type="checkbox" aria-label={t} className="w-auto" checked={!!l[k]} onChange={(e) => patch("lights", l.id, { [k]: e.target.checked })} />{t}</label>
                  ))}
                  {(["pos_x", "pos_y", "pos_z"] as const).map((k, i) => <Slider key={k} label={["Left / right", "Height", "Front / back"][i]} min={k === "pos_y" ? 0 : -10} max={k === "pos_y" ? 6 : 10} step={0.1} value={l[k]} onChange={(n) => patch("lights", l.id, { [k]: n })} />)}
                  <Small className="!bg-red-700" onClick={() => drop("lights", l.id)}>Delete light</Small>
                </div>
              ))}
            </>
          )}

          {tab === "Intro" && (
            <>
              <label className="flex gap-1 text-sm"><input type="checkbox" className="w-auto" checked={draft.intro.is_enabled} onChange={(e) => intro({ is_enabled: e.target.checked })} />Play the jacket intro</label>
              <Slider label="Unzip duration (ms)" min={600} max={6000} step={100} value={draft.intro.duration_ms} onChange={(n) => intro({ duration_ms: n })} />
              <Slider label="Delay (ms)" min={0} max={3000} step={100} value={draft.intro.delay_ms} onChange={(n) => intro({ delay_ms: n })} />
              <Slider label="Camera glide distance" min={0} max={6} step={0.1} value={draft.intro.params.dolly ?? 2.5} onChange={(n) => intro({ params: { ...draft.intro.params, dolly: n } })} />
              <label className="flex items-center justify-between text-xs">Jacket color<input type="color" aria-label="Jacket color" value={draft.intro.params.color ?? "#0f5138"} onChange={(e) => intro({ params: { ...draft.intro.params, color: e.target.value } })} className="!h-8 !w-16 !p-0" /></label>
              <Small onClick={() => { fly(stops[0], true); setIntroRun((n) => n + 1); }}>Play intro preview</Small>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
