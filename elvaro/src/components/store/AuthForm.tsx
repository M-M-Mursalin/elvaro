"use client";
import { useActionState } from "react";
import type { State } from "@/app/actions/account";

export type FieldDef = { name: string; label: string; type?: string; value?: string; autoComplete?: string; required?: boolean; options?: string[]; placeholder?: string };

export function ActionForm({ action, fields, submit, hidden = {}, children, className = "space-y-4" }: { action: (s: State, f: FormData) => Promise<State>; fields: FieldDef[]; submit: string; hidden?: Record<string, string>; children?: React.ReactNode; className?: string }) {
  const [state, run, busy] = useActionState(action, {});
  return (
    <form action={run} className={className}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f) => f.type === "checkbox" ? (
        <label key={f.name} className="flex items-center gap-2 text-sm"><input type="checkbox" name={f.name} defaultChecked={f.value === "on"} />{f.label}</label>
      ) : (
        <label key={f.name} className="block"><span className="label">{f.label}</span>
          {f.options ? <select name={f.name} className="field" defaultValue={f.value ?? ""} required={f.required !== false}><option value="">—</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
            : f.type === "textarea" ? <textarea name={f.name} className="field" rows={3} required={f.required !== false} />
              : <input name={f.name} type={f.type ?? "text"} className="field" defaultValue={f.value} autoComplete={f.autoComplete} placeholder={f.placeholder} required={f.required !== false} />}
        </label>
      ))}
      <button className="btn" disabled={busy}>{busy ? "…" : submit}</button>
      <p role="status" className={`text-sm ${state.ok ? "" : "text-accent"}`}>{state.message}</p>
      {children}
    </form>
  );
}
