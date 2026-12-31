"""Original ELVARO stand-in artwork: soft-shaded garments and figures rendered with numpy.
Run: python3 scripts/art/render.py   (needs numpy, scipy, pillow, fonttools, brotli)"""
import os, io, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi
ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
OUT = os.path.join(ROOT, "public", "media", "seed")

def font(size):
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    global _ttf
    if "_ttf" not in globals():
        f = TTFont(os.path.join(ROOT, "node_modules/@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2"))
        f = instantiateVariableFont(f, {"wght": 800}); f.flavor = None
        b = io.BytesIO(); f.save(b); _ttf = b.getvalue()
    return ImageFont.truetype(io.BytesIO(_ttf), size)

def smooth(pts, n=14):
    """Catmull-Rom through points; a point given as (x,y,1) is a sharp corner."""
    P = [(p[0], p[1], len(p) > 2) for p in pts]; out = []; L = len(P)
    for i in range(L):
        p0, p1, p2, p3 = P[i-1], P[i], P[(i+1) % L], P[(i+2) % L]
        a = p1 if p1[2] else p0; b = p2 if p2[2] else p3
        for k in range(n):
            t = k / n
            out.append(tuple(0.5*((2*p1[j]) + (-a[j]+p2[j])*t + (2*a[j]-5*p1[j]+4*p2[j]-b[j])*t*t + (-a[j]+3*p1[j]-3*p2[j]+b[j])*t**3) for j in (0, 1)))
    return out

