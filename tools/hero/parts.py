"""ตัวละครทั้งตัว: แต่ละชิ้นมี (ทรง, สี/ความนูน/ความด้าน, กระดูก)"""
import numpy as np
from sdf import *

SIDES = (('L', 1), ('R', -1))
TH = 0.95  # มุมกางแขนตอนผูกกระดูก วัดจากแนวดิ่ง
SH = (0.165, 1.245, -0.005)
UP, FO = 0.21, 0.215
HATC, HATR = A(0, 1.852, -0.055), rot(x=-0.17)
JOINTS = {
    'hat': tuple(float(v) for v in HATC), 'hips': (0, 0.74, 0), 'chest': (0, 0.86, 0), 'neck': (0, 1.3, -0.01), 'head': (0, 1.42, 0),
}
# กระดูกเสริมของผ้าคลุมและปีก
JOINTS.update(cape1=(0, 1.28, -0.14), cape2=(0, 1.0, -0.25), cape3=(0, 0.75, -0.31), wingL=(0.05, 1.21, -0.21), wingR=(-0.05, 1.21, -0.21))
def armpt(s, t, o=(0, 0, 0)):
    """จุดบนแขน ห่างจากไหล่ t"""
    return (s * (SH[0] + np.sin(TH) * t) + o[0], SH[1] - np.cos(TH) * t + o[1], SH[2] + o[2])
for n, s in SIDES:
    JOINTS['arm' + n], JOINTS['fore' + n], JOINTS['hand' + n] = armpt(s, 0), armpt(s, UP), armpt(s, UP + FO)
    JOINTS['leg' + n], JOINTS['shin' + n], JOINTS['foot' + n] = (0.118 * s, 0.68, 0), (0.118 * s, 0.43, 0), (0.118 * s, 0.17, 0)

def armuv(P, s):
    """t ตามแขน, มุมรอบแขน, รัศมี"""
    q = P - A(s * SH[0], SH[1], SH[2])
    ax = A(s * np.sin(TH), -np.cos(TH), 0)
    up = A(s * np.cos(TH), np.sin(TH), 0)
    t = q @ ax
    u, v = q @ up, q[:, 2]
    return t, np.arctan2(v, u), np.hypot(u, v)

W1 = lambda n: lambda P: {n: np.ones(len(P))}
def w_torso(P):
    k = ss(P[:, 1], 0.72, 0.98)
    return {'hips': 1 - k, 'chest': k}
def w_arm(P):
    s = np.where(P[:, 0] > 0, 1.0, -1.0)
    out = {}
    base = w_torso(P)
    tot = np.zeros(len(P))
    for n, k in SIDES:
        t, _, r = armuv(P, k)
        on = (s == k)
        # เฉพาะแขนเสื้อ ไม่เอาสีข้างที่อยู่ใต้รักแร้
        c = np.interp(t, [0, 0.08, 0.2], [0.08, 0.088, 0.14])
        a = ss(t, -0.045, 0.07) * (1 - ss(r, c, c + 0.03)) * on
        f = ss(t, UP - 0.055, UP + 0.055) * on
        h = ss(t, UP + FO - 0.02, UP + FO + 0.02) * on
        out['arm' + n], out['fore' + n], out['hand' + n] = a * (1 - f), a * f * (1 - h), a * f * h
        tot += a
    for b, v in base.items():
        out[b] = v * (1 - tot)
    return out
def w_leg(P):
    out = {}
    hip = ss(P[:, 1], 0.6, 0.76)
    side = ss(P[:, 0], -0.035, 0.035)
    for n, s in SIDES:
        on = (side if s > 0 else 1 - side) * (1 - hip)
        k = ss(P[:, 1], 0.36, 0.5)
        f = ss(P[:, 1], 0.15, 0.25)
        out['leg' + n], out['shin' + n], out['foot' + n] = on * k, on * (1 - k) * f, on * (1 - k) * (1 - f)
    out['hips'] = hip
    return out
def w_foot(P):
    out = {}
    f = ss(P[:, 1], 0.24, 0.33)
    for n, s in SIDES:
        on = 1.0 * (P[:, 0] * s > 0)
        out['shin' + n], out['foot' + n] = on * f * 0.6, on * (1 - f * 0.6)
    return out
def w_neck(P):
    a, b = ss(P[:, 1], 1.24, 1.33), ss(P[:, 1], 1.36, 1.44)
    return {'chest': 1 - a, 'neck': a * (1 - b), 'head': b}

# ---------------------------------------------------------------- หัวและหน้า
FACE = dict(eye=(0.128, 1.602), glass=(0.139, 1.645), mouth=1.527, nose=1.582)
def f_head(P):
    d = ell(P, (0, 1.72, -0.02), (0.272, 0.275, 0.268))
    jaw = ell(P, (0, 1.558, 0.03), (0.243, 0.148, 0.212))
    d = smin(d, jaw, 0.12)
    d = smin(d, ell(P, (0, 1.468, 0.085), (0.1, 0.055, 0.1)), 0.09)  # คาง
    X = P * A(1, 1, 1); X[:, 0] = np.abs(P[:, 0])
    d = smin(d, ell(X, (0.135, 1.532, 0.13), (0.085, 0.065, 0.085)), 0.07)  # แก้ม
    d = smax(d, -ell(X, (0.135, 1.64, 0.305), (0.085, 0.055, 0.05)), 0.07)  # เบ้าตา
    d = smin(d, ell(P, (0, 1.584, 0.247), (0.024, 0.02, 0.026)), 0.035)  # จมูก
    d = smin(d, ell(X, (0.062, 1.535, 0.222), (0.022, 0.02, 0.016)), 0.04)
    # หู
    R = rot(y=0.55, z=-0.12)
    ear = ell(X, (0.283, 1.572, -0.02), (0.058, 0.082, 0.034), R)
    ear = smax(ear, -ell(X, (0.296, 1.574, 0.012), (0.034, 0.054, 0.022), R), 0.018)
    d = smin(d, ear, 0.025)
    neck = cap(P, (0, 1.2, -0.012), (0, 1.48, -0.01), 0.092, 0.066)
    return smin(d, neck, 0.05)
