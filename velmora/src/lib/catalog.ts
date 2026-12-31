/** One description per record type drives its list, form, validation and save. */
export type Field = { n: string; l: string; t: "text" | "area" | "num" | "check" | "slug" | "media" | "ref" | "enum" | "color" | "medias" | "money" | "percent";
  ref?: string; opt?: string[]; req?: boolean; in?: "content" | "style" };
export type Entity = { table: string; title: string; label?: string; fields: Field[]; bn?: string[];
  children?: [entity: string, fk: string][]; bnIn?: "content" };

const f = (n: string, l: string, t: Field["t"] = "text", x: Partial<Field> = {}): Field => ({ n, l, t, ...x });
const req = { req: true };
const order = f("sort_order", "Display order", "num");
const ref = (n: string, l: string, table: string, required = true) => f(n, l, "ref", { ref: table, req: required });
const image = (n: string, l: string, required = false) => f(n, l, "media", { req: required });

export const entities: Record<string, Entity> = {
  products: { table: "products", title: "Products", label: "name", bn: ["name", "description"],
    fields: [f("name", "Name", "text", req), f("slug", "URL slug", "slug"), f("description", "Description", "area"),
      ref("category_id", "Category", "categories", false), image("front_media_id", "Front image"), image("back_media_id", "Back image"),
      f("is_enabled", "Visible (needs a front image)", "check"), f("is_featured", "Featured", "check"),
      f("is_new_arrival", "New arrival", "check"), order],
    children: [["product_media", "product_id"], ["product_color_media", "product_id"], ["placements", "product_id"]] },
  categories: { table: "categories", title: "Categories", label: "name", bn: ["name"],
    fields: [f("name", "Name", "text", req), f("slug", "URL slug", "slug"), order] },
  option_types: { table: "option_types", title: "Options (size, color)", label: "name", bn: ["name"],
    fields: [f("name", "Name", "text", req), f("kind", "Type", "enum", { opt: ["text", "color"] }), order],
    children: [["option_values", "option_type_id"]] },
  option_values: { table: "option_values", title: "Values", label: "label", bn: ["label"],
    fields: [ref("option_type_id", "Option", "option_types"), f("label", "Value", "text", req), f("swatch", "Swatch (#rrggbb)", "color"), order] },
  outfit_collections: { table: "outfit_collections", title: "Outfit collections", label: "name", bn: ["name"],
    fields: [f("name", "Name", "text", req), ref("environment_id", "Showroom", "environments"), f("is_enabled", "Visible", "check"), order] },
  outfits: { table: "outfits", title: "Outfits", label: "name", bn: ["name", "description", "button_label"],
    fields: [f("name", "Name", "text", req), ref("collection_id", "Collection", "outfit_collections"), f("description", "Description", "area"),
      f("button_label", "Button label"), f("button_url", "Button link"), image("model_media_id", "Model photo"),
      ref("bay_id", "Showroom bay", "bays", false), f("is_enabled", "Visible (needs a model photo)", "check"), order],
    children: [["outfit_products", "outfit_id"]] },
  bays: { table: "bays", title: "Showroom bays", label: "name",
    fields: [f("name", "Name", "text", req), ref("environment_id", "Showroom", "environments"),
      f("template", "Template", "enum", { opt: ["rail", "table", "wall"] }), image("image_media_id", "Bay sign image"), ref("camera_stop_id", "Camera position (blank = automatic)", "camera_stops", false), f("pos_x", "Position X", "num"), f("pos_y", "Position Y", "num"),
      f("pos_z", "Position Z", "num"), f("rotation_y", "Rotation (degrees)", "num"), f("width", "Width", "num"),
      f("is_enabled", "Visible", "check"), order],
    children: [["placements", "bay_id"]] },
  product_media: { table: "product_media", title: "Gallery", fields: [ref("product_id", "Product", "products"), image("media_id", "Image", true), order] },
  product_color_media: { table: "product_color_media", title: "Images per color",
    fields: [ref("product_id", "Product", "products"), ref("option_value_id", "Color", "option_values"),
      image("front_media_id", "Front image", true), image("back_media_id", "Back image")] },
  placements: { table: "placements", title: "Showroom placement",
    fields: [ref("bay_id", "Bay", "bays"), ref("product_id", "Product", "products"),
      f("display", "Display", "enum", { opt: ["hanging", "folded", "flat"] }), f("offset_x", "Offset X", "num"),
      f("offset_y", "Offset Y", "num"), f("offset_z", "Offset Z", "num"), f("rotation_y", "Rotation (degrees)", "num"),
      f("scale", "Scale (0.1–5)", "num"), order] },
  outfit_products: { table: "outfit_products", title: "Products in this outfit",
    fields: [ref("outfit_id", "Outfit", "outfits"), ref("product_id", "Product", "products"), order] },
};
const c = (n: string, l: string, t: Field["t"] = "text", x: Partial<Field> = {}) => f(n, l, t, { in: "content", ...x });
Object.assign(entities, {
  pages: { table: "pages", title: "Pages", label: "title", bn: ["title"],
    fields: [f("title", "Title", "text", req), f("slug", "URL slug", "slug"), f("is_enabled", "Visible", "check")],
    children: [["page_sections", "page_id"], ["seo", "page_id"]] },
  page_sections: { table: "page_sections", title: "Sections", bn: ["heading", "subheading", "body", "button_label"], bnIn: "content",
    fields: [ref("page_id", "Page", "pages"), f("type", "Section type", "enum", { opt: ["hero", "rich_text", "image", "video", "gallery", "product_grid", "cta"] }),
      c("heading", "Heading"), c("subheading", "Subheading"), c("body", "Body text", "area"), c("image", "Image", "media"),
      c("video", "Video", "media", { ref: "video" }), c("images", "Gallery images", "medias"), c("button_label", "Button label"),
      c("button_url", "Button link"), c("filter", "Products shown (product grid)", "enum", { opt: ["all", "featured", "new"] }),
      f("background", "Background (#rrggbb)", "color", { in: "style" }), f("text_color", "Text color (#rrggbb)", "color", { in: "style" }),
      f("spacing", "Spacing", "enum", { in: "style", opt: ["medium", "small", "large"] }),
      f("layout", "Layout", "enum", { in: "style", opt: ["center", "left", "split"] }),
      f("is_enabled", "Visible", "check"), order] },
  seo: { table: "seo", title: "Search and sharing (SEO)", bn: ["meta_title", "meta_description", "og_title", "og_description"],
    fields: [ref("page_id", "Page", "pages"), f("meta_title", "Meta title"), f("meta_description", "Meta description", "area"),
      f("meta_keywords", "Keywords"), f("og_title", "Social title"), f("og_description", "Social description", "area"),
      image("og_image_id", "Social image"), f("canonical_url", "Canonical URL"), f("noindex", "Hide from search engines", "check")] },
  navigation_items: { table: "navigation_items", title: "Navigation", label: "label", bn: ["label"],
    fields: [f("label", "Label", "text", req), f("location", "Where", "enum", { opt: ["header", "footer"] }),
      ref("page_id", "Page (choose a page OR a link)", "pages", false), f("url", "Link"), f("is_enabled", "Visible", "check"), order] },
} satisfies Record<string, Entity>);

