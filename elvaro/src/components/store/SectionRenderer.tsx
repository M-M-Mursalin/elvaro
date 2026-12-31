"use client";
import { HeroDrop } from "./sections/HeroDrop";
import { CategoryTiles } from "./sections/Categories";
import { ShopLook } from "./sections/ShopLook";
import { Banner, CollectionCards, Contact, Faq, Gallery, ImageText, Newsletter, ProductGrid, ProductRow, Spacer, Text } from "./sections/Blocks";
import { Reveal } from "./Reveal";
import type { Catalog, Section } from "@/lib/types";

function Body({ s, catalog }: { s: Section; catalog: Catalog }) {
  const props = s.props ?? {};
  switch (s.type) {
    case "hero": return <HeroDrop props={props} products={catalog.products} />;
    case "categories": return <CategoryTiles props={props} categories={catalog.categories} />;
    case "shop-look": return <ShopLook props={props} looks={catalog.looks} products={catalog.products} />;
    case "product-grid": return <ProductGrid props={props} catalog={catalog} />;
    case "product-row": return <ProductRow props={props} catalog={catalog} />;
    case "collections": return <CollectionCards props={props} catalog={catalog} />;
    case "banner": return <Banner props={props} />;
    case "image-text": return <ImageText props={props} />;
    case "rich-text": return <Text props={props} />;
    case "gallery": return <Gallery props={props} />;
    case "newsletter": return <Newsletter props={props} />;
    case "faq": return <Faq props={props} />;
    case "contact": return <Contact props={props} />;
    case "spacer": return <Spacer props={props} />;
    default: return null;
  }
}

export function SectionRenderer({ sections, catalog, editing }: { sections: Section[]; catalog: Catalog; editing?: string }) {
  return (
    <>
      {sections.filter((s) => !s.hidden).map((s) => {
        const st = s.style ?? {};
        const flush = s.type === "hero" || s.type === "spacer";
        const pad = (v: number | "" | undefined) => (v === "" || v === undefined || v === null ? (flush ? 0 : "var(--space)") : `${v}px`);
        return (
          <section key={s.id} data-section={s.id} data-type={s.type}
            className={`${st.hideOnMobile ? "max-md:hidden" : ""} ${st.hideOnDesktop ? "md:hidden" : ""} ${editing === s.id ? "outline outline-2 -outline-offset-2 outline-blue-500" : ""}`}
            style={{ background: st.background || undefined, color: st.textColor || undefined, paddingTop: pad(st.paddingTop), paddingBottom: pad(st.paddingBottom) }}>
            <SectionAnim s={s}><Body s={s} catalog={catalog} /></SectionAnim>
          </section>
        );
      })}
    </>
  );
}
function SectionAnim({ s, children }: { s: Section; children: React.ReactNode }) {
  const a = s.animation;
  // Section-level override wraps the whole block; otherwise individual items animate themselves.
  return a?.reveal ? <Reveal type={a.reveal} duration={a.duration} delay={a.delay}>{children}</Reveal> : <>{children}</>;
}
