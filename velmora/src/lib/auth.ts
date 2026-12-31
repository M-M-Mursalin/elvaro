import { redirect } from "next/navigation";
import { supabase } from "./supabase";

/** Call in every admin page and server action. RLS remains the real boundary. */
export async function requireAdmin() {
  const db = await supabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data } = await db.from("admin_profiles").select("role,is_active").eq("user_id", user.id).maybeSingle();
  if (!data?.is_active) redirect("/admin/login?error=denied");
  return { db, user, role: data.role as "owner" | "editor" };
}
