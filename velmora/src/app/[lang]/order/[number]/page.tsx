import { notFound } from "next/navigation";
import { taka } from "@/features/shop/money";
import { Shell } from "@/features/shop/Shell";
import { service, strings } from "@/lib/server";

export const metadata = { robots: { index: false }, referrer: "no-referrer" as const };
export default async function Order({ params, searchParams }: { params: Promise<{ lang: "en" | "bn"; number: string }>; searchParams: Promise<{ t?: string }> }) {
  const { lang, number } = await params;
  const { t: token } = await searchParams;
  if (!token || !/^[0-9a-f-]{36}$/.test(token) || !/^\d{1,12}$/.test(number)) notFound();
  const { data: o } = await service().rpc("get_order", { p_number: Number(number), p_token: token });
  if (!o) notFound();
  const t = await strings(lang);
  return (
    <Shell lang={lang} path={`/order/${number}?t=${token}`} title={`${t("shop.order")} #${o.order_number}`}>
      <p>{t("shop.thanks")}</p>
      <p data-status={o.status}><strong>{t(`order.${o.status}`)}</strong> · {t("shop.cod")}</p>
      <ul>{o.items.map((i: any) => <li key={i.id} className="flex justify-between"><span>{(lang === "bn" && i.i18n?.bn?.name) || i.product_name} {i.variant_label} × {i.quantity}</span><span>{taka(i.line_total_minor, lang)}</span></li>)}</ul>
      <p className="flex justify-between font-semibold"><span>{t("checkout.total")}</span><span>{taka(o.total_minor, lang)}</span></p>
      {o.tracking?.tracking_number && <p>{o.tracking.carrier} · {o.tracking.tracking_number}</p>}
      <ul className="text-sm">{o.deliveryHistory?.map((h: any, i: number) => <li key={i}>{h.status}{h.note ? ` · ${h.note}` : ""}</li>)}</ul>
      <p className="text-sm">{t("shop.save_link")}</p>
    </Shell>
  );
}
