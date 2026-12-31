import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

async function changePassword(form: FormData) {
  "use server";
  const { db } = await requireAdmin();
  const password = String(form.get("password") ?? "");
  const ok = password.length >= 12 && !(await db.auth.updateUser({ password })).error;
  redirect(`/admin/account?result=${ok ? "saved" : "failed"}`);
}

export default async function Account({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  await requireAdmin();
  const { result } = await searchParams;
  return (
    <form action={changePassword} className="max-w-sm space-y-3">
      <h1 className="text-2xl font-semibold">Account</h1>
      <label className="block">New password (12+ characters)
        <input name="password" type="password" minLength={12} autoComplete="new-password" required /></label>
      <button>Change password</button>
      {result === "saved" && <p role="status">Password changed.</p>}
      {result === "failed" && <p role="alert">Could not change it. Try a different password or sign in again.</p>}
    </form>
  );
}
