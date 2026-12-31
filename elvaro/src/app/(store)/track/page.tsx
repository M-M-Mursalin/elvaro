import type { Metadata } from "next";
import { ActionForm } from "@/components/store/AuthForm";
import { trackOrder } from "@/app/actions/track";

export const metadata: Metadata = { title: "Track order" };
export default function Track() {
  return <div className="wrap py-14"><div className="mx-auto max-w-sm"><h1 className="h2 mb-3">Track order.</h1><p className="mb-8 text-sm text-muted">Enter your order number and the mobile number used at checkout.</p><ActionForm action={trackOrder} submit="Track" fields={[{ name: "number", label: "Order number", placeholder: "EL-1001" }, { name: "phone", label: "Mobile number", type: "tel", placeholder: "01XXXXXXXXX" }]} /></div></div>;
}
