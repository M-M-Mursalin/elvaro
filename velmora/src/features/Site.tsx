import type { Metadata } from "next";
import Showroom from "./showroom/Showroom";

type Doc = any;
const tr = (row: any, k: string, lang: string): string => (lang === "bn" && row?.i18n?.bn?.[k]) || row?.[k] || "";
function file(doc: Doc, id: string) {
  const m = doc.media?.[id];
  return m ? { src: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${m.bucket}/${m.path}`, alt: m.alt as string } : null;
}
function Img({ doc, id, lang, className }: { doc: Doc; id: string; lang: string; className?: string }) {
  const f = file(doc, id);
  const alt = (lang === "bn" && doc.mediaI18n?.[id]?.bn?.alt_text) || f?.alt || "";
  return f ? <img src={f.src} alt={alt} loading="lazy" className={className} /> : null;
}
const findPage = (doc: Doc, slug?: string) => doc?.pages.find((p: any) => (slug ? p.slug === slug : p.is_home));

export function pageMetadata(doc: Doc, lang: string, slug?: string): Metadata {
  const page = findPage(doc, slug);
  if (!page) return { title: "VELMORA" };
  const seo = doc.seo.find((s: any) => s.page_id === page.id);
  const title = tr(seo, "meta_title", lang) || `${tr(page, "title", lang)} · VELMORA`;
  const description = tr(seo, "meta_description", lang) || undefined;
  const path = page.is_home ? "" : `/${page.slug}`;
  const og = seo?.og_image_id ? file(doc, seo.og_image_id) : null;
  return {
    title, description, keywords: seo?.meta_keywords || undefined,
    robots: seo?.noindex ? { index: false, follow: false } : undefined,
    alternates: { canonical: seo?.canonical_url || `/${lang}${path}`, languages: { en: `/en${path}`, bn: `/bn${path}` } },
    openGraph: { title: tr(seo, "og_title", lang) || title, description: tr(seo, "og_description", lang) || description, images: og ? [og.src] : undefined },
  };
}

function Section({ doc, s, lang, base, prices }: { doc: Doc; s: any; lang: string; base: string; prices: any[] }) {
  const c = { ...s.content, ...(lang === "bn" ? s.i18n?.bn?.content : {}) };
  const st = s.style ?? {};
  const space = ({ small: "py-4", large: "py-24" } as Record<string, string>)[st.spacing] ?? "py-12";
  const video = c.video ? file(doc, c.video) : null;
  const products = s.type === "product_grid"
    ? doc.products.filter((p: any) => c.filter === "featured" ? p.is_featured : c.filter === "new" ? p.is_new_arrival : true) : [];
  const href = c.button_url?.startsWith("/") ? `${base}${c.button_url}` : c.button_url;
  return (
    <section className={`px-4 ${space}`} style={{ background: st.background || undefined, color: st.text_color || undefined }}>
      <div className={`mx-auto max-w-5xl space-y-4 ${st.layout === "left" ? "" : st.layout === "split" ? "md:grid md:grid-cols-2 md:gap-8" : "text-center"}`}>
        <div className="space-y-3">
          {c.heading && (s.type === "hero" ? <h1 className="text-4xl font-semibold md:text-6xl">{c.heading}</h1> : <h2 className="text-2xl font-semibold">{c.heading}</h2>)}
          {c.subheading && <p className="text-lg">{c.subheading}</p>}
          {c.body && <p className="whitespace-pre-line">{c.body}</p>}
          {c.button_label && href && <a href={href} className="inline-block rounded bg-emerald-900 px-5 py-2 text-white">{c.button_label}</a>}
        </div>
        {c.image && <Img doc={doc} id={c.image} lang={lang} className="mx-auto max-w-full" />}
        {video && <video src={video.src} controls playsInline preload="metadata" className="w-full" />}
        {c.images?.length > 0 && <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{c.images.map((id: string) => <Img key={id} doc={doc} id={id} lang={lang} />)}</div>}
        {products.length > 0 && (
          <ul className="grid grid-cols-2 gap-4 md:col-span-2 md:grid-cols-4">
            {products.map((p: any) => {
              const own = prices.filter((v) => v.productId === p.id).map((v) => v.price);
              return (
                <li key={p.id} className="space-y-1">
                  <Img doc={doc} id={p.front_media_id} lang={lang} className="aspect-[4/5] w-full object-contain" />
                  <p>{tr(p, "name", lang)}</p>
                  {own.length > 0 && <p className="font-semibold">৳{(Math.min(...own) / 100).toLocaleString(lang === "bn" ? "bn-BD" : "en-BD")}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function Site({ doc, lang, slug, base, prices, preview }: { doc: Doc; lang: "en" | "bn"; slug?: string; base: string; prices: any[]; preview?: boolean }) {
  const other = lang === "en" ? "bn" : "en";
  const page = findPage(doc, slug);
  const path = slug ? `/${slug}` : "";
  const links = (location: string) => doc?.navigation.filter((n: any) => n.location === location).map((n: any) => {
    const target = doc.pages.find((p: any) => p.id === n.page_id);
    const href = target ? `${base}${target.is_home ? "" : `/${target.slug}`}` : n.url;
    return href ? <a key={n.id} href={href}>{tr(n, "label", lang)}</a> : null;
  });
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <a href={base} className="tracking-[0.3em]">VELMORA</a>
        <nav className="flex flex-wrap gap-4">{links("header")}<a href={`/${lang}/cart`}>{doc?.ui?.[lang]?.["cart.title"] ?? "Cart"}</a><a href={`/${lang}/account`}>{doc?.ui?.[lang]?.["nav.account"] ?? "Account"}</a></nav>
        <a href={base.replace(new RegExp(`/${lang}$`), `/${other}`) + path} hrefLang={other} lang={other}
          aria-label={doc?.ui?.[lang]?.["nav.language"] ?? "Language"} className="rounded border border-stone-400 px-3 py-1">
          {other === "bn" ? "বাংলা" : "English"}
        </a>
      </header>
      <main className="min-h-[70vh]">
        {page?.is_home && doc.environments.length > 0 && <Showroom doc={doc} lang={lang} prices={prices} preview={preview} />}
        {doc && page ? doc.sections.filter((s: any) => s.page_id === page.id)
          .map((s: any) => <Section key={s.id} doc={doc} s={s} lang={lang} base={base} prices={prices} />)
          : <p className="py-40 text-center text-2xl tracking-[0.4em]">VELMORA</p>}
      </main>
      <footer className="flex flex-wrap justify-center gap-4 p-6 text-sm">{links("footer")}</footer>
    </>
  );
}
