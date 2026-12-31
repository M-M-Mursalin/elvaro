import type { Metadata } from "next";
import { resetPassword } from "@/app/actions/account";
import { ActionForm } from "@/components/store/AuthForm";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };
export default function Page() {
  return <div className="wrap py-14"><div className="mx-auto max-w-sm"><h1 className="h2 mb-8">New password.</h1><ActionForm action={resetPassword} submit="Update password" fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password" }, { name: "confirm", label: "Repeat password", type: "password", autoComplete: "new-password" }]} /></div></div>;
}
