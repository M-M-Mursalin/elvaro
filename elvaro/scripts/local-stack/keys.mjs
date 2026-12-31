import { createHmac } from "node:crypto";
const secret = "local-testing-secret-at-least-32-characters-long";
const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function sign(role) {
  const head = b({ alg: "HS256", typ: "JWT" }) + "." + b({ role, iss: "supabase", iat: 1700000000, exp: 2100000000 });
  return head + "." + createHmac("sha256", secret).update(head).digest("base64url");
}
export const env = {
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: sign("anon"),
  SUPABASE_SERVICE_ROLE_KEY: sign("service_role"),
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
};
if (process.argv[1]?.endsWith("keys.mjs")) for (const [k, v] of Object.entries(env)) console.log(`${k}=${v}`);
