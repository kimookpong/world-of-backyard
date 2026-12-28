"""ชุดเพิ่มเติม: ปั้นบนโครงเดียวกับตัวหลัก ส่งออกเป็นไฟล์แยกที่เกมโหลดทีหลัง"""
import numpy as np
from sdf import *
from parts import *
from parts import smooth, torso, sleeve

CH = W1('chest')
curve = lambda *kv: tuple(np.array(v, np.float32) for v in zip(*[(p[0], p[1]) for p in smooth([A(k, v, 0) for k, v in kv], 8)]))
at = lambda c, x: np.interp(x, *c)
wrap = lambda a: (a + np.pi) % (2 * np.pi) - np.pi

# ---------------------------------------------------------------- หมวกลีลาวดี
FPROF = curve((0, 0.3), (0.1, 0.287), (0.2, 0.24), (0.275, 0.165), (0.34, 0.07), (0.43, 0.0), (0.53, -0.035), (0.64, -0.02), (0.72, 0.03))
def petal(q, r, a, i):
    da = wrap(a - i * 2 * np.pi / 5 - 0.35)
    tip = 0.655 - 0.17 * np.clip(np.abs(da - 0.1) / 0.8, 0, 1.6) ** 2.4
    y = at(FPROF, r) + (0.045 * da - 0.016 * np.cos(da * 3)) * ss(r, 0.08, 0.36) + 0.03 * ss(da, 0.45, 0.85) * ss(r, 0.3, 0.5)
    d = (np.abs(q[:, 1] - y) - 0.012) * 0.6
    d = smax(d, (r - tip) * 0.8, 0.02)
    return smax(d, (np.abs(da) - 0.9) * np.maximum(r, 0.05), 0.02), da
def f_flower(P):
    q, r, a = hatq(P)
    return np.minimum.reduce([petal(q, r, a, i)[0] for i in range(5)])
def c_flower(P):
    q, r, a = hatq(P)
    D, W = zip(*(petal(q, r, a, i) for i in range(5)))
    da = np.stack(W)[np.argmin(np.stack(D), 0), np.arange(len(P))]
    c = mixc(flat(P, '#f5a623'), rgb('#fbd25c'), ss(r, 0.05, 0.22))
    c = mixc(c, rgb('#fff6e4'), ss(r + 0.03 * np.cos(da * 4), 0.21, 0.4))
    c = mixc(c, rgb('#f7a3a0'), 0.5 * ss(r, 0.5, 0.66) * (0.6 + 0.4 * np.sin(da * 3)))
    v = 0.5 + 0.5 * np.cos(da * 34 / (0.6 + r))
    c = mixc(c, rgb('#e9b98c'), 0.16 * ss(v, 0.75, 1) * ss(r, 0.2, 0.34))
    c = mixc(c, rgb('#e39a4e'), 0.55 * ss(np.abs(da), 0.74, 0.9) * ss(r, 0.05, 0.2))
    return c, 0.0016 * ss(v, 0.4, 1), np.full(len(P), 0.42)
def f_calyx(P):
    q, r, a = hatq(P)
    d = ell(q, (0, 0.3, 0), (0.075, 0.03, 0.075))
    d = smin(d, cap(q, (0, 0.3, 0), (0.035, 0.44, -0.03), 0.026, 0.034), 0.03)
    for i in range(5):
        t = i * 2 * np.pi / 5
        d = smin(d, cap(q, (0, 0.305, 0), (np.sin(t) * 0.11, 0.285, np.cos(t) * 0.11), 0.022, 0.01), 0.02)
    # ใบคู่ข้างหมวก
    for s, t in ((1, 0.9), (-1, 1.75)):
        R = rot(y=t) @ rot(x=0.55)
        l = local(q, (np.sin(t) * 0.2, 0.25, np.cos(t) * 0.2), R)
        d = np.minimum(d, smax(ell(l, (0, 0, 0.09), (0.062, 0.1, 0.13)), np.abs(l[:, 1] + l[:, 0] ** 2 * 3) - 0.008, 0.008))
    return d
def c_calyx(P):
    q, r, a = hatq(P)
    c = mixc(flat(P, '#5d8f3c'), rgb('#86b552'), 0.5 + 0.5 * noise(P, 22, 3))
    return mixc(c, rgb('#8a6a3a'), ss(q[:, 1], 0.39, 0.43)), 0.0006 * noise(P, 200, 4), np.full(len(P), 0.55)

# ---------------------------------------------------------------- หมวกเห็ดเรืองแสง
SPOT = [(0.0, 0.0, 0.1), (0.7, 0.32, 0.072), (1.75, 0.27, 0.06), (2.7, 0.33, 0.082), (3.75, 0.29, 0.066), (4.75, 0.34, 0.078), (5.7, 0.28, 0.055), (0.2, 0.5, 0.05), (1.25, 0.49, 0.062), (2.2, 0.5, 0.05), (3.2, 0.5, 0.06), (4.25, 0.49, 0.052), (5.25, 0.5, 0.062)]
def spots(q):
    # วัดบนผิวโดม จุดจึงกลมแม้อยู่ข้างที่ชัน
    m = (q - A(0, -0.09, 0)) / A(0.585, 0.46, 0.575); m = m / (length(m)[:, None] + 1e-6)
    c = [A(np.sin(a) * r / 0.585, 0, np.cos(a) * r / 0.575) for a, r, k in SPOT]
    c = [v + A(0, np.sqrt(max(0.0, 1 - v @ v)), 0) for v in c]
    return np.minimum.reduce([length((m - v) * A(0.585, 0.5, 0.575)) / k for v, (a, r, k) in zip(c, SPOT)])
