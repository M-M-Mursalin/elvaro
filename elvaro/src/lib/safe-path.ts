/** Only allow same-site relative redirects. */
export const safePath = (p: unknown, fallback = "/account") => (typeof p === "string" && /^\/(?![/\\])[^\s]*$/.test(p) ? p : fallback);
