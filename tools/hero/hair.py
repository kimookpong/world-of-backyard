"""ปอยผม: แต่ละปอยเป็นแถบโค้งปลายแหลมที่ไหลไปตามผิวหัว"""
import numpy as np
from sdf import *
from parts import HC, HR, HATC, HATR

def lock(a0, e0, a1, e1, w, th, lift=0.0, tip=0.0, curl=0.0, n=14, m=8, seed=0, e_mid=0.0):
    """มุมราบ (0 = หน้า, + = ซ้ายของตัว) และมุมเงย จากโคนถึงปลาย"""
    t = np.linspace(0, 1, n)
    az = a0 + (a1 - a0) * (t ** 1.25)
    el = e0 + (e1 - e0) * t + e_mid * np.sin(np.pi * t)
    lift_t = lift * np.sin(np.pi * np.minimum(t * 0.9, 1)) + tip * t ** 2.5
    d = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], 1)
    c = HC + d * HR * (1 + lift_t)[:, None] / np.sqrt((d ** 2).sum(1))[:, None]
    c[:, 0] += curl * t ** 3
    return loft(c, d, t, w, th, m, seed)

def loft(c, d, t, w, th, m, seed):
    """ขึงแถบผมตามแนวเส้น c ที่มีด้านนอกหันไปทาง d"""
    n = len(c)
    tan = np.gradient(c, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]
    nor = d - (d * tan).sum(1)[:, None] * tan; nor /= np.linalg.norm(nor, axis=1)[:, None]
    bi = np.cross(tan, nor)
    ww = w * np.minimum(1, 0.6 + 1.6 * t) * np.clip(1 - np.clip((t - 0.4) / 0.6, 0, 1) ** 1.8, 0, 1) ** 0.8
    tt = th * np.minimum(1, 0.7 + t) * np.clip(1 - t ** 2.2, 0.02, 1)
    ph = np.linspace(0, 2 * np.pi, m, endpoint=False)
    V, U = [], []
    r = np.random.RandomState(seed)
    for i in range(n):
        for j, p in enumerate(ph):
            x, y = np.cos(p), np.sin(p)
            V.append(c[i] + bi[i] * ww[i] * x + nor[i] * tt[i] * y * (1 if y > 0 else 0.5))
            U.append((x, t[i], seed))
    F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(n - 1) for j in range(m)]
    F.append(tuple(range(m))[::-1]); F.append(tuple((n - 1) * m + j for j in range(m)))
    # ส่วนที่อยู่ในหมวกต้องไม่ทะลุออกมา
    V = np.array(V)
    q = (V - HATC) @ HATR
    rr = np.hypot(q[:, 0], q[:, 2]) + 1e-6
    k = 1 - (1 - np.minimum(1, 0.268 / rr)) * ss(q[:, 1], -0.09, -0.01)
    q[:, 0] *= k; q[:, 2] *= k
    q[:, 1] = np.minimum(q[:, 1], 0.12)
    return q @ HATR.T + HATC, F, np.array(U)

PART = 0.42  # แสกอยู่ค่อนไปทางซ้ายของตัว
def bag(start):
    L = []
    return L, lambda *a, f=lock, **k: L.append(f(*a, seed=start + len(L), **k))

def front():
    """หน้าม้าและจอน ใช้ร่วมกันทุกทรง"""
    L, add = bag(0)
    part = PART
    # ชั้นล่างของหน้าม้า: แผ่นกว้างซ้อนกัน ปัดจากแสกไปทางขวา
    for i, (a, e) in enumerate([(-1.08, -0.3), (-0.88, -0.24), (-0.68, -0.13), (-0.5, -0.17), (-0.31, -0.06), (-0.13, -0.1), (0.05, 0.02), (0.18, 0.1)]):
        add(part - 0.07 * i * 0.6, 1.0, a, e, 0.094, 0.022, lift=0.05 + 0.014 * (i % 2), e_mid=0.3, tip=0.02)
    # ชั้นบน: เส้นเรียวยาว
    for i, (a, e, w) in enumerate([(-0.95, -0.16, 0.075), (-0.66, -0.3, 0.06), (-0.42, 0.0, 0.075), (-0.16, -0.2, 0.05)]):
        add(part - 0.07 * i, 1.05, a, e, w, 0.02, lift=0.09, e_mid=0.34, tip=0.035)
    # อีกฝั่งของแสก
    for i, (a, e) in enumerate([(0.42, 0.06), (0.6, -0.08), (0.8, -0.2), (1.0, -0.32)]):
        add(part + 0.05 * i, 1.0, a, e, 0.075, 0.02, lift=0.055, e_mid=0.25, tip=0.02)
    for i, (a, e, w) in enumerate([(0.5, -0.16, 0.034), (0.71, 0.02, 0.046), (0.92, -0.14, 0.046)]):
        add(part + 0.08 * i, 1.05, a, e, w, 0.016, lift=0.09, e_mid=0.28, tip=0.03)
    for s in (1, -1):
        # จอนหน้าหู แล้วเส้นที่พาดเหนือหู
        for k, (a, e, w) in enumerate([(1.14, -0.5, 0.04), (1.22, -0.28, 0.046), (1.05, -0.38, 0.03)]):
            add(s * 0.95, 0.85, s * a, e, w, 0.017, lift=0.05 + 0.018 * k, tip=0.03, e_mid=0.1)
        for k, (a0, a, e, w) in enumerate([(1.2, 1.52, -0.05, 0.06), (1.5, 1.82, -0.1, 0.06), (1.35, 1.7, 0.02, 0.055)]):
            add(s * a0, 0.85, s * a, e, w, 0.018, lift=0.065 + 0.015 * k, tip=0.08, e_mid=0.08)
    return L