def c_head(P):
    x, y, z = P.T
    ax = np.abs(x)
    c = flat(P, '#fbd3bd')
    front = ss(z, 0.05, 0.16)
    c = mixc(c, rgb('#ef8f74'), 0.72 * np.exp(-((ax - 0.165) / 0.07) ** 2 - ((y - 1.548) / 0.042) ** 2) * front)
    c = mixc(c, rgb('#ea8468'), 0.6 * np.exp(-(x / 0.036) ** 2 - ((y - 1.584) / 0.026) ** 2) * front)
    c = mixc(c, rgb('#e98468'), 0.5 * ss(ax, 0.265, 0.31) * ss(y, 1.45, 1.5) * (1 - ss(y, 1.66, 1.7)))
    c = mixc(c, rgb('#e79a7c'), 0.4 * (1 - ss(y, 1.36, 1.44)))
    # ปากยิ้มมุมหนึ่ง
    my = FACE['mouth'] + 3.6 * (x - 0.004) ** 2 + 0.05 * x
    m = bump(y - my, 0.0065) * (1 - ss(np.abs(x - 0.004), 0.05, 0.062)) * front
    c = mixc(c, rgb('#8c3a2a'), 0.95 * m)
    c = mixc(c, rgb('#e88468'), 0.35 * bump(y - my + 0.012, 0.012) * (1 - ss(ax, 0.02, 0.045)) * front)
    return c, -0.004 * m, np.full(len(P), 0.55)

def on_face(x, y, z0=0.34):
    """จุดบนผิวหน้าที่ (x,y)"""
    p = np.array([[x, y, z0]], np.float32)
    for _ in range(40):
        p[:, 2] -= f_head(p) * 0.7
    return float(p[0, 2])
def polytube(P, pts, rs, k=0.004):
    d = None
    for i in range(len(pts) - 1):
        e = cap(P, pts[i], pts[i + 1], rs[i], rs[i + 1])
        d = e if d is None else smin(d, e, k)
    return d
def eye_curves():
    out = []
    for s in (1, -1):
        pts, rs = [], []
        for i in range(9):
            u = i / 8 * 2 - 1
            x = s * FACE['eye'][0] + u * 0.05
            y = FACE['eye'][1] + 0.021 * (1 - u * u) - 0.006
            pts.append((x, y, on_face(x, y) + 0.001))
            rs.append(0.0022 + 0.0042 * (1 - u * u) ** 0.6)
        out.append((pts, rs))
    return out
_ec = None
def f_smile(P):
    global _ec
    _ec = _ec or eye_curves()
    return np.minimum(*(polytube(P, *c) for c in _ec))
_eo = None
def f_open(P):
    global _eo
    if _eo is None:
        _eo = [(s * 0.118, 1.61, on_face(s * 0.118, 1.61)) for s in (1, -1)]
    return np.minimum(*(ell(P, (x, y, z - 0.006), (0.03, 0.042, 0.02), rot(y=np.sign(x) * 0.35)) for x, y, z in _eo))
def c_open(P):
    x, y, z = P.T
    c = flat(P, '#3a1c14')
    c = mixc(c, rgb('#8a4a24'), 0.8 * (1 - ss(y, 1.575, 1.615)))
    for s in (1, -1):
        c = mixc(c, A(1, 1, 1), 1 - ss(np.hypot(x - s * 0.118 + 0.011, y - 1.628), 0.008, 0.0105))
        c = mixc(c, A(1, 1, 1) * 0.9, 1 - ss(np.hypot(x - s * 0.118 - 0.011, y - 1.592), 0.003, 0.0055))
    return c, 0 * x, np.full(len(P), 0.18)
_eb = None
def f_brow(P):
    global _eb
    if _eb is None:
        _eb = []
        for s in (1, -1):
            pts, rs = [], []
            for i in range(6):
                u = i / 5
                x, y = s * (0.085 + u * 0.085), 1.697 + 0.02 * np.sin(u * 2.4)
                pts.append((x, y, on_face(x, y) + 0.002)); rs.append(0.0085 * (1 - u * 0.6))
            _eb.append((pts, rs))
    return np.minimum(*(polytube(P, *c) for c in _eb))
paint = lambda h, r=0.6: lambda P: (flat(P, h), np.zeros(len(P)), np.full(len(P), r))

# ---------------------------------------------------------------- แว่น
def f_glasses(P):
    X = P.copy(); X[:, 0] = np.abs(P[:, 0])
    R = rot(y=0.2)
    gx, gy = FACE['glass']
    d = torus(X, (gx, gy, 0.292), 0.108, 0.015, R)
    d = smin(d, cap(X, (0, gy + 0.004, 0.318), (0.034, gy + 0.006, 0.312), 0.0105), 0.012)
    d = smin(d, cap(X, (0.246, gy + 0.012, 0.262), (0.282, gy + 0.008, 0.2), 0.011, 0.009), 0.01)
    return smin(d, cap(X, (0.282, gy + 0.008, 0.2), (0.292, gy - 0.004, 0.0), 0.009), 0.01)

# ---------------------------------------------------------------- ผม (หนังศีรษะ ส่วนปอยผมอยู่ใน hair.py)
HC, HR = A(0, 1.715, -0.028), A(0.292, 0.298, 0.288)
def f_scalp(P):
    d = ell(P, HC, HR * 0.985)
    x, y, z = P.T
    cut = 1.70 + 0.09 * ss(z, 0.0, 0.2) - 0.23 * (1 - ss(z, -0.12, 0.05))
    return smax(d, cut - y, 0.03)

# ---------------------------------------------------------------- หมวก
BR = 0.635
def hatq(P):
    q = (P - HATC) @ HATR
    return q, np.hypot(q[:, 0], q[:, 2] * 1.0), np.arctan2(q[:, 0], q[:, 2])
def brim_h(r, a):
    t = np.clip((r - 0.29) / (BR - 0.29), 0, 1.3)
    return -0.148 * t ** 1.4 + np.cos(2 * a) * 0.082 * t ** 1.8 - 0.03 * ss(-np.cos(a), 0, 1) * t ** 2 + 0.02 * np.sin(3 * a + 0.9) * t ** 2 + 0.012 * np.sin(5 * a + 2) * t ** 3 + 0.022 * ss(t, 0.8, 1.05)
def crown(P, off=0.0):
    q, r, a = hatq(P)
    y = q[:, 1]
    h = 0.25
    rr = 0.308 - 0.05 * ss(y, 0.0, h) + off
    side = ell2(q[:, 0], q[:, 2], rr, rr * 0.97)
    top = (y - (h - 0.028 * bump(r, 0.17) + off))
    return smax(side, top, 0.16), q