def f_mush(P):
    q, r, a = hatq(P)
    R = 0.585 + 0.014 * np.sin(a * 3 + 1) + 0.01 * np.sin(a * 5)
    k = R / 0.585
    d = ell(q, (0, -0.09, 0), (0.585, 0.46, 0.575)) - (k - 1) * 0.5 * ss(r, 0.1, 0.45)
    under = -0.075 + 0.035 * np.cos(2 * a) * ss(r, 0.3, 0.55) - 0.05 * ss(r, 0.34, 0.56)
    gill = 0.012 * ss(np.abs(np.sin(a * 21)), 0.2, 0.9) * ss(r, 0.3, 0.36) * (1 - ss(r, 0.5, 0.55))
    d = smax(d, under + gill - q[:, 1], 0.03)
    d = smin(d, torus(np.stack([q[:, 0], q[:, 2], q[:, 1] - under - 0.012], 1), (0, 0, 0), 0.545, 0.02), 0.03)
    cav = ell(q, (0, -0.09, 0), (0.3, 0.26, 0.3))
    return smax(d, -cav, 0.02) * 0.9
def c_mush(P):
    q, r, a = hatq(P)
    y = q[:, 1]
    c = mixc(flat(P, '#46529c'), rgb('#4a86b8'), ss(r + 0.03 * noise(P, 9, 2), 0.15, 0.42))
    c = mixc(c, rgb('#57b3b8'), ss(r, 0.42, 0.57))
    top = ss(y + 0.55 * np.maximum(r - 0.4, 0), -0.03, 0.03)
    s = (1 - ss(spots(q), 0.86, 1.0)) * top
    c = mixc(c, rgb('#d9fff0'), s)
    c = mixc(c, rgb('#2f3b7a'), 0.6 * bump(spots(q) - 1.06, 0.12) * top)
    g = np.abs(np.sin(a * 21))
    c = mixc(mixc(flat(P, '#7fc3b4'), rgb('#d2fbe6'), g), c, top)
    return c, 0.007 * s + 0.0008 * noise(P, 60, 5) * top, np.where(s > 0.5, 0.5, 0.32)
def f_buds(P):
    q, r, a = hatq(P)
    d = None
    for t, rr, h, k in ((-0.95, 0.4, 0.25, 1.0), (-1.25, 0.47, 0.17, 0.7), (2.3, 0.42, 0.24, 0.8)):
        b, n = A(np.sin(t) * rr, h, np.cos(t) * rr), A(np.sin(t) * 0.45, 0.9, np.cos(t) * 0.45)
        e = cap(q, b - n * 0.05, b + n * 0.075 * k, 0.019 * k, 0.015 * k)
        l = local(q, b + n * 0.075 * k, rot(z=-np.sin(t) * 0.45, x=np.cos(t) * 0.45))
        e = np.minimum(e, smax(ell(l, (0, 0, 0), (0.06 * k, 0.055 * k, 0.06 * k)), -0.004 - l[:, 1], 0.012))
        d = e if d is None else np.minimum(d, e)
    return d

# ---------------------------------------------------------------- แขนเปล่า ใช้กับเสื้อแขนสั้น
def f_arms(P):
    d = None
    for _, s in SIDES:
        a, e, w = armpt(s, 0.04), armpt(s, UP), armpt(s, UP + FO)
        k = smin(cap(P, a, e, 0.052, 0.045), cap(P, e, w, 0.046, 0.0375), 0.02)
        d = k if d is None else np.minimum(d, k)
    return d
def c_arms(P):
    c = flat(P, '#fbd3bd')
    for _, s in SIDES:
        t, ph, _ = armuv(P, s)
        c = mixc(c, rgb('#ef9a7c'), 0.3 * bump(t - UP, 0.06) * (P[:, 0] * s > 0))
    return c, np.zeros(len(P)), np.full(len(P), 0.55)

# ---------------------------------------------------------------- เสื้อใบไม้
def f_linen(P):
    d = smax(torso(P, 0.004), np.abs(P[:, 1] - 1.04) - 0.29, 0.03)
    for _, s in SIDES:
        t, ph, r = armuv(P, s)
        puff = np.interp(t, [-0.06, 0, 0.06, 0.12, 0.155, 0.17], [0.07, 0.078, 0.092, 0.094, 0.07, 0.066])
        e = r - puff - 0.004 * np.sin(ph * 9) * ss(t, 0.02, 0.08)
        d = smin(d, smax(smax(e, t - 0.17, 0.014), -0.06 - t, 0.02) * 0.85, 0.03)
    return d
def c_linen(P):
    x, y, z = P.T
    c = mixc(flat(P, '#efe2c4'), rgb('#e2cfa6'), 0.5 + 0.5 * noise(P, 26, 21))
    w = 0.5 + 0.5 * np.sin(x * 330) * np.sin(y * 330)
    for _, s in SIDES:
        t, ph, r = armuv(P, s)
        c = mixc(c, rgb('#b98a4c'), (P[:, 0] * s > 0) * bump(t - 0.152, 0.007) * ss(np.sin(ph * 12), -0.2, 0.2))
    return c, 0.0006 * w, np.full(len(P), 0.92)
