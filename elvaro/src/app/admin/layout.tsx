import type { Metadata } from "next";
import "@/components/admin/admin.css";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · ELVARO admin" }, robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="admin">{children}</div>;
}