def f_hat(P):
    c, q = crown(P)
    r, a = np.hypot(q[:, 0], q[:, 2]), np.arctan2(q[:, 0], q[:, 2])
    X = q.copy(); X[:, 0] = np.abs(q[:, 0])
    # หูแมว
    e = local(X, (0.165, 0.175, 0.02), rot(z=-0.3, y=0.25))
    ex, ey, ez = e.T
    tri = smax(np.abs(ex) * 0.86 + (ey - 0.215) * 0.51, -0.05 - ey, 0.02)
    ear = smax(tri, np.abs(ez) - 0.03 * np.clip(1.15 - ey / 0.21, 0.25, 1), 0.035)
    ear = smax(ear, -ell(e, (0, 0.07, 0.05), (0.05, 0.075, 0.034)), 0.02)
    c = smin(c, ear, 0.05)
    ir = 0.29 - 0.05 * ss(q[:, 1], 0.0, 0.25)
    inner = smax(ell2(q[:, 0], q[:, 2], ir, ir * 0.97), q[:, 1] - 0.21, 0.14)
    c = smax(c, -inner, 0.012)
    c = smax(c, -(q[:, 1] + 0.012), 0.01)
    b = (np.abs(q[:, 1] - brim_h(r, a)) - 0.0125) * 0.82
    b = smax(b, r - BR, 0.02)
    b = smax(b, 0.287 - r, 0.01)
    return smin(c, b, 0.03)
def c_hat(P):
    q, r, a = hatq(P)
    y = q[:, 1]
    brim = ss(r, 0.3, 0.325) * (1 - ss(y, 0.03, 0.05))
    under = brim * ss(brim_h(r, a) - y, -0.002, 0.002)
    v = np.where(brim > 0.5, r / 0.0235, (y + 0.25 * r) / 0.0235)
    ring = np.abs((v % 1) - 0.5) * 2
    k = np.floor(v)
    braid = 0.5 + 0.5 * np.sin(a * 95 + (v % 1) * 5.5 + k * 2.1)
    groove = ss(ring, 0.72, 0.98)
    c = mixc(flat(P, '#e9ab50'), rgb('#d8943c'), braid * 0.55)
    c = mixc(c, rgb('#ab6222'), groove * 0.75)
    c = mixc(c, rgb('#cf8444'), under * 0.5)
    h = 0.004 * (1 - groove) + 0.0014 * braid
    # ขอบเย็บ
    ed = BR - r
    hem = brim * (1 - ss(ed, 0.034, 0.038))
    c = mixc(c, rgb('#e7a044'), hem * 0.9)
    st = hem * bump(ed - 0.022, 0.0045) * ss(np.sin(a * 78), -0.1, 0.25)
    c = mixc(c, rgb('#a65f26'), st)
    h = np.where(hem > 0.5, 0.004 - 0.003 * st, h)
    # ตาแมวบนหน้าหมวก
    for s in (1, -1):
        e = np.hypot((q[:, 0] - s * 0.088), (y - 0.128))
        m = (1 - ss(e, 0.029, 0.033)) * ss(q[:, 2], 0.05, 0.1)
        c = mixc(c, rgb('#5e2a1e'), m)
        h = h + 0.004 * m
    # ในหู
    X = np.abs(q[:, 0])
    m = ss(q[:, 2], 0.02, 0.035) * ss(y, 0.2, 0.24) * 0
    return c, h, np.full(len(P), 0.82)
def f_band(P):
    c, q = crown(P, 0.013)
    y = q[:, 1] - 0.012 * np.cos(np.arctan2(q[:, 0], q[:, 2]) * 2)
    d = smax(c, np.abs(y - 0.07) - 0.031, 0.012)
    return smax(d, -(c + 0.03), 0.004)
def c_band(P):
    _, q = crown(P)
    y = q[:, 1] - 0.012 * np.cos(np.arctan2(q[:, 0], q[:, 2]) * 2)
    a = np.arctan2(q[:, 0], q[:, 2])
    e = np.abs(np.abs(y - 0.07) - 0.021)
    st = bump(e, 0.0035) * ss(np.sin(a * 80), -0.2, 0.2)
    return mixc(flat(P, '#6b2d1e'), rgb('#c98352'), st * 0.8), -0.002 * st, np.full(len(P), 0.55)
def gog(P):
    q = (P - HATC) @ HATR
    return q
GOG = [(-0.86, 0.062), (-1.32, 0.062)]
def f_goggles(P):
    q = gog(P)
    d = None
    for a, r0 in GOG:
        c = (np.sin(a) * 0.325, 0.062, np.cos(a) * 0.325)
        R = rot(y=a) @ rot(x=-0.18)
        e = torus(q, c, r0, 0.0125, R, 1.05)
        d = e if d is None else np.minimum(d, e)
    a = (GOG[0][0] + GOG[1][0]) / 2
    return smin(d, cap(q, (np.sin(a) * 0.335, 0.062, np.cos(a) * 0.335), (np.sin(a) * 0.34, 0.066, np.cos(a) * 0.34), 0.014), 0.015)
def f_gogglass(P):
    q = gog(P)
    d = None
    for a, r0 in GOG:
        c = (np.sin(a) * 0.316, 0.062, np.cos(a) * 0.316)
        e = ell(q, c, (r0, r0, 0.02), rot(y=a) @ rot(x=-0.18))
        d = e if d is None else np.minimum(d, e)
    return d

# ---------------------------------------------------------------- ลำตัว
def torso(P, off=0.0):
    x, y, z = P.T
    a = np.interp(y, [0.6, 0.72, 0.85, 1.0, 1.15, 1.24, 1.3, 1.36], [0.215, 0.212, 0.196, 0.186, 0.178, 0.162, 0.115, 0.07]).astype(np.float32)
    b = np.interp(y, [0.6, 0.72, 0.85, 1.0, 1.15, 1.24, 1.3, 1.36], [0.172, 0.17, 0.16, 0.15, 0.138, 0.12, 0.095, 0.07]).astype(np.float32)
    return ell2(x, z + 0.004, a + off, b + off)
def sleeve(P, s):
    t, ph, r = armuv(P, s)
    L = UP + FO
    prof = np.interp(t * 0.37 / L, [-0.05, 0.0, 0.09, 0.17, 0.25, 0.31, 0.35, 0.372, 0.39], [0.07, 0.072, 0.069, 0.076, 0.096, 0.104, 0.092, 0.06, 0.05])
    sag = 1 + 0.12 * ss(t, 0.15, 0.3) * np.cos(ph - np.pi) * 1.0
    fold = 0.0042 * np.sin(t * 95 + 2.2 * np.cos(ph + 0.6) + 1) * ss(t, 0.14, 0.23) * (1 - ss(t, 0.38, 0.42)) * (0.55 + 0.45 * np.cos(ph + 0.9))
    d = r - prof * sag - fold
    return smax(smax(d, t - (L + 0.004), 0.018), -0.06 - t, 0.02) * 0.88
