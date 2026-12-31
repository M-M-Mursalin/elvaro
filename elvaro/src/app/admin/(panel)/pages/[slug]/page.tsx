import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { loadContent, loadSetting } from "@/lib/admin/content";
import { loadOptions } from "@/lib/admin/options";
import { Builder } from "@/components/admin/Builder";
import { Title } from "@/components/admin/ui";
import type { PageDoc, Section } from "@/lib/types";

export const metadata = { title: "Page builder" };
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireStaff("content");
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) notFound();
  const [{ data, state }, reusable, options] = await Promise.all([loadContent(`page:${slug}`), loadSetting("reusable"), loadOptions()]);
  if (!data) notFound();
  return (
    <>
      <Title sub="Drag sections to reorder. Click one to edit it." actions={<Link className="a-btn" href="/admin/pages">All pages</Link>}>{(data as unknown as PageDoc).title}</Title>
      <Builder slug={slug} initial={data as unknown as PageDoc} state={state} options={options} reusable={(reusable.data.items as (Section & { name?: string })[]) ?? []} />
    </>
  );
}