def short():
    """ด้านหลังสั้นฟู"""
    L, add = bag(30)
    for s in (1, -1):
        # ปอยยาวหลังหู งอนออกข้างคอ
        for k, (a, e, w, c) in enumerate([(2.02, -1.0, 0.055, 0.07), (2.2, -1.12, 0.055, 0.045), (1.95, -0.82, 0.042, 0.075), (2.36, -0.98, 0.05, 0.05)]):
            add(s * (a - 0.1), 0.6, s * a, e, w, 0.02, lift=0.04 + 0.02 * k, tip=0.14, curl=s * c, e_mid=0.04)
    span = 2 * np.pi - 4.3
    for i in range(9):
        a = 2.15 + span * i / 8
        add(a, 0.7, a + 0.2 * np.sin(i * 1.7 + 0.5), -1.08 + 0.12 * np.sin(i * 2.4), 0.082, 0.022, lift=0.03, tip=0.12, curl=0.03 * np.sin(a))
    for i in range(9):
        a = 2.05 + (2 * np.pi - 4.1) * (i + 0.5) / 9
        add(a, 0.74, a + 0.26 * np.sin(i * 2.1), -0.86 + 0.16 * np.sin(i * 1.9), 0.07, 0.019, lift=0.06, tip=0.17, curl=0.03 * np.sin(a))
    for i in range(9):
        a = 1.98 + (2 * np.pi - 3.96) * i / 8
        add(a, 0.78, a - 0.24 * np.sin(i * 1.3), -0.5 + 0.16 * np.sin(i * 2.7), 0.06, 0.017, lift=0.09, tip=0.18, curl=0.02 * np.sin(a))
    return L

def braided():
    """ด้านหลังหวีเรียบแสกกลาง รวบไปหาเปียสองข้าง"""
    L, add = bag(70)
    for s in (1, -1):
        for i in range(7):
            u = i / 6
            add(s * (np.pi - 0.02 - 0.16 * u), 0.95 - 1.5 * u, s * (1.95 - 0.12 * u), -0.42 - 0.42 * u, 0.075, 0.02, lift=0.035 + 0.01 * (i % 2), e_mid=0.1 - 0.16 * u, tip=0.03)
        for i in range(3):
            add(s * (1.5 + 0.2 * i), 0.8, s * (1.86 + 0.06 * i), -0.6, 0.06, 0.018, lift=0.05 + 0.012 * i, tip=0.05, e_mid=0.05)
    return L

def hang(az, drop, w, th, out=0.0, wave=0.0, ph=0.0, lift=0.0, n=18, m=8, seed=0):
    """ปอยที่ไหลตามหัวแล้วทิ้งตัวลงหลัง"""
    t = np.linspace(0, 1, n)
    on = 0.42
    el = 0.75 - 1.0 * np.minimum(t / on, 1)
    d = np.stack([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)], 1)
    c = HC + d * HR * (1 + lift) / np.sqrt((d ** 2).sum(1))[:, None]
    k = np.maximum(t - on, 0) / (1 - on)
    side = A(np.sin(az), 0, np.cos(az))
    c[:, 1] -= drop * k
    c += side * (out * k ** 1.3 - 0.028 * np.sin(np.pi * np.minimum(k * 1.6, 1)))[:, None]
    c += np.cross(side, A(0, 1, 0)) * (wave * np.sin(k * 7 + ph) * k)[:, None]
    d[k > 0] = side
    return loft(c, d, t, w, th, m, seed)

def longer():
    """ยาวถึงกลางหลัง ปลายหยักศก"""
    L, add = bag(110)
    span = 2 * np.pi - 3.7
    for j, (n, lift, drop, w) in enumerate(((10, 0.02, 0.44, 0.088), (9, 0.06, 0.5, 0.078), (8, 0.1, 0.4, 0.066))):
        for i in range(n):
            a = 1.85 + span * (i + 0.5 * (j % 2)) / (n - 1 + (j % 2))
            add(a, drop - 0.1 * np.abs(np.sin(a)) + 0.05 * np.sin(i * 2.3 + j), w, 0.021, out=0.035 + 0.02 * j, wave=0.022, ph=i * 1.3 + j, lift=lift, f=hang)
    return L

SETS = {'locks': (front, 'hair'), 'locksShort': (short, 'short'), 'locksBraid': (braided, 'braid'), 'locksLong': (longer, 'long')}
def w_locks(P):
    k = ss(P[:, 1], 1.1, 1.42)
    return {'head': k, 'chest': 1 - k}

def c_hair(u, t, seed, P):
    """u ขวางปอย -1..1, t ตามยาว: เส้นผมเป็นริ้วยาวละเอียด ไม่ใช่ร่องลึก"""
    k = seed * 1.7
    w = u * (1 - 0.35 * t)
    s = 0.5 + 0.5 * np.sin(w * 9 + k)
    f = 0.5 + 0.5 * np.sin(w * 27 + k * 2 + 0.8 * np.sin(t * 4 + k))
    tone = 0.5 + 0.5 * np.sin(seed * 5.3)
    c = mixc(flat(P, '#ec9a30'), rgb('#f3aa44'), tone)
    c = mixc(c, rgb('#cf8128'), 0.34 * (1 - ss(s, 0.0, 0.7)) + 0.1 * ss(f, 0.55, 1))
    c = mixc(c, rgb('#ffd07a'), 0.35 * ss(s, 0.7, 1.0) * ss(t, 0.15, 0.5))
    c = mixc(c, rgb('#c26e22'), 0.45 * (1 - ss(t, 0.1, 0.55)))
    return c, 0.0011 * ss(s, 0, 0.7) + 0.0005 * f, np.full(len(P), 0.6)