def f_shirt(P):
    d = smax(torso(P), np.abs(P[:, 1] - 1.05) - 0.27, 0.04)
    for _, s in SIDES:
        d = smin(d, sleeve(P, s), 0.03)
        # ปลายแขนรูด
        c = armpt(s, UP + FO - 0.002)
        R = rot(z=s * TH) @ rot(x=np.pi / 2)
        d = smin(d, torus(P, c, 0.043, 0.0125, R), 0.008)
    return d
def c_shirt(P):
    c = flat(P, '#ee6a48')
    h = np.zeros(len(P))
    for _, s in SIDES:
        t, ph, r = armuv(P, s)
        on = (P[:, 0] * s > 0) * ss(t, 0.0, 0.03)
        w = 0.5 + 0.5 * np.cos(ph * 14 + 0.45 * np.sin(t * 26))
        cuff = ss(t, UP + FO - 0.02, UP + FO - 0.014)
        rib = ss(w, 0.25, 0.8) * (1 - cuff)
        c = mixc(c, mixc(flat(P, '#cc4a30'), rgb('#f3775a'), rib), on)
        h = h + on * (0.006 * rib)
        tab = on * bump(ph - 0.2, 0.42) * ss(t, UP + FO - 0.035, UP + FO - 0.03) * (1 - ss(t, UP + FO + 0.002, UP + FO + 0.006))
        c = mixc(c, rgb('#7a2f24'), tab)
        c = mixc(c, rgb('#f27a5a'), on * cuff)
    knit = np.sin(P[:, 0] * 420) * (np.abs(P[:, 0]) < 0.14)
    return c, h + 0.0004 * knit, np.full(len(P), 0.85)

# เสื้อกั๊ก
def vest_edges(P):
    x, y, z = P.T
    low = np.clip((1.02 - y) / 0.27, 0, 1)
    w = 0.03 + 0.045 * low ** 1.5 + 0.10 * ss(y, 1.12, 1.27)
    op = np.where(z > 0, np.abs(x + 0.012) - w, 1.0)
    hem = y - (0.755 + 0.02 * np.cos(x * 9) * (z > 0) - 0.012 * ss(np.abs(x), 0.1, 0.0) * (z > 0))
    arm = np.full(len(P), 1.0, np.float32)
    for _, s in SIDES:
        q = (P - A(s * 0.2, 1.185, 0)) / A(1, 1, 0.85)
        ax = A(s, -0.12, 0); ax /= np.linalg.norm(ax)
        t = q @ ax
        r = length(q - t[:, None] * ax)
        arm = np.where((x * s > 0.02), np.minimum(arm, r - 0.108), arm)
    return op, hem, arm
def rrect(u, v, w, h, r):
    qx, qy = np.abs(u) - w + r, np.abs(v) - h + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
def pockets(P):
    x, y, z = P.T
    f = z > 0
    a = np.where(f, rrect(x + 0.135, y - 0.862, 0.05, 0.062, 0.018), 1.0)
    b = np.where(f, rrect(x - 0.125, y - 0.862, 0.056, 0.062, 0.03), 1.0)
    return a, b
def f_vest(P):
    x, y, z = P.T
    low = np.clip((1.2 - y) / 0.45, 0, 1)
    off = 0.02 + 0.03 * low ** 1.3 + 0.005 * np.sin(np.arctan2(x, z) * 5 + 1) * low
    d0 = torso(P, off)
    a, b = pockets(P)
    puff = 0.01 * (1 - ss(np.minimum(a, b), -0.012, 0.002))
    op, hem, arm = vest_edges(P)
    e = np.minimum(np.minimum(op, hem), arm)
    puff = puff + 0.005 * bump(e - 0.007, 0.01)
    d = smax(d0 - puff, -(d0 + 0.016), 0.006)
    d = smax(d, -op, 0.014); d = smax(d, -hem, 0.014); d = smax(d, -arm, 0.014)
    return smax(d, y - 1.315, 0.02) * 0.9
def c_vest(P):
    x, y, z = P.T
    op, hem, arm = vest_edges(P)
    e = np.minimum(np.minimum(op, hem), arm)
    c = mixc(flat(P, '#4b332d'), rgb('#573d35'), 0.5 + 0.5 * noise(P, 9, 3))
    c = mixc(c, rgb('#7a584b'), 0.6 * bump(e - 0.004, 0.008))
    h = np.zeros(len(P)) + 0.00025 * noise(P, 420, 5)
    for o in (0.021, 0.034):
        l = bump(e - o, 0.0032)
        c = mixc(c, rgb('#33221e'), 0.8 * l); h = h - 0.0016 * l
    a, b = pockets(P)
    for q in (a, b):
        l = bump(q, 0.004); c = mixc(c, rgb('#2f1f1b'), 0.85 * l); h = h - 0.0018 * l
        l = bump(q + 0.012, 0.0026); c = mixc(c, rgb('#3b2924'), 0.7 * l); h = h - 0.001 * l
    f = ss(z, 0.02, 0.05)
    # กระเป๋าซ้าย: หน้าแมวเย็บด้วยด้าย
    u, v = x - 0.125, y - 0.862
    r = np.hypot(u, v); an = np.arctan2(v, u)
    thread = rgb('#e6cfb4')
    ring = bump(r - 0.041, 0.0034) * ss(np.sin(an * 14), -0.3, 0.1)
    eyes = sum(rr * 1.0 for rr in (1 - ss(rrect(u - s * 0.012, v - 0.004, 0.0022, 0.01, 0.002), 0, 0.0025) for s in (1, -1)))
    sm = bump(v + 0.018 - 14 * u * u, 0.003) * (np.abs(u) < 0.016)
    m = np.clip(ring + eyes + sm, 0, 1) * f
    c = mixc(c, thread, 0.8 * m); h = h + 0.0015 * m
    # ป้ายผ้ารูปเห็ดที่อกขวา
    u, v = x + 0.13, y - 0.972
    pr = rrect(u, v, 0.034, 0.036, 0.007)
    p = (1 - ss(pr, 0, 0.003)) * f
    c = mixc(c, rgb('#f3dcb6'), p); h = h + 0.003 * p
    fr = bump(pr + 0.007, 0.0024) * p
    capm = (1 - ss(np.hypot(u / 0.021, (v - 0.001) / 0.02) - 1, 0, 0.12)) * (v > -0.001)
    stem = 1 - ss(rrect(u, v + 0.011, 0.007, 0.012, 0.004), 0, 0.002)
    c = mixc(c, rgb('#8d3b28'), np.clip(fr + capm * p + 0.8 * stem * p, 0, 1))
    # ซิป
    zq = np.where(z > 0, op, 1.0) * np.where(x < 0, 1, 9)
    zz = bump(zq - 0.0035, 0.006) * ss(np.sin(y * 330), -0.2, 0.2) * (y < 1.12)
    c = mixc(c, rgb('#f4ead8'), zz)
    # หลังเสื้อ: ลูกแก้วกาแล็กซีปักด้าย
    b = 1 - ss(z, -0.05, -0.02)
    u, v = x, y - 1.05
    r = np.hypot(u, v); an = np.arctan2(v, u)
    disc = (1 - ss(r, 0.07, 0.073)) * b
    sw = 0.5 + 0.5 * np.sin(an * 2 + r * 95)
    g = mixc(mixc(flat(P, '#2c3f7a'), rgb('#4fa3c4'), sw), rgb('#f3d9ff'), ss(sw, 0.85, 1) * 0.7)
    c = mixc(c, g, disc)
    ring = bump(r - 0.076, 0.0055) * b
    c = mixc(c, rgb('#f0b355'), ring); h = h + 0.003 * disc + 0.004 * ring
    st = bump(r - 0.088, 0.0032) * ss(np.sin(an * 26), -0.2, 0.2) * b
    c = mixc(c, thread, 0.8 * st)
    return c, h, np.full(len(P), 0.5) + 0.05 * noise(P, 20, 4)

