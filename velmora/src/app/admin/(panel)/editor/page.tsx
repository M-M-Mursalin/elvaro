import { requireAdmin } from "@/lib/auth";
import Loader from "./Loader";

export default async function EditorPage() {
  const { db } = await requireAdmin();
  const all = async (table: string, order = "sort_order") => (await db.from(table).select("*").order(order).limit(2000).throwOnError()).data!;
  const environments = await all("environments");
  const env = environments.find((e) => e.is_entry) ?? environments[0];
  if (!env) return <p>Create a showroom first.</p>;
  const [bays, placements, cameraStops, cameraTransitions, tourSteps, lights, products, outfits, collections, media, animations, settings, productMedia, colorMedia, optionTypes, optionValues] =
    await Promise.all([all("bays"), all("placements"), all("camera_stops"), all("camera_transitions", "id"), all("tour_steps"), all("lights", "id"),
      all("products"), all("outfits"), all("outfit_collections"), all("media_assets", "created_at"), all("animation_settings", "key"),
      all("site_settings", "id"), all("product_media"), all("product_color_media", "id"), all("option_types"), all("option_values")]);
  const mine = <T extends { environment_id: string }>(rows: T[]) => rows.filter((r) => r.environment_id === env.id);
  const bayIds = new Set(mine(bays).map((b) => b.id));
  const doc = {
    environments: [env], settings: settings[0], products, outfits, outfitCollections: collections, outfitProducts: [],
    productMedia, productColorMedia: colorMedia, optionTypes, optionValues, ui: {},
    animations: Object.fromEntries(animations.map((a) => [a.key, a])),
    media: Object.fromEntries(media.map((m) => [m.id, { bucket: m.bucket, path: m.path, kind: m.kind, alt: m.alt_text }])),
  };
  const draft = {
    environment: env, bays: mine(bays), placements: placements.filter((p) => bayIds.has(p.bay_id)), cameraStops: mine(cameraStops),
    cameraTransitions: mine(cameraTransitions), tourSteps: mine(tourSteps), lights: mine(lights), intro: doc.animations.intro_unzip,
  };
  const images = media.filter((m) => m.kind === "image").map((m) => ({ id: m.id, name: m.file_name }));
  return <Loader doc={doc} initial={draft} images={images} />;
}
