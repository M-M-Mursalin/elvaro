"use server";
import { redirect } from "next/navigation";
import { serviceClient } from "@/lib/supabase/server";
import { limit } from "@/lib/server/request";
import { normalizeMobile } from "@/lib/bd";
import type { State } from "./account";

export async function trackOrder(_: State, f: FormData): Promise<State> {
  if (!(await limit("track", 15, 600))) return { message: "Too many attempts. Wait a few minutes." };
  const number = String(f.get("number") ?? "").trim().toUpperCase();
  const phone = normalizeMobile(String(f.get("phone") ?? ""));
  if (!number || !phone) return { message: "Enter the order number and mobile number." };
  const { data } = await serviceClient().from("orders").select("id, access_token").eq("number", number).eq("phone", phone).maybeSingle();
  if (!data) return { message: "No order matches those details." };
  redirect(`/order/${data.id}?token=${data.access_token}`);
}
