import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getCatalog } from "@/lib/data";

export const metadata: Metadata = { title: "Collections", alternates: { canonical: "/collections" } };
export default async function Collections() {
  const c = await getCatalog();
  const Card = ({ href, image, name, meta }: { href: string; image: string; name: string; meta: string }) => (
    <Link href={href} className="fx block bg-surface/80">
      <span className="relative block aspect-[4/5]">{image && <Image src={image} alt="" fill sizes="(max-width: 768px) 46vw, 440px" className="object-contain p-6 md:p-10" />}<span className="floor" /></span>
      <span className="block p-4"><span className="eyebrow block">{meta}</span><span className="text-lg font-bold">{name}</span></span>
    </Link>
  );
  return (
    <div className="wrap py-10">
      <h1 className="h2">Collections.</h1>
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">{c.collections.map((x) => <Card key={x.id} href={`/collections/${x.slug}`} image={x.image} name={x.name} meta={`${x.season} · ${x.count}`} />)}</div>
      <h2 className="h2 mt-16">Categories.</h2>
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-4">{c.categories.map((x) => <Card key={x.id} href={`/category/${x.slug}`} image={x.image} name={x.name} meta={`${x.count}`} />)}</div>
    </div>
  );
}
