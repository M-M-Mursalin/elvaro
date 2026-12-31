import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { Shell } from "@/components/admin/Shell";

const NAV: { group: string; items: [string, string, string][] }[] = [
  { group: "Overview", items: [["/admin", "Dashboard", "dashboard"], ["/admin/reports", "Reports", "dashboard"]] },
  { group: "Sales", items: [["/admin/orders", "Orders", "orders"], ["/admin/returns", "Returns & refunds", "orders"], ["/admin/customers", "Customers", "customers"], ["/admin/messages", "Messages", "customers"]] },
  { group: "Catalogue", items: [["/admin/products", "Products", "products"], ["/admin/inventory", "Inventory", "products"], ["/admin/categories", "Categories", "products"], ["/admin/collections", "Collections", "products"]] },
  { group: "Website", items: [["/admin/pages", "Pages & builder", "content"], ["/admin/design", "Theme editor", "content"], ["/admin/looks", "Shop the look", "content"], ["/admin/blog", "Journal", "content"], ["/admin/reviews", "Reviews", "content"], ["/admin/media", "Media library", "content"]] },
  { group: "Marketing", items: [["/admin/coupons", "Coupons", "marketing"], ["/admin/discounts", "Discounts", "marketing"], ["/admin/banners", "Banners", "marketing"], ["/admin/popups", "Popups", "marketing"], ["/admin/subscribers", "Newsletter", "marketing"]] },
  { group: "System", items: [["/admin/shipping", "Delivery zones", "settings"], ["/admin/settings", "Settings", "settings"], ["/admin/staff", "Staff & roles", "staff"], ["/admin/activity", "Activity log", "logs"], ["/admin/backup", "Backup", "logs"]] },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const { brand } = await getSettings();
  const nav = NAV.map((g) => ({ group: g.group, items: g.items.filter(([, , p]) => s.permissions.includes(p)).map(([h, l]) => [h, l] as [string, string]) })).filter((g) => g.items.length);
  return <Shell nav={nav} name={s.name || s.email} role={s.role!} brand={brand.name}>{children}</Shell>;
}
