import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { signIn } from "@/app/actions/account";
import { ActionForm } from "@/components/store/AuthForm";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const [q, s] = await Promise.all([searchParams, getSession()]);
  if (s) redirect(safePath(q.next, s.role ? "/admin" : "/account"));
  return (
    <div className="wrap py-14"><div className="mx-auto max-w-sm">
      <h1 className="h2 mb-8">Sign in.</h1>
      {q.error === "link" && <p role="alert" className="mb-4 text-sm text-accent">That link is invalid or has expired.</p>}
      <ActionForm action={signIn} submit="Sign in" hidden={q.next ? { next: q.next } : {}} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]}>
        <p className="flex justify-between text-sm"><Link href="/forgot-password" className="underline">Forgot password?</Link><Link href="/register" className="underline">Create account</Link></p>
      </ActionForm>
    </div></div>
  );
}
