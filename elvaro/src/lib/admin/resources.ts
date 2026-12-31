import { f, opts, type Field } from "./fields";

export type Resource = {
  table: string; title: string; one: string; permission: string; fields: Field[]; columns: string[]; search: string[];
  order: [string, boolean]; create?: boolean; remove?: boolean; help?: string;
};
const active = f("active", "Active", "boolean");
const when = [f("starts_at", "Starts", "datetime"), f("ends_at", "Ends", "datetime")];
const slug = f("slug", "URL slug (empty = from name)", "slug");
const seo = [f("seo_title", "SEO title"), f("seo_description", "SEO description", "textarea")];
const statuses = (name: string, ...v: string[]) => f(name, "Status", "select", { options: opts(...v), required: true });

export const RESOURCES: Record<string, Resource> = {
  categories: { table: "categories", title: "Categories", one: "category", permission: "products", columns: ["name", "slug", "sort", "visible"], search: ["name", "slug"], order: ["sort", true],
    fields: [f("name", "Name", "text", { required: true }), f("name_bn", "Name (বাংলা)"), slug, f("description", "Description", "textarea"), f("image", "Image", "image"), f("sort", "Order", "number"), f("visible", "Visible", "boolean"), ...seo] },
  collections: { table: "collections", title: "Collections", one: "collection", permission: "products", columns: ["name", "season", "sort", "visible"], search: ["name", "slug"], order: ["sort", true],
    fields: [f("name", "Name", "text", { required: true }), f("name_bn", "Name (বাংলা)"), slug, f("season", "Season"), f("description", "Description", "textarea"), f("image", "Image", "image"), f("sort", "Order", "number"), f("visible", "Visible", "boolean"), ...seo] },
  looks: { table: "looks", title: "Shop the look", one: "look", permission: "content", columns: ["name", "sort", "visible"], search: ["name"], order: ["sort", true],
    fields: [f("name", "Name", "text", { required: true }), f("image", "Model photo (transparent or cream background)", "image", { required: true }), f("sort", "Order", "number"), f("visible", "Visible", "boolean")] },
  coupons: { table: "coupons", title: "Coupons", one: "coupon", permission: "marketing", columns: ["code", "type", "value", "used_count", "active"], search: ["code"], order: ["code", true],
    fields: [f("code", "Code", "text", { required: true }), f("type", "Type", "select", { options: opts("percent", "fixed", "free_shipping"), required: true }), f("value", "Value (% or ৳)", "number", { min: 0 }), f("min_subtotal", "Minimum order ৳", "number", { min: 0 }), f("max_discount", "Maximum discount ৳", "number"), ...when, f("usage_limit", "Total uses", "number"), f("per_user_limit", "Uses per customer", "number"), active] },
  discounts: { table: "discounts", title: "Automatic discounts", one: "discount", permission: "marketing", columns: ["name", "type", "value", "scope", "active"], search: ["name"], order: ["name", true],
    fields: [f("name", "Name", "text", { required: true }), f("type", "Type", "select", { options: opts("percent", "fixed"), required: true }), f("value", "Value", "number", { required: true, min: 0 }), f("scope", "Applies to", "select", { options: opts("all", "category", "collection", "product"), required: true }), f("target_slug", "Category / collection / product slug"), ...when, active] },
  shipping: { table: "shipping_zones", title: "Delivery zones", one: "zone", permission: "settings", columns: ["name", "fee", "free_over", "is_default", "active"], search: ["name"], order: ["sort", true],
    help: "A district uses the first active zone that lists it; otherwise the default zone.",
    fields: [f("name", "Zone name", "text", { required: true }), f("districts", "Districts (comma separated)", "tags"), f("fee", "Delivery charge ৳", "number", { required: true, min: 0 }), f("free_over", "Free over ৳", "number"), f("eta", "Delivery time"), f("sort", "Order", "number"), f("is_default", "Default (all other districts)", "boolean"), active] },
  banners: { table: "banners", title: "Banners", one: "banner", permission: "marketing", columns: ["title", "active", "starts_at", "ends_at"], search: ["title"], order: ["sort", true], help: "Active banners show under the header on the homepage.",
    fields: [f("title", "Title", "text", { required: true }), f("subtitle", "Subtitle"), f("image", "Image", "image"), f("href", "Link"), f("cta", "Button text"), ...when, f("sort", "Order", "number"), active] },
  popups: { table: "popups", title: "Popups", one: "popup", permission: "marketing", columns: ["title", "delay_seconds", "active"], search: ["title"], order: ["title", true],
    fields: [f("title", "Title", "text", { required: true }), f("body", "Text", "textarea"), f("image", "Image", "image"), f("cta", "Button text"), f("href", "Link"), f("delay_seconds", "Delay (seconds)", "number", { min: 0 }), f("frequency_days", "Show again after (days)", "number", { min: 0 }), ...when, active] },
  blog: { table: "blog_posts", title: "Journal", one: "post", permission: "content", columns: ["title", "status", "published_at"], search: ["title", "slug"], order: ["created_at", false],
    fields: [f("title", "Title", "text", { required: true }), slug, f("excerpt", "Excerpt", "textarea"), f("body", "Body (## subheading, - list)", "textarea"), f("cover", "Cover image", "image"), statuses("status", "draft", "published"), f("published_at", "Publish date (future = scheduled)", "datetime"), ...seo] },
  reviews: { table: "reviews", title: "Reviews", one: "review", permission: "content", columns: ["author", "rating", "body", "status"], search: ["author", "body"], order: ["created_at", false], create: false,
    fields: [statuses("status", "pending", "approved", "rejected")] },
  returns: { table: "returns", title: "Returns, exchanges and refunds", one: "request", permission: "orders", columns: ["type", "status", "reason", "refund_amount", "created_at"], search: ["reason"], order: ["created_at", false], create: false, remove: false,
    help: "Refunds are sent outside this system (wallet, bank or gateway portal). Record the amount here and set the order's payment status.",
    fields: [f("type", "Type", "select", { options: opts("return", "exchange", "refund"), required: true }), statuses("status", "requested", "approved", "rejected", "received", "completed"), f("refund_amount", "Refund amount ৳", "number", { min: 0 }), f("admin_note", "Internal note", "textarea")] },
  subscribers: { table: "newsletter_subscribers", title: "Newsletter", one: "subscriber", permission: "marketing", columns: ["email", "status", "created_at"], search: ["email"], order: ["created_at", false],
    fields: [f("email", "Email", "text", { required: true }), statuses("status", "subscribed", "unsubscribed")] },
  messages: { table: "contact_messages", title: "Messages", one: "message", permission: "customers", columns: ["name", "email", "message", "status", "created_at"], search: ["name", "email", "message"], order: ["created_at", false], create: false,
    fields: [statuses("status", "new", "replied", "closed")] },
};
