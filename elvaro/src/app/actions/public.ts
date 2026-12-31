"use server";
import { z } from "zod";
import { serviceClient } from "@/lib/supabase/server";
import { limit } from "@/lib/server/request";
import { firstError } from "@/lib/server/schemas";

type State = { ok?: boolean; message?: string };

export async function subscribe(f: FormData): Promise<State> {
  if (f.get("website")) return { ok: true, message: "Thank you." };
  const email = z.email().max(200).safeParse(String(f.get("email")).trim().toLowerCase());
  if (!email.success) return { message: "Enter a valid email address." };
  if (!(await limit("subscribe", 5, 3600))) return { message: "Please try again later." };
  const { error } = await serviceClient().from("newsletter_subscribers").upsert({ email: email.data, status: "subscribed" }, { onConflict: "email" });
  return error ? { message: "Something went wrong. Please try again." } : { ok: true, message: "You are on the list." };
}

export async function sendMessage(f: FormData): Promise<State> {
  if (f.get("website")) return { ok: true, message: "Thank you." };
  const data = z.object({ name: z.string().trim().min(2, "Enter your name").max(100), email: z.email("Enter a valid email"), phone: z.string().max(30), message: z.string().trim().min(5, "Write a little more").max(3000) })
    .safeParse(Object.fromEntries(["name", "email", "phone", "message"].map((k) => [k, String(f.get(k) ?? "")])));
  if (!data.success) return { message: firstError(data.error) };
  if (!(await limit("contact", 5, 3600))) return { message: "Please try again later." };
  const { error } = await serviceClient().from("contact_messages").insert(data.data);
  return error ? { message: "Something went wrong. Please try again." } : { ok: true, message: "Sent. We will get back to you." };
}
