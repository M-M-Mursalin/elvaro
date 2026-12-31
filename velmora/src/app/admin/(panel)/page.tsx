import { requireAdmin } from "@/lib/auth";

export default async function Dashboard() {
  const { db } = await requireAdmin();
  const tables = ["products", "orders", "customers", "media_assets"] as const;
  const counts = await Promise.all(tables.map((t) => db.from(t).select("*", { count: "exact", head: true })));
  const count = (q: any) => q.then((r: any) => r.count ?? 0);
  const orders = () => db.from("orders").select("*", { count: "exact", head: true });
  const [fresh, toShip, cod] = await Promise.all([count(orders().eq("status", "pending")), count(orders().in("status", ["confirmed", "processing"])),
    count(orders().in("status", ["shipped", "delivered"]).eq("payment_status", "unpaid"))]);
  return (
    <>
      <p className="mb-4"><a className="underline" href="/admin/orders?status=pending">New orders: {fresh}</a> · To ship: {toShip} · COD awaiting collection: {cod}</p>
      <h1 className="mb-4 text-2xl font-semibold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-4">
        {tables.map((t, i) => (
          <div key={t} className="rounded-lg bg-white p-4 shadow-sm">
            <p className="text-sm capitalize text-stone-500">{t.replace("_", " ")}</p>
            <p className="text-3xl">{counts[i].error ? "–" : counts[i].count}</p>
          </div>
        ))}
      </div>
    </>
  );
}
