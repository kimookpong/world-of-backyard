"""รูปทรงของเจ้าส้ม: ก้อนที่ติดกับกระดูก รวมกันแบบเนียน ขยับกระดูกแล้วคำนวณทรงใหม่ได้ทุกท่า
พิกัดเกม: x ซ้าย y ขึ้น z หน้า หน่วยเซนติเมตร"""
import json, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hero'))
from sdf import *

RIG = json.load(open(os.environ['POSES']))
NAMES = [b['n'] for b in RIG['bones']]
AT = {b['n']: (np.array(b['a'], np.float32), np.array(b['b'], np.float32)) for b in RIG['bones']}
HEAD = AT['head'][0]
AX = A(0, 0.803, 0.596); COL = A(0, 23.4, 9.95)  # แนวแกนคอและกลางปลอกคอในท่ายืน
EYE = (2.62, 0.45, 3.98)  # เทียบกลางหัว
EYE_R = 1.38

def bend(P, x):  # ใช้ด้านซ้ายแทนสองข้าง
    Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0]); return Q

# ---------- หัว (พิกัดเทียบกลางหัว) ----------
def skull(P):
    Q = bend(P, 0)
    d = ell(P, (0, 0.7, -0.5), (6.7, 5.9, 6.0))
    d = smin(d, ell(Q, (3.7, -1.8, 1.3), (3.2, 2.9, 3.4)), 2.2)       # แก้มฟู
    d = smin(d, ell(P, (0, 1.6, 3.1), (3.4, 2.7, 2.2)), 1.8)            # หน้าผาก
    d = smin(d, ell(P, (0, -0.4, 5.05), (1.4, 2.1, 1.75), rot(x=-0.25)), 1.5)  # สันจมูก
    d = smin(d, ell(P, (0, -3.0, 4.95), (2.1, 1.3, 1.75)), 1.0)        # คาง
    d = smin(d, ell(Q, (1.12, -2.05, 5.65), (1.6, 1.22, 1.5)), 0.55)     # แก้มหนวด
    # เบ้าตา: เว้าตื้นรอบตา แล้วเจาะช่องทรงอัลมอนด์
    d = smax(d, -ell(Q, (2.65, 0.45, 6.2), (1.8, 1.6, 1.0), rot(y=0.26)), 1.1)
    d = smax(d, -ell(Q, (2.64, 0.44, 5.4), (1.28, 1.12, 3.0), rot(y=0.22, z=0.16)), 0.28)
    # ปาก: ร่องใต้จมูกแล้วโค้งขึ้นสองข้าง
    d = smax(d, -mouth(Q), 0.16)
    return d

def mouth(Q):
    pts = [(0, -1.55, 7.1), (0, -2.3, 7.1), (0.5, -2.88, 6.95), (1.25, -3.02, 6.5), (2.0, -2.72, 5.9)]
    return many(smin, 0.05, *[cap(Q, a, b, 0.1, 0.1) for a, b in zip(pts, pts[1:])])

def ear_shell(P):
    """P เทียบจุดหมุนหูข้างซ้าย"""
    R = rot(y=0.5, z=-0.3, x=-0.12)
    q = P @ R
    def cone(q, w, t, top, bot):
        # กรวยแบนปลายมน กว้าง w หนา t
        u = np.clip((q[:, 1] - bot) / (top - bot), 0, 1)
        r = (1 - u) ** 0.82
        x, z = q[:, 0] / (w * r + 0.22), (q[:, 2] + 0.0) / (t * r + 0.2)
        k = np.sqrt(x * x + z * z)
        side = (k - 1) * np.minimum(w * r + 0.22, t * r + 0.2)
        return np.maximum(side, np.maximum(q[:, 1] - top, bot - q[:, 1]))
    out = cone(q, 3.5, 1.5, 5.3, -2.4)
    hole = cone(q - A(0, 0.15, 1.3), 2.85, 1.6, 4.6, -0.5)
    return smax(out, -hole, 0.35), hole

