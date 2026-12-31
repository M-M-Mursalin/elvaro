"use client";
import { useMemo, useState } from "react";
import { SETTINGS } from "@/lib/admin/content-schema";
import type { Options } from "@/lib/admin/fields";
import { Fields } from "./Fields";
import { PublishBar, type ContentState } from "./Publish";
import { Preview } from "./Preview";

export function SettingEditor({ name, initial, state, options, preview }: { name: string; initial: Record<string, unknown>; state: ContentState; options: Options; preview?: boolean }) {
  const [value, setValue] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const payload = useMemo(() => ({ settings: { [name]: value } }), [name, value]);
  const form = <div className="a-card"><Fields fields={SETTINGS[name].fields} value={value} onChange={(v) => { setValue(v); setDirty(true); }} ctx={{ options }} cols={preview ? 1 : 2} /></div>;
  const bar = <PublishBar contentKey={`setting:${name}`} data={value} dirty={dirty} state={state} onSaved={() => setDirty(false)} />;
  return preview
    ? <div className="grid gap-4 xl:grid-cols-[380px_1fr]"><div className="grid content-start gap-3">{bar}{form}</div><div className="xl:sticky xl:top-4 xl:self-start"><Preview slug="home" payload={payload} /></div></div>
    : <div className="grid max-w-4xl gap-3">{bar}{form}</div>;
}
