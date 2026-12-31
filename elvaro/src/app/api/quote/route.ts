import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { firstError, quote } from "@/lib/server/schemas";
import { normalizeMobile } from "@/lib/bd";
import { limit } from "@/lib/server/request";

export async function POST(req: Request) {
  const body = quote.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: firstError(body.error) }, { status: 400 });
  if (!(await limit("quote", 120, 60))) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  const user = await getSession();
  const { data, error } = await serviceClient().rpc("place_order", { payload: { ...body.data, phone: normalizeMobile(body.data.phone ?? "") ?? "", user_id: user?.id ?? "" }, p_commit: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