# ผ้าพันคอ
SCARF = {s: [(0, 1.375, -0.125), (s * 0.115, 1.385, -0.085), (s * 0.162, 1.36, 0.015), (s * 0.128, 1.29, 0.115), (s * 0.06, 1.215, 0.178), (s * 0.008, 1.165, 0.196)] for s in (1, -1)}
def smooth(pts, k=7):
    p = np.array([2 * pts[0] - pts[1], *pts, 2 * pts[-1] - pts[-2]])
    o = []
    for i in range(1, len(p) - 2):
        for u in np.arange(k) / k:
            o.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * u + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * u**2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * u**3))
    return [np.float32(v) for v in o] + [np.float32(p[-2])]
def scarf_t(P, s):
    pts = smooth([A(*p) for p in SCARF[s]])
    N = [A(0, 0.75, -0.66), A(s * 0.5, 0.75, -0.45), A(s * 0.72, 0.66, 0.2), A(s * 0.55, 0.5, 0.67), A(s * 0.3, 0.3, 0.9), A(0, 0.2, 0.98)]
    N = smooth(N)
    # เฉลี่ยท่อนใกล้เคียงแบบนุ่ม ไม่ให้ลายกระโดดตรงรอยต่อท่อน
    D, T_, K, acc = [], [], [], 0.0
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        t, _ = seg(P, a, b)
        l = np.linalg.norm(b - a)
        n = N[i] + (N[i + 1] - N[i]) * t[:, None]; n /= np.linalg.norm(n, axis=1)[:, None]
        q = P - a - t[:, None] * (b - a)
        k = (q * n).sum(1)
        D.append(np.sqrt((q * q).sum(1) + k * k * 2.2)); T_.append(acc + t * l)
        K.append((q * np.cross((b - a) / l, n)).sum(1) * s); acc += l
    D, T_, K = np.stack(D), np.stack(T_), np.stack(K)
    best = D.min(0)
    w = np.exp(-(D - best) / 0.009); w /= w.sum(0)
    return best, (w * T_).sum(0) / acc, (w * K).sum(0)
def f_scarf(P):
    d = None
    for s in (1, -1):
        dd, t, lat = scarf_t(P, s)
        w = np.interp(t, [0, 0.25, 0.5, 0.72, 0.9, 1], [0.074, 0.09, 0.102, 0.092, 0.054, 0.032])
        fold = 0.012 * bump(lat - 0.25 * w, 0.018) * ss(t, 0.2, 0.45)
        e = (dd - w) * 0.72 + fold * 0.8
        d = e if d is None else smin(d, e, 0.012)
    d = smax(d, -cap(P, (0, 1.2, -0.01), (0, 1.5, -0.005), 0.098, 0.105), 0.03)
    d = smin(d, ell(P, (0, 1.15, 0.2), (0.055, 0.046, 0.04)), 0.015)
    for a, b, r in TAILS:
        t, dd, lat = tail_t(P, a, b)
        rr = r * (0.42 + 1.25 * t) * np.clip(1 - np.clip((t - 0.42) / 0.58, 0, 1) ** 1.35, 0.0, 1) + 0.003
        d = smin(d, (dd - rr) * 0.5 + 0.004 * bump(lat, 0.008) * (1 - t), 0.01)
    return d
TAILS = [((-0.012, 1.145, 0.215), (-0.185, 1.01, 0.228), 0.047), ((0.012, 1.14, 0.215), (0.085, 0.955, 0.232), 0.04)]
def tail_t(P, a, b):
    q = P.copy(); q[:, 2] = a[2] + (P[:, 2] - a[2] - 0.0) * 2.4
    b = (b[0], b[1], a[2] + (b[2] - a[2]) * 2.4)
    t, dd = seg(q, a, b)
    u = (P[:, 0] - a[0]) * (b[1] - a[1]) - (P[:, 1] - a[1]) * (b[0] - a[0])
    return t, dd, u / np.hypot(b[0] - a[0], b[1] - a[1])
def c_scarf(P):
    x, y, z = P.T
    c = flat(P, '#ec9536')
    dl, tl, ll = scarf_t(P, 1); dr, tr, lr = scarf_t(P, -1)
    left = dl < dr
    t, lat = np.where(left, tl, tr), np.where(left, ll, lr)
    st = ss(np.sin(t * 40 + lat * 9), 0.0, 0.3) * (t < 0.9) * ss(t, 0.02, 0.06)
    c = mixc(c, rgb('#f8cf8c'), 0.75 * (left & (t < 0.9)))
    c = mixc(c, np.where(left[:, None], rgb('#fff1d6'), rgb('#c86a35')), st)
    for i, (a, b, r) in enumerate(TAILS):
        tt, dd, u = tail_t(P, a, b)
        on = (dd < r * 1.7) * (z > 0.17) * (y < 1.135) * (tt > 0.12)
        c = mixc(c, rgb('#ec9536'), on)
        if i == 0: c = mixc(c, rgb('#b85a2c'), on * ss(np.sin(tt * 26 + u * 12), 0.0, 0.3))
    return c, 0.0012 * np.sin(t * 420) + 0.0008 * noise(P, 300, 8), np.full(len(P), 0.9)