#         ยอด    ยาว   กว้าง  จำนวน เหลื่อม ห่างตัว บาน
TIERS = [(0.965, 0.33, 0.092, 9, 0.0, 0.03, 0.085), (1.165, 0.3, 0.092, 8, 0.4, 0.03, 0.06), (1.315, 0.25, 0.092, 9, 0.2, 0.03, 0.075)]
def leafy(P):
    """ใบที่ใกล้ที่สุด: ระยะ, ตามยาว 0..1, ขวาง -1..1, เลขใบ"""
    x, y, z = P.T
    a = np.arctan2(x, z * 1.25)
    best = None
    for k, (top, L, W, n, sh, off, fl) in enumerate(TIERS):
        for j in range(n):
            t0 = (j + sh) * 2 * np.pi / n
            top_ = top + 0.014 * np.sin(j * 2.4 + k)
            v = (top_ - y) / (L * (1 + 0.1 * np.sin(j * 1.7 + k * 2)))
            rad = 0.2 if k < 2 else 0.15 + 0.1 * np.clip(v, 0, 1)
            u = wrap(a - t0 - 0.12 * np.sin(j * 1.9) * v) * rad
            vv = np.clip(v, 0, 1)
            w = W * np.sin(np.pi * np.clip(vv * 0.93 + 0.05, 0, 1) ** 0.72) ** 0.75
            o = off + fl * vv ** 1.6 + 0.012 * (j % 2) - 0.02 * (u / W) ** 2 + 0.006 * np.cos(vv * 9 + j)
            d = (np.abs(torso(P, 0) - o) - 0.0062) * 0.8
            d = smax(d, (np.abs(u) - w) * 0.75, 0.006)
            d = smax(d, (np.abs(v - 0.5) - 0.5) * L, 0.006)
            m = np.full(len(P), k * 20 + j, np.float32)
            if best is None: best = [d, v, u / np.maximum(w, 0.01), m]
            else:
                on = d < best[0]
                best = [np.where(on, p, q) for p, q in zip((d, v, u / np.maximum(w, 0.01), m), best)]
    return best
f_leaves = lambda P: leafy(P)[0]
def c_leaves(P):
    d, v, u, m = leafy(P)
    tone = 0.5 + 0.5 * np.sin(m * 2.7)
    c = mixc(flat(P, '#5f8f35'), rgb('#8bb546'), tone)
    c = mixc(c, rgb('#c9b24a'), 0.55 * ss(v, 0.75, 1.05) * tone)
    rib = np.exp(-(u / 0.075) ** 2)
    side = ss(np.cos((v * 6.5 - np.abs(u) * 1.1) * 2 * np.pi), 0.8, 1) * (np.abs(u) < 0.92)
    c = mixc(c, rgb('#cfe08a'), np.clip(0.75 * rib + 0.35 * side, 0, 1))
    c = mixc(c, rgb('#3f6a26'), 0.5 * ss(np.abs(u), 0.8, 1) + 0.25 * (1 - ss(v, 0, 0.25)))
    return c, 0.0026 * rib + 0.0012 * side + 0.0005 * noise(P, 160, 6), np.full(len(P), 0.5)
def f_twine(P):
    x, y, z = P.T
    d = None
    for h, k in ((0.975, 0.0), (0.952, 1.0)):
        e = np.hypot((torso(P, 0.053)) , y - h - 0.006 * np.sin(np.arctan2(x, z) * 3 + k)) - 0.0125
        d = e if d is None else smin(d, e, 0.004)
    for a, b in (((0.0, 0.965, 0.22), (0.055, 0.992, 0.235)), ((0.0, 0.965, 0.22), (-0.055, 0.99, 0.232)), ((0.0, 0.965, 0.22), (0.03, 0.89, 0.255)), ((0.0, 0.965, 0.22), (-0.028, 0.885, 0.25))):
        d = smin(d, cap(P, a, b, 0.0105, 0.009), 0.006)
    # คอเชือก
    return np.minimum(d, np.hypot(torso(P, 0.022), y - 1.315) - 0.013)
def c_twine(P):
    x, y, z = P.T
    s = 0.5 + 0.5 * np.sin(np.arctan2(x, z) * 60 + y * 260)
    return mixc(flat(P, '#a8793f'), rgb('#e2bd7c'), s), 0.002 * s, np.full(len(P), 0.9)

# ---------------------------------------------------------------- เกราะปีกแมลงทับ
def c_quilt(P):
    x, y, z = P.T
    c = mixc(flat(P, '#3c3350'), rgb('#4b4165'), 0.5 + 0.5 * noise(P, 24, 31))
    l = np.zeros(len(P))
    for _, s in SIDES:
        t, ph, r = armuv(P, s)
        on = (x * s > 0) * ss(t, 0.0, 0.03)
        k = np.maximum(ss(np.cos(t * 62 + ph * 3), 0.93, 1), ss(np.cos(t * 62 - ph * 3), 0.93, 1))
        cuff = ss(t, UP + FO - 0.05, UP + FO - 0.044)
        l = np.maximum(l, on * k * (1 - cuff))
        c = mixc(c, rgb('#c98a3c'), on * cuff)
    c = mixc(c, rgb('#241e35'), 0.8 * l)
    return c, -0.004 * l, np.full(len(P), 0.75)
