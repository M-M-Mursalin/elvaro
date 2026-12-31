"""Seeds a throwaway database with test products, serves auth/API/storage stand-ins, then runs tests/showroom.mjs
in a real headless browser. Same prerequisites as e2e_publishing.py; `key` and `secret` print the keys to build with."""
import base64, hashlib, hmac, http.server, io, json, os, subprocess, sys, threading, time, urllib.request as u, uuid
SECRET = b"0123456789012345678901234567890123456789"; OWNER = "00000000-0000-0000-0000-000000000001"
e = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(c):
    m = e(b'{"alg":"HS256","typ":"JWT"}') + "." + e(json.dumps(c).encode()); return m + "." + e(hmac.new(SECRET, m.encode(), hashlib.sha256).digest())
if sys.argv[1:] in (["key"], ["secret"]): print(jwt({"role": "anon" if sys.argv[1] == "key" else "service_role"})); sys.exit()
from PIL import Image, ImageDraw
TOKEN = jwt({"role": "authenticated", "sub": OWNER, "exp": int(time.time()) + 3600}); USER = {"id": OWNER, "email": "owner@test", "aud": "authenticated", "role": "authenticated"}
FILES = {}
class Gateway(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def any(self):
        if self.path.startswith("/storage/v1/object/public/media/"):
            d = FILES.get(self.path.split("/media/")[1]); return self.send(200 if d else 404, d or b"", "image/png")
        if self.path.startswith("/auth/v1/user"): return self.send(200, json.dumps(USER).encode())
        body = self.rfile.read(int(self.headers.get("content-length") or 0))
        head = {k: v for k, v in self.headers.items() if k.lower() not in ("host", "content-length", "connection", "accept-encoding", "apikey")}
        try:
            with u.urlopen(u.Request("http://127.0.0.1:3999" + self.path.removeprefix("/rest/v1"), data=body or None, headers=head, method=self.command)) as r: self.send(r.status, r.read())
        except u.HTTPError as x: self.send(x.code, x.read())
    def send(self, code, data, kind="application/json"):
        self.send_response(code); self.send_header("content-type", kind); self.send_header("access-control-allow-origin", "*")
        self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
    do_GET = do_POST = do_PATCH = do_DELETE = do_HEAD = any
threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 4000), Gateway).serve_forever, daemon=True).start()
def api(method, path, body=None):
    r = u.Request("http://127.0.0.1:3999/" + path, data=json.dumps(body).encode() if body is not None else None, method=method,
        headers={"authorization": "Bearer " + TOKEN, "content-type": "application/json", "prefer": "return=representation"})
    try:
        with u.urlopen(r) as x: return json.loads(x.read() or "null")
    except u.HTTPError as x: raise AssertionError(f"{path}: {x.read().decode()}")
def media(img):
    b = io.BytesIO(); img.save(b, "PNG"); path = f"image/{uuid.uuid4()}.png"; FILES[path] = b.getvalue()
    return api("POST", "media_assets", {"kind": "image", "path": path, "file_name": "t.png", "mime_type": "image/png", "size_bytes": len(FILES[path]), "width": img.width, "height": img.height})[0]["id"]
def tee(color, mark):
    i = Image.new("RGBA", (400, 500)); d = ImageDraw.Draw(i)
    d.polygon([(130,40),(270,40),(385,120),(340,200),(300,175),(300,470),(100,470),(100,175),(60,200),(15,120)], fill=color)
    d.text((180, 190), mark, fill="white", font_size=64); return media(i)
def model(shirt, legs):
    i = Image.new("RGBA", (400, 900)); d = ImageDraw.Draw(i)
    d.ellipse((160,30,240,130), fill="#c99272"); d.rectangle((120,140,280,450), fill=shirt); d.rectangle((140,450,195,850), fill=legs); d.rectangle((205,450,260,850), fill=legs); return media(i)

bays = api("GET", "bays?order=sort_order"); size = api("GET", "option_types?name=eq.Size")[0]["id"]
sizes = [api("POST", "option_values", {"option_type_id": size, "label": l, "sort_order": n})[0]["id"] for n, l in enumerate(["M", "L"])]
products = []
for n, (name, bn, color) in enumerate([("Zip Jacket","জিপ জ্যাকেট","#171717"),("Washed Tee","ওয়াশড টি","#e9e4dc"),("Suede Jacket","সোয়েড জ্যাকেট","#8a4326"),("Forest Tee","ফরেস্ট টি","#14452f")]):
    p = api("POST", "products", {"name": name, "slug": f"p{n}", "front_media_id": tee(color, "V"), "back_media_id": tee(color, "BACK"), "is_enabled": True, "i18n": {"bn": {"name": bn}}})[0]["id"]; products.append(p)
    for i, s in enumerate(sizes):
        v = api("POST", "rpc/save_variant", {"p_id": None, "p_product": p, "p_sku": f"S{n}-{i}", "p_values": [s], "p_regular": 250000, "p_sale": 199000 if i else None, "p_active": True})
        api("POST", "rpc/adjust_stock", {"p_variant": v, "p_delta": 3, "p_reason": "test"})
    api("POST", "placements", {"bay_id": bays[n // 2]["id"], "product_id": p, "sort_order": n})
env = api("GET", "environments?slug=eq.main")[0]["id"]
col = api("POST", "outfit_collections", {"environment_id": env, "name": "Looks"})[0]["id"]
for n, (name, a, b) in enumerate([("Look One", "#171717", "#b59b77"), ("Look Two", "#e9e4dc", "#d8cfc2")]):
    o = api("POST", "outfits", {"collection_id": col, "name": name, "model_media_id": model(a, b), "is_enabled": True, "sort_order": n})[0]["id"]
    api("POST", "outfit_products", {"outfit_id": o, "product_id": products[n]})
api("POST", "rpc/publish_site", {"p_note": "showroom test"})
session = {"access_token": TOKEN, "refresh_token": "x", "expires_at": int(time.time()) + 3600, "expires_in": 3600, "token_type": "bearer", "user": USER}
env_ = dict(os.environ, COOKIE="base64-" + e(json.dumps(session).encode()), TOKEN=TOKEN, ENV_ID=env, BAY=bays[2]["id"], PRODUCT=products[0])
sys.exit(subprocess.call(["node", os.environ.get("MJS", "tests/showroom.mjs")], env=env_))
