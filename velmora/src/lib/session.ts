export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https") };
