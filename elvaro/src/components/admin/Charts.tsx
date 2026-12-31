"use client";
import { useState } from "react";

type Point = { day: string; sales: number; orders: number };
export function Series({ data, metric, label, prefix = "" }: { data: Point[]; metric: "sales" | "orders"; label: string; prefix?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => Number(d[metric])));
  const total = data.reduce((n, d) => n + Number(d[metric]), 0);
  const shown = hover === null ? null : data[hover];
  return (
    <figure className="a-card">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2>{label}</h2><span className="text-xs tabular-nums text-[var(--a-muted)]">{shown ? `${shown.day}: ${prefix}${Number(shown[metric]).toLocaleString("en-IN")}` : `Total ${prefix}${total.toLocaleString("en-IN")} · peak ${prefix}${(total ? max : 0).toLocaleString("en-IN")}`}</span></figcaption>
      <div className="flex h-40 items-end gap-[2px] border-b border-[var(--a-line)]" onMouseLeave={() => setHover(null)} role="img" aria-label={`${label}, total ${total}`}>
        {data.map((d, i) => <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}><div className="w-full rounded-t-[3px]" style={{ height: `${(Number(d[metric]) / max) * 100}%`, minHeight: Number(d[metric]) ? 3 : 0, background: hover === i ? "#171615" : "#7a1521" }} /></div>)}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-[var(--a-muted)]"><span>{data[0]?.day}</span><span>{data.at(-1)?.day}</span></div>
    </figure>
  );
}
export function Bars({ title, rows, prefix = "" }: { title: string; rows: { name: string; value: number; note?: string }[]; prefix?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="a-card"><h2 className="mb-3">{title}</h2>
      {rows.length === 0 && <p className="text-[var(--a-muted)]">No data yet.</p>}
      {rows.map((r) => <div key={r.name} className="mb-2"><div className="flex justify-between gap-3 text-[13px]"><span className="truncate capitalize">{r.name}</span><span className="shrink-0 tabular-nums">{prefix}{r.value.toLocaleString("en-IN")}{r.note ? ` · ${r.note}` : ""}</span></div><div className="h-1.5 rounded bg-[#eeece9]"><div className="h-full rounded bg-[#7a1521]" style={{ width: `${(r.value / max) * 100}%` }} /></div></div>)}
    </section>
  );
}
