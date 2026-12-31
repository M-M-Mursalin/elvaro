"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { history, publish, restoreVersion, saveDraft, schedule, type Result } from "@/app/admin/actions";
import { dateTime } from "@/lib/format";

export type ContentState = { publishAt: string | null; live: boolean; changed: boolean };

export function PublishBar({ contentKey, data, dirty, state, onSaved }: { contentKey: string; data: unknown; dirty: boolean; state: ContentState; onSaved: () => void }) {
  const router = useRouter();
  const [msg, setMsg] = useState<Result>({});
  const [busy, start] = useTransition();
  const [when, setWhen] = useState("");
  const [versions, setVersions] = useState<{ id: number; version: number; created_at: string }[] | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const run = (fn: () => Promise<Result>, after?: () => void) => start(async () => { const r = await fn(); setMsg(r); if (!r.error) { onSaved(); after?.(); router.refresh(); } });
  const label = dirty ? "Unsaved changes" : state.publishAt ? `Scheduled for ${dateTime(state.publishAt)}` : !state.live ? "Not published yet" : state.changed ? "Draft differs from live" : "Live and up to date";
  return (
    <div className="a-card grid gap-2 !p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-[13px] font-semibold">{label}</span>
        <button type="button" className="a-btn" disabled={busy} onClick={() => run(() => saveDraft(contentKey, data))}>Save draft</button>
        <button type="button" className="a-btn a-brand" disabled={busy} onClick={() => run(() => publish(contentKey, data))}>Publish</button>
      </div>
      <details onToggle={(e) => e.currentTarget.open && history(contentKey).then(setVersions)}>
        <summary className="cursor-pointer text-xs text-[var(--a-muted)]">Schedule and version history</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <input type="datetime-local" className="a-input !w-56" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Publish at" />
          <button type="button" className="a-btn" disabled={busy || !when} onClick={() => run(() => schedule(contentKey, data, new Date(when).toISOString()))}>Schedule</button>
          {state.publishAt && <button type="button" className="a-btn" disabled={busy} onClick={() => run(() => saveDraft(contentKey, data))}>Cancel schedule</button>}
        </div>
        <ul className="mt-2 max-h-48 overflow-auto">
          {versions?.length === 0 && <li className="text-xs text-[var(--a-muted)]">No published versions yet.</li>}
          {versions?.map((v) => <li key={v.id} className="flex items-center justify-between border-b border-[var(--a-line)] py-1 text-xs"><span>Version {v.version} · {dateTime(v.created_at)}</span>
            <button type="button" className="a-btn a-icon" disabled={busy} onClick={() => confirm("Replace the current draft with this version?") && run(() => restoreVersion(contentKey, v.id), () => window.location.reload())}>Restore to draft</button></li>)}
        </ul>
      </details>
      <p role="status" className={`text-xs ${msg.error ? "a-danger" : "text-green-700"}`}>{msg.error ?? msg.message}</p>
    </div>
  );
}
