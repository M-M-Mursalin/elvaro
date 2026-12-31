import { notFound } from "next/navigation";
import { pageMetadata, Site } from "@/features/Site";
import { liveCatalog, published } from "@/lib/published";

type Props = { params: Promise<{ lang: "en" | "bn"; slug?: string[] }> };

export async function generateMetadata({ params }: Props) {
  const { lang, slug } = await params;
  return { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"), ...pageMetadata(await published(), lang, slug?.[0]) };
}
export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  const [doc, prices] = await Promise.all([published(), liveCatalog()]);
  if (slug && (slug.length > 1 || !doc?.pages.some((p: any) => p.slug === slug[0]))) notFound();
  return <Site doc={doc} lang={lang} slug={slug?.[0]} base={`/${lang}`} prices={prices} />;
}
