import { requireStaff } from "@/lib/auth";
import { stats } from "@/lib/admin/stats";
import { Bars, Series } from "@/components/admin/Charts";
import { Stat, Title } from "@/components/admin/ui";
import { money } from "@/lib/format";

export const metadata = { title: "Reports" };
export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireStaff("dashboard");
  const days = [7, 30, 90, 365].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30;
  const s = await stats(days);
  const sales = (s.series ?? []).reduce((n, d) => n + Number(d.sales), 0), orders = (s.series ?? []).reduce((n, d) => n + Number(d.orders), 0);
  return (
    <>
      <Title sub="CSV downloads follow your role's permissions." actions={<>
        {[7, 30, 90, 365].map((d) => <a key={d} href={`?days=${d}`} className={`a-btn ${d === days ? "a-primary" : ""}`}>{d} days</a>)}
        <a download className="a-btn" href={`/api/admin/export?type=sales&days=${days}`}>Sales CSV</a>
        <a download className="a-btn" href="/api/admin/export?type=orders">Orders CSV</a>
        <a download className="a-btn" href="/api/admin/export?type=customers">Customers CSV</a>
        <a download className="a-btn" href="/api/admin/export?type=inventory">Inventory CSV</a>
      </>}>Reports</Title>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={`Sales, ${days} days`} value={money(sales)} /><Stat label="Orders" value={orders} />
        <Stat label="Repeat buyers" value={s.returning_customers} note="All time, by mobile number" /><Stat label="Average order (all time)" value={money(s.average_order)} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Series data={s.series ?? []} metric="sales" label="Sales" prefix="৳" />
        <Series data={s.series ?? []} metric="orders" label="Orders" />
        <Bars title="Sales by district (all time)" rows={(s.districts ?? []).map((d) => ({ name: d.district, value: Number(d.total), note: `${d.n} orders` }))} prefix="৳" />
        <Bars title="Payment methods (all time)" rows={Object.entries(s.by_method ?? {}).map(([name, value]) => ({ name, value }))} />
      </div>
    </>
  );
}