# ---------- ก้อนของแต่ละกระดูก: (กลุ่ม, กระดูก, ฟังก์ชันในพิกัดท่ายืน) ----------
PR = []
TAIL_R = [2.0, 2.2, 2.6, 3.0, 3.3, 3.4, 3.1, 1.8]  # หางพู่ ใหญ่ขึ้นไปทางปลาย
add = lambda g, b, f: PR.append((g, b, f))
E_ = lambda c, r, R=None: (lambda P: ell(P, c, r, R))
C_ = lambda a, b, r0, r1: (lambda P: cap(P, a, b, r0, r1))
add('torso', 'hips', E_((0, 18.6, -10.4), (6.5, 7.2, 6.9)))
add('torso', 'hips', C_((0, 18.6, -9), (0, 18.0, -1.8), 6.6, 6.9))
add('torso', 'chest', C_((0, 18.0, -1.8), (0, 18.4, 5.6), 6.9, 6.7))
add('torso', 'chest', E_((0, 18.4, 6.2), (5.7, 7.2, 6.0)))
add('torso', 'chest', E_((0, 18.4, 10.0), (5.7, 6.9, 4.7)))
add('torso', 'neck', C_((0, 21.4, 8.4), (0, 27.2, 12.7), 5.9, 5.5))
add('head', 'head', lambda P: skull(P - HEAD))
for s, k in ((1, 'L'), (-1, 'R')):
    m = lambda f, s=s: (lambda P: f(P * A(s, 1, 1)))
    a = {n[:-1]: AT[n[:-1] + 'L'] for n in NAMES if n.endswith('L')}
    add('head', 'ear' + k, m(lambda P: ear_shell(P - AT['earL'][0])[0]))
    add('arm' + k, 'fu' + k, m(E_((3.7, 15.2, 7.0), (2.7, 4.6, 3.5))))
    add('arm' + k, 'fu' + k, m(C_(a['fu'][0], a['fu'][1], 3.3, 2.7)))
    add('arm' + k, 'fl' + k, m(C_(a['fl'][0], a['fl'][1], 2.65, 2.1)))
    add('arm' + k, 'fp' + k, m(E_((3.9, 1.85, 8.7), (2.2, 1.85, 2.5))))
    for x, z in ((-1.25, 10.35), (-0.45, 10.85), (0.45, 10.85), (1.25, 10.35)):
        add('toeF' + k, 'fp' + k, m(E_((3.9 + x, 1.05, z), (0.66, 0.95, 1.15))))
    add('leg' + k, 'hu' + k, m(E_((4.5, 14.2, -8.9), (3.6, 6.2, 6.4), rot(x=-0.3))))
    add('leg' + k, 'hu' + k, m(C_(a['hu'][0], a['hu'][1], 4.0, 2.5)))
    add('leg' + k, 'hl' + k, m(C_(a['hl'][0], a['hl'][1], 2.6, 2.0)))
    add('leg' + k, 'hf' + k, m(C_(a['hf'][0], a['hf'][1], 2.0, 1.95)))
    add('leg' + k, 'ht' + k, m(E_((4.9, 1.65, -9.9), (2.15, 1.65, 2.45))))
    for x, z in ((-1.2, -8.35), (-0.43, -7.85), (0.43, -7.85), (1.2, -8.35)):
        add('toeB' + k, 'ht' + k, m(E_((4.9 + x, 0.98, z), (0.64, 0.9, 1.1))))
for i in range(7):
    a0, b0 = AT[f't{i}']
    add('tail', f't{i}', C_(a0, b0, TAIL_R[i], TAIL_R[i + 1]))

# ก้อนเสริมที่มีเฉพาะบางท่า พิกัดของท่านั้นเลย
EXTRA = {
    'sit': [
        ('torso', E_((0, 9.2, -5.2), (7.3, 8.3, 6.6), rot(x=0.35))),    # ก้นและพุงนั่ง
        ('torso', E_((0, 16.6, 4.4), (5.2, 6.4, 4.3), rot(x=0.15))),    # อกตั้ง
    ] + [('leg' + k, E_((6.0 * s, 6.6, -1.6), (2.9, 5.5, 5.6), rot(x=-0.5))) for s, k in ((1, 'L'), (-1, 'R'))],
    'loaf': [
        ('torso', E_((0, 7.6, -6.5), (7.9, 7.4, 8.2))),
        ('torso', E_((0, 7.4, 4), (6.6, 6.9, 6.2))),
    ] + [('leg' + k, E_((6.3 * s, 5.6, -4.0), (2.7, 4.7, 5.6), rot(x=-0.8))) for s, k in ((1, 'L'), (-1, 'R'))],
    'stalk': [('torso', E_((0, 11.6, -1.5), (5.9, 5.8, 8.5)))],
    'peek': [],
}
BLEND = {'torso': 4.2, 'head': 1.1, 'armL': 1.8, 'armR': 1.8, 'legL': 2.2, 'legR': 2.2, 'tail': 0.12, 'toeFL': 0.18, 'toeFR': 0.18, 'toeBL': 0.18, 'toeBR': 0.18}

def field(pose):
    """สนามระยะของแมวในท่านั้น"""
    M = {n: np.array(m, np.float32) for n, m in zip(NAMES, RIG['poses'][pose])}
    def f(P):
        local_ = {}
        def at(b):
            if b not in local_:
                m = M[b]; local_[b] = ((P - m[:, 3]) @ m[:, :3]).astype(np.float32)
            return local_[b]
        g = {}
        for grp, b, fn in PR:
            d = fn(at(b)); g[grp] = d if grp not in g else smin(g[grp], d, BLEND[grp])
        for grp, fn in EXTRA.get(pose, []): g[grp] = smin(g[grp], fn(P), BLEND[grp])
        d = smin(g['torso'], g['tail'], 1.6)
        for k in 'LR':
            d = smin(d, smin(g['arm' + k], g['toeF' + k], 0.35), 1.5)
            d = smin(d, smin(g['leg' + k], g['toeB' + k], 0.35), 3.0)
        return smin(d, g['head'], 1.6)
    return f

def weights(P):
    """น้ำหนักกระดูกในท่ายืน"""
    W = np.zeros((len(P), len(NAMES)), np.float32)
    for grp, b, fn in PR:
        i = NAMES.index(b); W[:, i] = np.maximum(W[:, i], np.exp(-np.maximum(fn(P), 0) * 1.05))
    W = W ** 2
    return W / W.sum(1, keepdims=True)
