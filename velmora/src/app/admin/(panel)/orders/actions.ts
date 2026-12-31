"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export async function orderAction(f: FormData) {
  const { db, user } = await requireAdmin();
  const id = String(f.get("id")), act = String(f.get("act")), note = String(f.get("note") ?? "").slice(0, 300) || null;
  const q = act === "cod" ? db.rpc("record_cod_collected", { p_order: id })
    : act === "note" ? db.from("order_events").insert({ order_id: id, note, actor: user.id })
    : act === "block" ? db.from("blocked_phones").upsert({ phone: String(f.get("phone")).replace(/\D/g, "").slice(-11), reason: note ?? "" })
    : act === "delivery" ? db.rpc("add_delivery_update", { p_order: id, p_status: f.get("delivery"), p_note: note,
        p_carrier: f.get("carrier") || null, p_tracking: f.get("tracking") || null })
    : db.rpc("set_order_status", { p_order: id, p_status: act, p_note: note });
  const { error } = await q;
  redirect(`/admin/orders/${id}?${error ? `error=${encodeURIComponent(error.message)}` : "saved=1"}`);
}
