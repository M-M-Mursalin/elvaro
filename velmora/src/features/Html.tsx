import "@fontsource-variable/noto-sans-bengali";
import "@/app/globals.css";
import { notFound } from "next/navigation";

export async function Html({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (lang !== "en" && lang !== "bn") notFound();
  return (
    <html lang={lang}>
      <body style={{ fontFamily: "ui-sans-serif, system-ui, 'Noto Sans Bengali Variable', sans-serif", lineHeight: 1.7 }}>{children}</body>
    </html>
  );
}
