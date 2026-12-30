"""รวมภาพจาก loading.mjs เป็นชั้นภาพของหน้าโหลด และวาดเถาวัลย์
python3 tools/ui/loading.py <โฟลเดอร์ภาพดิบ>   ต้องมี numpy และ Pillow"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

RAW = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'assets', 'loading')
os.makedirs(OUT, exist_ok=True)
rgb = lambda n: np.asarray(Image.open(os.path.join(RAW, n + '.png')).convert('RGB')).astype(float)

def cut(n):
    """พื้นดำกับพื้นขาวต่างกันเท่าไร คือส่วนที่โปร่งเท่านั้น"""
    k, w = rgb(n + '_k'), rgb(n + '_w')
    d = w - k; a = np.clip(1 - (d / np.maximum(d.reshape(-1, 3).max(0), 1)).mean(2), 0, 1); a[a < 0.015] = 0
    c = np.where(a[..., None] > 0, k / np.maximum(a, 0.02)[..., None], 0)
    return np.dstack([np.clip(c, 0, 255), a * 255])

def fit(a, h=None, w=None):
    """ย่อโดยคูณความทึบก่อน ขอบจะได้ไม่มีเส้นดำ"""
    H, W = a.shape[:2]; k = h / H if h else w / W; size = (round(W * k), round(H * k)); p = a.copy(); p[..., :3] *= p[..., 3:] / 255
    ch = [np.asarray(Image.fromarray(p[..., i].astype(np.float32)).resize(size, Image.LANCZOS)) for i in range(4)]; o = np.dstack(ch); al = np.clip(o[..., 3:], 0, 255)
    return np.dstack([np.clip(o[..., :3] * 255 / np.maximum(al, 1), 0, 255), al])

def save(a, n, q=74):
    p = os.path.join(OUT, n + '.webp'); Image.fromarray(np.uint8(a + 0.5)).save(p, quality=q, method=6, alpha_quality=90); print(n, a.shape[1], 'x', a.shape[0], os.path.getsize(p) >> 10, 'KB')

def box(fs, m=4):
    a = np.max([f[..., 3] for f in fs], 0) > 6; y, x = np.where(a); H, W = a.shape
    return max(0, y.min() - m), min(H, y.max() + m), max(0, x.min() - m), min(W, x.max() + m)

def strip(name, n, h, k=(1, 1, 1)):
    fs = [cut(f'{name}{i}') for i in range(n)]; y0, y1, x0, x1 = box(fs)
    save(grade(np.hstack([fit(f[y0:y1, x0:x1], h) for f in fs]), k), name)

grade = lambda a, k: np.dstack([np.clip(a[..., :3] * np.array(k), 0, 255), a[..., 3:]])

# สวนไกลๆ เบลอนุ่ม พอโหลดเสร็จจะค่อยๆ ชัดเป็นฉากจริง
b = Image.open(os.path.join(RAW, 'back.png')).convert('RGB').resize((1280, 720), Image.LANCZOS).filter(ImageFilter.GaussianBlur(9))
b.save(os.path.join(OUT, 'back.webp'), quality=70, method=6); print('back', os.path.getsize(os.path.join(OUT, 'back.webp')) >> 10, 'KB')
strip('hero', 16, 300, (1.42, 1.38, 1.3)); strip('ant', 12, 130, (1.25, 1.2, 1.1)); strip('fly', 8, 130)
# เจ้าส้ม: ตัวเต็มภาพเดียว หนังตาเป็นแผ่นเล็กแปะทับ
fs = [cut(f'cat{i}') for i in range(3)]; y0, y1, x0, x1 = box(fs, 2); y1 = min(y1, y0 + 640); fs = [f[y0:y1, x0:x1] for f in fs]
save(fs[0], 'cat')
d = np.abs(fs[2][..., :3] - fs[0][..., :3]).mean(2) * (fs[0][..., 3] > 200); d[int(d.shape[0] * 0.42):] = 0; y, x = np.where(d > 26)
ey0, ey1, ex0, ex1 = [int(v) for v in (np.percentile(y, 0.5) - 8, np.percentile(y, 99.5) + 8, np.percentile(x, 0.5) - 8, np.percentile(x, 99.5) + 8)]
H, W = d.shape; print('ตา left %.3f%% top %.3f%% width %.3f%%' % (ex0 / W * 100, ey0 / H * 100, (ex1 - ex0) / W * 100), 'cat', W, H)
save(np.vstack([f[ey0:ey1, ex0:ex1] for f in fs[1:]]), 'lids')
def grass(n, w, q, blur=0, k=(1, 1, 1)):
    g = cut(n); al = g[:, :, 3]; al[:] = np.clip((al - 26) / 0.86, 0, 255) * np.clip(np.arange(g.shape[0]) / 60, 0, 1)[:, None] * np.clip(np.minimum(np.arange(g.shape[1]), np.arange(g.shape[1])[::-1]) / 130, 0, 1)[None]; y0, *_ = box([g]); g = grade(fit(g[y0:], w=w), k)
    if blur:  # เบลอโดยคูณความทึบก่อน
        p = g.copy(); p[..., :3] *= p[..., 3:] / 255; p = np.pad(p, ((blur * 3, 0), (0, 0), (0, 0)))
        q1 = np.exp(-0.5 * (np.arange(-blur * 3, blur * 3 + 1) / blur) ** 2); q1 /= q1.sum()
        for ax in (0, 1): p = np.apply_along_axis(lambda v: np.convolve(np.pad(v, blur * 3, mode='edge'), q1, 'valid'), ax, p)
        g = np.dstack([np.clip(p[..., :3] * 255 / np.maximum(p[..., 3:], 1), 0, 255), p[..., 3:]])
    a = np.uint8(g + 0.5); f = os.path.join(OUT, n + '.webp'); Image.fromarray(a).save(f, quality=q, method=6, alpha_quality=50); print(n, a.shape[1], 'x', a.shape[0], os.path.getsize(f) >> 10, 'KB')
grass('grass1', 1000, 52, 0, (1.04, 1.0, 0.86)); grass('grass0', 700, 60, 4, (0.5, 0.56, 0.4))

# เถาวัลย์: ลำต้นทรงกระบอกมีเสี้ยน บิดเล็กน้อย ด้านบนเรียบพอให้เดิน
R = np.random.default_rng(5); W, H = 2400, 120; x = np.arange(W); y = np.arange(H)[:, None]
wave = lambda ks: sum(np.sin(x / W * 2 * np.pi * k + p) * a for k, a, p in ks)
mid = 52 + wave([(3, 5, 0.4), (7, 2.2, 1.7), (13, 1, 3)]); r = 13 + wave([(9, 1.6, 1), (23, 0.9, 2)])
u = (y - mid) / r; inside = np.clip((1 - np.abs(u)) * r / 1.6, 0, 1); nz = np.sqrt(np.clip(1 - u * u, 0, 1))
lit = np.clip(0.34 + 0.75 * (-u * 0.72 + nz * 0.5), 0.12, 1.3); fib = np.sin(u * 9 + x / 46 + np.sin(x / 130) * 2) * 0.09 + (R.random((H, W)) - 0.5) * 0.05
base = np.array([112, 142, 52.0]) * 0.62 + np.array([150, 104, 58.0]) * 0.38 * (0.8 + 0.3 * np.sin(x / 210)[None, :, None])
c = base * (lit + fib)[..., None] * 1.25; c += np.clip(nz - 0.86, 0, 1)[..., None] * (u[..., None] < 0) * np.array([255, 235, 160]) * 0.5
v = np.dstack([np.clip(c, 0, 255), inside * 255]); im = Image.fromarray(np.uint8(v))
t = Image.new('RGBA', (W * 2, H * 2)); d2 = ImageDraw.Draw(t)
for cx in np.linspace(90, W - 120, 15) + R.uniform(-40, 40, 15):  # มือเกาะม้วนๆ ห้อยใต้เถา
    a = np.linspace(0, 1, 90); th = a * R.uniform(8, 12); q = R.uniform(9, 15) * (1 - a) ** 0.8; s = R.choice([-1, 1]); my = np.interp(cx, x, mid)
    px = cx + s * (a * 26 + q * np.sin(th)); py = my + 11 + a * 30 + q * (1 - np.cos(th)) * 0.6
    d2.line([(float(i) * 2, float(j) * 2) for i, j in zip(px, py)], fill=(104, 128, 44, 255), width=5, joint='curve')
save(np.asarray(Image.alpha_composite(t.resize((W, H), Image.LANCZOS), im)).astype(float), 'vine', 80)
