import Link from "next/link";
import { date, money } from "@/lib/format";

export type OrderRow = { id: string; number: string; created_at: string; status: string; total: number };
export function OrderList({ orders, symbol }: { orders: OrderRow[]; symbol: string }) {
  if (!orders.length) return <p className="text-muted">No orders yet. <Link href="/shop" className="underline">Start shopping</Link>.</p>;
  return <ul>{orders.map((o) => <li key={o.id}><Link href={`/account/orders/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-4 text-sm"><b>{o.number}</b><span className="text-muted">{date(o.created_at)}</span><span className="font-semibold capitalize">{o.status}</span><b>{money(Number(o.total), symbol)}</b></Link></li>)}</ul>;
}
