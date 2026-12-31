import "server-only";
import { userClient } from "../supabase/server";
import type { Session } from "../auth";

export async function log(s: Session, action: string, entity: string, entityId?: string, details?: unknown) {
  await (await userClient()).from("admin_activity_logs").insert({ actor_id: s.id, actor_email: s.email, action, entity, entity_id: entityId ?? null, details: details ?? null });
}
