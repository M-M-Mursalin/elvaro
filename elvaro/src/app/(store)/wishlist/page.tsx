import type { Metadata } from "next";
import { getCatalog } from "@/lib/data";
import { WishlistView } from "@/components/store/views/Lists";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };
export default async function Page() { return <WishlistView products={(await getCatalog()).products} />; }