def f_shell(P):
    x, y, z = P.T
    a = np.arctan2(x, z)
    f = z > 0
    # ปีกแข็งคู่ประกบตัว ด้านล่างเป็นปล้องซ้อนเหมือนท้องแมลง
    band = (0.99 - y) / 0.078
    lam = np.where(y < 0.99, 0.018 * (band % 1) ** 1.5 + 0.02 * np.clip(band / 4, 0, 1), 0)
    dome = 0.03 * bump(y - 1.12, 0.2) * (0.5 + 0.5 * np.abs(np.cos(a)))
    off = 0.034 + dome + lam
    split = 0.012 * (1 - ss(np.abs(x), 0.0, 0.012)) * (y > 0.985)
    d0 = torso(P, off) + split
    d = smax(d0, -(d0 + 0.03), 0.008)
    hem = 0.72 + 0.05 * ss(np.abs(np.sin(a)), 0.3, 1.0)
    d = smax(d, hem - y, 0.012)
    neck = 1.255 + 0.035 * np.abs(np.sin(a)) + 0.05 * (~f)
    d = smax(d, y - neck, 0.016)
    for _, s in SIDES:
        q = (P - A(s * 0.2, 1.185, 0)) / A(1, 1, 0.85)
        ax = A(s, -0.12, 0); ax /= np.linalg.norm(ax)
        r = length(q - (q @ ax)[:, None] * ax)
        d = smax(d, np.where(x * s > 0.02, 0.106 - r, -1.0), 0.012)
    return d * 0.75
def pits(P):
    return ss(noise(P, 210, 7) + noise(P, 170, 9), 0.55, 0.9)
def c_shell(P):
    x, y, z = P.T
    band = (0.99 - y) / 0.078
    c = mixc(flat(P, '#1f8a55'), rgb('#3fb765'), 0.5 + 0.5 * noise(P, 8, 33))
    c = mixc(c, rgb('#c9a13a'), 0.6 * ss(noise(P, 11, 35), 0.2, 0.8))
    e = np.where(y < 0.99, ss(band % 1, 0.78, 0.98), bump(np.abs(x) - 0.012, 0.012))
    c = mixc(c, rgb('#e8b04a'), 0.85 * e)
    p = pits(P) * (1 - e)
    return mixc(c, rgb('#0f5a48'), 0.6 * p), -0.0022 * p, np.full(len(P), 0.2) + 0.1 * p
def w_shoulder(P):
    s = P[:, 0] > 0
    return {'chest': np.full(len(P), 0.45), 'armL': 0.55 * s, 'armR': 0.55 * ~s}
def f_pauld(P):
    d = None
    for _, s in SIDES:
        R = rot(z=-s * 0.62)
        for k, (o, r) in enumerate((((0.028, 0.03, 0), (0.118, 0.078, 0.112)), ((0.07, -0.022, 0), (0.108, 0.062, 0.1)))):
            c = (s * (SH[0] + o[0]), SH[1] + o[1], SH[2])
            l = local(P, c, R)
            e = ell(l, (0, 0, 0), r)
            e = smax(smax(e, -(e + 0.02), 0.006), -0.012 - l[:, 1], 0.012)
            d = e if d is None else np.minimum(d, e)
    return d * 0.85
def c_pauld(P):
    c = mixc(flat(P, '#1f8a55'), rgb('#3fb765'), 0.5 + 0.5 * noise(P, 9, 41))
    e = np.zeros(len(P))
    for _, s in SIDES:
        for o in ((0.028, 0.03, 0), (0.07, -0.022, 0)):
            l = local(P, (s * (SH[0] + o[0]), SH[1] + o[1], SH[2]), rot(z=-s * 0.62))
            e = np.maximum(e, (P[:, 0] * s > 0) * bump(l[:, 1] + 0.004, 0.012))
    c = mixc(c, rgb('#e8b04a'), 0.85 * e)
    p = pits(P) * (1 - e)
    return mixc(c, rgb('#0f5a48'), 0.6 * p), -0.0022 * p, np.full(len(P), 0.2)
def f_gorget(P):
    y = P[:, 1]
    k = 0.5 + 0.5 * np.cos(np.arctan2(P[:, 0], P[:, 2]) * 10)
    d = np.abs(torso(P, 0.036 + 0.02 * ss(y, 1.3, 1.36))) - 0.011
    return smax(d, np.abs(y - 1.315) - 0.036 - 0.008 * k, 0.01) * 0.85

# ---------------------------------------------------------------- ผ้าคลุมไหมมด
CZ = curve((0.44, -0.375), (0.6, -0.345), (0.8, -0.3), (1.0, -0.25), (1.15, -0.212), (1.26, -0.165), (1.34, -0.1), (1.42, -0.02))
CW = curve((0.44, 0.375), (0.6, 0.35), (0.8, 0.315), (1.0, 0.275), (1.15, 0.245), (1.26, 0.2), (1.34, 0.14), (1.42, 0.1))
def cape_q(P):
    x, y, z = P.T
    dn = 1 - ss(y, 0.6, 1.25)
    zs = at(CZ, y) + 1.05 * x * x * (1 - 0.35 * dn) + dn * (0.02 * np.sin(x * 27 + 0.8) + 0.008 * np.sin(x * 55 + 2))
    hem = 0.47 + 0.02 * np.cos(x * 21) + 0.35 * x * x
    return zs, at(CW, y), hem
def f_cape(P):
    x, y, z = P.T
    zs, w, hem = cape_q(P)
    d = (np.abs(z - zs) - 0.0085) * 0.72
    d = smax(smax(smax(d, np.abs(x) - w, 0.01), hem - y, 0.01), y - 1.33, 0.02)
    # ปกฟูรอบคอ
    a = np.arctan2(x, z)
    c = torus(P, (0, 1.325, -0.012), 0.118, 0.037 + 0.006 * np.cos(a * 9), rot(x=np.pi / 2 + 0.12), 1.12)
    return smin(d, c * 0.9, 0.03)
