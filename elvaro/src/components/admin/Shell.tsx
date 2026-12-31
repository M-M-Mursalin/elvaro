"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/app/actions/account";

export function Shell({ nav, name, role, brand, children }: { nav: { group: string; items: [string, string][] }[]; name: string; role: string; brand: string; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(path);
  if (seen !== path) { setSeen(path); setOpen(false); }
  const on = (href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));
  return (
    <div className="lg:flex">
      <div className="flex items-center justify-between bg-[#171615] px-4 py-3 text-white lg:hidden print:hidden">
        <strong className="tracking-widest">{brand}</strong>
        <button className="rounded border border-white/30 px-3 py-1" onClick={() => setOpen(!open)} aria-expanded={open}>Menu</button>
      </div>
      <aside className={`${open ? "block" : "hidden"} bg-[#171615] text-[#cfcac5] lg:sticky lg:top-0 lg:block lg:h-svh lg:w-56 lg:shrink-0 lg:overflow-y-auto print:!hidden`}>
        <p className="hidden px-5 py-5 text-lg font-bold tracking-[.2em] text-white lg:block">{brand}</p>
        <nav className="px-3 pb-4" aria-label="Admin">
          {nav.map((g) => (
            <div key={g.group} className="mb-3">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-[#8b8580]">{g.group}</p>
              {g.items.map(([href, label]) => <Link key={href} href={href} aria-current={on(href) ? "page" : undefined} className={`block rounded-md px-2 py-1.5 text-[13px] ${on(href) ? "bg-white/12 font-semibold text-white" : "hover:bg-white/6 hover:text-white"}`}>{label}</Link>)}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 px-5 py-4 text-xs">
          <p className="truncate text-white">{name}</p><p className="capitalize text-[#8b8580]">{role}</p>
          <div className="mt-2 flex gap-3"><Link href="/" className="underline">View store</Link><form action={signOut}><button className="underline">Sign out</button></form></div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-7">{children}</main>
    </div>
  );
}
