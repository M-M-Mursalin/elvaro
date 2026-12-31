"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "./StoreProvider";
import { cartStore } from "./state";
import { Bag, Close, Heart, Menu, Plus, Search, User } from "./Icons";

export function Wordmark({ className = "" }: { className?: string }) {
  const { brand } = useStore().settings;
  return brand.logo
    ? <Image src={brand.logo} alt={brand.name} width={140} height={32} className={`h-7 w-auto object-contain ${className}`} />
    : <span className={`font-head text-[22px] font-extrabold tracking-[0.01em] ${className}`}>{brand.wordmark || brand.name}</span>;
}

export function Header() {
  const { settings, t, setDrawer, setSearch, wish, locale, signedIn } = useStore();
  const h = settings.header;
  const count = cartStore.use().reduce((n, l) => n + l.qty, 0);
  const [menu, setMenu] = useState(false);
  const [mega, setMega] = useState<number | null>(null);
  const [sub, setSub] = useState<number | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const [seen, setSeen] = useState(path);
  if (seen !== path) { setSeen(path); setMenu(false); setMega(null); }

  useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener("scroll", f, { passive: true }); return () => window.removeEventListener("scroll", f); }, []);
  useEffect(() => { document.body.style.overflow = menu ? "hidden" : ""; return () => { document.body.style.overflow = ""; }; }, [menu]);
  const setLang = (l: string) => { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  const open = mega !== null ? h.nav[mega] : null;

  return (
    <>
      {h.announcementEnabled && <Link href={h.announcementHref || "#"} className="no-print block bg-ink px-4 py-2 text-center text-[11px] font-semibold tracking-wide text-bg">{h.announcementText}</Link>}
      <header className={`no-print ${h.sticky ? "sticky top-0" : "relative"} z-50 bg-bg transition-shadow ${scrolled ? "shadow-[0_1px_0_var(--line)]" : ""}`} onMouseLeave={() => setMega(null)} onKeyDown={(e) => { if (e.key === "Escape") { setMega(null); setMenu(false); } }}>
        <div className="flex h-[var(--header)] flex-col px-[var(--gutter)]">
          <div className="hidden h-7 items-center justify-end gap-6 text-[10px] text-muted lg:flex">
            {h.utility.map((l, i) => <Link key={i} href={l.href} className="hover:text-ink">{l.label}</Link>)}
            {h.showLanguage && settings.i18n.languageToggle && <button type="button" onClick={() => setLang(locale === "en" ? "bn" : "en")} lang={locale === "en" ? "bn" : "en"} className="hover:text-ink">{locale === "en" ? "বাংলা" : "English"}</button>}
          </div>
          <div className="grid flex-1 grid-cols-[auto_1fr_auto] items-center gap-4">
            <div className="flex items-center gap-2">
              <button type="button" className="-ml-2 grid size-10 place-items-center lg:hidden" aria-label={t("menu")} aria-expanded={menu} onClick={() => setMenu(true)}><Menu className="size-5" /></button>
              <Link href="/" aria-label={settings.brand.name}><Wordmark /></Link>
            </div>
            <nav aria-label="Main" className="hidden justify-center gap-9 lg:flex">
              {h.nav.map((item, i) => (
                <Link key={i} href={item.href} onMouseEnter={() => setMega(item.links?.length ? i : null)} onFocus={() => setMega(item.links?.length ? i : null)} aria-expanded={item.links?.length ? mega === i : undefined}
                  className="group relative py-2 text-xs font-semibold">
                  {item.label}<span className={`absolute inset-x-0 bottom-0 h-px origin-left bg-ink transition-transform duration-300 group-hover:scale-x-100 ${path === item.href || mega === i ? "scale-x-100" : "scale-x-0"}`} />
                </Link>
              ))}
            </nav>
            <div className="col-start-3 flex items-center justify-end">
              {h.showSearch && <>
                <button type="button" onClick={() => setSearch(true)} className="mr-2 hidden h-8 w-48 items-center gap-2 rounded-full bg-surface px-3 text-xs text-muted xl:flex"><Search className="size-3.5" />{t("search")}</button>
                <button type="button" onClick={() => setSearch(true)} aria-label={t("search")} className="grid size-10 place-items-center xl:hidden"><Search /></button>
              </>}
              {h.showWishlist && <Link href="/wishlist" aria-label={`${t("wishlist")} (${wish.length})`} className="relative hidden size-10 place-items-center sm:grid"><Heart />{wish.length > 0 && <Badge n={wish.length} />}</Link>}
              {h.showAccount && <Link href={signedIn ? "/account" : "/login"} aria-label={t("account")} className="grid size-10 place-items-center"><User /></Link>}
              {h.showBag && <button type="button" onClick={() => setDrawer(true)} aria-label={`${t("bag")} (${count})`} className="relative -mr-2 grid size-10 place-items-center"><Bag />{count > 0 && <Badge n={count} />}</button>}
            </div>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="absolute inset-x-0 top-full hidden border-y border-line bg-bg lg:block">
              <div className="wrap flex justify-center gap-24 py-10">
                <ul className="space-y-3">
                  <li className="eyebrow">{open.label}</li>
                  {open.links.map((l, j) => <motion.li key={j} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: j * 0.03 }}><Link href={l.href} className="text-xl font-bold hover:text-accent">{l.label}</Link></motion.li>)}
                </ul>
                {open.image && <Link href={open.imageHref || open.href} className="fx relative block h-56 w-48 bg-surface"><Image src={open.image} alt="" fill sizes="200px" className="object-contain p-4" /></Link>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
      <AnimatePresence>
        {menu && (
          <motion.div role="dialog" aria-modal="true" aria-label={t("menu")} initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} className="fixed inset-0 z-[60] flex flex-col overflow-auto bg-bg p-5 lg:hidden">
            <div className="flex items-center justify-between"><Wordmark /><button type="button" aria-label={t("close")} onClick={() => setMenu(false)} className="grid size-10 place-items-center"><Close className="size-5" /></button></div>
            <ul className="mt-8">
              {h.nav.map((item, i) => (
                <motion.li key={i} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 + i * 0.05 }} className="border-b border-line">
                  <div className="flex items-center justify-between">
                    <Link href={item.href} onClick={() => setMenu(false)} className="flex-1 py-4 font-head text-2xl font-extrabold">{item.label}</Link>
                    {!!item.links?.length && <button type="button" aria-label={`Show ${item.label} links`} aria-expanded={sub === i} onClick={() => setSub(sub === i ? null : i)} className="grid size-11 place-items-center"><Plus className={`size-4 transition-transform ${sub === i ? "rotate-45" : ""}`} /></button>}
                  </div>
                  <AnimatePresence initial={false}>{sub === i && <motion.ul initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">{item.links.map((l, j) => <li key={j}><Link href={l.href} onClick={() => setMenu(false)} className="block py-2.5 pl-2 text-sm font-semibold">{l.label}</Link></li>)}<li className="h-3" /></motion.ul>}</AnimatePresence>
                </motion.li>
              ))}
            </ul>
            <div className="mt-auto space-y-3 pt-8 text-sm">
              <Link href="/wishlist" onClick={() => setMenu(false)} className="block">{t("wishlist")} ({wish.length})</Link>
              {h.utility.map((l, i) => <Link key={i} href={l.href} onClick={() => setMenu(false)} className="block text-muted">{l.label}</Link>)}
              {settings.i18n.languageToggle && <button type="button" onClick={() => setLang(locale === "en" ? "bn" : "en")} className="block font-semibold">{locale === "en" ? "বাংলা" : "English"}</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
const Badge = ({ n }: { n: number }) => <motion.span key={n} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="absolute right-0.5 top-1 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-bold leading-4 text-white">{n}</motion.span>;