def c_cape(P):
    x, y, z = P.T
    zs, w, hem = cape_q(P)
    c = mixc(flat(P, '#ecd9a8'), rgb('#f8edcd'), 0.5 + 0.5 * np.sin(x * 27 + 0.8))
    col = ss(y, 1.27, 1.3)
    e = np.minimum(y - hem, w - np.abs(x)) * (1 - col) + col
    c = mixc(c, rgb('#c5873d'), 1 - ss(e, 0.034, 0.036))
    zg = np.abs(((x * 26) % 1) - 0.5) * 0.03
    st = bump(e - 0.012 - zg, 0.004)
    c = mixc(c, rgb('#fff3cf'), st)
    c = mixc(c, rgb('#c5873d'), bump(e - 0.05, 0.003))
    # ลายปัก: รอยเท้ามดเดินขึ้นเป็นสาย รอบเม็ดอำพันกลางหลัง
    h = np.zeros(len(P))
    back = (1 - col)
    u, v = x, y - 0.9
    r, a = np.hypot(u, v), np.arctan2(v, u)
    ring = bump(r - 0.098, 0.006) + bump(r - 0.115, 0.0035) * ss(np.sin(a * 24), -0.1, 0.2)
    six = bump(np.minimum.reduce([np.abs(u * np.cos(t) + v * np.sin(t)) for t in (0.52, 1.57, 2.62)]), 0.006) * (r < 0.092) * (r > 0.04)
    core = 1 - ss(r, 0.03, 0.034)
    dots = np.zeros(len(P))
    for s in (1, -1):
        cx = s * (0.17 + 0.025 * np.sin(y * 14))
        q = np.hypot((x - cx) / 1.0, (((y - 0.56) / 0.062) % 1 - 0.5) * 0.062)
        dots = np.maximum(dots, (1 - ss(q, 0.0085, 0.0115)) * (y > 0.58) * (y < 1.16))
    m = np.clip(ring + six + dots, 0, 1) * back
    c = mixc(c, rgb('#b8702f'), 0.9 * m)
    c = mixc(c, rgb('#e8891f'), core * back)
    weave = np.sin(x * 520) * np.sin(y * 520)
    return c, 0.0022 * m + 0.003 * core * back + 0.0015 * st + 0.0003 * weave, np.where(m > 0.5, 0.45, 0.4)
def w_cape(P):
    y = P[:, 1]
    a, b, c = 1 - ss(y, 1.12, 1.3), 1 - ss(y, 0.86, 1.04), 1 - ss(y, 0.6, 0.82)
    return {'chest': 1 - a, 'cape1': a * (1 - b), 'cape2': b * (1 - c), 'cape3': c}
def f_amber(P):
    return ell(P, (0, 1.275, 0.13), (0.04, 0.034, 0.026))
def c_amber(P):
    return mixc(flat(P, '#d9731a'), rgb('#ffc24d'), ss(P[:, 1] + 0.3 * P[:, 0], 1.255, 1.3)), np.zeros(len(P)), np.full(len(P), 0.1)

# ---------------------------------------------------------------- ปีกเต่าทองจำลอง
WR = {s: rot(z=s * 0.13, x=0.1) for s in (1, -1)}
def f_wings(P):
    d = None
    for s in (1, -1):
        l = local(P, (s * 0.105, 0.965, -0.25), WR[s])
        e = ell(l, (0, 0, 0), (0.158, 0.27, 0.135))
        e = smax(e, -0.012 - s * l[:, 0] - 0.085, 0.012)      # ตะเข็บกลางหลัง
        e = smax(e, l[:, 2] - 0.02, 0.02)                        # แบนด้านที่ติดหลัง
        d = e if d is None else np.minimum(d, e)
    return d
WD = [(0.045, 0.12, 0.042), (0.075, -0.035, 0.046), (0.01, -0.13, 0.038), (-0.055, 0.02, 0.032)]
def c_wings(P):
    c = mixc(flat(P, '#d8352a'), rgb('#e8503a'), 0.5 + 0.5 * noise(P, 7, 51))
    m, h = np.zeros(len(P)), np.zeros(len(P))
    for s in (1, -1):
        l = local(P, (s * 0.105, 0.965, -0.25), WR[s])
        on = P[:, 0] * s > 0
        for u, v, r in WD:
            m = np.maximum(m, on * (1 - ss(np.hypot(l[:, 0] - s * u, l[:, 1] - v), r - 0.003, r)) * (l[:, 2] < 0))
        rim = on * bump(l[:, 2] - 0.012, 0.012)
        st = on * bump(l[:, 2] + 0.018, 0.0035) * ss(np.sin(np.arctan2(l[:, 1], l[:, 0]) * 40), -0.1, 0.2)
        c = mixc(c, rgb('#6b2d1e'), 0.9 * rim); c = mixc(c, rgb('#f6dcae'), st); h = h + 0.001 * st
        inner = on * ss(l[:, 2], 0.012, 0.02)
        c = mixc(c, rgb('#8a5a34'), inner)
    return mixc(c, rgb('#2a1c1c'), m), h + 0.0015 * m, np.full(len(P), 0.28)
def w_wings(P):
    s = P[:, 0] > 0
    return {'wingL': 1.0 * s, 'wingR': 1.0 * ~s}
