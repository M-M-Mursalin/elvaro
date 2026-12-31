import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, configured } from "./lib/env";

/** Refreshes the auth session and keeps signed-out visitors out of private areas.
    Authorisation is still checked in every page/action (requireStaff) and by RLS. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  if (!configured()) return res;
  if (!req.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    return /^\/(admin|account)(\/|$)/.test(req.nextUrl.pathname) ? toLogin(req) : res;
  }
  const db = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await db.auth.getUser();
  if (!user && /^\/(admin|account)(\/|$)/.test(req.nextUrl.pathname)) return toLogin(req);
  return res;
}
function toLogin(req: NextRequest) {
  const url = req.nextUrl.clone();
  url.pathname = "/login"; url.search = `?next=${encodeURIComponent(req.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|media/|.*\\.(?:svg|png|jpg|webp|ico)$).*)"] };
