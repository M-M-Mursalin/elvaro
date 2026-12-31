import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { loadSetting } from "@/lib/admin/content";
import { loadOptions } from "@/lib/admin/options";
import { SETTINGS } from "@/lib/admin/content-schema";
import { SettingEditor } from "@/components/admin/SettingEditor";
import { Title } from "@/components/admin/ui";

export const metadata = { title: "Theme editor" };
const TABS = ["theme", "brand", "header", "footer", "animation"];
export default async function Design({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaff("content");
  const tab = TABS.includes((await searchParams).tab ?? "") ? (await searchParams).tab! : "theme";
  const { data, state } = await loadSetting(tab);
  return (
    <>
      <Title sub="Changes show in the preview at once and reach visitors only when you publish." actions={TABS.map((t) => <Link key={t} href={`?tab=${t}`} className={`a-btn ${t === tab ? "a-primary" : ""}`}>{SETTINGS[t].label}</Link>)}>Theme editor</Title>
      <SettingEditor key={tab} name={tab} initial={data} state={state} options={await loadOptions()} preview />
    </>
  );
}