CL = (0.006, 1.152, 0.247)
def f_clasp(P):
    d = torus(P, CL, 0.036, 0.0095, rot(x=-0.25))
    d = smin(d, cap(P, (-0.028, 1.174, 0.246), (-0.084, 1.196, 0.246), 0.007), 0.006)
    return smin(d, torus(P, (-0.095, 1.201, 0.244), 0.012, 0.005, rot(x=-0.25)), 0.005)
def f_marble(P):
    return ell(P, (CL[0], CL[1], CL[2] - 0.002), (0.034, 0.034, 0.027))
def c_marble(P):
    u, v = P[:, 0] - CL[0], P[:, 1] - CL[1]
    r, a = np.hypot(u, v), np.arctan2(v, u)
    s = 0.5 + 0.5 * np.sin(a * 2 + r * 170)
    c = mixc(mixc(flat(P, '#27377e'), rgb('#45b3cf'), s), rgb('#fbe4ff'), ss(s, 0.88, 1) * 0.8)
    return c, 0 * u, np.full(len(P), 0.08)

# กระเป๋าคาดหลัง
def f_pouch(P):
    d = box(P, (0, 0.835, -0.235), (0.115, 0.07, 0.05), 0.045)
    fl = box(P, (0, 0.862, -0.247), (0.122, 0.05, 0.055), 0.04)
    d = np.minimum(d, fl)
    d = smin(d, box(P, (0, 0.812, -0.302), (0.018, 0.02, 0.01), 0.006), 0.004)
    x, y, z = P.T
    belt = np.abs(torso(P, 0.057)) - 0.007
    belt = smax(belt, np.abs(y - 0.835 + 0.02 * ss(z, -0.1, 0.1)) - 0.017, 0.008)
    belt = smax(belt, z - 0.02, 0.01)
    return np.minimum(d, belt)
def c_pouch(P):
    x, y, z = P.T
    c = mixc(flat(P, '#cf7238'), rgb('#dd8748'), 0.5 + 0.5 * noise(P, 30, 9))
    l = bump(y - 0.813, 0.004) * (z < -0.2) * (np.abs(x) < 0.118)
    c = mixc(c, rgb('#7a3a20'), 0.7 * l)
    st = bump(y - 0.827, 0.003) * ss(np.sin(x * 260), -0.2, 0.2) * (z < -0.26)
    c = mixc(c, rgb('#fbe0b0'), st)
    c = mixc(c, rgb('#f2c25c'), (1 - ss(rrect(x, y - 0.812, 0.018, 0.02, 0.005), 0, 0.002)) * (z < -0.298))
    c = mixc(c, rgb('#7a3a20'), 0.85 * (z > -0.185))
    return c, -0.003 * l, np.full(len(P), 0.5)

# ---------------------------------------------------------------- กางเกง ขา ถุงเท้า รองเท้า
def f_shorts(P):
    x, y, z = P.T
    d = smax(torso(P, 0.006), y - 0.86, 0.03)
    d = smax(d, 0.665 - y, 0.05)
    for _, s in SIDES:
        q = P - A(s * 0.118, 0, 0)
        fl = 0.1 + 0.016 * (0.76 - y) / 0.2
        lg = ell2(q[:, 0], q[:, 2], fl, fl * 1.06)
        lg = smax(lg, np.abs(y - 0.68) - 0.125, 0.03)
        lg = lg - 0.004 * np.sin(y * 60 + 3 * np.arctan2(q[:, 0], q[:, 2])) * bump(y - 0.67, 0.08)
        d = smin(d, lg, 0.035)
        cf = smax(np.abs(ell2(q[:, 0], q[:, 2], 0.109, 0.122)) - 0.013, np.abs(y - 0.577) - 0.028, 0.012)
        d = np.minimum(d, cf)
    # ร่องกลางระหว่างขา
    return smax(d, 0.004 + np.maximum(0.625 - y, 0) * 0.05 - np.abs(x) - np.maximum(y - 0.635, 0) * 4, 0.012)
def c_shorts(P):
    x, y, z = P.T
    s = np.sign(x)
    a = np.arctan2(x - s * 0.118, z)
    c = mixc(flat(P, '#9c4a2e'), rgb('#ac573a'), 0.5 + 0.5 * noise(P, 30, 11))
    cuff = 1 - ss(y, 0.6045, 0.606)
    c = mixc(c, rgb('#eb9a3e'), cuff)
    st = cuff * bump(y - 0.578, 0.007) * ss(np.sin(a * 13), 0.0, 0.2)
    c = mixc(c, rgb('#5a2d1e'), st)
    seam = bump(np.abs(x) - 0.215, 0.0) if False else bump(x, 0.004) * (y > 0.63) * (z > 0)
    c = mixc(c, rgb('#6e3423'), 0.7 * seam)
    return c, -0.003 * st - 0.003 * seam + 0.0006 * noise(P, 380, 12), np.full(len(P), 0.8)
def f_legs(P):
    d = None
    for _, s in SIDES:
        x = s * 0.118
        e = cap(P, (x, 0.68, 0), (x, 0.44, 0.004), 0.08, 0.061)
        e = smin(e, cap(P, (x, 0.44, 0.004), (x, 0.3, -0.002), 0.06, 0.045), 0.03)
        e = smin(e, ell(P, (x, 0.35, -0.02), (0.045, 0.075, 0.046)), 0.03)
        d = e if d is None else np.minimum(d, e)
    return d
def c_legs(P):
    c = flat(P, '#fbd3bd')
    c = mixc(c, rgb('#ef9a7c'), 0.4 * bump(P[:, 1] - 0.44, 0.07) * ss(P[:, 2], 0.0, 0.06))
    return c, np.zeros(len(P)), np.full(len(P), 0.55)
