export const SEGMENTS = ["VIP", "Returning", "New", "No orders", "Inactive"] as const;
export const VIP_SPEND = 10000;

export function segment(joined: string, orders: { total: number; status: string; created_at: string }[]) {
  const live = orders.filter((o) => !["cancelled", "returned"].includes(o.status));
  const spent = live.reduce((n, o) => n + Number(o.total), 0);
  const age = (d: string) => (Date.now() - Date.parse(d)) / 86400000;
  const name = spent >= VIP_SPEND ? "VIP" : live.length && live.every((o) => age(o.created_at) > 180) ? "Inactive" : live.length > 1 ? "Returning" : live.length || age(joined) <= 30 ? "New" : "No orders";
  return { count: live.length, spent, segment: name };
}
