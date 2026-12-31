import type { Metadata } from "next";
import Link from "next/link";
import { register } from "@/app/actions/account";
import { ActionForm } from "@/components/store/AuthForm";

export const metadata: Metadata = { title: "Create account", robots: { index: false } };
export default function Register() {
  return (
    <div className="wrap py-14"><div className="mx-auto max-w-sm">
      <h1 className="h2 mb-8">Create account.</h1>
      <ActionForm action={register} submit="Create account" fields={[{ name: "full_name", label: "Full name", autoComplete: "name" }, { name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "phone", label: "Mobile number", type: "tel", placeholder: "01XXXXXXXXX", autoComplete: "tel" }, { name: "password", label: "Password (8+ characters)", type: "password", autoComplete: "new-password" }]}>
        <p className="text-sm">Already registered? <Link href="/login" className="underline">Sign in</Link></p>
      </ActionForm>
    </div></div>
  );
}