STRAP = [(0.095, 1.2, -0.205), (0.115, 1.318, -0.09), (0.128, 1.325, 0.03), (0.132, 1.2, 0.155), (0.15, 1.05, 0.19), (0.205, 0.93, 0.13), (0.23, 0.9, 0.0), (0.18, 0.9, -0.15), (0.11, 0.93, -0.21)]
def f_yoke(P):
    d = ell(P, (0, 1.215, -0.235), (0.165, 0.085, 0.09))
    d = smax(d, -0.05 + 1.2 - P[:, 1], 0.02)
    X = P.copy(); X[:, 0] = np.abs(P[:, 0])
    pts = smooth([A(*p) for p in STRAP], 5)
    s = polytube(X, pts, [0.0185] * len(pts), 0.006)
    d = smin(d, s, 0.01)
    b = box(X, (0.137, 1.13, 0.183), (0.03, 0.024, 0.014), 0.008, rot(x=-0.25))
    # หนวดกระดึ๋ง
    for k in (1, -1):
        d = smin(d, polytube(P, [A(k * 0.07, 1.27, -0.25), A(k * 0.1, 1.36, -0.3), A(k * 0.15, 1.41, -0.34)], [0.009, 0.007, 0.006]), 0.01)
        d = np.minimum(d, ell(P, (k * 0.155, 1.418, -0.345), (0.02, 0.02, 0.02)))
    return np.minimum(d, b)
def c_yoke(P):
    x, y, z = P.T
    c = flat(P, '#33211f')
    body = (z < -0.14) * (y > 1.13)
    for s in (1, -1):
        c = mixc(c, rgb('#fff0d8'), body * (1 - ss(np.hypot((x - s * 0.085) / 1.1, y - 1.225), 0.03, 0.033)))
    strap = (z > -0.17) | (y < 1.13)
    c = mixc(c, mixc(flat(P, '#8a4f2c'), rgb('#a8673c'), 0.5 + 0.5 * noise(P, 30, 53)), strap)
    X = np.abs(x)
    b = box(np.stack([X, y, z], 1), (0.137, 1.13, 0.183), (0.031, 0.025, 0.016), 0.008, rot(x=-0.25)) < 0
    c = mixc(c, rgb('#f0c05a'), b)
    return c, np.zeros(len(P)), np.where(strap, 0.6, 0.3)

# ---------------------------------------------------------------- เท้าเปล่ากับรองเท้าแตะของปู่
def footq(P):
    X = P.copy(); X[:, 0] = np.abs(P[:, 0]) - 0.128
    return X @ rot(y=0.12)
TOES = [(-0.034, 0.166, 0.0235), (-0.006, 0.176, 0.0185), (0.018, 0.169, 0.017), (0.039, 0.157, 0.016), (0.057, 0.141, 0.0145)]
def f_feet(P):
    q = footq(P)
    d = ell(q, (0, 0.082, -0.03), (0.05, 0.052, 0.056))
    d = smin(d, ell(q, (0.006, 0.075, 0.07), (0.066, 0.04, 0.085)), 0.05)
    d = smin(d, cap(q, (0, 0.1, -0.012), (-0.008, 0.31, 0.0), 0.047, 0.036), 0.05)
    d = smin(d, cap(q, (0, 0.13, 0.0), (0.0, 0.08, 0.09), 0.04, 0.035), 0.05)
    for x, z, r in TOES:
        d = smin(d, ell(q, (x, 0.056 + r * 0.3, z - 0.004), (r, r * 0.95, r * 1.35)), 0.008)
    return smax(d, 0.036 - q[:, 1], 0.012)
def c_feet(P):
    q = footq(P)
    c = flat(P, '#fbd3bd')
    c = mixc(c, rgb('#ee957a'), 0.45 * ss(q[:, 2], 0.12, 0.17))
    c = mixc(c, rgb('#ee957a'), 0.3 * bump(q[:, 1] - 0.14, 0.03) * ss(np.abs(q[:, 0]), 0.03, 0.05))
    for x, z, r in TOES:
        n = np.hypot((q[:, 0] - x) / 0.62, (q[:, 2] - z - r * 0.62) / 0.7) / r
        c = mixc(c, rgb('#fff0e4'), 0.7 * (1 - ss(n, 0.72, 0.9)) * (q[:, 1] > 0.058 + r * 0.5))
    return c, np.zeros(len(P)), np.full(len(P), 0.55)
def soleq(q, o=0.0):
    t = np.clip((q[:, 2] + 0.045) / 0.165, 0, 1)
    return np.hypot(q[:, 0] - 0.008 * t, q[:, 2] - (-0.045 + 0.165 * t)) - (0.068 + 0.02 * ss(t, 0.1, 0.95)) - o
def f_sandal(P):
    q = footq(P)
    y = q[:, 1]
    d = smax(soleq(q), np.abs(y - 0.019) - 0.019, 0.01)
    d = smax(d, -smax(np.abs(soleq(q, 0.002)) - 0.004, np.abs(y - 0.02) - 0.0025, 0.002), 0.003)
    k = None
    for s in (1, -1):
        pts = smooth([A(-0.015, 0.03, 0.128), A(-0.013, 0.083, 0.122), A(s * 0.036, 0.119, 0.072), A(s * 0.066, 0.092, 0.018), A(s * 0.072, 0.03, -0.022)], 5)
        e = polytube(q, pts, np.interp(np.linspace(0, 1, len(pts)), [0, 0.2, 0.5, 1], [0.009, 0.0115, 0.0165, 0.0135]), 0.006)
        k = e if k is None else smin(k, e, 0.01)
    return np.minimum(d, k)
