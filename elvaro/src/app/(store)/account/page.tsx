import { requireUser } from "@/lib/auth";
import { userClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/data";
import { OrderList } from "@/components/store/OrderList";

export default async function Account() {
  const s = await requireUser();
  const [{ data }, { store }] = await Promise.all([(await userClient()).from("orders").select("id, number, created_at, status, total").eq("user_id", s.id).order("created_at", { ascending: false }).limit(3), getSettings()]);
  return (
    <div className="grid gap-10 md:grid-cols-[1fr_2fr]">
      <div className="text-sm leading-7"><h2 className="text-lg">Profile</h2><p>{s.name}<br />{s.email}<br />{s.phone}</p></div>
      <div><h2 className="mb-2 text-lg">Recent orders</h2><OrderList orders={data ?? []} symbol={store.currency} /></div>
    </div>
  );
}
