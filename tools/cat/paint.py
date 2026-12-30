"""ลงลาย ความยาวขน และทิศขนของเจ้าส้ม ทุกอย่างคิดในท่ายืน"""
import numpy as np
from sdf import *
from shape import HEAD, NAMES, AT, EYE, EYE_R, bend, mouth, ear_shell

L_MAX = 1.3  # ขนยาวสุด
ORANGE, LIGHT, DARK, CREAM = '#de9840', '#efb868', '#ad5e1c', '#fffaf5'

def parts(W):
    g = lambda *n: sum(W[:, i] for i, k in enumerate(NAMES) if k.startswith(n))
    return dict(head=g('head'), ear=g('ear'), front=g('fl', 'fp'), arm=g('fu'), back=g('hl', 'hf', 'ht'), thigh=g('hu'), paw=g('fp', 'ht'), tail=g(*[f't{i}' for i in range(7)]), neck=g('neck'))

def inner_ear(P):
    q = bend(P - HEAD, 0) - (AT['earL'][0] - HEAD)
    return ear_shell(q)[1]

def color(P, N, W):
    h = P - HEAD; x, y, z = P.T; hx, hy, hz = np.abs(h[:, 0]), h[:, 1], h[:, 2]; H3 = np.stack([hx, hy, hz], 1)
    k = parts(W); n1, n2, n3 = noise(P, 0.33, 1), noise(P, 0.9, 2), noise(P, 2.6, 3)
    hd = ss(k['head'] + k['ear'], 0.35, 0.7); tail = ss(k['tail'], 0.4, 0.7); wob = n2 * 0.5 + n3 * 0.2
    c = mixc(flat(P, LIGHT), flat(P, ORANGE), np.clip(ss(y, 10, 21) * 0.7 + 0.3 + n1 * 0.3, 0, 1)) * (1 + 0.05 * n2 + 0.03 * n3)[:, None]
    # รอยแปรง: ริ้วตั้งที่ขาดเป็นท่อนๆ ท่อนข้างกันเหลื่อมกัน
    ph = z * 1.95 + np.abs(x) * 0.3 + (y - 17) * 0.22 + n1 * 3.4 + n2 * 1.5; row = np.floor((ph + np.pi / 2) / (2 * np.pi))
    girth = np.where(y > 17, 24 + np.abs(x) * -1.0 + (y - 18) * 0.2, y + 4.0)  # ระยะโอบรอบตัวโดยประมาณ
    cut = np.sin(girth * 0.8 + row * 2.4 + n1 * 3.0)
    dab = ss(np.sin(ph) + 0.35 * cut + n3 * 0.12, 0.0, 0.3) * ss(cut, -0.85, -0.55)
    s = dab * (1 - hd) * (1 - tail) * ss(y, 7, 9)
    # ขาหน้าและหลังมีริ้วขวางเหนือส่วนขาว
    lg = ss(k['front'] + k['arm'] + k['back'] + k['thigh'], 0.35, 0.65) * (1 - ss(y, 14, 17)) * (1 - tail)
    s = s * (1 - lg) + lg * ss(np.sin(y * 2.1 + z * 0.35 + n1 * 2.0) + n2 * 0.5, 0.1, 0.45) * ss(y, 8, 9)
    # แนวสันหลังเข้มกว่าข้างตัว
    c = mixc(c, flat(P, '#c9782a'), ss(y - 0.55 * np.abs(x), 21.5, 25) * (1 - hd) * (1 - tail) * 0.7)
    along = -z - 16.2
    s = np.maximum(s, ss(np.sin(along * 0.95 + np.arctan2(x, y - 21) * 0.8 + n2 * 0.9) + n1 * 0.4, 0.3, 0.65) * tail * (1 - ss(along, 17, 20)) * 0.9)
    # หัว: เส้นบนหน้าผากข้างแถบขาว และริ้วแก้มสองเส้น
    fore = ss(hy + 0.16 * hz, 2.3, 3.3)
    bars = np.maximum.reduce([bump(hx - (1.65 + 0.18 * (hy - 3)), 0.72), bump(hx - (3.3 + 0.24 * (hy - 3)), 0.7) * ss(hy, 2.6, 3.4), bump(hx, 0.5) * ss(-hz, -2.2, -1.0)])
    m = ss(bars + n3 * 0.15 + 0.2 * np.sin(hz * 1.3 + 1), 0.4, 0.7) * fore * (1 - k['ear'])
    a = hy + 0.1 * hz
    chk = np.maximum(bump(a - (0.6 + 0.16 * (hx - 4)), 0.4), bump(a + 1.35 + 0.05 * hx, 0.38)) * ss(hx, 4.0, 4.9)
    hs = np.maximum(m, ss(chk + n3 * 0.12, 0.35, 0.7) * (1 - k['ear']))
    s = s * (1 - hd) + hs * hd
    c = mixc(c, flat(P, DARK) * (1 + 0.1 * n2)[:, None], s * 0.95)
    # ขาว: หน้าครึ่งล่าง แถบกลางหน้าผาก อกฟู ท้อง ขา ปลายหาง
    muz = 1 - ss(length((H3 - A(0.9, -2.7, 5.2)) / A(3.0, 2.2, 3.4)) + wob * 0.12, 0.88, 1.08)
    jaw = 1 - ss(hy + 0.28 * hx * 0.6 + wob * 0.6 - 0.2 * hz, -3.4, -2.5)
    jaw = jaw * ss(hz + 0.4 * hx, -0.5, 1.5)
    # แถบขาว: กว้างเหนือจมูก เรียวเป็นแฉกขึ้นไปบนหน้าผาก
    bw = (0.95 + 0.3 * bump(hy - 1.4, 1.3)) * (1 - ss(hy + 0.7 * np.sin(hx * 5.5) + wob * 0.5, 2.0, 5.0)); blaze = (1 - ss(hx + wob * 0.2, bw - 0.12, bw + 0.2)) * ss(bw, 0.05, 0.2) * ss(hz, 1.0, 2.5)
    w = np.maximum.reduce([muz, jaw, blaze]) * hd * (1 - k['ear'])
    front = ss(z + 0.55 * (y - 17) * (y < 17) + wob * 1.3 - np.abs(x) * 0.85 - 1.05 * np.clip(y - 20, 0, 9), 4.2, 5.4)
    bib = front * (1 - hd) * ss(z, 3, 5)
    belly = 1 - ss(y + wob * 1.5, 12.6, 14.2)
    legs = np.maximum(ss(k['front'] + k['arm'], 0.3, 0.6) * (1 - ss(y + wob * 1.8, 7.6, 8.8)), ss(k['back'] + k['thigh'], 0.3, 0.6) * (1 - ss(y + wob * 1.8 + 0.12 * (z + 10), 8.4, 9.8)))
    limb = ss(k['front'] + k['arm'] + k['back'] + k['thigh'], 0.3, 0.6)
    tip = ss(along + wob * 1.8, 18.5, 20) * tail
    w = np.maximum.reduce([w, bib, belly * (1 - limb) * (1 - hd) * (1 - tail), legs, tip])
    c = mixc(c, mixc(flat(P, CREAM), flat(P, '#eae1dc'), np.clip(0.3 + n2 * 0.5, 0, 1)), w)
    e = (H3 - A(*EYE)) / EYE_R; ed = np.sqrt(e[:, 0] ** 2 + (e[:, 1] / 0.9) ** 2)
    c = mixc(c, flat(P, '#ffe9cc'), (1 - ss(ed, 1.05, 1.45)) * ss(hz, 3, 4.5) * 0.45 * (1 - w) * hd)
    c = mixc(c, flat(P, '#7d431c'), (1 - ss(ed - 0.1 * np.clip(e[:, 1], 0, 1), 0.9, 1.05)) * ss(hz, 3.2, 4.2) * hd * (0.15 + 0.75 * ss(e[:, 1], -0.2, 0.5)))
    q = bend(h, 0); c = mixc(c, flat(P, '#8f5f50'), (1 - ss(mouth(q), 0.0, 0.17)) * hd * 0.8)
    ie = (1 - ss(inner_ear(P), 0.2, 0.6)) * ss(k['ear'], 0.2, 0.5) * ss(hz, -2.0, -1.2) * ss(N[:, 2], -0.1, 0.25)
    c = mixc(c, mixc(flat(P, '#f39a94'), flat(P, '#f7b7a4'), ss(-hy, -5.4, -4.4)), ie)
    return np.clip(c, 0, 1)

