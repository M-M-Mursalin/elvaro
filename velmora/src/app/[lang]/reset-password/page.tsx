import { setPassword } from "@/features/account/actions";
import { Shell } from "@/features/shop/Shell";
import { strings } from "@/lib/server";

export const metadata = { robots: { index: false } };
export default async function Reset({ params, searchParams }: { params: Promise<{ lang: "en" | "bn" }>; searchParams: Promise<{ m?: string }> }) {
  const { lang } = await params;
  const { m } = await searchParams;
  const t = await strings(lang);
  return (
    <Shell lang={lang} path="/reset-password" title={t("auth.new_password")}>
      {m && <p role="status" data-message={m}>{t(m)}</p>}
      <form action={setPassword} id="reset" className="space-y-2"><input type="hidden" name="lang" value={lang} />
        <label className="block">{t("auth.password")}<input name="password" type="password" minLength={10} autoComplete="new-password" required /></label>
        <button>{t("auth.save")}</button></form>
    </Shell>
  );
}
