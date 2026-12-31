"use client";
import Link from "next/link";
import { useStore } from "./StoreProvider";
import { Wordmark } from "./Header";

export function Footer() {
  const { footer: f, brand } = useStore().settings;
  return (
    <footer className="no-print overflow-hidden border-t border-line pt-16">
      <div className="wrap grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-xs text-sm text-muted">{f.blurb}</p>
          <ul className="mt-5 space-y-1 text-sm">{f.email && <li><a href={`mailto:${f.email}`}>{f.email}</a></li>}{f.phone && <li><a href={`tel:${f.phone}`}>{f.phone}</a></li>}{f.address && <li className="text-muted">{f.address}</li>}</ul>
        </div>
        <div className="grid grid-cols-2 gap-8 md:contents">
          {f.columns.map((c, i) => (
            <nav key={i} aria-label={c.title}><p className="eyebrow mb-4">{c.title}</p>
              <ul className="space-y-2.5">{c.links.map((l, j) => <li key={j}><Link href={l.href} className="text-sm font-medium hover:text-accent">{l.label}</Link></li>)}</ul></nav>
          ))}
        </div>
      </div>
      <div className="wrap mt-12 flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
        <p>{f.legal}</p>
        <ul className="flex gap-5">{f.social.filter((s) => s.url).map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:text-ink">{s.label}</a></li>)}</ul>
      </div>
      {f.bigWordmark && <p aria-hidden className="mt-6 translate-y-[18%] select-none text-center font-head text-[19vw] font-extrabold leading-[0.9] text-ink/[0.07]">{brand.wordmark || brand.name}</p>}
    </footer>
  );
}