def coat(P, N, W):
    """ความยาวขนอ่อนบนผิว และทิศที่ขนนอน ปอยใหญ่อยู่ใน tufts.py"""
    h = P - HEAD; x, y, z = P.T; hx, hy, hz = np.abs(h[:, 0]), h[:, 1], h[:, 2]
    k = parts(W); hd = ss(k['head'] + k['ear'], 0.3, 0.7); tail = ss(k['tail'], 0.3, 0.7)
    low = np.clip(k['front'] + k['back'], 0, 1)
    L = np.full(len(P), 0.75); L = L * (1 - low) + 0.34 * low; L = L * (1 - k['paw']) + 0.2 * k['paw']
    H = 0.6 - 0.32 * ss(hz, 0.5, 5.2)
    e = (np.stack([hx, hy, hz], 1) - A(*EYE)) / EYE_R; ed = np.sqrt(e[:, 0] ** 2 + (e[:, 1] / 0.9) ** 2)
    H *= np.where(hz > 2.5, 0.1 + 0.9 * ss(ed, 0.95, 1.6), 1)
    q = bend(h, 0); H *= 0.15 + 0.85 * ss(mouth(q), 0.1, 0.6)
    H *= 0.1 + 0.9 * ss(length((q - A(0, -1.15, 7.3)) / A(1.05, 0.75, 1)), 0.75, 1.3)
    ear = ss(k['ear'], 0.35, 0.7); inside = (1 - ss(inner_ear(P), -0.05, 0.35)) * ss(hz, -2.4, -0.9)
    H = H * (1 - ear) + ear * (0.26 * (1 - inside) + inside * 0.1); L = L * (1 - hd) + H * hd
    # ทิศขน
    chest = ss(z - np.abs(x) * 0.5 + 0.3 * (y - 17), 2.5, 6) * (1 - hd)
    D = np.repeat(A(0, -0.4, -1)[None], len(P), 0)
    m = lambda D, v, t: D * (1 - t)[:, None] + np.broadcast_to(v, D.shape) * t[:, None]
    D = m(D, np.stack([x * 0.035, -np.ones(len(P)), np.full(len(P), 0.1)], 1), chest)
    D = m(D, A(0, -1, -0.25), np.clip(low + k['arm'] * 0.8 + k['thigh'] * 0.7, 0, 1)); D = m(D, A(0, -0.5, 1), np.clip(k['paw'], 0, 1)); D = m(D, A(0, 0, -1), tail)
    r = h - A(0, -0.6, 6.0); r = r / (length(r)[:, None] + 1e-6); r[:, 1] -= 0.5 * ss(hx, 2.5, 5) * (1 - ss(hy, 0, 3))
    r = m(r, np.stack([np.sign(h[:, 0]) * 0.1, np.ones(len(P)), -0.2 * np.ones(len(P))], 1), ear); D = m(D, r, hd); D = m(D, np.stack([np.sign(h[:, 0]) * 0.3, -0.8 * np.ones(len(P)), -0.5 * np.ones(len(P))], 1), hd * ss(hx, 3.0, 4.2) * (1 - ss(hy, 0, 2)) * (1 - ss(hz, 1.5, 3.5)) * (1 - ear))
    D = D - N * (D * N).sum(1)[:, None]
    return np.clip(L, 0.05, L_MAX), D / (length(D)[:, None] + 1e-6)
