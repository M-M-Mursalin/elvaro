import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getCatalog, getDrafts } from "@/lib/data";
import { PreviewFrame } from "@/components/admin/PreviewFrame";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };
export default async function Preview({ params }: { params: Promise<{ slug: string }> }) {
  await requireStaff("content");
  const [{ slug }, drafts, catalog] = await Promise.all([params, getDrafts(), getCatalog()]);
  const page = drafts.page(slug);
  if (!page) notFound();
  return <PreviewFrame settings={drafts.settings} sections={page.sections ?? []} catalog={catalog} />;
}
