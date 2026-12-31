import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

type Q = { status?: string; district?: string; q?: string };
export default async function Orders({ searchParams }: { searchParams: Promise<Q> }) {
  const { db } = await requireAdmin();
  const { status, district, q } = await searchParams;
  let query = db.from("orders").select("id,order_number,full_name,phone,status,payment_status,total_minor,shipping_address,created_at").order("created_at", { ascending: false }).limit(200);
  if (status) query = query.eq("status", status);
  if (district) query = query.eq("shipping_address->>district", district);
  if (q) query = /^#?\d{4,7}$/.test(q) ? query.eq("order_number", Number(q.replace("#", ""))) : query.ilike("phone", `%${q.replace(/\D/g, "")}%`);
  const [{ data }, { data: districts }] = await Promise.all([query, db.from("districts").select("name").order("name")]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Orders</h1>
      <form className="flex flex-wrap gap-2">
        <select name="status" defaultValue={status} className="rounded border p-2"><option value="">All statuses</option>
          {["pending", "confirmed", "processing", "shipped", "delivered", "cancelled", "returned"].map((s) => <option key={s}>{s}</option>)}</select>
        <select name="district" defaultValue={district} className="rounded border p-2"><option value="">All districts</option>{districts?.map((d) => <option key={d.name}>{d.name}</option>)}</select>
        <input name="q" defaultValue={q} placeholder="Order number or phone" className="!w-52" /><button>Filter</button>
      </form>
      <ul className="divide-y rounded-lg bg-white">
        {data?.map((o) => (
          <li key={o.id} className="flex flex-wrap justify-between gap-2 p-3"><Link className="underline" href={`/admin/orders/${o.id}`}>#{o.order_number} · {o.full_name}</Link>
            <span className="text-sm">{o.shipping_address.district} · {o.status} · {o.payment_status} · ৳{o.total_minor / 100}</span></li>
        ))}
      </ul>
      {!data?.length && <p>No orders.</p>}
    </div>
  );
}
