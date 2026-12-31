import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { userClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/safe-path";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const token_hash = q.get("token_hash"), type = q.get("type") as EmailOtpType | null, code = q.get("code");
  const db = await userClient();
  const { error } = token_hash && type ? await db.auth.verifyOtp({ token_hash, type }) : code ? await db.auth.exchangeCodeForSession(code) : { error: new Error("missing") };
  return NextResponse.redirect(new URL(error ? "/login?error=link" : safePath(q.get("next")), req.url));
}