def f_socks(P):
    d = None
    y = P[:, 1]
    for _, s in SIDES:
        q = P - A(s * 0.118, 0, -0.004)
        r = 0.061 + 0.005 * np.sin(y * 105 + 1.5 * np.sin(np.arctan2(q[:, 0], q[:, 2]) * 2)) * (1 - ss(y, 0.325, 0.335)) + 0.006 * bump(y - 0.342, 0.02)
        e = smax(np.hypot(q[:, 0], q[:, 2]) - r, np.abs(y - 0.26) - 0.1, 0.016) * 0.85
        d = e if d is None else np.minimum(d, e)
    return d
def c_socks(P):
    a = np.arctan2(np.abs(P[:, 0]) - 0.118, P[:, 2])
    r = 0.5 + 0.5 * np.sin(a * 26)
    return mixc(flat(P, '#a9adbd'), rgb('#d3d5de'), r), 0.002 * r, np.full(len(P), 0.9)
def bootq(P):
    X = P.copy(); X[:, 0] = np.abs(P[:, 0]) - 0.137
    # ปลายเท้าแบะออกเล็กน้อย
    return X @ rot(y=0.14) / 1.09
def foot2(q, off=0.0):
    t = np.clip((q[:, 2] + 0.045) / 0.175, 0, 1)
    d = np.hypot(q[:, 0], q[:, 2] - (-0.045 + 0.175 * t))
    return d - (0.078 + 0.029 * ss(t, 0.1, 0.95)) - off
def f_boots(P):
    q = bootq(P)
    x, y, z = q.T
    sole = smax(foot2(q, 0.008), np.abs(y - 0.026) - 0.026, 0.014)
    tread = smax(foot2(q, 0.013), np.abs(y - 0.044) - 0.007, 0.006)
    sole = np.minimum(sole, tread)
    toe = ell(q, (0, 0.085, 0.112), (0.108, 0.098, 0.122))
    heel = ell(q, (0, 0.11, -0.042), (0.086, 0.11, 0.088))
    inst = cap(q, (0, 0.12, 0.09), (0, 0.23, 0.012), 0.078, 0.07)
    shaft = smax(ell2(x, z + 0.012, 0.087, 0.09), np.abs(y - 0.19) - 0.085, 0.02)
    up = smin(smin(toe, heel, 0.05), smin(inst, shaft, 0.04), 0.035)
    # ร่องหัวรองเท้า
    up = up + 0.006 * bump(z - (0.075 + 0.25 * (y - 0.1)), 0.012) * ss(y, 0.05, 0.09)
    up = smax(up, 0.04 - y, 0.01)
    up = smax(up, -smax(ell2(x, z + 0.012, 0.068, 0.07), 0.2 - y, 0.01), 0.012)
    # ลิ้นรองเท้า
    R = rot(x=-0.62)
    tongue = box(q, (0, 0.232, 0.082), (0.052, 0.062, 0.015), 0.013, R)
    up = np.minimum(up, tongue)
    d = np.minimum(up, sole)
    # สายรัดและห่วงดึงหลัง
    st = smax(np.abs(shaft) - 0.012, np.abs(y - 0.205 + z * 0.35) - 0.02, 0.008)
    st = smax(st, z - 0.045, 0.01)
    d = np.minimum(d, st)
    d = np.minimum(d, torus(q, (0, 0.262, -0.112), 0.034, 0.0085, rot(y=np.pi / 2), 0.8))
    # กรอบหัวรองเท้าโค้ง
    arch = np.abs(np.hypot(x / 0.046, np.maximum(y - 0.05, 0) / 0.056) - 1) * 0.046
    arch = np.where(y < 0.05, np.abs(np.abs(x) - 0.046), arch)
    rim = smax(np.abs(toe) - 0.013, arch - 0.0115, 0.008)
    rim = smax(smax(rim, 0.12 - z, 0.01), 0.02 - y, 0.01)
    return np.minimum(d, rim) * 1.09
def c_boots(P):
    q = bootq(P)
    x, y, z = q.T
    c = mixc(flat(P, '#e87a34'), rgb('#ef8a44'), 0.5 + 0.5 * noise(P, 24, 13))
    dark, sole = rgb('#8a3f30'), rgb('#7d3230')
    s = 1 - ss(y, 0.052, 0.054)
    c = mixc(c, sole, s)
    rr = np.hypot(x / 0.046, np.maximum(y - 0.05, 0) / 0.056)
    rr = np.where(y < 0.05, np.abs(x) / 0.046, rr)
    front = (z > 0.13)
    c = mixc(c, rgb('#6b2a26'), (1 - ss(rr, 0.8, 0.86)) * front * (y > 0.053))
    c = mixc(c, dark, ss(rr, 0.76, 0.8) * (1 - ss(rr, 1.24, 1.28)) * front * (y < 0.14) * (y > 0.053))
    shaft = ell2(x, z + 0.012, 0.087, 0.09)
    st = (np.abs(y - 0.205 + z * 0.35) < 0.021) * (shaft > 0.004) * (z < 0.045)
    c = mixc(c, dark, st)
    c = mixc(c, dark, (z < -0.113) * (y > 0.2))
    c = mixc(c, rgb('#5a2622'), ss(y, 0.272, 0.276) * (np.hypot(x, z + 0.012) < 0.083) * (z < 0.05))
    # รอยเย็บตามร่อง
    zl = 0.075 + 0.25 * (y - 0.1)
    l = bump(z - zl - 0.013, 0.004) * ss(np.sin(x * 210), -0.3, 0.1) * (y > 0.07)
    c = mixc(c, rgb('#8a3f22'), 0.8 * l)
    sl = bump(y - 0.068, 0.0035) * ss(np.sin(np.arctan2(x, z - 0.03) * 34), -0.2, 0.2) * (rr > 1.3)
    c = mixc(c, rgb('#8a3f22'), 0.6 * sl)
    # หน้าแมวบนลิ้นรองเท้า
    t = (q - A(0, 0.232, 0.082)) @ rot(x=-0.62)
    u, v, w = t.T
    cat = rrect(u, v + 0.004, 0.022, 0.018, 0.012)
    for k in (1, -1):
        e = np.maximum(np.abs(u - k * 0.0135) - 0.0085 * np.clip((0.034 - v) / 0.022, 0, 1), np.abs(v - 0.018) - 0.014)
        cat = np.minimum(cat, e)
    m = (1 - ss(cat, 0, 0.0025)) * (w > 0.006) * (np.abs(v) < 0.07) * (np.abs(w) < 0.03)
    c = mixc(c, dark, m)
    ed = bump(rrect(u, v, 0.045, 0.055, 0.012), 0.003) * (w > 0.006) * (np.abs(w) < 0.03)
    c = mixc(c, rgb('#b85a2c'), 0.7 * ed)
    return c, -0.002 * m - 0.002 * l - 0.002 * ed + 0.0005 * noise(P, 350, 14), 0.6 + 0.3 * (1 - ss(y, 0.05, 0.07))

