"use client";
import { useActionState } from "react";
import { login } from "./actions";

export default function Login() {
  const [error, action, busy] = useActionState(login, "");
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form action={action} className="w-full max-w-sm space-y-4 rounded-lg bg-white p-6 shadow">
        <h1 className="text-xl font-semibold">VELMORA admin</h1>
        <label className="block">Email<input name="email" type="email" autoComplete="username" required /></label>
        <label className="block">Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button disabled={busy} className="w-full">{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