const n3 = (p: string, l: string) => ["x", "y", "z"].map((a) => f(`${p}_${a}`, `${l} ${a.toUpperCase()}`, "num"));
const EASE = ["power3.inOut", "power2.inOut", "power1.inOut", "power2.out", "power2.in", "sine.inOut", "expo.inOut", "none"];
Object.assign(entities, {
  environments: { table: "environments", title: "Showroom settings", label: "name", bn: ["name"],
    fields: [f("name", "Name", "text", req), f("slug", "URL slug", "slug"), f("is_enabled", "Visible", "check"), f("is_entry", "Entrance showroom", "check"),
      f("wall_color", "Wall color", "color"), f("floor_color", "Floor color", "color"), f("wood_color", "Wood color", "color"),
      f("curtain_color", "Curtain color", "color"), f("exposure", "Brightness (0–4)", "num"), f("room_width", "Room width", "num"),
      f("room_depth", "Room depth", "num"), f("room_height", "Room height", "num"), order],
    children: [["camera_stops", "environment_id"], ["lights", "environment_id"], ["camera_transitions", "environment_id"], ["tour_steps", "environment_id"]] },
  camera_stops: { table: "camera_stops", title: "Camera positions", label: "name",
    fields: [ref("environment_id", "Showroom", "environments"), f("name", "Name", "text", req), ...n3("pos", "Position"), ...n3("target", "Look at"),
      f("fov", "Field of view (15–100)", "num"), f("is_default", "Entrance view", "check"), order] },
  lights: { table: "lights", title: "Lights (none = built-in lighting)",
    fields: [ref("environment_id", "Showroom", "environments"), f("type", "Type", "enum", { opt: ["directional", "spot", "point", "hemisphere", "ambient"] }),
      f("color", "Color", "color"), f("intensity", "Intensity", "num"), ...n3("pos", "Position"), f("cast_shadow", "Cast shadows", "check"), f("is_enabled", "On", "check")] },
  camera_transitions: { table: "camera_transitions", title: "Speed for specific camera moves",
    fields: [ref("environment_id", "Showroom", "environments"), ref("from_stop_id", "From", "camera_stops"), ref("to_stop_id", "To", "camera_stops"),
      f("duration_ms", "Duration (ms)", "num"), f("easing", "Easing", "enum", { opt: EASE })] },
  tour_steps: { table: "tour_steps", title: "Automatic tour (none = every bay, then every outfit)",
    fields: [ref("environment_id", "Showroom", "environments"), f("action", "Step", "enum", { opt: ["move", "curtain"] }),
      ref("camera_stop_id", "Camera position (for move)", "camera_stops", false), ref("outfit_id", "Outfit (for curtain)", "outfits", false),
      f("hold_ms", "Pause (ms)", "num"), order] },
  animation_settings: { table: "animation_settings", title: "Animations", label: "key",
    fields: [f("is_enabled", "Enabled", "check"), f("duration_ms", "Duration (ms)", "num"), f("delay_ms", "Delay (ms)", "num"), f("easing", "Easing", "enum", { opt: EASE.concat("power1.out") })] },
} satisfies Record<string, Entity>);

