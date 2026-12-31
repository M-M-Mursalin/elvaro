"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createPage, deletePage } from "@/app/admin/actions";

export function NewPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form className="a-card flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await createPage(title, slug); if (r.error) setError(r.error); else router.push(`/admin/pages/${r.id}`); }); }}>
      <label><span className="a-label">New page title</span><input className="a-input !w-64" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label><span className="a-label">Address (optional)</span><input className="a-input !w-48" placeholder="eid-campaign" value={slug} onChange={(e) => setSlug(e.target.value)} /></label>
      <button className="a-btn a-primary" disabled={busy}>Create page</button>
      {error && <p role="alert" className="a-danger w-full text-xs">{error}</p>}
    </form>
  );
}
export function DeletePage({ slug }: { slug: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return <button className="a-btn a-icon a-danger" disabled={busy} onClick={() => confirm(`Delete /${slug}? It is removed from the live site.`) && start(async () => { const r = await deletePage(slug); if (r.error) alert(r.error); router.refresh(); })}>Delete</button>;
}
