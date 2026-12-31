import { NextResponse, type NextRequest } from "next/server";
import { getCatalog, getSettings } from "@/lib/data";
import { search } from "@/lib/search";
import { money } from "@/lib/format";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  const [{ products }, { store }] = await Promise.all([getCatalog(), getSettings()]);
  return NextResponse.json({ results: search(products, q).slice(0, 6).map((p) => ({ slug: p.slug, name: p.name, price: money(p.finalPrice, store.currency), image: p.images[0]?.url ?? "", category: p.categoryName })) });
}
