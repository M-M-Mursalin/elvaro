// Creates (or promotes) the first owner account.
//   node --env-file=.env.local scripts/create-admin.mjs you@example.com "a-long-password" "Your Name"
import { createClient } from "@supabase/supabase-js";

const [email, password, name = "Store owner"] = process.argv.slice(2);
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (use --env-file=.env.local).");
if (!email || !password || password.length < 10) throw new Error('Usage: create-admin.mjs <email> <password of 10+ characters> ["Name"]');

const db = createClient(url, key, { auth: { persistSession: false } });
let { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
let id = data?.user?.id;
if (error) {
  const found = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!found.data) throw error;
  id = found.data.id;
  console.log("Account already exists; granting the owner role. Its password is unchanged.");
}
const r = await db.from("profiles").update({ role_id: "owner" }).eq("id", id).select("email");
if (r.error || !r.data.length) throw r.error ?? new Error("Profile not found — were the migrations applied?");
console.log(`Owner ready: ${email}. Sign in at /login, then open /admin.`);
