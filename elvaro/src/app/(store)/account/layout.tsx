import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { signOut } from "@/app/actions/account";

export const metadata = { title: "Account", robots: { index: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  return (
    <div className="wrap py-10">
      <h1 className="h2">Hello, {s.name.split(" ")[0] || "there"}.</h1>
      <nav aria-label="Account" className="no-scrollbar mt-6 flex gap-6 overflow-x-auto border-b border-line pb-3 text-sm font-semibold">
        <Link href="/account">Overview</Link><Link href="/account/orders">Orders</Link><Link href="/account/addresses">Addresses</Link><Link href="/wishlist">Saved pieces</Link><Link href="/account/settings">Settings</Link>
        {s.role && <Link href="/admin" className="text-accent">Admin</Link>}
        <form action={signOut} className="ml-auto"><button className="whitespace-nowrap">Sign out</button></form>
      </nav>
      <div className="py-8">{children}</div>
    </div>
  );
}
