import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { CompareView } from "@/components/store/views/Lists";

export const metadata: Metadata = { title: "Compare", robots: { index: false } };
export default async function Page() { return <CompareView products={(await getCatalog()).products} />; }
