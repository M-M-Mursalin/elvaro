import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/700.css";
import "./globals.css";
import { getSettings } from "@/lib/data";
import { SITE_URL } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const { brand } = await getSettings();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: brand.name, template: `%s — ${brand.name}` },
    description: brand.tagline,
    openGraph: { siteName: brand.name, type: "website", images: brand.ogImage ? [brand.ogImage] : [] },
  };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>;
}
