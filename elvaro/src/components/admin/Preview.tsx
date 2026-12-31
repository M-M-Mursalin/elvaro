"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const SIZES = { desktop: { width: 1440, height: 900 }, tablet: { width: 834, height: 1112 }, mobile: { width: 390, height: 844 } } as const;

/** Live preview of unpublished changes: the real storefront components in a same-origin iframe. */
export function Preview({ slug, payload }: { slug: string; payload: object }) {
  const [device, setDevice] = useState<keyof typeof SIZES>("desktop");
  const [scale, setScale] = useState(0.4);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const size = SIZES[device];
  const send = useCallback(() => frame.current?.contentWindow?.postMessage({ type: "elvaro:preview", ...payload }, window.location.origin), [payload]);
  useEffect(() => { const t = setTimeout(send, 150); return () => clearTimeout(t); }, [send]);
  useEffect(() => {
    const f = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "elvaro:ready") send(); };
    window.addEventListener("message", f); return () => window.removeEventListener("message", f);
  }, [send]);
  useEffect(() => {
    const el = box.current!;
    const fit = () => setScale(Math.min(1, el.clientWidth / size.width));
    const o = new ResizeObserver(fit); o.observe(el); fit(); return () => o.disconnect();
  }, [size.width]);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex gap-1">{(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((d) => <button key={d} type="button" className={`a-btn a-icon capitalize ${d === device ? "a-primary" : ""}`} aria-pressed={d === device} onClick={() => setDevice(d)}>{d}</button>)}
        <a className="a-btn a-icon ml-auto" href={`/preview/${slug}`} target="_blank">Open saved draft</a></div>
      <div ref={box} className="w-full">
        <div className="mx-auto overflow-hidden rounded-lg border border-[var(--a-line)] bg-white" style={{ width: size.width * scale, height: size.height * scale }}>
          <iframe ref={frame} title="Preview" src={`/preview/${slug}`} style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: "top left" }} />
        </div>
      </div>
    </div>
  );
}
