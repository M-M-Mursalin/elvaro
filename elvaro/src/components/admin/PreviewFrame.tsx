"use client";
import { useEffect, useState } from "react";
import { StoreProvider } from "@/components/store/StoreProvider";
import { Header } from "@/components/store/Header";
import { Footer } from "@/components/store/Footer";
import { SectionRenderer } from "@/components/store/SectionRenderer";
import { Overlays } from "@/components/store/Overlays";
import { themeCss } from "@/lib/theme";
import type { Catalog, Section, Settings } from "@/lib/types";

export function PreviewFrame({ settings: initialSettings, sections: initialSections, catalog }: { settings: Settings; sections: Section[]; catalog: Catalog }) {
  const [settings, setSettings] = useState(initialSettings);
  const [sections, setSections] = useState(initialSections);
  const [editing, setEditing] = useState<string>();
  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "elvaro:preview") return;
      if (e.data.sections) setSections(e.data.sections);
      if (e.data.settings) setSettings((s) => { const next = { ...s } as Record<string, object>; for (const [k, v] of Object.entries(e.data.settings as Record<string, object>)) next[k] = { ...next[k], ...v }; return next as unknown as Settings; });
      setEditing(e.data.editing ?? undefined);
    };
    window.addEventListener("message", receive);
    if (window.parent !== window) window.parent.postMessage({ type: "elvaro:ready" }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);
  useEffect(() => { if (editing) document.querySelector(`[data-section="${CSS.escape(editing)}"]`)?.scrollIntoView({ block: "nearest" }); }, [editing]);
  const anim = settings.animation;
  return (
    <StoreProvider settings={settings} locale="en" signedIn={false}>
      <style dangerouslySetInnerHTML={{ __html: themeCss(settings.theme, settings.header.height, anim) }} />
      {/* Links are inert so the preview stays on the page being edited. */}
      <div data-hover={anim.enabled ? anim.hover : "none"} className={anim.floatProducts && anim.enabled ? "float-on" : ""} onClickCapture={(e) => { if ((e.target as Element).closest("a")) e.preventDefault(); }}>
        <Header />
        <main><SectionRenderer sections={sections} catalog={catalog} editing={editing} /></main>
        <Footer />
        <Overlays popup={null} />
      </div>
    </StoreProvider>
  );
}
