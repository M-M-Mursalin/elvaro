"""End-to-end publishing test: real Next.js server + PostgREST over a throwaway database, with a stand-in login.
Needs: PostgREST on :3999 (JWT secret below), `next start` on :3200 built with URL=http://127.0.0.1:4000 and key = ANON."""
import base64, hashlib, hmac, http.server, json, re, threading, time, urllib.request as u, uuid, sys, os

SECRET = b"0123456789012345678901234567890123456789"
OWNER = "00000000-0000-0000-0000-000000000001"
e = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(claims):
    m = e(b'{"alg":"HS256","typ":"JWT"}') + "." + e(json.dumps(claims).encode())
    return m + "." + e(hmac.new(SECRET, m.encode(), hashlib.sha256).digest())
ANON = jwt({"role": "anon"})
if sys.argv[1:] == ["key"]: print(ANON); sys.exit()
TOKEN = jwt({"role": "authenticated", "sub": OWNER, "exp": int(time.time()) + 3600})
USER = {"id": OWNER, "email": "owner@test", "aud": "authenticated", "role": "authenticated"}

class Gateway(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def handle_any(self):
        if self.path.startswith("/auth/v1/user"): return self.send(200, json.dumps(USER).encode())
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        head = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "content-length", "connection", "accept-encoding", "apikey")}
        req = u.Request("http://127.0.0.1:3999" + self.path.removeprefix("/rest/v1"), data=body or None, headers=head, method=self.command)
        try:
            with u.urlopen(req) as r: self.send(r.status, r.read())
        except u.HTTPError as x: self.send(x.code, x.read())
    def send(self, code, data):
        self.send_response(code); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = do_PATCH = do_DELETE = do_HEAD = handle_any
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 4000), Gateway).serve_forever, daemon=True).start()

session = {"access_token": TOKEN, "refresh_token": "x", "expires_at": int(time.time()) + 3600, "expires_in": 3600, "token_type": "bearer", "user": USER}
COOKIE = "sb-127-auth-token=base64-" + e(json.dumps(session).encode())
APP = "http://localhost:3200"
class NoRedirect(u.HTTPRedirectHandler):
    def redirect_request(self, *a): return None
opener = u.build_opener(NoRedirect)
def http_(path, admin=False, data=None, headers={}):
    h = dict(headers, **({"cookie": COOKIE} if admin else {}))
    try:
        with opener.open(u.Request(APP + path, data=data, headers=h)) as r: return r.status, r.read().decode()
    except u.HTTPError as x: return x.code, x.read().decode()
def visible(path, admin=False):
    status, html = http_(path, admin)
    return status, re.sub(r"<script.*?</script>", "", html, flags=re.S)  # rendered markup only
def api(method, path, body=None):
    r = u.Request("http://127.0.0.1:3999/" + path, data=json.dumps(body).encode() if body else None, method=method,
        headers={"authorization": "Bearer " + TOKEN, "content-type": "application/json", "prefer": "return=representation"})
    try:
        with u.urlopen(r) as x: return json.loads(x.read() or "null")
    except u.HTTPError as x: raise AssertionError(f"{method} {path}: {x.code} {x.read().decode()}")

def submit(page, button, extra={}):
    """Posts a real server-action form from the page, the way a browser without JavaScript would."""
    status, html = http_(page, admin=True); assert status == 200, (page, status)
    for form in re.findall(r"<form.*?</form>", html, flags=re.S):
        if button in re.sub(r"<[^>]+>", "", form):
            fields = {}
            for tag in re.findall(r"<input[^>]*>", form):
                n = re.search(r'name="([^"]*)"', tag); v = re.search(r'value="([^"]*)"', tag)
                if n: fields[n[1]] = (v[1] if v else "").replace("&quot;", '"').replace("&amp;", "&")
            fields.update(extra); b = uuid.uuid4().hex
            data = "".join(f'--{b}\r\ncontent-disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in fields.items()) + f"--{b}--\r\n"
            code, _ = http_(page, True, data.encode(), {"content-type": "multipart/form-data; boundary=" + b, "origin": APP})
            assert code in (200, 303), (button, code)
            return
    raise AssertionError("no form with button " + button)
def check(ok, label):
    assert ok, "FAIL: " + label
    print("PASS", label)

check(http_("/admin/publishing")[0] == 307 and http_("/preview/en")[0] == 307, "signed-out visitors cannot open publishing or preview")
home = api("GET", "pages?slug=eq.home")[0]["id"]
section = api("POST", "page_sections", {"page_id": home, "type": "hero", "content": {"heading": "First heading"}, "i18n": {"bn": {"content": {"heading": "প্রথম শিরোনাম"}}}})[0]["id"]
check("First heading" not in visible("/en")[1], "new draft is not public")
check("First heading" in visible("/preview/en", True)[1], "preview shows the draft")
submit("/admin/publishing", "Publish", {"note": "v1"})
check("First heading" in visible("/en")[1], "publish appears immediately (cache revalidated)")
check("প্রথম শিরোনাম" in visible("/bn")[1], "Bengali content published")
api("PATCH", "page_sections?id=eq." + section, {"content": {"heading": "Second heading"}})
pub = visible("/en")[1]
check("First heading" in pub and "Second heading" not in pub, "editing published content leaves the live site unchanged")
check("Second heading" in visible("/preview/en", True)[1], "preview shows the edit")
check("You have unpublished changes" in visible("/admin/publishing", True)[1], "admin is told about unpublished changes")
submit("/admin/publishing", "Publish", {"note": "v2"})
check("Second heading" in visible("/en")[1], "update published")
submit("/admin/publishing", "Restore")
check("First heading" in visible("/en")[1], "previous version restored")
submit("/admin/publishing", "Confirm: take site offline")
check("heading" not in visible("/en")[1].lower(), "unpublishing the site hides content")
submit("/admin/publishing", "Publish", {"note": "v3"})
check("Second heading" in visible("/en")[1], "republish works")
submit(f"/admin/c/pages/{home}", "Unpublish now")
check("Second heading" not in visible("/en")[1], "unpublishing one page removes it")
for p in ["/admin", "/admin/media", "/admin/languages", "/admin/inventory", "/admin/account", "/admin/publishing", f"/admin/c/pages/{home}", "/preview/bn"] + \
         ["/admin/c/" + x for x in ["products", "categories", "option_types", "outfit_collections", "outfits", "bays", "pages", "navigation_items"]]:
    assert http_(p, True)[0] == 200, p
prod = api("POST", "products", {"name": "Smoke Tee", "slug": "smoke-tee"})[0]["id"]
check(visible(f"/admin/c/products/{prod}", True)[0] == 200, "all admin screens load with data")
