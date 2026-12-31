import CartView from "@/features/shop/CartView";
import { Shell } from "@/features/shop/Shell";
import { strings } from "@/lib/server";

export const metadata = { robots: { index: false } };
export default async function Cart({ params }: { params: Promise<{ lang: "en" | "bn" }> }) {
  const { lang } = await params;
  const t = await strings(lang);
  return <Shell lang={lang} path="/cart" title={t("cart.title")}><CartView lang={lang} /><a href={`/${lang}`} className="underline">{t("shop.continue")}</a></Shell>;
}
