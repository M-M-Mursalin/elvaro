import { confirmLink } from "@/features/account/actions";
import { Shell } from "@/features/shop/Shell";
import { strings } from "@/lib/server";

export const metadata = { robots: { index: false }, referrer: "no-referrer" as const };
export default async function Confirm({ params, searchParams }: { params: Promise<{ lang: "en" | "bn" }>; searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { lang } = await params;
  const q = await searchParams;
  const t = await strings(lang);
  return (
    <Shell lang={lang} path="/account" title={t("nav.account")}>
      <form action={confirmLink} id="confirm"><input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="token_hash" value={q.token_hash ?? ""} /><input type="hidden" name="type" value={q.type ?? ""} />
        <button>{t("shop.continue")}</button></form>
    </Shell>
  );
}
