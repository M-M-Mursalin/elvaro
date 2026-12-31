export type Field = {
  name: string; label: string;
  type: "text" | "textarea" | "number" | "boolean" | "select" | "color" | "image" | "datetime" | "list" | "tags" | "ref" | "products" | "slug" | "password";
  options?: [string, string][]; ref?: "products" | "categories" | "collections" | "roles";
  fields?: Field[]; itemLabel?: string; help?: string; required?: boolean; min?: number; max?: number;
};
export const f = (name: string, label: string, type: Field["type"] = "text", extra: Partial<Field> = {}): Field => ({ name, label, type, ...extra });
export const opts = (...v: string[]): [string, string][] => v.map((x) => [x, x.replace(/[-_]/g, " ")]);
export type Options = Partial<Record<NonNullable<Field["ref"]>, [string, string][]>>;
