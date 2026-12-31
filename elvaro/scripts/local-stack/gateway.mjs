// Local stand-in for Supabase's API gateway, Storage API and SMTP. NOT for production.
import http from "node:http";
import net from "node:net";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import { createHmac, randomUUID } from "node:crypto";
import path from "node:path";

const DATA = process.env.STACK_DATA || "/tmp/elvaro-stack";
const SECRET = "local-testing-secret-at-least-32-characters-long";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };

function claims(req) {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "") || req.headers.apikey || "";
  const [h, p, s] = t.split(".");
  if (!s || createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url") !== s) return null;
  return JSON.parse(Buffer.from(p, "base64url").toString());
}
function sql(c, statement, vars) {
  const set = Object.entries(vars).flatMap(([k, v]) => ["-v", `${k}=${v}`]);
  return new Promise((res, rej) => {
    const child = execFile("psql", ["-h", "127.0.0.1", "-p", "54329", "-U", "postgres", "-qtA", "-v", "ON_ERROR_STOP=1", ...set, "-d", "postgres"],
      (e, out, err) => (e ? rej(new Error(err)) : res(out.trim())));
    child.stdin.end(`begin; select set_config('request.jwt.claims', :'claims', true) \\g /dev/null\nset local role ${c.role === "service_role" ? "service_role" : c.role === "authenticated" ? "authenticated" : "anon"};\n${statement}; commit;`);
  });
}
const body = (req) => new Promise((res) => { const a = []; req.on("data", (d) => a.push(d)); req.on("end", () => res(Buffer.concat(a))); });
const send = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json", ...CORS }); res.end(JSON.stringify(obj)); };
const safe = (p) => { const f = path.normalize(path.join(DATA, "storage", p)); return f.startsWith(path.join(DATA, "storage")) ? f : null; };

async function storage(req, res, url) {
  const rest = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length));
  if (req.method === "GET" && rest.startsWith("public/")) {
    const f = safe(rest.slice(7));
    try { const data = await fs.readFile(f); res.writeHead(200, { "content-type": { ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif" }[path.extname(f)] || "image/jpeg", ...CORS }); return res.end(data); }
    catch { return send(res, 404, { message: "Not found" }); }
  }
  const c = claims(req);
  if (!c) return send(res, 401, { message: "Invalid token" });
  const [bucket, ...parts] = rest.split("/"); const name = parts.join("/");
  try {
    if (req.method === "POST") {
      let data = await body(req); let mime = req.headers["content-type"] || "";
      if (mime.startsWith("multipart/form-data")) {
        const form = await new Response(data, { headers: { "content-type": mime } }).formData();
        const file = [...form.values()].find((v) => typeof v !== "string");
        data = Buffer.from(await file.arrayBuffer()); mime = file.type;
      }
      if (data.length > 5 * 1024 * 1024) return send(res, 413, { message: "File too large" });
      if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(mime)) return send(res, 415, { message: "Unsupported type" });
      const f = safe(`${bucket}/${name}`); if (!f) return send(res, 400, { message: "Bad path" });
      await sql(c, "insert into storage.objects (bucket_id, name) values (:'bucket', :'name')", { claims: JSON.stringify(c), bucket, name });
      await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, data);
      return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() });
    }
    if (req.method === "DELETE") {
      const { prefixes = [] } = JSON.parse((await body(req)).toString() || "{}");
      for (const p of prefixes) {
        const out = await sql(c, "delete from storage.objects where bucket_id = :'bucket' and name = :'name' returning 1", { claims: JSON.stringify(c), bucket, name: p });
        if (out.includes("1")) await fs.rm(safe(`${bucket}/${p}`), { force: true });
      }
      return send(res, 200, []);
    }
    send(res, 405, { message: "Unsupported" });
  } catch (e) { send(res, 403, { message: "new row violates row-level security policy", detail: e.message }); }
}

const template = (kind) => kind === "recovery"
  ? `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset password</a>`
  : `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/account">Confirm email</a>`;

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
  if (url.pathname.startsWith("/mail-templates/")) { res.writeHead(200, { "content-type": "text/html" }); return res.end(template(url.pathname.split("/").pop())); }
  if (url.pathname.startsWith("/storage/v1/object/")) return storage(req, res, url);
  const route = url.pathname.startsWith("/rest/v1") ? [3001, "/rest/v1"] : url.pathname.startsWith("/auth/v1") ? [9999, "/auth/v1"] : null;
  if (!route) return send(res, 404, { message: "Not found" });
  const headers = { ...req.headers, host: `127.0.0.1:${route[0]}` };
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const up = http.request({ host: "127.0.0.1", port: route[0], method: req.method, path: req.url.slice(route[1].length) || "/", headers }, (r) => {
    res.writeHead(r.statusCode, { ...r.headers, ...CORS }); r.pipe(res);
  });
  up.on("error", (e) => send(res, 502, { message: e.message }));
  req.pipe(up);
}).listen(54321, "127.0.0.1");

// Minimal SMTP sink: every message is written to DATA/mail
net.createServer((s) => {
  let data = false, msg = "", buf = "";
  s.write("220 local\r\n");
  s.on("data", async (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\r\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data) {
        if (line === ".") { data = false; await fs.writeFile(path.join(DATA, "mail", `${Date.now()}-${randomUUID()}.eml`), msg); msg = ""; s.write("250 ok\r\n"); }
        else msg += line + "\n";
      } else if (/^DATA/i.test(line)) { data = true; s.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) { s.end("221 bye\r\n"); }
      else s.write("250 ok\r\n");
    }
  });
  s.on("error", () => {});
}).listen(2500, "127.0.0.1");
