import { requireAdmin } from "@/lib/auth";
import { Notice } from "../c/parts";
import { publish, restore, unpublishSite } from "./actions";

const when = (d: string) => new Date(d).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" });

export default async function Publishing({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { db } = await requireAdmin();
  const [{ data: state }, { data: releases }, { data: dirty }] = await Promise.all([
    db.from("publish_state").select("current_release_id,published_at").single(),
    db.from("releases").select("id,note,created_at").order("id", { ascending: false }).limit(30),
    db.rpc("has_unpublished_changes"),
  ]);
  const current = state?.current_release_id;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Publishing</h1>
      <Notice {...await searchParams} />
      <p><strong>{current ? `Version ${current} is live` : "The site is unpublished"}</strong>
        {dirty ? " · You have unpublished changes." : current ? " · Everything is published." : ""}</p>
      <p className="flex gap-4">
        <a href="/preview/en" target="_blank" className="underline">Preview English</a>
        <a href="/preview/bn" target="_blank" className="underline">Preview বাংলা</a>
      </p>
      <form action={publish} className="flex max-w-xl gap-2"><input name="note" placeholder="What changed? (optional)" /><button>Publish</button></form>
      {current && (
        <details><summary>Unpublish the whole site</summary>
          <form action={unpublishSite}><button className="bg-red-700">Confirm: take site offline</button></form>
        </details>
      )}
      <h2 className="font-semibold">Version history</h2>
      <p className="text-sm">Restoring changes what visitors see. Your drafts, prices and stock stay as they are.</p>
      <ul className="divide-y rounded-lg bg-white">
        {releases?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <span>#{r.id} · {when(r.created_at)} · {r.note ?? "—"}</span>
            {r.id === current ? <strong>Live</strong> : (
              <form action={restore}><input type="hidden" name="release" value={r.id} /><button>Restore</button></form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