Object.assign(entities, {
  shipping_methods: { table: "shipping_methods", title: "Delivery charges", label: "name", bn: ["name"],
    fields: [f("name", "Name", "text", req), f("area", "Area", "enum", { opt: ["inside_dhaka", "outside_dhaka"] }), f("price_minor", "Charge ৳", "money", req),
      f("free_over_minor", "Free delivery from ৳ (blank = never)", "money"), f("carrier", "Courier"), f("min_days", "Fastest (days)"), f("max_days", "Slowest (days)"),
      f("allows_cod", "Cash on delivery allowed", "check"), f("is_enabled", "Offered at checkout", "check"), order] },
  coupons: { table: "coupons", title: "Coupons", label: "code",
    fields: [f("code", "Code", "text", req), f("type", "Type", "enum", { opt: ["percent", "fixed", "free_shipping"] }), f("percent_bps", "Percent off", "percent"),
      f("amount_minor", "Amount off ৳", "money"), f("min_subtotal_minor", "Minimum order ৳", "money"), f("max_discount_minor", "Maximum discount ৳", "money"),
      f("starts_at", "Starts (YYYY-MM-DD)"), f("ends_at", "Ends (YYYY-MM-DD)"), f("usage_limit", "Total uses"), f("per_customer_limit", "Uses per customer"),
      f("is_enabled", "Active", "check")] },
} satisfies Record<string, Entity>);

export const labelColumn: Record<string, string> = { camera_stops: "name", categories: "name", products: "name", bays: "name", environments: "name",
  pages: "title", outfit_collections: "name", outfits: "name", option_types: "name", option_values: "label" };

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || `item-${Date.now().toString(36)}`;

/** Only configured columns are ever written. Throws on missing or malformed input. */
export function toRow(e: Entity, form: FormData) {
  const row: Record<string, unknown> = {};
  for (const { n, t, req, in: group } of e.fields) {
    if (group) {
      const value = t === "medias" ? form.getAll(n).map(String).filter(Boolean) : String(form.get(n) ?? "").trim();
      if (req && !value) throw new Error("missing");
      ((row[group] ??= {}) as Record<string, unknown>)[n] = value;
      continue;
    }
    const raw = String(form.get(n) ?? "").trim();
    if (t === "check") { row[n] = form.has(n); continue; }
    if (req && !raw) throw new Error("missing");
    if (t === "money") { row[n] = paisa(raw); continue; }
    if (t === "percent") { row[n] = raw ? Math.round(Number(raw) * 100) : null; continue; }
    if (n === "code") { row[n] = raw.toUpperCase(); continue; }
    if (["usage_limit", "per_customer_limit", "max_weight_g", "min_days", "max_days", "starts_at", "ends_at"].includes(n)) { row[n] = raw || null; continue; }
    if (t === "num") { if (raw) { if (!Number.isFinite(Number(raw))) throw new Error("number"); row[n] = Number(raw); } }
    else if (t === "color" && !raw && n !== "swatch") continue;
    else if (t === "slug") row[n] = slugify(raw || String(form.get("name") ?? ""));
    else if (t === "media" || t === "ref" || t === "color" || n === "button_url" || n === "url" || n === "canonical_url") row[n] = raw || null;
    else if (n !== "button_label" || raw) row[n] = raw;
  }
  if (e.bn) {
    const bn = Object.fromEntries(e.bn.map((k) => [k, String(form.get(`bn_${k}`) ?? "").trim()]).filter(([, v]) => v));
    row.i18n = Object.keys(bn).length ? { bn: e.bnIn ? { [e.bnIn]: bn } : bn } : {};
  }
  return row;
}

export function paisa(v: FormDataEntryValue | null) {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw new Error("price");
  return Math.round(Number(s) * 100);
}
export const messages: Record<string, string> = {
  "23505": "That already exists (name, slug, SKU, image or size/color combination).",
  "23503": "It is still in use, for example by open orders, so it cannot be removed.",
  "23514": "Check the values. Visible items need their photo, sale price must be lower, stock cannot go below reserved, and bays must match the showroom.",
  "23502": "Fill in all required fields.", invalid: "Fill in all required fields with valid values.",
};
/** Delete only; variants are saved through save_variant(). */
entities.variants = { table: "product_variants", title: "Variants", fields: [] };
