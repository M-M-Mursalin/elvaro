import * as a from "@/features/account/actions";
import { taka } from "@/features/shop/money";
import { Shell } from "@/features/shop/Shell";
import { service, strings } from "@/lib/server";
import { supabase } from "@/lib/supabase";

export const metadata = { robots: { index: false } };
type F = { name: string; label: string; type?: string; value?: string; auto?: string };

export default async function Account({ params, searchParams }: { params: Promise<{ lang: "en" | "bn" }>; searchParams: Promise<{ m?: string }> }) {
  const { lang } = await params;
  const { m } = await searchParams;
  const [t, on, db] = await Promise.all([strings(lang), a.emailEnabled(), supabase()]);
  const { data: { user } } = await db.auth.getUser();
  const form = (id: string, action: (f: FormData) => Promise<void>, title: string, fields: F[], off = false, button = title) => (
    <form action={action} id={id} className="space-y-2 rounded-lg bg-white p-4">
      <h2 className="font-semibold">{title}</h2>
      <input type="hidden" name="lang" value={lang} />
      {fields.map((f) => <label key={f.name} className="block text-sm">{f.label}<input name={f.name} type={f.type ?? "text"} defaultValue={f.value} autoComplete={f.auto}
        required minLength={f.type === "password" && f.name !== "current" && action !== a.login ? 10 : undefined} disabled={off} /></label>)}
      <button disabled={off}>{button}</button>
    </form>
  );
  const mail: F = { name: "email", label: t("shop.email"), type: "email", auto: "email" };
  const pass: F = { name: "password", label: t("auth.password"), type: "password" };
  const banner = m && <p role="status" data-message={m} className="rounded bg-amber-100 p-3">{t(m)}</p>;

  if (!user?.email_confirmed_at) {
    return (
      <Shell lang={lang} path="/account" title={t("nav.account")}>
        {banner}
        {!on && <p data-email-off className="rounded bg-stone-200 p-3">{t("auth.email_off")}</p>}
        {form("login", a.login, t("auth.sign_in"), [mail, { ...pass, auto: "current-password" }])}
        {form("register", a.register, t("auth.register"), [{ name: "name", label: t("shop.name") }, { name: "phone", label: t("checkout.phone"), type: "tel" }, mail, { ...pass, auto: "new-password" }], !on)}
        {form("forgot", a.forgot, t("auth.forgot"), [mail], !on)}
        {form("resend", a.resend, t("auth.resend"), [mail], !on)}
      </Shell>
    );
  }
  const [{ data: me }, { data: orders }, { data: addresses }, { data: districts }] = await Promise.all([
    db.from("customers").select("*").eq("id", user.id).maybeSingle(),
    db.from("orders").select("id,order_number,access_token,status,total_minor,created_at").eq("customer_id", user.id).order("created_at", { ascending: false }),
    db.from("customer_addresses").select("*").eq("customer_id", user.id),
    service().from("districts").select("name,i18n").order("name"),
  ]);
  return (
    <Shell lang={lang} path="/account" title={t("nav.account")}>
      {banner}
      <p>{user.email}</p>
      <section className="rounded-lg bg-white p-4">
        <h2 className="font-semibold">{t("account.orders")}</h2>
        <ul data-orders>{orders?.map((o) => <li key={o.id} className="flex justify-between">
          <a className="underline" href={`/${lang}/order/${o.order_number}?t=${o.access_token}`}>#{o.order_number}</a><span>{t(`order.${o.status}`)}</span><span>{taka(o.total_minor, lang)}</span></li>)}</ul>
      </section>
      {form("claim", a.claimOrder, t("auth.add_order"), [{ name: "number", label: t("auth.order_number") }, { name: "phone", label: t("checkout.phone"), type: "tel" }])}
      {form("profile", a.saveProfile, t("auth.profile"), [{ name: "name", label: t("shop.name"), value: me?.full_name }, { name: "phone", label: t("checkout.phone"), type: "tel", value: me?.phone }], false, t("auth.save"))}
      <section className="space-y-2 rounded-lg bg-white p-4">
        <h2 className="font-semibold">{t("auth.addresses")}</h2>
        {addresses?.map((x) => (
          <form key={x.id} action={a.removeAddress} className="flex justify-between gap-2"><input type="hidden" name="lang" value={lang} /><input type="hidden" name="id" value={x.id} />
            <span>{x.line1}, {x.city}, {x.district}</span><button>{t("auth.delete")}</button></form>
        ))}
        <form action={a.addAddress} id="address" className="space-y-2">
          <input type="hidden" name="lang" value={lang} />
          <label className="block text-sm">{t("shop.address")}<input name="line1" required /></label>
          <label className="block text-sm">{t("shop.city")}<input name="city" required /></label>
          <label className="block text-sm">{t("checkout.district")}<select name="district" required className="w-full rounded border p-2"><option value="">{t("shop.choose")}</option>
            {districts?.map((d) => <option key={d.name} value={d.name}>{(lang === "bn" && d.i18n?.bn?.name) || d.name}</option>)}</select></label>
          <button>{t("auth.save")}</button>
        </form>
      </section>
      {form("password", a.changePassword, t("auth.new_password"), [{ name: "current", label: t("auth.current_password"), type: "password" }, pass])}
      {form("email", a.changeEmail, t("auth.change_email"), [mail], !on)}
      {form("delete", a.requestDeletion, t("auth.delete_account"), [])}
      {form("logout", a.logout, t("auth.sign_out"), [])}
    </Shell>
  );
}
