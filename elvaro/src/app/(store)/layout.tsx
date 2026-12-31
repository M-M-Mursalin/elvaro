import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSettings } from "@/lib/data";
import { getSession } from "@/lib/auth";
import { themeCss } from "@/lib/theme";
import { configured } from "@/lib/env";
import { publicClient } from "@/lib/supabase/server";
import { StoreProvider } from "@/components/store/StoreProvider";
import { Header, Wordmark } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { Overlays, type PopupData } from "@/components/store/Overlays";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  await connection(); // never prerender: a build without variables must not freeze this notice into pages
  if (!configured()) return (
    <main className="wrap py-24"><h1 className="h2">Setup needed</h1><p className="mt-4 max-w-lg">Add your Supabase URL and keys to <code>.env.local</code>, run the migrations and seed, then restart. See README.md.</p></main>
  );
  const [settings, session, jar] = await Promise.all([getSettings(), getSession(), cookies()]);
  const locale = (jar.get("lang")?.value ?? settings.store.defaultLocale) === "bn" ? "bn" : "en";
  const { data: popups } = await publicClient().from("popups").select("*").limit(1);
  const closed = settings.maintenance.enabled && !session?.role;
  const css = themeCss(settings.theme, settings.header.height, settings.animation);
  return (
    <StoreProvider settings={settings} locale={locale} signedIn={!!session}>
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div lang={locale} data-hover={settings.animation.enabled ? settings.animation.hover : "none"} className={settings.animation.floatProducts && settings.animation.enabled ? "float-on" : ""}>
        {closed ? (
          <main className="grid min-h-svh place-items-center p-8 text-center"><div><Wordmark /><p className="mx-auto mt-6 max-w-md">{settings.maintenance.message}</p></div></main>
        ) : (
          <>
            <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[99] focus:bg-ink focus:p-3 focus:text-bg">Skip to content</a>
            <Header />
            <main id="content" className="min-h-[60svh]">{children}</main>
            <Footer />
            <Overlays popup={(popups?.[0] as PopupData) ?? null} />
          </>
        )}
      </div>
    </StoreProvider>
  );
}
