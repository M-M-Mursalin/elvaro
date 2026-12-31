import Link from "next/link";
import { requireAdmin } from "@/lib/auth";

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { db } = await requireAdmin();
  const { q } = await searchParams;
  let query = db.from("customers").select("*").order("created_at", { ascending: false }).limit(200);
  if (q) { const s = q.replace(/[^\p{L}\p{N}@. +-]/gu, ""); query = query.or(`email.ilike.%${s}%,phone.ilike.%${s}%,full_name.ilike.%${s}%`); }
  const { data } = await query;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Customers</h1>
      <form className="flex max-w-md gap-2"><input name="q" defaultValue={q} placeholder="Name, email or phone" /><button>Search</button></form>
      <ul className="divide-y rounded-lg bg-white">{data?.map((c) => (
        <li key={c.id} className="flex flex-wrap justify-between gap-2 p-3"><Link className="underline" href={`/admin/customers/${c.id}`}>{c.full_name || c.email || c.phone}</Link>
          <span className="text-sm">{c.user_id ? "Account" : "Guest"} · {c.email} · {c.phone}{c.deletion_requested_at ? " · Deletion requested" : ""}</span></li>))}</ul>
    </div>
  );
}
