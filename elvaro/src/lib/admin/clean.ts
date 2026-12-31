import { slugify } from "../format";
import type { Field } from "./fields";

export class Invalid extends Error {}
const SAFE_URL = /^(https?:\/\/|\/(?!\/)|#|mailto:|tel:|$)/i;

/** Coerce and validate submitted values against a field schema. Unknown keys are dropped. */
export function clean(fields: Field[], input: Record<string, unknown>, mode: "row" | "content" = "content"): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = input?.[field.name];
    const blank = raw === undefined || raw === null || raw === "";
    if (blank && field.required) throw new Invalid(`${field.label} is required`);
    switch (field.type) {
      case "number": {
        if (blank) { out[field.name] = mode === "row" ? undefined : ""; break; }
        const n = Number(raw);
        if (!Number.isFinite(n) || (field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) throw new Invalid(`${field.label} is out of range`);
        out[field.name] = n; break;
      }
      case "boolean": out[field.name] = raw === true || raw === "true"; break;
      case "datetime": out[field.name] = blank ? null : new Date(String(raw)).toISOString(); break;
      case "list": out[field.name] = Array.isArray(raw) ? raw.slice(0, 100).map((r) => clean(field.fields!, r as Record<string, unknown>, mode)) : []; break;
      case "tags": case "products":
        out[field.name] = (Array.isArray(raw) ? raw : String(raw ?? "").split(",")).map((s) => String(s).trim()).filter(Boolean).slice(0, 200); break;
      case "select":
        if (!blank && field.options && !field.options.some(([v]) => v === raw)) throw new Invalid(`${field.label}: invalid choice`);
        out[field.name] = blank ? "" : String(raw); break;
      default: {
        const s = String(raw ?? "").slice(0, 20000);
        const isLink = field.type === "image" || /^(href|url)$|Href$/.test(field.name);
        if (isLink && !SAFE_URL.test(s)) throw new Invalid(`${field.label} must start with https:// or /`);
        if (field.type === "color" && s && !/^#[0-9a-fA-F]{3,8}$|^rgba?\([\d\s.,%]+\)$/.test(s)) throw new Invalid(`${field.label} must be a colour like #AABBCC`);
        out[field.name] = field.type === "slug" ? slugify(s || String(input.name ?? input.title ?? "")) : s;
        if (field.type === "slug" && !out[field.name]) throw new Invalid("A URL slug is required");
      }
    }
  }
  return out;
}
