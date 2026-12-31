"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

const schema = z.object({ email: z.email(), password: z.string().min(1) });

export async function login(_: string, form: FormData): Promise<string> {
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return "Enter your email and password.";
  const db = await supabase();
  const { error } = await db.auth.signInWithPassword(input.data);
  if (error) return "Sign-in failed. Check your details and try again.";
  redirect("/admin");
}
