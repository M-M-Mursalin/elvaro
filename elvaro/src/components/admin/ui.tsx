import Link from "next/link";

export function Title({ children, sub, actions }: { children: React.ReactNode; sub?: string; actions?: React.ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h1>{children}</h1>{sub && <p className="text-[13px] text-[var(--a-muted)]">{sub}</p>}</div><div className="flex flex-wrap gap-2">{actions}</div></div>;
}
export const Badge = ({ v }: { v: string | boolean }) => <span className="a-badge" data-v={String(v)}>{typeof v === "boolean" ? (v ? "Yes" : "No") : v.replace(/_/g, " ")}</span>;
export function Stat({ label, value, note, href }: { label: string; value: React.ReactNode; note?: string; href?: string }) {
  const body = <><p className="a-label !mb-1">{label}</p><p className="text-2xl font-semibold tabular-nums">{value}</p>{note && <p className="text-xs text-[var(--a-muted)]">{note}</p>}</>;
  return href ? <Link href={href} className="a-card block hover:border-[#c9c5c0]">{body}</Link> : <div className="a-card">{body}</div>;
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-10 text-center text-[var(--a-muted)]">{children}</p>;
export function Pager({ page, total, per, base }: { page: number; total: number; per: number; base: Record<string, string> }) {
  const pages = Math.max(1, Math.ceil(total / per));
  const href = (p: number) => `?${new URLSearchParams({ ...base, page: String(p) })}`;
  return pages > 1 ? <div className="mt-4 flex items-center justify-between text-[13px]"><span>{total} results · page {page} of {pages}</span><span className="flex gap-2">{page > 1 && <Link className="a-btn" href={href(page - 1)}>Previous</Link>}{page < pages && <Link className="a-btn" href={href(page + 1)}>Next</Link>}</span></div> : <p className="mt-4 text-[13px] text-[var(--a-muted)]">{total} results</p>;
}
