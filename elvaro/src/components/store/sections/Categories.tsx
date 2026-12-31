"use client";
import Image from "next/image";
import Link from "next/link";
import { useStore } from "../StoreProvider";
import { Reveal } from "../Reveal";
import { Arrow } from "../Icons";
import type { Category, Props } from "@/lib/types";

export function Heading({ props, right }: { props: Props; right?: React.ReactNode }) {
  const { pick } = useStore();
  return (
    <div className="mb-8 flex items-end justify-between gap-6 md:mb-12">
      <div>
        {props.eyebrow && <p className="eyebrow mb-3">{pick(props.eyebrow, props.eyebrow_bn)}</p>}
        {props.heading && <h2 className="h2">{pick(props.heading, props.heading_bn)}</h2>}
        {props.body && <p className="mt-3 max-w-md text-xs leading-6 text-muted">{pick(props.body, props.body_bn)}</p>}
      </div>
      {right}
    </div>
  );
}

export function CategoryTiles({ props, categories }: { props: Props; categories: Category[] }) {
  const { t, pick } = useStore();
  const tiles = (props.tiles ?? []) as { category: string; image?: string; label?: string }[];
  return (
    <div className="wrap">
      <Heading props={props} right={props.linkLabel && <Link href={props.linkHref || "/collections"} className="link shrink-0">{pick(props.linkLabel, props.linkLabel_bn)} <span>→</span></Link>} />
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {tiles.map((tile, i) => {
          const c = categories.find((x) => x.slug === tile.category);
          const src = tile.image || c?.image;
          return (
            <Reveal key={i} index={i}>
              <Link href={`/category/${tile.category}`} className="fx group relative flex aspect-[9/10] flex-col bg-surface/80 transition-colors duration-200 hover:bg-surface">
                <span className="relative m-4 mb-0 flex-1 md:m-6 md:mb-0">
                  {src && <Image src={src} alt="" fill sizes="(max-width: 1024px) 45vw, 320px" className="object-contain pb-3" />}
                  <span className="floor" />
                </span>
                <span className="flex items-center justify-between gap-2 p-3 md:p-5">
                  <span>
                    <span className="block text-sm font-bold md:text-base">{locale(c, tile.label, pick)}</span>
                    <span className="eyebrow !text-[10px]">{c?.count ?? 0} {t("styles")}</span>
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full transition-all duration-200 group-hover:bg-ink group-hover:text-bg group-focus-visible:bg-ink group-focus-visible:text-bg"><Arrow className="size-4" /></span>
                </span>
              </Link>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
const locale = (c: Category | undefined, label: string | undefined, pick: (a: string, b?: string) => string) => pick(label || c?.name || "", c?.name_bn);
