"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addCustomerNote, addOrderNote, adjustStock, createStaff, deleteMedia, setCustomerStatus, setRole, setRolePermission, updateOrder, uploadImage, type Result } from "@/app/admin/actions";

function useAction() {
  const router = useRouter();
  const [msg, setMsg] = useState<Result>({});
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<Result>, after?: () => void) => start(async () => { const r = await fn(); setMsg(r); if (!r.error) { after?.(); router.refresh(); } });
  const status = <p role="status" className={`text-xs ${msg.error ? "a-danger" : "text-green-700"}`}>{msg.error ?? msg.message}</p>;
  return { run, busy, status };
}

export function StockAdjust({ id }: { id: string }) {
  const { run, busy, status } = useAction();
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  return <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); run(() => adjustStock(id, Number(delta), reason), () => { setDelta(""); setReason(""); }); }}>
    <input className="a-input !w-20" type="number" placeholder="+/−" aria-label="Change" value={delta} onChange={(e) => setDelta(e.target.value)} />
    <input className="a-input !w-32" placeholder="Reason" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
    <button className="a-btn a-icon" disabled={busy || !delta}>Apply</button>{status}
  </form>;
}

const STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "completed", "cancelled", "returned"] as const;
const PAY = ["unpaid", "pending", "paid", "failed", "refunded", "partially_refunded"] as const;
export function OrderControls({ id, initial }: { id: string; initial: { status: string; payment_status: string; courier: string; tracking_code: string } }) {
  const { run, busy, status } = useAction();
  const [v, setV] = useState(initial);
  const closed = ["cancelled", "returned"].includes(initial.status);
  return (
    <form className="a-card grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (v.status !== initial.status && ["cancelled", "returned"].includes(v.status) && !confirm(`Mark as ${v.status}? Stock is returned and the order cannot be reopened.`)) return;
      // Send only what changed so an unrelated save never rewrites status.
      const patch = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== initial[k as keyof typeof initial]));
      if (Object.keys(patch).length) run(() => updateOrder(id, patch));
    }}>
      <h2>Fulfilment</h2>
      <label><span className="a-label">Order status</span><select className="a-input capitalize" disabled={closed} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label><span className="a-label">Payment status</span><select className="a-input capitalize" value={v.payment_status} onChange={(e) => setV({ ...v, payment_status: e.target.value })}>{PAY.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></label>
      <label><span className="a-label">Courier</span><input className="a-input" value={v.courier} onChange={(e) => setV({ ...v, courier: e.target.value })} placeholder="Pathao, Steadfast, RedX…" /></label>
      <label><span className="a-label">Tracking code</span><input className="a-input" value={v.tracking_code} onChange={(e) => setV({ ...v, tracking_code: e.target.value })} /></label>
      <button className="a-btn a-primary" disabled={busy}>Update order</button>{status}
    </form>
  );
}

export function NoteForm({ kind, id }: { kind: "order" | "customer"; id: string }) {
  const { run, busy, status } = useAction();
  const [body, setBody] = useState("");
  return <form className="mt-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => (kind === "order" ? addOrderNote(id, body) : addCustomerNote(id, body)), () => setBody("")); }}>
    <textarea className="a-input" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Internal note (never shown to the customer)" aria-label="Note" />
    <button className="a-btn w-fit" disabled={busy || !body.trim()}>Add note</button>{status}
  </form>;
}

export function BlockToggle({ id, blocked }: { id: string; blocked: boolean }) {
  const { run, busy, status } = useAction();
  return <div><button className={`a-btn ${blocked ? "" : "a-danger"}`} disabled={busy} onClick={() => (blocked || confirm("Block this account? They will not be able to use it.")) && run(() => setCustomerStatus(id, blocked ? "active" : "blocked"))}>{blocked ? "Unblock account" : "Block account"}</button>{status}</div>;
}

export function RoleSelect({ userId, role, roles, disabled }: { userId: string; role: string; roles: [string, string][]; disabled: boolean }) {
  const { run, busy, status } = useAction();
  return <div><select className="a-input !w-40" aria-label="Role" disabled={disabled || busy} value={role} onChange={(e) => confirm("Change this person's role?") && run(() => setRole(userId, e.target.value || null))}><option value="">No staff access</option>{roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>{status}</div>;
}

export function PermissionBox({ role, permission, on, disabled }: { role: string; permission: string; on: boolean; disabled: boolean }) {
  const { run, busy, status } = useAction();
  return <span><input type="checkbox" aria-label={`${role}: ${permission}`} checked={on} disabled={disabled || busy} onChange={(e) => run(() => setRolePermission(role, permission, e.target.checked))} />{status}</span>;
}

export function StaffForm({ roles }: { roles: [string, string][] }) {
  const { run, busy, status } = useAction();
  const blank = { email: "", full_name: "", password: "", role: "" };
  const [v, setV] = useState(blank);
  return <form className="a-card grid gap-3 md:grid-cols-5 md:items-end" onSubmit={(e) => { e.preventDefault(); run(() => createStaff(v), () => setV(blank)); }}>
    {([["full_name", "Name", "text"], ["email", "Email", "email"], ["password", "Temporary password", "password"]] as const).map(([k, l, t]) => <label key={k}><span className="a-label">{l}</span><input className="a-input" type={t} required autoComplete="off" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
    <label><span className="a-label">Role</span><select className="a-input" required value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}><option value="">Choose…</option>{roles.map(([x, l]) => <option key={x} value={x}>{l}</option>)}</select></label>
    <button className="a-btn a-primary" disabled={busy}>Add staff</button><div className="md:col-span-5">{status}</div>
  </form>;
}

export function MediaUpload() {
  const { run, busy, status } = useAction();
  return <div><label className="a-btn a-primary cursor-pointer">{busy ? "Uploading…" : "Upload images"}<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" disabled={busy} onChange={(e) => {
    const files = [...(e.target.files ?? [])]; e.target.value = "";
    run(async () => { for (const file of files) { if (file.size > 5 * 1024 * 1024) return { error: `${file.name} is over 5 MB` }; const form = new FormData(); form.set("file", file); const r = await uploadImage(form); if (r.error) return r; } return { ok: true, message: "Uploaded" }; });
  }} /></label>{status}</div>;
}
export function MediaActions({ id, url }: { id: string; url: string }) {
  const { run, busy, status } = useAction();
  const [copied, setCopied] = useState(false);
  return <div className="mt-1 flex flex-wrap gap-1">
    <button className="a-btn a-icon" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt("Image address", url))}>{copied ? "Copied" : "Copy URL"}</button>
    <button className="a-btn a-icon a-danger" disabled={busy} onClick={() => confirm("Delete this image? Anywhere that uses it will show a broken image.") && run(() => deleteMedia(id))}>Delete</button>{status}
  </div>;
}
