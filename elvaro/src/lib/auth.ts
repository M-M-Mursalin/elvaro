import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { userClient } from "./supabase/server";

export type Session = { id: string; email: string; name: string; phone: string; role: string | null; permissions: string[] };

export const getSession = cache(async (): Promise<Session | null> => {
  const db = await userClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data: p } = await db.from("profiles").select("full_name, phone, role_id, status").eq("id", user.id).single();
  if (!p || p.status !== "active") return null;
  let permissions: string[] = [];
  if (p.role_id) {
    const { data } = await db.from("role_permissions").select("permission_id").eq("role_id", p.role_id);
    permissions = (data ?? []).map((r) => r.permission_id as string);
  }
  return { id: user.id, email: user.email ?? "", name: p.full_name, phone: p.phone, role: p.role_id, permissions };
});

export async function requireUser(next = "/account") {
  const s = await getSession();
  if (!s) redirect(`/login?next=${encodeURIComponent(next)}`);
  return s;
}

/** Server-side admin gate. Every admin page and action calls this; RLS enforces it again. */
export async function requireStaff(permission?: string) {
  const s = await getSession();
  if (!s) redirect("/login?next=/admin");
  if (!s.role) redirect("/account");
  if (permission && !s.permissions.includes(permission)) redirect("/admin/forbidden");
  return s;
}