# ---------------------------------------------------------------- มือ
def handq(P, s):
    t, _, _ = armuv(P, s)
    q = P - A(s * SH[0], SH[1], SH[2])
    u = q @ A(s * np.cos(TH), np.sin(TH), 0)  # หลังมือ
    return np.stack([t - UP - FO, u, q[:, 2]], 1) / 1.13
def f_hands(P):
    d = None
    for _, s in SIDES:
        q = handq(P, s)  # (ยาวออก, หลังมือ, หน้า)
        e = cap(q, (-0.03, 0, 0), (0.02, 0, 0), 0.036, 0.038)
        e = smin(e, ell(q, (0.052, 0.002, 0), (0.042, 0.032, 0.046)), 0.02)
        fing = None
        for i, zz in enumerate((0.034, 0.012, -0.011, -0.032)):
            L = (0.0, 0.006, 0.003, -0.008)[i]
            a, b, c = (0.08, 0.008, zz), (0.106 + L, -0.008, zz * 1.05), (0.096 + L, -0.038, zz)
            f = smin(cap(q, a, b, 0.0165, 0.0155), cap(q, b, c, 0.0155, 0.0135), 0.004)
            fing = f if fing is None else smin(fing, f, 0.005)
        e = smin(e, fing, 0.012)
        th = smin(cap(q, (0.03, -0.006, 0.036), (0.062, -0.022, 0.058), 0.0175, 0.0165), cap(q, (0.062, -0.022, 0.058), (0.088, -0.034, 0.046), 0.0165, 0.0135), 0.004)
        e = smin(e, th, 0.012)
        d = e if d is None else np.minimum(d, e)
    return d * 1.13
def c_hands(P):
    c = flat(P, '#fbd3bd')
    m = np.zeros(len(P))
    for _, s in SIDES:
        q = handq(P, s)
        m = np.maximum(m, ss(q[:, 0], 0.075, 0.115) * (P[:, 0] * s > 0))
    return mixc(c, rgb('#ee957a'), 0.4 * m), np.zeros(len(P)), np.full(len(P), 0.55)

H = W1('head')
T = W1('hat')
#      ชื่อ: (ทรง, สี, กระดูก, กล่องต่ำสุด, กล่องสูงสุด, ขนาดช่อง, สามเหลี่ยมเป้าหมาย, ช่องแต่งตัว)
PIECES = {
    'head': (f_head, c_head, w_neck, (-0.37, 1.2, -0.33), (0.37, 2.03, 0.33), 0.0065, 4400, 'skin'),
    'smile': (f_smile, paint('#7d3d2a', 0.7), H, (-0.22, 1.56, 0.1), (0.22, 1.66, 0.33), 0.003, 500, 'smile'),
    'open': (f_open, c_open, H, (-0.2, 1.54, 0.1), (0.2, 1.68, 0.33), 0.0035, 700, 'open'),
    'brow': (f_brow, paint('#b3692a', 0.8), H, (-0.22, 1.65, 0.1), (0.22, 1.75, 0.33), 0.0035, 300, 'skin'),
    'glasses': (f_glasses, paint('#5f2a1d', 0.34), H, (-0.34, 1.48, -0.05), (0.34, 1.8, 0.36), 0.0045, 2600, 'face'),
    'scalp': (f_scalp, paint('#d19148', 0.75), H, (-0.34, 1.4, -0.36), (0.34, 2.06, 0.3), 0.009, 1000, 'hair'),
    'hat': (f_hat, c_hat, T, (-0.68, 1.42, -0.74), (0.68, 2.32, 0.62), 0.0072, 6400, 'straw'),
    'band': (f_band, c_band, T, (-0.38, 1.74, -0.42), (0.38, 2.08, 0.36), 0.0055, 1800, 'straw'),
    'goggles': (f_goggles, paint('#d6d2d0', 0.24), T, (-0.46, 1.74, -0.12), (-0.1, 2.1, 0.36), 0.004, 1500, 'straw'),
    'gogglass': (f_gogglass, paint('#54423f', 0.12), T, (-0.46, 1.74, -0.12), (-0.1, 2.1, 0.36), 0.006, 400, 'straw'),
    'shirt': (f_shirt, c_shirt, w_arm, (-0.62, 0.66, -0.24), (0.62, 1.42, 0.24), 0.0062, 5000, 'vest'),
    'vest': (f_vest, c_vest, w_torso, (-0.3, 0.7, -0.27), (0.3, 1.36, 0.27), 0.0055, 6000, 'vest'),
    'scarf': (f_scarf, c_scarf, W1('chest'), (-0.31, 0.9, -0.26), (0.31, 1.52, 0.33), 0.0055, 3600, 'vest'),
    'clasp': (f_clasp, paint('#d6d2d6', 0.22), W1('chest'), (-0.13, 1.08, 0.16), (0.08, 1.24, 0.29), 0.0032, 900, 'vest'),
    'marble': (f_marble, c_marble, W1('chest'), (-0.04, 1.1, 0.18), (0.08, 1.22, 0.3), 0.004, 260, 'vest'),
    'pouch': (f_pouch, c_pouch, w_torso, (-0.3, 0.72, -0.34), (0.3, 0.95, 0.05), 0.0055, 2400, 'pouch'),
    'shorts': (f_shorts, c_shorts, w_leg, (-0.29, 0.52, -0.23), (0.29, 0.9, 0.23), 0.0058, 3200, 'legs'),
    'legs': (f_legs, c_legs, w_leg, (-0.22, 0.14, -0.12), (0.22, 0.78, 0.12), 0.0085, 1800, 'skin'),
    'socks': (f_socks, c_socks, w_leg, (-0.2, 0.14, -0.1), (0.2, 0.38, 0.1), 0.0052, 1500, 'boots'),
    'boots': (f_boots, c_boots, w_foot, (-0.32, -0.02, -0.2), (0.32, 0.36, 0.31), 0.0052, 7600, 'boots'),
    'hands': (f_hands, c_hands, w_arm, (-0.68, 0.82, -0.1), (0.68, 1.09, 0.1), 0.0046, 3600, 'skin'),
}
