import "server-only";
import * as D from "../defaults.mjs";
import { userClient } from "../supabase/server";
import type { ContentState } from "@/components/admin/Publish";

// JSONB does not keep key order, so compare with sorted keys.
const stable = (v: unknown): string => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));

export async function loadContent(key: string): Promise<{ data: Record<string, unknown> | null; state: ContentState }> {
  const db = await userClient();
  const [{ data: draft }, { data: live }] = await Promise.all([
    db.from("content_drafts").select("data, publish_at").eq("key", key).maybeSingle(),
    db.from("content_published").select("data").eq("key", key).maybeSingle(),
  ]);
  return {
    data: (draft?.data ?? live?.data ?? null) as Record<string, unknown> | null,
    state: { publishAt: draft?.publish_at ?? null, live: !!live, changed: !!draft && !!live && stable(draft.data) !== stable(live.data) },
  };
}
export async function loadSetting(name: string) {
  const c = await loadContent(`setting:${name}`);
  return { ...c, data: { ...(D as unknown as Record<string, object>)[name], ...c.data } as Record<string, unknown> };
}
