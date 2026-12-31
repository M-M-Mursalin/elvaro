const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/** The only content visitors read. Cached until publish calls updateTag("site"); refreshed every 5 minutes at most. */
export async function published(): Promise<any> {
  const res = await fetch(`${url()}/rest/v1/rpc/get_published_site`, {
    headers: { apikey: key() }, cache: "force-cache", next: { tags: ["site"], revalidate: 300 },
  });
  if (!res.ok) throw new Error("Could not load the site");
  return res.json();
}
/** Prices and stock are live, never cached. */
export async function liveCatalog(): Promise<any[]> {
  const res = await fetch(`${url()}/rest/v1/rpc/get_live_catalog`, { headers: { apikey: key() }, cache: "no-store" });
  return res.ok ? res.json() : [];
}
