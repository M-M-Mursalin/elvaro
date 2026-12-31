import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions } from "@/lib/session";

/** Refreshes an existing session and returns the response that carries any new cookies. */
async function session(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions,
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach((c) => req.cookies.set(c.name, c.value));
        res = NextResponse.next({ request: req });
        list.forEach((c) => res.cookies.set(c.name, c.value, c.options));
      },
    },
  });
  const signedIn = req.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  const claims = signedIn ? (await db.auth.getClaims()).data?.claims : null;
  return { res, claims };
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const first = path.split("/")[1];
  if (first !== "admin" && first !== "preview") {
    if (first === "en" || first === "bn") {
      const { res } = await session(req);
      res.cookies.set("locale", first, { path: "/", maxAge: 31536000, sameSite: "lax" });
      return res;
    }
    let lang = req.cookies.get("locale")?.value;
    if (lang !== "en" && lang !== "bn") {
      const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/get_default_locale`, {
        method: "POST", headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      }).then((x) => (x.ok ? x.json() : "en")).catch(() => "en");
      lang = r === "bn" ? "bn" : "en";
    }
    return NextResponse.redirect(new URL(`/${lang}${path === "/" ? "" : path}`, req.url));
  }
  const { res, claims } = await session(req);
  if (!claims && path !== "/admin/login") return NextResponse.redirect(new URL("/admin/login", req.url));
  return res;
}
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