def c_sandal(P):
    q = footq(P)
    x, y, z = q.T
    c = mixc(flat(P, '#f4e6c8'), rgb('#e6cf9f'), 0.5 + 0.5 * noise(P, 30, 61))
    c = mixc(c, rgb('#3f6fa3'), 1 - ss(y, 0.018, 0.02))
    up = (soleq(q) < -0.006) * (y > 0.03)
    wv = 0.5 + 0.5 * np.sin(x * 260) * np.sin(z * 260)
    c = mixc(c, rgb('#c9a566'), 0.5 * up * wv)
    st = y > 0.0415
    c = mixc(c, mixc(flat(P, '#3565a0'), rgb('#4c82bd'), 0.5 + 0.5 * noise(P, 24, 62)), st)
    # ปู่เย็บซ่อมสายด้วยด้ายแดง
    fix = st * (np.abs(P[:, 0]) > 0) * (P[:, 0] > 0) * (x > 0.02) * (np.abs(z - 0.045) < 0.016) * ss(np.sin(z * 520), -0.1, 0.3)
    c = mixc(c, rgb('#d9483b'), fix)
    return c, 0.0006 * up * wv + 0.001 * fix, np.full(len(P), 0.7)

# ---------------------------------------------------------------- รองเท้ามอส
def f_moss(P):
    q = footq(P)
    x, y, z = q.T
    d = ell(q, (0.004, 0.075, 0.095), (0.1, 0.085, 0.115))
    d = smin(d, ell(q, (0, 0.09, -0.03), (0.085, 0.095, 0.082)), 0.06)
    d = smin(d, smax(np.hypot(x, z + 0.004) - 0.078, np.abs(y - 0.19) - 0.09, 0.03), 0.05)
    lump = 0.5 + 0.5 * noise(P, 62, 71)
    fuzz = noise(P, 190, 72) + 0.6 * noise(P, 320, 73)
    d = d - 0.011 * lump - 0.0042 * fuzz * ss(y, 0.02, 0.05)
    d = smax(d, -smax(np.hypot(x, z + 0.004) - 0.057, 0.2 - y, 0.01), 0.012)
    return smax(d, 0.004 - y, 0.012) * 0.8
def c_moss(P):
    q = footq(P)
    f = 0.5 + 0.35 * noise(P, 190, 72) + 0.25 * noise(P, 62, 71)
    c = mixc(flat(P, '#4a6f24'), rgb('#a3c04a'), np.clip(f, 0, 1))
    c = mixc(c, rgb('#d9dd77'), 0.6 * ss(noise(P, 320, 73) + 0.4 * noise(P, 62, 71), 0.45, 0.9))
    c = mixc(c, rgb('#5a452c'), 0.85 * (1 - ss(q[:, 1], 0.018, 0.04)))
    c = mixc(c, rgb('#3b4a1c'), 0.8 * ss(q[:, 1], 0.2, 0.26) * (np.hypot(q[:, 0], q[:, 2]) < 0.066))
    return c, 0.003 * noise(P, 420, 74), np.full(len(P), 0.95)
def f_tie(P):
    q = footq(P)
    x, y, z = q.T
    d = None
    for h, k in ((0.178, 0.0), (0.2, 2.0)):
        e = np.hypot(np.hypot(x, z + 0.004) - 0.09, y - h - 0.006 * np.sin(np.arctan2(x, z) * 2 + k)) - 0.0095
        d = e if d is None else np.minimum(d, e)
    for a, b in (((0, 0.19, 0.09), (0.05, 0.215, 0.115)), ((0, 0.19, 0.09), (-0.05, 0.212, 0.112)), ((0, 0.19, 0.09), (0.03, 0.14, 0.13)), ((0, 0.19, 0.09), (-0.026, 0.135, 0.13))):
        d = smin(d, cap(q, a, b, 0.0088, 0.0075), 0.005)
    return d
SPR = [(0.045, 0.14, 0.13, 0.05), (0.02, 0.155, 0.115, 0.07), (-0.03, 0.15, 0.13, 0.042), (0.06, 0.13, 0.08, 0.035)]
def f_sprout(P):
    q = footq(P)
    d = None
    for x, y, z, h in SPR:
        t = A(x * 1.25, y + h, z + 0.012)
        e = np.minimum(cap(q, (x, y - 0.02, z), t, 0.0045, 0.0035), ell(q, t, (0.0105, 0.014, 0.0105)))
        d = e if d is None else np.minimum(d, e)
    return d
def c_sprout(P):
    q = footq(P)
    h = np.min([np.linalg.norm(q - A(x * 1.25, y + k, z + 0.012), axis=1) for x, y, z, k in SPR], 0)
    return mixc(flat(P, '#e4683c'), rgb('#9cbf4c'), ss(h, 0.013, 0.017)), np.zeros(len(P)), np.full(len(P), 0.5)

# ---------------------------------------------------------------- เปีย
BP = {s: smooth([A(s * 0.225, 1.5, -0.05), A(s * 0.275, 1.4, 0.03), A(s * 0.275, 1.27, 0.125), A(s * 0.245, 1.12, 0.185), A(s * 0.225, 1.0, 0.2)], 6) for s in (1, -1)}
def braid_q(P):
    best = None
    for s in (1, -1):
        pts = BP[s]; n = len(pts) - 1
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            t, d = seg(P, a, b)
            side = (P[:, 0] - (a[0] + t * (b[0] - a[0])))
            v = (i + t) / n
            if best is None: best = [d, v, side]
            else:
                on = d < best[0]; best = [np.where(on, p, q) for p, q in zip((d, v, side), best)]
    return best
def f_braid(P):
    d, v, u = braid_q(P)
    k = v * 7.0
    r = 0.05 * np.interp(v, [0, 0.12, 0.7, 0.86, 0.9, 0.95, 1], [0.8, 1, 0.86, 0.7, 0.5, 0.62, 0.2])
    pl = np.where(v < 0.87, 0.014 * np.maximum(np.abs(np.sin(np.pi * (k + u * 9))), np.abs(np.sin(np.pi * (k + 0.5 - u * 9)))) - 0.008, 0)
    return (d - r - pl) * 0.7
