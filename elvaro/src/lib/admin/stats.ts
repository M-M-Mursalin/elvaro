import "server-only";
import { userClient } from "../supabase/server";

export type Stats = {
  revenue: number; sales_today: number; sales_month: number; orders: number; pending: number; completed: number; cancelled: number; customers: number; new_customers: number; returning_customers: number; products: number; low_stock: number; average_order: number;
  by_status: Record<string, number> | null; by_method: Record<string, number> | null; series: { day: string; sales: number; orders: number }[] | null;
  best_sellers: { name: string; qty: number; total: number }[] | null; districts: { district: string; n: number; total: number }[] | null;
};
export async function stats(days: number) {
  const { data, error } = await (await userClient()).rpc("dashboard_stats", { p_days: days });
  if (error) throw new Error(error.message);
  return data as Stats;
}
