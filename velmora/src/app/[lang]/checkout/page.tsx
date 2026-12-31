import Checkout from "@/features/shop/Checkout";
import { Shell } from "@/features/shop/Shell";
import { getStrings } from "@/features/shop/strings";
import { service } from "@/lib/server";
import { supabase } from "@/lib/supabase";

export const metadata = { robots: { index: false } };
export default async function CheckoutPage({ params }: { params: Promise<{ lang: "en" | "bn" }> }) {
  const { lang } = await params;
  const db = service(), mine = await supabase();
  const [s, { data: districts }, { data: methods }, { data: cod }, { data: { user } }] = await Promise.all([getStrings(lang),
    db.from("districts").select("name,i18n").order("name"), db.from("shipping_methods").select("*").eq("is_enabled", true).eq("allows_cod", true).order("sort_order"),
    db.from("payment_providers").select("is_enabled").eq("code", "cod").single(), mine.auth.getUser()]);
  let initial = {};
  if (user?.email_confirmed_at) { // prefill from the signed-in customer's own records
    const [{ data: c }, { data: a }] = await Promise.all([mine.from("customers").select("full_name,phone").eq("id", user.id).maybeSingle(),
      mine.from("customer_addresses").select("*").eq("customer_id", user.id).limit(1).maybeSingle()]);
    initial = { email: user.email, fullName: c?.full_name ?? "", phone: c?.phone ?? "", line1: a?.line1 ?? "", city: a?.city ?? "", district: a?.district ?? "" };
  }
  return (
    <Shell lang={lang} path="/checkout" title={s["shop.checkout"]}>
      {cod?.is_enabled && methods?.length ? <Checkout lang={lang} s={s} districts={districts ?? []} methods={methods} initial={initial} />
        : <p>{s["shop.no_delivery"]}</p>}
    </Shell>
  );
}
