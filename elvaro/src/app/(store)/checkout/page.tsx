import type { Metadata } from "next";
import { getSettings } from "@/lib/data";
import { getSession } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { availableMethods } from "@/lib/server/payments";
import { CheckoutView } from "@/components/store/views/Checkout";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export default async function Page() {
  const [{ payments }, s] = await Promise.all([getSettings(), getSession()]);
  const address = s ? (await (await userClient()).from("addresses").select("*").order("is_default", { ascending: false }).limit(1).maybeSingle()).data : null;
  return <CheckoutView methods={availableMethods(payments)} prefill={{ name: address?.name ?? s?.name ?? "", email: s?.email ?? "", phone: address?.phone ?? s?.phone ?? "", district: address?.district ?? "", city: address?.city ?? "", address: address?.line1 ?? "" }} />;
}