def c_braid(P):
    d, v, u = braid_q(P)
    k = v * 7.0
    a, b = np.abs(np.sin(np.pi * (k + u * 9))), np.abs(np.sin(np.pi * (k + 0.5 - u * 9)))
    s = 0.5 + 0.5 * np.sin(np.where(a > b, u * 420 + k * 30, u * 420 - k * 30))
    c = mixc(flat(P, '#ec9a30'), rgb('#ffc76a'), 0.4 * s)
    c = mixc(c, rgb('#b8651e'), 0.75 * (1 - ss(np.maximum(a, b), 0.62, 0.86)) * (v < 0.87))
    return c, 0.0012 * s, np.full(len(P), 0.6)
def w_hang(P):
    k = ss(P[:, 1], 1.12, 1.46)
    return {'head': k, 'chest': 1 - k}
def f_ties(P):
    return np.minimum(*(torus(P, tuple(BP[s][int(len(BP[s]) * 0.87)]), 0.026, 0.013, rot(x=np.pi / 2 + 0.2)) for s in (1, -1)))

#      ชื่อ: (ทรง, สี, กระดูก, กล่องต่ำสุด, กล่องสูงสุด, ขนาดช่อง, สามเหลี่ยมเป้าหมาย, ช่อง)
PIECES = {
    'flower': (f_flower, c_flower, T, (-0.74, 1.5, -0.8), (0.74, 2.3, 0.66), 0.0075, 6000, 'plumeria'),
    'calyx': (f_calyx, c_calyx, T, (-0.36, 1.95, -0.4), (0.36, 2.36, 0.36), 0.0055, 1500, 'plumeria'),
    'mush': (f_mush, c_mush, T, (-0.66, 1.5, -0.72), (0.66, 2.32, 0.62), 0.0078, 6800, 'glowcap'),
    'buds': (f_buds, paint('#c8f7ea', 0.45), T, (-0.6, 1.8, -0.55), (0.6, 2.36, 0.4), 0.0055, 1300, 'glowcap'),
    'arms': (f_arms, c_arms, w_arm, (-0.62, 0.92, -0.08), (0.62, 1.32, 0.08), 0.0065, 1500, 'leaf'),
    'linen': (f_linen, c_linen, w_arm, (-0.42, 0.72, -0.24), (0.42, 1.42, 0.24), 0.0065, 2600, 'leaf'),
    'leaves': (f_leaves, c_leaves, w_torso, (-0.4, 0.56, -0.36), (0.4, 1.38, 0.36), 0.0052, 9000, 'leaf'),
    'twine': (f_twine, c_twine, w_torso, (-0.3, 0.84, -0.26), (0.3, 1.37, 0.29), 0.0045, 1800, 'leaf'),
    'quilt': (f_shirt, c_quilt, w_arm, (-0.62, 0.66, -0.24), (0.62, 1.42, 0.24), 0.0066, 4000, 'jewel'),
    'shell': (f_shell, c_shell, w_torso, (-0.34, 0.68, -0.31), (0.34, 1.38, 0.31), 0.0055, 6000, 'jewel'),
    'pauld': (f_pauld, c_pauld, w_shoulder, (-0.4, 1.12, -0.15), (0.4, 1.42, 0.15), 0.005, 2600, 'jewel'),
    'gorget': (f_gorget, paint('#d99a3a', 0.3), CH, (-0.22, 1.24, -0.2), (0.22, 1.4, 0.2), 0.0048, 1200, 'jewel'),
    'cape': (f_cape, c_cape, w_cape, (-0.44, 0.42, -0.5), (0.44, 1.42, 0.2), 0.0072, 6000, 'silk'),
    'amber': (f_amber, c_amber, CH, (-0.06, 1.22, 0.08), (0.06, 1.33, 0.18), 0.0045, 240, 'silk'),
    'wings': (f_wings, c_wings, w_wings, (-0.34, 0.64, -0.44), (0.34, 1.28, -0.12), 0.0058, 3600, 'wings'),
    'yoke': (f_yoke, c_yoke, CH, (-0.28, 0.84, -0.4), (0.28, 1.46, 0.24), 0.005, 3400, 'wings'),
    'barefoot': (f_feet, c_feet, w_foot, (-0.28, 0.0, -0.12), (0.28, 0.38, 0.22), 0.0048, 3000, 'sandals'),
    'sandal': (f_sandal, c_sandal, w_foot, (-0.28, -0.01, -0.14), (0.28, 0.16, 0.24), 0.0042, 3600, 'sandals'),
    'moss': (f_moss, c_moss, w_foot, (-0.3, -0.01, -0.16), (0.3, 0.32, 0.26), 0.0052, 7000, 'moss'),
    'tie': (f_tie, c_twine, w_foot, (-0.28, 0.12, -0.12), (0.28, 0.25, 0.18), 0.0042, 1500, 'moss'),
    'sprout': (f_sprout, c_sprout, w_foot, (-0.26, 0.1, 0.02), (0.26, 0.26, 0.2), 0.0032, 700, 'moss'),
    'braid': (f_braid, c_braid, w_hang, (-0.38, 0.92, -0.14), (0.38, 1.58, 0.28), 0.0052, 4200, 'braid'),
    'ties': (f_ties, paint('#d9483b', 0.7), W1('chest'), (-0.32, 0.98, 0.1), (0.32, 1.16, 0.28), 0.004, 500, 'braid'),
}
