"""วาดวัสดุของกล่องข้อความ: กระดาษสาฝังใยและกลีบดอก ป้ายไม้ และใบไม้แทนเทป
python3 tools/ui/paper.py [โฟลเดอร์รูปถ่ายสัตว์]   ต้องมี numpy และ Pillow
ไม่ใส่โฟลเดอร์ = วาดกระดาษ ป้าย และใบไม้   ใส่โฟลเดอร์ = ต่อแผ่นรูปถ่ายอย่างเดียว"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'assets', 'ui')
R = np.random.default_rng(7)
hexc = lambda h: np.array([int(h[i : i + 2], 16) for i in (1, 3, 5)], float)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def cloud(w, h, cells, wrap=True):
    """ลายเมฆต่อขอบได้"""
    out = np.zeros((h, w)); amp = 1
    for c in cells:
        ny, nx = c if isinstance(c, tuple) else (c, c)
        g = R.random((ny, nx)); y = np.arange(h) / h * ny; x = np.arange(w) / w * nx
        yi, xi = y.astype(int), x.astype(int); fy, fx = ss(y - yi, 0, 1)[:, None], ss(x - xi, 0, 1)[None]
        a = lambda i, j: g[(yi + i) % ny][:, (xi + j) % nx]
        out += amp * ((a(0, 0) * (1 - fx) + a(0, 1) * fx) * (1 - fy) + (a(1, 0) * (1 - fx) + a(1, 1) * fx) * fy - 0.5); amp *= 0.6
    return out

def tile_draw(size, fn, scale=2):
    """วาดบนแผ่น 3x3 แล้วซ้อนกลับ ลายจึงต่อขอบได้"""
    im = Image.new('RGBA', (size * scale * 2, size * scale * 2)); d = ImageDraw.Draw(im); fn(d, size * scale)
    im = im.resize((size * 2, size * 2), Image.LANCZOS); out = Image.new('RGBA', (size, size))
    for y in (0, 1):
        for x in (0, 1): out = Image.alpha_composite(out, im.crop((x * size, y * size, (x + 1) * size, (y + 1) * size)))
    return out

def paper(N=512):
    base = hexc('#f4ead0') + cloud(N, N, [5, 11, 23, 47])[..., None] * np.array([13, 15, 20])
    base += (R.random((N, N)) - 0.5)[..., None] * 5
    im = Image.fromarray(np.uint8(np.clip(base, 0, 255))).convert('RGBA')
    def fibre(n, col, a, w, ln):
        def f(d, S):
            for _ in range(n):
                x, y = R.random(2) * S; t = R.random() * 6.28; c = (R.random() - 0.5) * 0.09; p = []
                for _ in range(int(ln * (0.5 + R.random()))): p.append((x, y)); x += np.cos(t) * 9; y += np.sin(t) * 9; t += c + (R.random() - 0.5) * 0.12; x = max(0, x); y = max(0, y)
                d.line(p, fill=(*map(int, hexc(col)), int(a * (0.5 + R.random() * 0.5))), width=w, joint='curve')
        return f
    for n, col, a, w, ln in ((130, '#fffdf2', 150, 2, 34), (70, '#fffef6', 170, 3, 26), (60, '#b99a63', 74, 2, 20), (16, '#8a6a3a', 90, 2, 10)):
        im = Image.alpha_composite(im, tile_draw(N, fibre(n, col, a, w, ln)))
    def bits(d, S):  # เศษกลีบดอกและใบไม้แห้ง สีจางให้อ่านตัวหนังสือทับได้
        for i in range(15):
            x, y = R.random(2) * S; t = R.random() * 6.28; L = 9 + R.random() * 15; W = L * (0.3 + 0.2 * R.random())
            u = np.linspace(0, np.pi, 16); px = np.concatenate([-np.cos(u), np.cos(u)]) * L; py = np.concatenate([np.sin(u) ** 1.3, -np.sin(u) ** 1.3]) * W
            col = [('#e59a86', 74), ('#d9a53e', 80), ('#8fa04c', 84), ('#c57f97', 62)][i % 4]
            d.polygon([(x + a * np.cos(t) - b * np.sin(t) + 30, y + a * np.sin(t) + b * np.cos(t) + 30) for a, b in zip(px, py)], fill=(*map(int, hexc(col[0])), col[1]))
    im = Image.alpha_composite(im, tile_draw(N, bits).filter(ImageFilter.GaussianBlur(0.6)))
    im.convert('RGB').save(os.path.join(OUT, 'paper.webp'), quality=80)

def shade(h, k=1.0):
    gy, gx = np.gradient(h); return np.clip(1 - (gx * 0.5 + gy) * k, 0.55, 1.4)

def tag(W=420, H=84):
    """ป้ายไม้ปักกระถาง ปลายขวาแหลม"""
    y, x = np.mgrid[0:H, 0:W].astype(float); m = 6; cy = H / 2; hh = H / 2 - m
    wob = cloud(W, H, [(1, 9), (2, 21)]) * 1.6
    d = np.maximum(np.abs(y - cy + wob) - hh, np.maximum(m + 1 - x + 5 * ss(np.abs(y - cy), hh - 12, hh), x - (W - m) + np.abs(y - cy) * 0.95))
    a = ss(-d, -0.7, 0.7)
    warp = cloud(W, H, [(3, 4), (5, 9)]) * 9
    ring = np.sin((y + warp) * 0.62) * 0.5 + np.sin((y + warp * 1.6) * 1.7 + 2) * 0.28 + cloud(W, H, [(42, 6), (80, 14)]) * 1.0
    c = hexc('#d7a866') + ring[..., None] * np.array([17, 19, 17]); bev = np.minimum(-d, 6)
    c = c * shade(bev, 0.22)[..., None]
    c = c * (1 - 0.35 * (1 - ss(-d, 0, 3)))[..., None]
    Image.fromarray(np.uint8(np.clip(np.dstack([c, a * 255]), 0, 255))).save(os.path.join(OUT, 'tag.webp'), quality=88)

def leaf(W=300, H=130):
    """ใบไม้แปะแทนเทป แสงมาจากซ้ายบน"""
    S = 2; w, h = W * S, H * S; y, x = np.mgrid[0:h, 0:w].astype(float); y /= S; x /= S
    u = (x - 34) / (W - 44); mid = H / 2 + 9 * np.sin(u * 2.6 + 0.3) - 3; v = y - mid
    half = 47 * np.clip(np.sin(np.pi * np.clip(u, 0, 1) ** 0.82), 0, 1) ** 0.8; q = np.clip(v / np.maximum(half, 1e-3), -1.5, 1.5)
    tooth = 1.5 * np.abs(np.sin(u * 34)) * (half > 3); a = ss(half - tooth - np.abs(v), -0.6, 0.6) * (u > 0) * (u < 1)
    k = np.abs(q); ph = u * 9.5 - k * 1.25; vein = np.abs(((ph % 1) + 1) % 1 - 0.5) * 2; vl = ss(vein, 0.88, 0.985) * (1 - ss(k, 0.75, 1.0))
    sub = cloud(w, h, [(26, 60), (50, 120)]); rib = 1 - ss(np.abs(v), 0.7, 2.0)
    hgt = (1 - vein) * 2.6 * (1 - k) + 7 * (1 - k * k) + sub * 0.7 - rib * 2.2
    c = hexc('#6f9433') * (1 - ss(k, 0.1, 1) * 0.22)[..., None] + hexc('#a9bf4e') * (ss(u, 0.5, 1) * 0.16 + sub * 0.12)[..., None]
    c = c * shade(hgt, 0.55)[..., None]; c = c * (1 - vl * 0.35)[..., None] + hexc('#c9d88a') * (vl * 0.35)[..., None]; c = c * (1 - rib * 0.75)[..., None] + hexc('#dbe5a4') * (rib * 0.75)[..., None]
    spots = ss(cloud(w, h, [(7, 15), (13, 31)]), 0.44, 0.52); c = c * (1 - spots * 0.5)[..., None] + hexc('#a8793a') * (spots * 0.5)[..., None]
    st = ss(2.6 - np.abs(y - (H / 2 + 0.5 + (34 - x) * 0.12)), -0.5, 0.8) * (x > 5) * (x < 40); c = np.where((st > a)[..., None], hexc('#8c8a3c') * (1.15 - 0.12 * (y - H / 2 + 2.6))[..., None], c); a = np.maximum(a, st)
    Image.fromarray(np.uint8(np.clip(np.dstack([c, a * 255]), 0, 255))).resize((W, H), Image.LANCZOS).save(os.path.join(OUT, 'leaf.webp'), quality=88)

ORDER = 'lady ant rhino jewel snail butterfly bee dragonfly firefly spider roller cat mouse honeypot queen antlion bird pede mantis cicada'.split()
def shot(p, c):
    im = Image.open(p).convert('RGB'); return im.crop([int(v * im.width) for v in c])
CROP = {'firefly': (0, 0.42, 0.56, 0.98), 'antlion': (0.2, 0.2, 0.82, 0.82), 'ant': (0.02, 0.56, 0.46, 1), 'snail': (0.26, 0.14, 0.82, 0.7), 'queen': (0.2, 0.3, 0.85, 0.95), 'honeypot': (0, 0, 1, 1)}  # ครอปให้ตัวเอกเด่น
def photos(src, S=176):
    # ชนิดที่ไม่มีไฟล์ใหม่ใช้รูปเดิมในแผ่น
    o = Image.new('RGB', (S * 6, S * 4), '#cbb98e'); old = os.path.join(OUT, 'photos.webp'); has = lambda n: os.path.exists(os.path.join(src, n + '.png'))
    if os.path.exists(old): o.paste(Image.open(old).convert('RGB'), (0, 0))
    for i, n in enumerate(ORDER):
        if has(n): o.paste(shot(os.path.join(src, n + '.png'), CROP.get(n, (0, 0, 1, 1))).resize((S, S), Image.LANCZOS), (i % 6 * S, i // 6 * S))
    if has('firefly'): glow(o, S)
    o.save(os.path.join(OUT, 'photos.webp'), quality=80)
def glow(o, S):
    # หิ่งห้อยในเกมเป็นดวงไฟ เติมแสงให้รูปอ่านออก
    x0, y0 = ORDER.index('firefly') % 6 * S, ORDER.index('firefly') // 6 * S; t = np.asarray(o.crop((x0, y0, x0 + S, y0 + S)), float); y, x = np.mgrid[0:S, 0:S]
    for cx, cy, r in ((0.3, 0.32, 1.0), (0.66, 0.2, 0.6), (0.78, 0.62, 0.8), (0.47, 0.7, 0.5), (0.14, 0.74, 0.45)):
        d = np.hypot(x - cx * S, y - cy * S) / r; g = np.exp(-(d / 20) ** 2) * 0.45 + np.exp(-(d / 6) ** 2); t = t + g[..., None] * np.array([255, 226, 110]) * 0.95
    o.paste(Image.fromarray(np.uint8(np.clip(t, 0, 255))), (x0, y0))

if len(sys.argv) > 1: photos(sys.argv[1])
else: paper(); tag(); leaf()
