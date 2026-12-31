import type { Animation, Theme } from "./types";

const safe = (v: unknown, fallback: string) => (typeof v === "string" && /^[#a-zA-Z0-9(),.%\s/-]{1,60}$/.test(v) ? v : fallback);
const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) && v !== "" ? Number(v) : fallback);
const fonts: Record<string, string> = { Montserrat: '"Montserrat Variable"', "Hind Siliguri": '"Hind Siliguri"', Serif: "Georgia, 'Times New Roman', serif", System: "system-ui" };
const easing: Record<string, string> = { smooth: "cubic-bezier(.22,.8,.24,1)", snappy: "cubic-bezier(.3,.9,.2,1)", gentle: "cubic-bezier(.4,0,.2,1)", linear: "linear" };

/** Theme settings -> CSS variables. Values are filtered so settings cannot inject CSS. */
export function themeCss(t: Theme, header: number, a: Animation) {
  const vars = `--bg:${safe(t.bg, "#EDE7DD")};--surface:${safe(t.surface, "#E5DED2")};--ink:${safe(t.ink, "#1B1616")};--muted:${safe(t.muted, "#6F675F")};--accent:${safe(t.accent, "#7A1521")};--button:${safe(t.button, "#1B1616")};--button-text:${safe(t.buttonText, "#F5F1EA")};--line:${safe(t.line, "#D5CCBE")};
--f-head:${fonts[t.fontHeading] ?? fonts.Montserrat};--f-body:${fonts[t.fontBody] ?? fonts.Montserrat};--hw:${num(t.headingWeight, 800)};--bw:${num(t.bodyWeight, 400)};--body:${num(t.bodySize, 14)}px;
--container:${num(t.container, 1440)}px;--radius:${num(t.radius, 0)}px;--bd:${num(t.borderWidth, 1)}px;--btn-radius:${t.buttonShape === "square" ? `${num(t.radius, 0)}px` : "999px"};
--hero:min(${num(t.heroSize, 104)}px,7.3vw);--h2:${num(t.headingSize, 46)}px;--space:${num(t.sectionSpace, 96)}px;--dur:${a.enabled ? Math.round(num(a.duration, 450) / (a.speed || 1)) : 0}ms;--ease:${easing[a.easing] ?? easing.smooth};`;
  return `:root{${vars}}
.product-grid{grid-template-columns:repeat(${num(t.mobileGridColumns, 2)},minmax(0,1fr))}
@media(min-width:640px){.product-grid{grid-template-columns:repeat(${num(t.tabletGridColumns, 3)},minmax(0,1fr))}}
@media(min-width:1024px){:root{--header:${num(header, 96)}px;--gutter:${num(t.gutter, 36)}px}.product-grid{grid-template-columns:repeat(${num(t.gridColumns, 6)},minmax(0,1fr))}}
@media(max-width:1023px){:root{--hero:${num(t.tabletHeroSize, 72)}px;--h2:${num(t.tabletHeadingSize, 38)}px;--space:${num(t.tabletSectionSpace, 72)}px}}
@media(max-width:639px){:root{--hero:${num(t.mobileHeroSize, 46)}px;--h2:${num(t.mobileHeadingSize, 30)}px;--space:${num(t.mobileSectionSpace, 48)}px}}`;
}
