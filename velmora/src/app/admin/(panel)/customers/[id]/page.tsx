import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

async function addNote(f: FormData) {
  "use server";
  const { db } = await requireAdmin();
  const id = String(f.get("id")), note = String(f.get("note")).trim().slice(0, 500);
  if (note) await db.from("customer_notes").insert({ customer_id: id, note }).throwOnError();
  redirect(`/admin/customers/${id}`);
}

export default async function Customer({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAdmin();
  const { id } = await params;
  const { data: c } = await db.from("customers").select("*,orders(id,order_number,status,total_minor),customer_addresses(*),customer_notes(*)").eq("id", id).maybeSingle();
  if (!c) notFound();
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">{c.full_name || c.email}</h1>
      <p>{c.user_id ? "Account" : "Guest"} · {c.email} · {c.phone}</p>
      {c.deletion_requested_at && <p role="alert" className="text-red-700">Account deletion requested. Keep order records; handle the request within your privacy policy.</p>}
      <h2 className="font-semibold">Orders</h2>
      <ul>{c.orders.map((o: any) => <li key={o.id}><Link className="underline" href={`/admin/orders/${o.id}`}>#{o.order_number}</Link> · {o.status} · ৳{o.total_minor / 100}</li>)}</ul>
      <h2 className="font-semibold">Addresses</h2>
      <ul>{c.customer_addresses.map((a: any) => <li key={a.id}>{a.line1}, {a.city}, {a.district}</li>)}</ul>
      <h2 className="font-semibold">Staff notes</h2>
      <ul>{c.customer_notes.map((n: any) => <li key={n.id}>{n.note}</li>)}</ul>
      <form action={addNote} className="flex max-w-md gap-2"><input type="hidden" name="id" value={id} /><input name="note" required /><button>Add note</button></form>
    </div>
  );
}
