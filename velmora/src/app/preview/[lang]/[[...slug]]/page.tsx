import { Site } from "@/features/Site";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Preview · VELMORA", robots: { index: false, follow: false } };

export default async function Preview({ params }: { params: Promise<{ lang: "en" | "bn"; slug?: string[] }> }) {
  const { db } = await requireAdmin();
  const { lang, slug } = await params;
  const [{ data: doc, error }, { data: rows }] = await Promise.all([
    db.rpc("build_snapshot"),
    db.from("variant_prices").select("price_minor,compare_at_minor,product_variants!inner(id,product_id,is_active,variant_option_values(option_values(id,label,swatch,option_types(name))),inventory(on_hand,reserved))").eq("product_variants.is_active", true),
  ]);
  if (error) throw new Error("Could not build the preview");
  const prices = (rows ?? []).map((r: any) => {
    const v = r.product_variants, stock = [v.inventory].flat()[0];
    return { variantId: v.id, productId: v.product_id, price: r.price_minor, compareAt: r.compare_at_minor, available: !!stock && stock.on_hand > stock.reserved,
      options: v.variant_option_values.map((x: any) => ({ type: x.option_values.option_types.name, valueId: x.option_values.id, label: x.option_values.label, swatch: x.option_values.swatch })) };
  });
  return (
    <>
      <p className="bg-amber-300 p-2 text-center text-sm">Draft preview. Visitors cannot see this.</p>
      <Site doc={doc} lang={lang} slug={slug?.[0]} base={`/preview/${lang}`} prices={prices} preview />
    </>
  );
}
