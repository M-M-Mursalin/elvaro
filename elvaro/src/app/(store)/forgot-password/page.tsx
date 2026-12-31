import type { Metadata } from "next";
import { forgotPassword } from "@/app/actions/account";
import { ActionForm } from "@/components/store/AuthForm";

export const metadata: Metadata = { title: "Forgot password", robots: { index: false } };
export default function Page() {
  return <div className="wrap py-14"><div className="mx-auto max-w-sm"><h1 className="h2 mb-8">Forgot password.</h1><ActionForm action={forgotPassword} submit="Send reset link" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} /></div></div>;
}
