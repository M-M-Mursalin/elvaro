import { requireUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/data";
import { OrderList } from "@/components/store/OrderList";

export default async function Orders() {
  const s = await requireUser("/account/orders");
  const [{ data }, { store }] = await Promise.all([(await userClient()).from("orders").select("id, number, created_at, status, total").eq("user_id", s.id).order("created_at", { ascending: false }).limit(200), getSettings()]);
  return <><h2 className="mb-3 text-lg">Order history</h2><OrderList orders={data ?? []} symbol={store.currency} /></>;
}
