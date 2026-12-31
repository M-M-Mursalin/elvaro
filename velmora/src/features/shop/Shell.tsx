import { strings } from "@/lib/server";

export async function Shell({ lang, path, title, children }: { lang: "en" | "bn"; path: string; title: string; children: React.ReactNode }) {
  const t = await strings(lang), other = lang === "en" ? "bn" : "en";
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 print:hidden">
        <a href={`/${lang}`} className="tracking-[0.3em]">VELMORA</a>
        <nav className="flex gap-4"><a href={`/${lang}/cart`}>{t("cart.title")}</a><a href={`/${lang}/account`}>{t("nav.account")}</a></nav>
        <a href={`/${other}${path}`} lang={other} className="rounded border border-stone-400 px-3 py-1">{other === "bn" ? "বাংলা" : "English"}</a>
      </header>
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </main>
    </>
  );
}
