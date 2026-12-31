import Link from "next/link";

export type BannerRow = { id: string; title: string; subtitle: string; image: string; href: string; cta: string };
export function Banners({ banners }: { banners: BannerRow[] }) {
  return banners.map((b) => (
    <aside key={b.id} className="wrap pt-3">
      <Link href={b.href || "/shop"} className="flex items-center justify-between gap-4 bg-surface px-5 py-3">
        <span className="flex min-w-0 items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {b.image && <img src={b.image} alt="" className="h-14 w-14 object-contain" />}
          <span className="min-w-0"><span className="block font-bold uppercase">{b.title}</span>{b.subtitle && <span className="block text-sm text-muted">{b.subtitle}</span>}</span>
        </span>
        {b.cta && <span className="shrink-0 text-sm font-semibold underline underline-offset-4">{b.cta}</span>}
      </Link>
    </aside>
  ));
}
