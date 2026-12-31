/** Pure showroom logic: everything derives from the published (or draft) snapshot. */
export type Vec = [number, number, number];
export type Stop = { id: string; name: string; pos: Vec; target: Vec; fov: number; bayId?: string; mobile?: { position?: Vec; target?: Vec; fov?: number } };
type Doc = any;

export const tr = (row: any, k: string, lang: string): string => (lang === "bn" && row?.i18n?.bn?.[k]) || row?.[k] || "";
export function fileUrl(doc: Doc, id?: string | null) {
  const m = id ? doc.media?.[id] : null;
  return m ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${m.bucket}/${m.path}` : null;
}
export const entryEnvironment = (doc: Doc) => doc?.environments?.find((e: any) => e.is_entry) ?? doc?.environments?.[0];

export function baysOf(doc: Doc, env: any): any[] {
  return doc.bays.filter((b: any) => b.environment_id === env.id).sort((a: any, b: any) => a.sort_order - b.sort_order);
}
export function itemsOf(doc: Doc, bayId: string) {
  return doc.placements.filter((p: any) => p.bay_id === bayId).sort((a: any, b: any) => a.sort_order - b.sort_order)
    .map((p: any) => ({ placement: p, product: doc.products.find((x: any) => x.id === p.product_id) })).filter((x: any) => x.product);
}
const stopFrom = (c: any): Stop => ({ id: c.id, name: c.name, pos: [+c.pos_x, +c.pos_y, +c.pos_z],
  target: [+c.target_x, +c.target_y, +c.target_z], fov: +c.fov, mobile: c.mobile_override ?? undefined });

/** Entrance first, then one stop per bay: the admin's camera stop, or one computed in front of the bay. */
export function buildStops(doc: Doc, env: any): Stop[] {
  const cameras = doc.cameraStops.filter((c: any) => c.environment_id === env.id);
  const bays = baysOf(doc, env);
  const home = cameras.find((c: any) => c.is_default) ?? cameras[0];
  const entrance: Stop = home ? stopFrom(home) : { id: "entrance", name: "Entrance", pos: [0, 1.6, 7], target: [0, 1.4, 0], fov: 50 };
  const perBay = bays.map((b: any): Stop => {
    const set = cameras.find((c: any) => c.id === b.camera_stop_id);
    if (set) return { ...stopFrom(set), bayId: b.id };
    const r = (+b.rotation_y * Math.PI) / 180, d = Math.max(2.4, +b.width);
    const x = +b.pos_x, z = +b.pos_z;
    return { id: `bay-${b.id}`, name: b.name, bayId: b.id, fov: 46,
      pos: [x + Math.sin(r) * d, +b.pos_y + 1.5, z + Math.cos(r) * d], target: [x, +b.pos_y + 1.3, z] };
  });
  const used = new Set([entrance.id, ...perBay.map((s) => s.id)]);
  const rank = (s: Stop) => cameras.find((c: any) => c.id === s.id)?.sort_order ?? bays.find((b: any) => b.id === s.bayId)?.sort_order ?? 0;
  const rest = [...perBay, ...cameras.filter((c: any) => !used.has(c.id)).map(stopFrom)].sort((a, b) => rank(a) - rank(b));
  return [entrance, ...rest];
}

export function anim(doc: Doc, key: string, fallback: number) {
  const a = doc.animations?.[key];
  return { ms: a ? (a.is_enabled ? a.duration_ms : 0) : fallback, delay: a?.is_enabled ? a.delay_ms : 0, ease: (a?.easing as string) || "power2.inOut" };
}
/** A specific transition wins over the global camera setting. */
export function moveTiming(doc: Doc, from: string, to: string) {
  const t = doc.cameraTransitions.find((x: any) => x.from_stop_id === from && x.to_stop_id === to);
  const g = anim(doc, "camera_move", 900);
  return t ? { ms: g.ms === 0 && doc.animations?.camera_move ? 0 : t.duration_ms, delay: 0, ease: t.easing as string } : g;
}

export type Tier = "high" | "medium" | "low";
export type Device = { software: boolean; touch: boolean; width: number; memory?: number; cores?: number; saveData?: boolean };
/** high: reflections and soft shadows. medium: phones and tablets, no live shadows. low: everything optional off. */
export function qualityTier(d: Device): Tier {
  const mobile = d.touch || d.width < 768;
  if (d.software || d.saveData || (d.memory ?? 8) <= 2 || (mobile && ((d.memory ?? 8) <= 4 || (d.cores ?? 8) <= 4))) return "low";
  return mobile ? "medium" : "high";
}
