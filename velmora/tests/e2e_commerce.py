"""Real Supabase Auth (GoTrue) + PostgREST + Next.js over a throwaway database. Mail is CAPTURED, never delivered.
Needs: postgres superuser, /tmp/auth (GoTrue release), /tmp/postgrest, aiosmtpd, `next start` on :3200."""
import base64, email, hashlib, hmac, http.server, json, os, subprocess, sys, threading, time, urllib.request as u
from aiosmtpd.controller import Controller
SECRET = "0123456789012345678901234567890123456789"
e = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(c):
    m = e(b'{"alg":"HS256","typ":"JWT"}') + "." + e(json.dumps(c).encode()); return m + "." + e(hmac.new(SECRET.encode(), m.encode(), hashlib.sha256).digest())
ANON, SERVICE = jwt({"role": "anon"}), jwt({"role": "service_role"})
if sys.argv[1:] in (["key"], ["secret"]): print(ANON if sys.argv[1] == "key" else SERVICE); sys.exit()
MAIL, FAIL = [], [False]
FILES = {}  # stand-in for Supabase Storage (signed upload URLs); storage policies are not exercised
class Sink:
    async def handle_DATA(self, server, session, env):
        if FAIL[0]: return "554 mailbox unavailable"
        m = email.message_from_bytes(env.content)
        body = "".join(p.get_payload(decode=True).decode() for p in m.walk() if not p.is_multipart())
        MAIL.append({"to": env.rcpt_tos[0], "body": body}); return "250 OK"
Controller(Sink(), hostname="127.0.0.1", port=2525).start()
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
class Gateway(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def any(self):
        p = self.path
        if p == "/__mail": return self.send(200, json.dumps(MAIL).encode())
        if p.startswith("/__fail/"): FAIL[0] = p.endswith("on"); return self.send(200, b"{}")
        if p.startswith("/templates/"): return self.send(200, open("supabase/templates/" + os.path.basename(p), "rb").read(), "text/html")
        if p.startswith("/storage/v1/"):
            path, _, query = p.removeprefix("/storage/v1/object/").partition("?")
            data = self.rfile.read(int(self.headers.get("content-length") or 0))
            if path.startswith("upload/sign/"):
                if self.command == "POST":  # only a signed-in admin's server action may ask for a token
                    return self.send(200, json.dumps({"url": "/object/" + path + "?token=t-" + os.path.basename(path)}).encode())
                if query != "token=t-" + os.path.basename(path): return self.send(403, b'{"message":"bad token"}')
                FILES[path.split("/media/")[1]] = len(data); return self.send(200, json.dumps({"Key": path}).encode())
            if path.startswith("info/"):
                key = path.split("/media/")[1]
                return self.send(200, json.dumps({"content_type": "image/webp", "size": FILES[key]}).encode()) if key in FILES else self.send(404, b'{"message":"not found"}')
            return self.send(200, PNG, "image/png")
        auth = p.startswith("/auth/v1")
        base = "http://127.0.0.1:9999" + p.removeprefix("/auth/v1") if auth else "http://127.0.0.1:3999" + p.removeprefix("/rest/v1")
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        head = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "content-length", "connection", "accept-encoding", "apikey")}
        try:
            with u.urlopen(u.Request(base, data=body or None, headers=head, method=self.command)) as r: self.send(r.status, r.read())
        except u.HTTPError as x: self.send(x.code, x.read())
    def do_OPTIONS(self):
        self.send_response(204)
        for k, v in {"access-control-allow-origin": "*", "access-control-allow-methods": "*", "access-control-allow-headers": "*"}.items(): self.send_header(k, v)
        self.end_headers()
    def send(self, code, data, kind="application/json"):
        self.send_response(code); self.send_header("content-type", kind); self.send_header("access-control-allow-origin", "*")
        self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = do_PATCH = do_DELETE = do_PUT = do_HEAD = any
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 4000), Gateway).serve_forever, daemon=True).start()
def call(method, url, body=None, token=SERVICE):
    r = u.Request(url, data=json.dumps(body).encode() if body is not None else None, method=method,
        headers={"authorization": "Bearer " + token, "content-type": "application/json", "prefer": "return=representation"})
    try:
        with u.urlopen(r) as x: return json.loads(x.read() or "null")
    except u.HTTPError as x: raise AssertionError(f"{url}: {x.read().decode()}")
A, R = "http://127.0.0.1:9999", "http://127.0.0.1:3999/"
owner = call("POST", A + "/admin/users", {"email": "owner@velmora.test", "password": "owner-password-1", "email_confirm": True})
subprocess.run(["psql", "-h", os.environ["PGDIR"], "-p", "5800", "-U", "postgres", "-d", "postgres", "-qc",
    f"insert into public.admin_profiles(user_id,role) values ('{owner['id']}','owner')"], check=True)
tok = call("POST", A + "/token?grant_type=password", {"email": "owner@velmora.test", "password": "owner-password-1"})["access_token"]
api = lambda m, p, b=None: call(m, R + p, b, tok)
m = api("POST", "media_assets", {"kind": "image", "path": "image/00000000-0000-0000-0000-000000000000.png", "file_name": "t.png", "mime_type": "image/png", "size_bytes": 1})[0]["id"]
size = api("GET", "option_types?name=eq.Size")[0]["id"]; val = api("POST", "option_values", {"option_type_id": size, "label": "M"})[0]["id"]
prod = api("POST", "products", {"name": "Washed Tee", "slug": "tee", "i18n": {"bn": {"name": "ওয়াশড টি"}}, "front_media_id": m, "is_enabled": True})[0]["id"]
var = api("POST", "rpc/save_variant", {"p_id": None, "p_product": prod, "p_sku": "TEE-M", "p_values": [val], "p_regular": 100000, "p_sale": None, "p_active": True})
api("POST", "rpc/adjust_stock", {"p_variant": var, "p_delta": 5, "p_reason": "test"})
bay = api("GET", "bays?order=sort_order")[0]["id"]; api("POST", "placements", {"bay_id": bay, "product_id": prod})
api("PATCH", "shipping_methods?area=eq.inside_dhaka", {"is_enabled": True}); api("PATCH", "shipping_methods?area=eq.outside_dhaka", {"is_enabled": True})
api("POST", "coupons", {"code": "SAVE10", "type": "percent", "percent_bps": 1000})
api("POST", "rpc/publish_site", {"p_note": "commerce test"})
sys.exit(subprocess.call(["node", "tests/commerce.mjs"], env=dict(os.environ, TOKEN=tok, VARIANT=var)))