class Canvas:
    def __init__(s, w, h, seed=1):
        s.w, s.h = w, h
        s.rgb = np.zeros((h, w, 3), np.float32); s.a = np.zeros((h, w), np.float32)
        r = np.random.default_rng(seed)
        s.grain = ndi.gaussian_filter(r.standard_normal((h, w)).astype(np.float32), 0.8)
        s.blotch = ndi.gaussian_filter(r.standard_normal((h, w)).astype(np.float32), 14); s.blotch /= s.blotch.std() + 1e-6
        s.yy, s.xx = np.mgrid[0:h, 0:w].astype(np.float32)

    def mask(s, pts):
        m = Image.new("L", (s.w*2, s.h*2), 0)
        ImageDraw.Draw(m).polygon([(x*2, y*2) for x, y in smooth(pts)], fill=255)
        return np.asarray(m.resize((s.w, s.h), Image.LANCZOS), np.float32) / 255

    def stroke(s, pts, width, soft):
        m = Image.new("L", (s.w, s.h), 0); d = ImageDraw.Draw(m)
        P = []
        for i in range(len(pts)-1):
            p0 = pts[max(i-1, 0)]; p1 = pts[i]; p2 = pts[i+1]; p3 = pts[min(i+2, len(pts)-1)]
            for k in range(12):
                t = k/12
                P.append(tuple(0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t*t+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t**3) for j in (0, 1)))
        P.append(tuple(pts[-1][:2]))
        for i in range(len(P)-1):
            taper = np.sin(np.pi*(i+0.5)/(len(P)-1))**0.6
            d.line([P[i], P[i+1]], fill=int(255*taper), width=max(1, int(width)))
        return ndi.gaussian_filter(np.asarray(m, np.float32)/255, soft)

    def part(s, pts, color, puff=40, depth=1.0, folds=(), seams=(), rib=None, shadow=0.35, grain=1.0, gloss=0.0, shade=1.0):
        m = s.mask(pts)
        if m.max() == 0: return m
        d = ndi.distance_transform_edt(m > 0.5).astype(np.float32)
        t = np.clip(d/puff, 0, 1)
        h = np.sqrt(np.clip(1-(1-t)**2, 0, 1)) * puff * 0.62 * depth
        h = ndi.gaussian_filter(h, 2.0)
        for pts_, width, amp in folds:
            h += s.stroke(pts_, width, width*0.55) * amp
        h += s.blotch * 0.42
        if rib:
            y0, y1, period = rib
            band = ((s.yy >= y0) & (s.yy <= y1)).astype(np.float32)
            h += band * np.sin(s.xx*2*np.pi/period) * 1.3
        gy, gx = np.gradient(h)
        n = np.stack([-gx, -gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        L = np.array([-0.45, -0.55, 0.70], np.float32); L /= np.linalg.norm(L)
        lam = np.clip(n @ L, 0, 1)
        col = np.array([int(color[i:i+2], 16) for i in (1, 3, 5)], np.float32)/255
        lum = float(col @ [0.3, 0.59, 0.11])
        lit = 0.60 + 0.56*lam
        if lum < 0.25: lit = 0.52 + 0.85*lam**1.4
        ao = 0.88 + 0.12*np.clip(d/(puff*0.8), 0, 1)
        out = col*(lit*ao*shade)[..., None] + (gloss*np.clip(lam, 0, 1)**18)[..., None]
        out += (s.grain*(0.05 if lum < 0.5 else 0.035)*grain)[..., None]*(0.35+lum*0.6)
        for pts_, width, amp in seams:
            ln = s.stroke(pts_, width, 0.6)
            out *= (1 - ln*amp)[..., None]
        if rib:
            out *= (1 - band*0.05)[..., None]
        # contact shadow cast on what is already there
        if shadow:
            sh = ndi.shift(ndi.gaussian_filter(m, 9), (8, 6), order=1) * shadow * (1-m)
            s.rgb *= (1 - sh*s.a*0.9)[..., None]
        out = np.clip(out, 0, 1)
        s.rgb = out*m[..., None] + s.rgb*(1-m[..., None])
        s.a = m + s.a*(1-m)
        return m

    def text(s, txt, cx, cy, size, color, angle=0, alpha=0.93):
        f = font(size); box = f.getbbox(txt); tw, th = box[2]-box[0], box[3]-box[1]
        im = Image.new("L", (tw+40, th+40), 0); ImageDraw.Draw(im).text((20-box[0], 20-box[1]), txt, font=f, fill=255)
        im = im.rotate(angle, expand=True, resample=Image.BICUBIC)
        full = Image.new("L", (s.w, s.h), 0); full.paste(im, (int(cx-im.width/2), int(cy-im.height/2)))
        m = np.asarray(full, np.float32)/255*alpha*(s.a > 0.5)
        col = np.array([int(color[i:i+2], 16) for i in (1, 3, 5)], np.float32)/255
        lum = s.rgb @ np.array([0.3, 0.59, 0.11], np.float32)
        ref = np.median(lum[m > 0.5]) if (m > 0.5).any() else 1
        sh = np.clip(lum/(ref+1e-4), 0.7, 1.2)
        s.rgb = col*sh[..., None]*m[..., None] + s.rgb*(1-m[..., None])

    def image(s):
        a = np.dstack([s.rgb, s.a])
        return Image.fromarray((np.clip(a, 0, 1)*255).astype(np.uint8), "RGBA")

# ---------------------------------------------------------------- garments (900 x 1000)
def M(pts): return [(900-p[0], *p[1:]) for p in pts][::-1]

def hoodie(color, logo, crew=False):
    c = Canvas(900, 1000, 3)
    body = [(300,245),(380,215),(520,215),(600,245),(655,300),(645,470),(650,660),(660,800,1),(655,880,1),(450,893),(245,880,1),(240,800,1),(250,660),(255,470),(245,300)]
    c.part(body, color, 110, 0.8, folds=[([(300,420),(350,560),(330,720)],34,9),([(600,400),(560,540),(585,700)],40,-8),([(300,790),(450,760),(610,795)],30,7),([(340,330),(420,430)],24,-5),([(270,700),(380,770)],22,6)],
           seams=[([(262,808),(450,818),(640,808)],3,0.22)], rib=(818,892,11))
    if not crew:
        pocket = [(345,612,1),(555,612,1),(625,720),(618,790,1),(282,790,1),(275,720)]
        c.part(pocket, color, 34, 0.45, shadow=0.16, seams=[([(348,620),(281,722)],4,0.3),([(552,620),(619,722)],4,0.3)])
    sleeve = [(305,250),(240,285),(190,370),(150,520),(122,660),(112,760),(118,800,1),(200,820,1),(222,740),(250,620),(285,500),(330,380)]
    fo = [([(230,360),(190,470),(170,600)],30,11),([(285,400),(235,520),(215,660)],22,-9),([(140,680),(185,700),(225,690)],18,8),([(130,730),(180,748),(215,735)],14,-7),([(180,430),(260,470)],18,6)]
    c.part(sleeve, color, 58, 1.0, folds=fo, seams=[([(118,748),(214,768)],3,0.25)], rib=(752,825,9))
    c.part(M(sleeve), color, 58, 1.0, folds=[([(900-x, y) for x, y in p], w, a) for p, w, a in fo], seams=[([(786,748),(686,768)],3,0.25)], rib=(752,825,9))
    if crew:
        c.part([(362,222),(400,200),(500,200),(538,222),(505,262),(450,276),(395,262)], color, 14, 0.8, shadow=0.2)
        c.part([(388,221),(415,208),(485,208),(512,221),(487,246),(450,254),(413,246)], color, 30, -0.3, shadow=0, shade=0.55)
    else:
        hood = [(330,262),(322,170),(352,96),(415,62),(485,62),(548,96),(578,170),(570,262),(520,310),(450,352),(380,310)]
        c.part(hood, color, 62, 1.0, folds=[([(352,120),(345,200),(372,268)],20,-7),([(548,120),(555,200),(528,268)],20,-7)], shadow=0.42)
        c.part([(374,205),(392,138),(450,112),(508,138),(526,205),(500,262),(450,308),(400,262)], color, 70, -0.55, shadow=0, shade=0.62)
        for dx in (-1, 1):
            x = 450+dx*34
            c.part([(x-4,305),(x+5,305),(x+dx*10+5,430),(x+dx*10+6,462),(x+dx*10-5,462),(x+dx*10-4,430)], color, 6, 1.6, shadow=0.3, shade=1.06)
    c.text("ÉLVARO", 450, 440 if not crew else 390, 46, logo)
    return c.image()

def tee(color, logo):
    c = Canvas(900, 1000, 5)
    body = [(318,215),(380,196),(520,196),(582,215),(668,260),(650,420),(655,640),(668,842,1),(450,858),(232,842,1),(245,640),(250,420),(232,260)]
    c.part(body, color, 80, 0.7, folds=[([(300,460),(350,600),(320,780)],34,8),([(590,440),(550,600),(588,780)],36,-7),([(330,330),(430,420)],20,-4),([(330,760),(480,730),(600,770)],26,5)],
           seams=[([(240,815),(450,828),(660,815)],3,0.2)])
    sl = [(322,216),(232,258),(150,360),(112,452,1),(212,512,1),(255,430),(300,372)]
    c.part(sl, color, 44, 0.8, folds=[([(230,300),(190,390),(160,450)],20,7)], seams=[([(124,434),(224,492)],3,0.22)])
    c.part(M(sl), color, 44, 0.8, folds=[([(670,300),(710,390),(740,450)],20,7)], seams=[([(776,434),(676,492)],3,0.22)])
    c.part([(362,206),(405,188),(495,188),(538,206),(505,252),(450,266),(395,252)], color, 12, 0.8, shadow=0.2)
    c.part([(383,205),(415,196),(485,196),(517,205),(490,235),(450,244),(410,235)], color, 30, -0.3, shadow=0, shade=0.55)
    c.text("ÉLVARO", 450, 340, 48, logo)
    return c.image()

def pants(color, cargo=False):
    c = Canvas(900, 1000, 7)
    left = [(305,70,1),(455,76,1),(460,330),(432,400),(425,560),(400,740),(375,860),(370,915,1),(255,902,1),(245,860),(235,720),(250,520),(270,300)]
    right = [(445,76,1),(595,70,1),(630,300),(660,520),(678,720),(668,860),(662,902,1),(545,915,1),(538,860),(505,740),(478,560),(462,400),(440,330)]
    for pts, sx in ((left, 1), (right, -1)):
        X = lambda x: x if sx == 1 else 900-x
        c.part(pts, color, 66, 1.0, folds=[([(X(300),200),(X(380),300),(X(440),345)],22,9),([(X(280),430),(X(330),560),(X(300),690)],30,-9),([(X(260),760),(X(330),790),(X(385),760)],22,10),([(X(255),825),(X(320),850),(X(372),830)],18,-8),([(X(370),480),(X(340),640)],20,7)],
               seams=[([(X(262),862),(X(372),874)],3,0.3)], rib=(866,918,9), shadow=0.25)
    c.part([(300,62),(450,70),(600,62),(603,140),(450,148),(297,140)], color, 22, 0.9, shadow=0.3, rib=(62,150,9))
    for dx in (-1, 1):
        c.part([(450+dx*14,104),(450+dx*22,108),(450+dx*34,240),(450+dx*26,244)], color, 5, 1.6, shadow=0.3, shade=1.1)
    if cargo:
        for pts in ([(248,452,1),(355,462,1),(347,590),(244,578)], [(545,462,1),(652,452,1),(656,578),(553,590)]):
            c.part(pts, color, 20, 0.8, shadow=0.45, seams=[([(pts[0][0]+4,pts[0][1]+28),(pts[1][0]-4,pts[1][1]+28)],4,0.4)])
    return c.image()

def cap(color, logo):
    c = Canvas(900, 1000, 9)
    c.part([(214,568),(205,440),(285,338),(430,292),(585,310),(690,400),(724,520),(716,590),(560,612),(380,600)], color, 190, 1.0,
           seams=[([(470,296),(420,420),(405,598)],3,0.3),([(470,296),(590,420),(640,600)],3,0.3),([(232,520),(300,400),(470,296)],3,0.15)], shadow=0)
    c.part([(466,290),(478,276),(502,278),(510,292),(488,300)], color, 12, 1.4)
    c.part([(345,562),(470,590),(600,592),(724,566),(752,602),(690,652),(540,690),(350,700),(190,672),(128,640),(190,596)], color, 46, 0.55, shadow=0.5,
           seams=[([(160,640),(360,678),(560,660),(720,608)],3,0.22)])
    for poly in ([(442,470),(478,400),(498,400),(534,470),(510,470),(488,424),(466,470)],):
        c.part([(x,y,1) for x,y in poly], logo, 5, 1.0, shadow=0.15)
    return c.image()

def tote(color, ink):
    c = Canvas(900, 1000, 11)
    for dx, sh in ((34, 0.0), (0, 0.3)):
        c.part([(318+dx,430),(322+dx,240),(375+dx,138),(445+dx,120),(515+dx,140),(565+dx,240),(566+dx,430),(530+dx,430),(528+dx,250),(495+dx,176),(445+dx,160),(395+dx,178),(360+dx,252),(354+dx,430)], color, 15, 1.0, shadow=sh, shade=0.86 if dx else 1.0)
    c.part([(262,385,1),(645,385,1),(675,870,1),(450,884),(230,870,1)], color, 74, 0.55, folds=[([(300,420),(350,620),(300,830)],30,7),([(600,420),(565,640),(605,830)],30,-6),([(330,400),(420,520)],18,5)],
           seams=[([(266,418),(642,418)],3,0.22)])
    c.text("ÉLVARO", 455, 640, 64, ink)
    return c.image()

# ---------------------------------------------------------------- figures (760 x 1800)
def figure(top, topc, bottomc, logo, shoes="#e9e6e0", hat=None, cargo=False, skin="#b98268", hair="#2a1d17", seed=21, female=False):
    c = Canvas(760, 1800, seed)
    nar = 0.9 if female else 1.0
    X = lambda x: 380+(x-380)*nar
    P = lambda pts: [(X(p[0]), *p[1:]) for p in pts]
    # shoes
    for pts in ([(262,1660),(330,1652),(345,1718),(318,1745),(232,1752),(205,1736),(222,1706)], [(430,1652),(498,1660),(538,1706),(555,1736),(528,1752),(442,1745),(415,1718)]):
        c.part(P(pts), shoes, 30, 1.0, seams=[([(X(pts[-2][0]+14),1732),(X(pts[2][0]),1724)],3,0.25)])
    # trousers
    l = [(262,890,1),(392,896,1),(392,1030),(368,1200),(355,1420),(352,1600),(358,1682,1),(238,1690,1),(232,1600),(228,1400),(240,1150)]
    r = [(372,896,1),(498,890,1),(520,1150),(536,1400),(530,1600),(522,1690,1),(402,1682,1),(408,1600),(404,1420),(392,1200),(368,1030)]
    for pts, fx in ((l, lambda x: x), (r, lambda x: 760-x)):
        c.part(P(pts), bottomc, 62, 1.0, folds=[([(X(fx(280)),940),(X(fx(350)),1040),(X(fx(372)),1080)],18,8),([(X(fx(262)),1100),(X(fx(300)),1300),(X(fx(270)),1500)],28,-9),([(X(fx(245)),1590),(X(fx(300)),1620),(X(fx(355)),1596)],22,10),([(X(fx(240)),1640),(X(fx(295)),1662),(X(fx(350)),1646)],16,-8)])
    if cargo:
        for pts in ([(230,1180,1),(306,1190,1),(302,1330),(228,1320)], [(454,1190,1),(530,1180,1),(532,1320),(458,1330)]):
            c.part(P(pts), bottomc, 16, 0.8, shadow=0.45)
    # neck
    c.part(P([(346,250),(414,250),(420,350),(380,372),(340,350)]), skin, 34, 1.0, shade=0.88)
    short = top == "tee"
    # arms (skin below tee sleeves)
    for side in (1, -1):
        A = lambda pts: P([(380+side*(x-380), y) for x, y in pts])
        if short:
            c.part(A([(208,500),(262,520),(240,680),(232,800),(218,890),(186,886),(188,790),(196,650)]), skin, 26, 1.0)
        c.part(A([(188,868),(226,872),(234,930),(222,972),(196,978),(182,940)]), skin, 18, 1.0)
    body = [(300,350,1),(350,332),(410,332),(460,350,1),(536,388),(520,540),(512,700),(522,920,1),(380,934),(238,920,1),(248,700),(240,540),(224,388)]
    c.part(P(body), topc, 72, 0.8, folds=[([(X(270),620),(X(320),720),(X(300),840)],26,8),([(X(490),600),(X(450),720),(X(485),840)],28,-8),([(X(280),860),(X(380),835),(X(480),868)],22,7)],
           rib=None if short else (888,935,9))
    for side in (1, -1):
        A = lambda pts: P([(380+side*(x-380), *r) for x, *r in pts])
        if short:
            c.part(A([(296,354),(232,384),(196,480),(184,572,1),(262,590,1),(272,480),(300,420)]), topc, 30, 0.9, folds=[([(X(380+side*(-150)),450),(X(380+side*(-185)),560)],16,6)])
        else:
            c.part(A([(296,354),(228,386),(198,470),(180,620),(174,780),(176,870,1),(238,882,1),(250,780),(262,640),(272,500),(304,420)]), topc, 34, 1.0,
                   folds=[([(X(380-side*170),460),(X(380-side*190),600),(X(380-side*180),720)],20,9),([(X(380-side*200),780),(X(380-side*150),806)],14,8),([(X(380-side*200),828),(X(380-side*150),845)],12,-6)], rib=(842,886,8))
    if top == "hoodie":
        c.part(P([(322,372),(300,318),(338,294),(380,344),(422,294),(460,318),(438,372),(380,418)]), topc, 26, 1.0, shadow=0.4)
        c.part(P([(262,740,1),(498,740,1),(516,860,1),(244,860,1)]), topc, 24, 0.5, shadow=0.18)
        for dx in (-22, 22):
            c.part([(380+dx-3,404),(380+dx+4,404),(380+dx*1.3+4,540),(380+dx*1.3-3,540)], topc, 4, 1.6, shade=1.1)
    else:
        c.part(P([(330,338),(380,330),(430,338),(410,372),(380,380),(350,372)]), topc, 9, 0.9, shadow=0.25)
        c.part(P([(344,336),(380,331),(416,336),(400,358),(380,363),(360,358)]), skin, 16, 0.5, shadow=0, shade=0.82)
    c.text("ÉLVARO", 380, 500, 38 if not female else 34, logo)
    # head
    _p = c.part
    c.part = lambda pts, *a, **k: _p([(q[0], q[1]+18, *q[2:]) for q in pts], *a, **k)
    if female:
        c.part([(304,190),(320,96),(380,66),(440,96),(456,190),(470,330),(440,420),(420,300),(340,300),(320,420),(290,330)], hair, 40, 1.0, folds=[([(316,150),(308,280),(320,390)],10,6),([(444,150),(452,280),(440,390)],10,6)])
    for ex in (-1, 1):
        c.part([(380+ex*56,172),(380+ex*68,180),(380+ex*64,212),(380+ex*52,208)], skin, 8, 1.0)
    c.part([(322,160),(340,108),(380,94),(420,108),(438,160),(432,222),(410,262),(380,280),(350,262),(328,222)], skin, 58, 1.0,
           folds=[([(380,170),(380,222)],9,5),([(346,174),(364,172)],6,-5),([(396,172),(414,174)],6,-5),([(362,240),(398,240)],5,-3)],
           seams=[([(348,176),(362,175)],4,0.55),([(398,175),(412,176)],4,0.55),([(364,241),(396,241)],3,0.25),([(342,161),(367,158)],4,0.3),([(393,158),(418,161)],4,0.3)])
    if hat:
        c.part([(314,156),(318,100),(350,68),(380,62),(412,68),(444,100),(448,156),(380,144)], hat, 50, 1.0, shadow=0.45, seams=[([(380,66),(380,140)],2,0.3)])
        c.part([(312,148),(380,136),(450,148),(446,170),(380,158),(316,170)], hat, 10, 0.9, shadow=0.45)
        c.part([(372,108,1),(380,90,1),(388,108,1),(383,108,1),(380,100,1),(377,108,1)], "#e9e6e0", 3, 1.0, shadow=0)
    else:
        c.part([(318,190),(314,120),(346,82),(390,74),(432,92),(446,140),(440,192),(428,132),(380,118),(336,134)], hair, 26, 1.0, grain=4)
    return c.image()

BONE, MARROW, WASHED, SAND, NIGHT, WHITE = "#dcd8d1", "#621019", "#343130", "#bfae95", "#242121", "#e8e5df"
def save(im, name, trim=False):
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=90, method=5); print(name)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    save(hoodie(BONE, MARROW), "bone-hoodie"); save(hoodie(MARROW, "#e9e2da"), "marrow-hoodie")
    save(tee(WASHED, "#d9d3ca"), "washed-tee"); save(tee(BONE, MARROW), "bone-tee")
    save(hoodie(MARROW, "#e9e2da", crew=True), "marrow-crew"); save(hoodie(SAND, MARROW, crew=True), "curb-crew")
    save(pants(NIGHT, cargo=True), "night-cargo"); save(pants(MARROW), "marrow-sweatpant"); save(pants(BONE), "bone-sweatpant")
    save(cap(NIGHT, "#e9e6e0"), "garage-cap"); save(cap("#7d1f28", "#eee7df"), "marrow-cap"); save(tote("#dcd6ca", MARROW), "canvas-tote")
    save(figure("tee", WASHED, "#c9bba3", "#d9d3ca", hat="#232020", skin="#8d5a45"), "look-curb")
    save(figure("hoodie", MARROW, NIGHT, "#e9e2da", shoes="#1d1b1b", hat="#232020", cargo=True, skin="#c8957a", seed=23), "look-marrow")
    save(figure("hoodie", BONE, BONE, MARROW, female=True, skin="#d2a288", hair="#6b3f27", seed=25), "look-bone")
    save(figure("crew", SAND, NIGHT, MARROW, skin="#a86f54", seed=27), "look-sand")
    save(figure("tee", WHITE, MARROW, MARROW, skin="#c8957a", hair="#1c1512", female=True, seed=29), "look-white")
