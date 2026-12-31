import "../globals.css";
export const metadata = { title: "VELMORA admin", robots: { index: false } };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
