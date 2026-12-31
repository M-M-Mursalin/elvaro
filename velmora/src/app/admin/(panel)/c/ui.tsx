"use client";
import { useTransition } from "react";

/** Keeps typed values if the server rejects them, and blocks double submits. */
export function Form({ action, children, className }: { action: (d: FormData) => Promise<unknown>; children: React.ReactNode; className?: string }) {
  const [busy, start] = useTransition();
  return (
    <form onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); start(async () => { await action(d); }); }}>
      <fieldset disabled={busy} className={className}>{children}</fieldset>
    </form>
  );
}
