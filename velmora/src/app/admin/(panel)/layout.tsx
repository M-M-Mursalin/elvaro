import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

async function logout() {
  "use server";
  const { db } = await requireAdmin();
  await db.auth.signOut();
  redirect("/admin/login");
}
const upcoming = ["Appearance"];

export default async function Panel({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireAdmin();
  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="print:hidden space-y-4 bg-emerald-950 p-4 text-white">
        <p className="tracking-[0.3em]">VELMORA</p>
        <nav className="flex flex-wrap gap-4 md:flex-col md:gap-2">
          <Link href="/admin">Dashboard</Link>
          <Link href="/admin/orders">Orders</Link>
          <Link href="/admin/customers">Customers</Link>
          <Link href="/admin/c/shipping_methods">Delivery</Link>
          <Link href="/admin/c/coupons">Coupons</Link>
          <Link href="/admin/store">Store, tax &amp; COD</Link>
          <Link href="/admin/publishing">Publishing</Link>
          <Link href="/admin/c/pages">Pages</Link>
          <Link href="/admin/c/navigation_items">Navigation</Link>
          <Link href="/admin/c/products">Products</Link>
          <Link href="/admin/c/categories">Categories</Link>
          <Link href="/admin/c/option_types">Sizes & colors</Link>
          <Link href="/admin/c/outfit_collections">Collections</Link>
          <Link href="/admin/c/outfits">Outfits</Link>
          <Link href="/admin/c/bays">Bays</Link>
          <Link href="/admin/editor">Showroom editor</Link>
          <Link href="/admin/c/environments">Showroom</Link>
          <Link href="/admin/c/animation_settings">Animations</Link>
          <Link href="/admin/inventory">Inventory</Link>
          <Link href="/admin/media">Media</Link>
          <Link href="/admin/languages">Languages</Link>
          <Link href="/admin/account">Account</Link>
        </nav>
        <ul className="hidden text-sm text-white/40 md:block">
          {upcoming.map((m) => <li key={m}>{m} (coming)</li>)}
        </ul>
        <p className="text-xs break-all">{user.email} · {role}</p>
        <form action={logout}><button>Sign out</button></form>
      </aside>
      <main className="p-6">{children}</main>
    </div>
  );
}
