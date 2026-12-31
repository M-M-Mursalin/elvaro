import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { serviceClient } from "@/lib/supabase/server";
import { expireUnpaid } from "@/lib/server/payments";
import { STORE_TAG } from "@/lib/data";

/** Publishes scheduled content and releases stock held by abandoned online payments. */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: published, error } = await serviceClient().rpc("publish_due_content");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const expired = await expireUnpaid();
  if (published || expired) revalidateTag(STORE_TAG, { expire: 0 });
  return NextResponse.json({ published, expired });
}
