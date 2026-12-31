"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "../StoreProvider";
import { Reveal } from "../Reveal";
import { ProductTile } from "../ProductTile";
import { Heading } from "./Categories";
import { Filter, Heart, Plus, Scale } from "../Icons";
import { RichText } from "../RichText";
import { subscribe, sendMessage } from "@/app/actions/public";
import type { Catalog, Product, Props } from "@/lib/types";

export function pickProducts(props: Props, products: Product[]): Product[] {
  const limit = Number(props.limit) || 8;
  const source = props.source as string;
  if (source === "manual") return (props.products as string[] ?? []).map((s) => products.find((p) => p.slug === s)).filter((p): p is Product => !!p).slice(0, limit);
  let list = [...products];
  if (source === "best") list.sort((a, b) => b.sold - a.sold);
  if (source === "featured") list = list.filter((p) => p.featured);
  if (source === "collection") list = list.filter((p) => p.collections.includes(props.collection));
  if (source === "category") list = list.filter((p) => p.category === props.category);
  if (source === "sale") list = list.filter((p) => p.finalPrice < p.price);
  if (source === "new") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return list.slice(0, limit);
}

export function ProductGrid({ props, catalog }: { props: Props; catalog: Catalog }) {
  const { t, wish, compare } = useStore();
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState(false);
  const all = pickProducts(props, catalog.products);
  const list = cat ? all.filter((p) => p.category === cat) : all;
  return (
    <div className="wrap">
      <Heading props={props} right={props.showFilters !== false && (
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("filters")} className="grid size-10 place-items-center"><Filter className="size-4" /></button>
          <Link href="/compare" aria-label={`${t("compare")} (${compare.length})`} className="flex h-10 items-center gap-1 px-2 text-xs"><Scale className="size-4" />{compare.length || ""}</Link>
          <Link href="/wishlist" className="flex h-10 items-center gap-1 px-2 text-xs"><Heart className="size-4" /><span className="hidden sm:inline">{t("wishlist")}</span> {wish.length || ""}</Link>
        </div>
      )} />
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mb-8 flex flex-wrap gap-2">
              {[{ slug: "", name: t("viewAll") }, ...catalog.categories.filter((c) => all.some((p) => p.category === c.slug))].map((c) => (
                <button key={c.slug} type="button" aria-pressed={cat === c.slug} onClick={() => setCat(c.slug)} className={`rounded-full border px-4 py-2 text-xs font-semibold ${cat === c.slug ? "border-ink bg-ink text-bg" : "border-line"}`}>{c.name}</button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="product-grid grid gap-x-4 gap-y-10 md:gap-x-6 md:gap-y-16">
        {list.map((p, i) => <Reveal key={p.id} index={i % 6}><ProductTile product={p} /></Reveal>)}
      </div>
      {!list.length && <p className="py-16 text-center text-muted">{t("noResults")}</p>}
    </div>
  );
}

export function ProductRow({ props, catalog }: { props: Props; catalog: Catalog }) {
  const { t, pick } = useStore();
  const list = pickProducts(props, catalog.products);
  if (!list.length) return null;
  return (
    <div className="wrap">
      <Heading props={props} right={props.linkHref && <Link href={props.linkHref} className="link shrink-0">{pick(props.linkLabel || t("viewAll"))} <span>→</span></Link>} />
      <div className="no-scrollbar -mx-[var(--gutter)] flex snap-x gap-3 overflow-x-auto px-[var(--gutter)] md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:px-0">
        {list.map((p, i) => <Reveal key={p.id} index={i} className="w-[62vw] shrink-0 snap-start sm:w-[40vw] md:w-auto"><ProductTile product={p} reveal="always" /></Reveal>)}
      </div>
    </div>
  );
}

export function CollectionCards({ props, catalog }: { props: Props; catalog: Catalog }) {
  const { pick } = useStore();
  const list = catalog.collections.slice(0, Number(props.limit) || 3);
  return (
    <div className="wrap">
      <Heading props={props} right={<Link href="/collections" className="link shrink-0">All collections <span>→</span></Link>} />
      <div className="grid gap-4 md:grid-cols-3">
        {list.map((c, i) => (
          <Reveal key={c.id} index={i}>
            <Link href={`/collections/${c.slug}`} className="fx group block bg-surface/80">
              <span className="relative block aspect-[4/5]">{c.image && <Image src={c.image} alt="" fill sizes="(max-width: 768px) 92vw, 440px" className="object-contain p-10" />}<span className="floor" /></span>
              <span className="flex items-end justify-between p-5"><span><span className="eyebrow block">{c.season}</span><span className="text-lg font-bold">{pick(c.name, c.name_bn)}</span></span><span className="text-xs text-muted">{c.count}</span></span>
            </Link>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

export function Banner({ props }: { props: Props }) {
  const { pick } = useStore();
  return (
    <div className="wrap">
      <Reveal>
        <div className="fx grid items-center gap-6 bg-ink px-6 py-10 text-bg md:grid-cols-2 md:px-16">
          <div>
            <p className="eyebrow !text-bg/70">{pick(props.eyebrow, props.eyebrow_bn)}</p>
            <h2 className="h2 mt-3">{pick(props.heading, props.heading_bn)}</h2>
            <p className="mt-3 text-sm text-bg/80">{pick(props.body, props.body_bn)}</p>
            {props.cta && <Link href={props.href || "/shop"} className="btn mt-6 !bg-bg !text-ink">{pick(props.cta, props.cta_bn)}</Link>}
          </div>
          {props.image && <div className="relative aspect-square max-h-[420px] w-full md:justify-self-end"><Image src={props.image} alt="" fill sizes="(max-width: 768px) 90vw, 600px" className="object-contain" /></div>}
        </div>
      </Reveal>
    </div>
  );
}

export function ImageText({ props }: { props: Props }) {
  const { pick } = useStore();
  return (
    <div className="wrap grid items-center gap-10 md:grid-cols-2">
      <Reveal className={props.imageSide === "right" ? "md:order-2" : ""}>
        <div className="fx relative aspect-[4/5] max-h-[640px] w-full overflow-hidden bg-surface/70">{props.image && <Image src={props.image} alt={props.heading || ""} fill sizes="(max-width: 768px) 92vw, 640px" className="object-contain p-6" />}</div>
      </Reveal>
      <Reveal index={2}>
        <p className="eyebrow mb-3">{pick(props.eyebrow, props.eyebrow_bn)}</p>
        <h2 className="h2 max-w-[14ch]">{pick(props.heading, props.heading_bn)}</h2>
        <p className="mt-5 max-w-md whitespace-pre-line leading-7">{pick(props.body, props.body_bn)}</p>
        {props.cta && <Link href={props.href || "/shop"} className="link mt-7">{pick(props.cta, props.cta_bn)} <span>→</span></Link>}
      </Reveal>
    </div>
  );
}

export function Text({ props }: { props: Props }) {
  const { pick } = useStore();
  return (
    <div className="wrap"><div className={`max-w-2xl ${props.align === "center" ? "mx-auto text-center" : ""}`}>
      {props.heading && <h1 className="h2 mb-8">{pick(props.heading, props.heading_bn)}</h1>}
      <RichText text={pick(props.body, props.body_bn)} />
    </div></div>
  );
}

export function Gallery({ props }: { props: Props }) {
  const images = (props.images ?? []) as { image: string; href?: string }[];
  return (
    <div className="wrap">
      <Heading props={props} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {images.filter((i) => i.image).map((i, n) => {
          const img = <span className="fx relative block aspect-[4/5] overflow-hidden bg-surface/70"><Image src={i.image} alt={`Gallery ${n + 1}`} fill sizes="(max-width: 640px) 46vw, 280px" className="object-contain p-3" /></span>;
          return <Reveal key={n} index={n}>{i.href ? <a href={i.href} target="_blank" rel="noopener noreferrer">{img}</a> : img}</Reveal>;
        })}
      </div>
    </div>
  );
}

export function Newsletter({ props }: { props: Props }) {
  const { pick } = useStore();
  const [state, setState] = useState<{ ok?: boolean; message?: string }>({});
  const [busy, setBusy] = useState(false);
  return (
    <div className="wrap text-center">
      <h2 className="h2">{pick(props.heading, props.heading_bn)}</h2>
      <p className="mt-3 text-sm text-muted">{pick(props.body, props.body_bn)}</p>
      <form className="mx-auto mt-6 flex max-w-md flex-col gap-2 sm:flex-row" action={async (f) => { setBusy(true); setState(await subscribe(f)); setBusy(false); }}>
        <input name="email" type="email" required placeholder="you@example.com" aria-label="Email" className="field flex-1" />
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <button className="btn" disabled={busy}>{pick(props.button || "Subscribe", props.button_bn)}</button>
      </form>
      <p role="status" className={`mt-3 text-xs ${state.ok ? "" : "text-accent"}`}>{state.message}</p>
    </div>
  );
}

export function Faq({ props }: { props: Props }) {
  const { pick } = useStore();
  const [open, setOpen] = useState(0);
  return (
    <div className="wrap"><div className="max-w-3xl">
      <h1 className="h2 mb-8">{pick(props.heading, props.heading_bn)}</h1>
      {(props.items ?? []).map((x: { q: string; a: string; q_bn?: string; a_bn?: string }, i: number) => (
        <div key={i} className="border-b border-line">
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left font-semibold">{pick(x.q, x.q_bn)}<Plus className={`size-4 shrink-0 transition-transform ${open === i ? "rotate-45" : ""}`} /></button>
          <AnimatePresence initial={false}>{open === i && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"><p className="pb-5 leading-7 text-muted">{pick(x.a, x.a_bn)}</p></motion.div>}</AnimatePresence>
        </div>
      ))}
    </div></div>
  );
}

export function Contact({ props }: { props: Props }) {
  const { pick, t, settings } = useStore();
  const [state, setState] = useState<{ ok?: boolean; message?: string }>({});
  const [busy, setBusy] = useState(false);
  const f = settings.footer;
  return (
    <div className="wrap grid gap-12 md:grid-cols-2">
      <div>
        <h1 className="h2">{pick(props.heading, props.heading_bn)}</h1>
        <p className="mt-4 max-w-md leading-7 text-muted">{pick(props.body, props.body_bn)}</p>
        <ul className="mt-8 space-y-2 font-semibold">{f.email && <li><a href={`mailto:${f.email}`}>{f.email}</a></li>}{f.phone && <li><a href={`tel:${f.phone}`}>{f.phone}</a></li>}{f.address && <li>{f.address}</li>}</ul>
      </div>
      <form className="space-y-3" action={async (data) => { setBusy(true); setState(await sendMessage(data)); setBusy(false); }}>
        <input name="name" required maxLength={100} placeholder={t("name")} aria-label={t("name")} className="field" />
        <input name="email" type="email" required placeholder={t("email")} aria-label={t("email")} className="field" />
        <input name="phone" placeholder={t("mobile")} aria-label={t("mobile")} className="field" />
        <textarea name="message" required minLength={5} maxLength={3000} rows={5} placeholder="Message" aria-label="Message" className="field" />
        <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <button className="btn" disabled={busy}>Send message</button>
        <p role="status" className={`text-xs ${state.ok ? "" : "text-accent"}`}>{state.message}</p>
      </form>
    </div>
  );
}

export function Spacer({ props }: { props: Props }) { return <div style={{ height: Number(props.height) || 64 }} />; }
