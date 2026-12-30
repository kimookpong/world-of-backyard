"""ปอยขนปั้นของเจ้าส้ม: กลีบหนาปลายแหลมเรียงซ้อนตามแนวขน อกฟู แก้ม ท้อง ก้น และหางพู่
แต่ละปอยยึดกับจุดบนผิวจุดเดียว จึงขยับตามกระดูกและทรงเฉพาะท่าได้โดยไม่ยืด"""
import gzip, json, os, struct
import numpy as np
import paint, shape
from sculpt import grad
from sdf import *

R = np.random.default_rng(11)
RINGS = np.array([0.0, 0.22, 0.48, 0.74, 0.92]); WIDE = np.array([0.8, 1.0, 0.84, 0.5, 0.2])

def plan(P, N, W):
    """ความยาว ครึ่งความกว้าง การยกตัว ระยะห่าง และการห้อยของปอย ณ จุดนั้น ยาว 0 = ไม่มีปอย"""
    h = P - shape.HEAD; x, y, z = P.T; hx, hy, hz = np.abs(h[:, 0]), h[:, 1], h[:, 2]; k = paint.parts(W)
    n = len(P); hd = k['head'] + k['ear'] > 0.5; tail = k['tail'] > 0.5; ax = np.abs(x)
    L, B, F, S, G = np.full(n, 3.2), np.full(n, 1.0), np.full(n, 0.07), np.full(n, 2.5), np.full(n, 0.0)
    def put(m, l, b, f, s, g=0.0):
        for a, v in ((L, l), (B, b), (F, f), (S, s), (G, g)): a[m] = np.broadcast_to(v, n)[m]
    limb = k['front'] + k['back']; up = k['arm'] + k['thigh']
    put((up > 0.4), 2.9, 0.95, 0.09, 2.2)
    put((k['thigh'] > 0.3) & (N[:, 2] < 0.1), 3.4, 1.0, 0.24, 1.9, 0.1)
    put((y < 14) & (N[:, 1] < -0.2) & (up < 0.5), 3.2, 1.0, 0.5, 2.0, 0.5)
    ruff = (z - ax * 0.45 + 0.3 * (y - 17) > 3.6) & ~hd
    put(ruff, 4.2 + 1.6 * ss(z, 6, 12), 1.35, 0.34 - 0.2 * ss(ax, 3.2, 5.5), 1.85 + 0.5 * ss(ax, 3.5, 5.5), 0.12)
    put(tail, 4.0 + 1.8 * ss(-z, 20, 34), 1.0, 0.36, 1.4)
    put(limb > 0.45, 0, 1, 0, 9)
    # หัว: แก้มฟู ท้ายทอย และกระหม่อมเล็กน้อย
    put(hd, 0, 1, 0, 9)
    put(hd & (hx > 3.4) & (hy < 1.2) & (hz < 3.2) & (k['ear'] < 0.1), 2.6 + 1.5 * ss(-hz, -2.6, -0.4), 0.72 + 0.18 * ss(-hz, -2.6, -0.4), 0.1 + 0.26 * ss(-hz, -2.8, 0), 1.0, 0.04)
    put(hd & (hz < -0.5) & (hy > -5) & ((hx <= 3.6) | (hy >= 0.8)) & (k['ear'] < 0.1), 2.4, 0.9, 0.09, 2.1)
    put(hd & (hy < -3.6) & (hz < 3.4), 1.9, 0.9, 0.16, 1.4, 0.05)
    # เว้นแนวปลอกคอ
    u = (P - np.array(shape.COL)) @ np.array(shape.AX); neck = ~hd & (u > -0.7) & (y > 17) & (z > 1); put(neck & (u >= 1.7), np.clip(u - 0.3, 1.4, 3.2), 0.95, 0.14, 1.5); band = neck & (u < 1.7); put(band, 4.4, 1.2, 0.3, 1.5, 0.12)
    return L, B, F, S, G, band * 1.0

def scatter(v, tri, nor, W4):
    """จุดโคนปอยกระจายห่างกันตามที่กำหนด คืนสามเหลี่ยมและน้ำหนักในสามเหลี่ยม"""
    a, b, c = v[tri[:, 0]], v[tri[:, 1]], v[tri[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    m = 26000; t = R.choice(len(tri), m, p=ar / ar.sum()); r1, r2 = np.sqrt(R.random(m)), R.random(m)
    w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1).astype(np.float32); mix = lambda A_: (A_[tri[t]] * w[:, :, None]).sum(1)
    P, N, WW = mix(v), mix(nor), mix(W4); L, B_, F, S, G, J = plan(P, N, WW); keep = []; cell = {}
    for i in np.nonzero(L > 0)[0]:
        q = tuple((P[i] // 1.6).astype(int)); near = [j for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for j in cell.get((q[0] + dx, q[1] + dy, q[2] + dz), ())]
        if all(((P[i] - P[j]) ** 2).sum() > S[i] ** 2 for j in near): keep.append(i); cell.setdefault(q, []).append(i)
    keep = np.array(keep); return t[keep], w[keep], [a[keep] for a in (L, B_, F, G, J)]

def turn(a, b):
    """เมทริกซ์หมุนจากทิศ a ไป b"""
    c = np.cross(a, b); d = (a * b).sum(1); K = np.zeros((len(a), 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 2] = -c[:, 2], c[:, 1], -c[:, 0]; K -= K.transpose(0, 2, 1)
    return np.eye(3) + K + K @ K / (1 + np.maximum(d, -0.9))[:, None, None]

def build(out, f, v, tri, nor, W, W4, fixes, say):
    t, bw, (L, Bw, F, G, J) = scatter(v, tri, nor, W4); twin = np.nonzero(F > 0.15)[0]; many_ = np.concatenate([np.arange(len(t)), twin]); first = len(t); t, bw, L, Bw, F, G, J = (a[many_] for a in (t, bw, L, Bw, F, G, J)); L[first:] *= 0.72; Bw[first:] *= 0.62; F[first:] *= 1.25
    od = np.argsort(J, kind='stable'); t, bw, L, Bw, F, G, J = (a[od] for a in (t, bw, L, Bw, F, G, J)); second = od >= first
    n = len(t); mix = lambda A_: (A_[tri[t]] * bw[:, :, None]).sum(1).astype(np.float32)
    P, N, w4 = mix(v), mix(nor), mix(W4); N /= length(N)[:, None]; _, D = paint.coat(P, N, w4)
    L = L * R.uniform(0.75, 1.2, n); Bw = Bw * R.uniform(0.8, 1.15, n); F = F * R.uniform(0.75, 1.3, n)
    s = np.cross(N, D); ang = R.normal(0, 0.17, n)[:, None]; ang[second] += R.choice([-0.38, 0.38], second.sum())[:, None]; D = D * np.cos(ang) + s * np.sin(ang); s = np.cross(N, D); curl = R.normal(0, 0.16, n); roll = R.normal(0, 0.16, n)[:, None]
    hug = np.where(F > 0.25, 0.35, 0.9)[:, None]; C = []; flatp = P.copy(); prev = 0.0
    for a in RINGS.tolist() + [1.0]:
        st = P + D * (L * a)[:, None] + s * (curl * L * a * a)[:, None]
        flatp = flatp + D * (L * (a - prev))[:, None]; prev = a
        for _ in range(2): flatp = flatp - grad(f, flatp.astype(np.float32), 0.1) * np.clip(f(flatp.astype(np.float32)), -1.5, 1.5)[:, None]
        base = st * (1 - hug) + (flatp + s * (curl * L * a * a)[:, None]) * hug
        c = base + N * (F * L * (a * 1.55 - 0.75 * a * a) - 0.32 * (1 - a) ** 2 + 0.06)[:, None]; c[:, 1] -= G * L * a * a; C.append(c)
    C = np.stack(C, 1); V, NN, TT = [], [], []
    for i, a in enumerate(RINGS):
        d = C[:, i + 1] - C[:, max(i - 1, 0)]; d /= length(d)[:, None]; sd = np.cross(N, d); sd /= length(sd)[:, None] + 1e-6; up = np.cross(d, sd); sd, up = sd + up * roll, up - sd * roll
        b = (Bw * WIDE[i])[:, None]; th = b * 0.3
        for p, q in ((-sd * b - up * th * 0.35, -sd * 0.75 + up * 0.35), (up * th, up), (sd * b - up * th * 0.35, sd * 0.75 + up * 0.35), (-up * th * 0.9, -up)):
            V.append(C[:, i] + p); NN.append(q); TT.append(np.full(n, a))
    V.append(C[:, 5]); NN.append(N * 0.6 + (C[:, 5] - C[:, 4]) / length(C[:, 5] - C[:, 4])[:, None]); TT.append(np.ones(n))
    V, NN, TT = np.stack(V, 1), np.stack(NN, 1), np.stack(TT, 1); K = V.shape[1]
    # แสงนุ่มแบบภาพปั้น: เอาทิศผิวตัวมาปนกับทิศของปอย
    NN = NN / np.linalg.norm(NN, axis=2, keepdims=True); NN = NN * 0.26 + N[:, None] * 0.74; NN /= np.linalg.norm(NN, axis=2, keepdims=True)
    # สีตามลายบนผิวใต้ปอย โคนเข้ม ปลายสว่าง
    j = np.array([0.1, 0.3, 0.5, 0.62, 0.7, 0.75])[np.minimum(np.arange(K) // 4, 5)]
    Q = (P[:, None] + D[:, None] * (L[:, None] * j)[:, :, None]).reshape(-1, 3).astype(np.float32)
    for _ in range(2): Q = Q - grad(f, Q, 0.1) * np.clip(f(Q), -1.5, 1.5)[:, None]
    col = paint.color(Q, np.repeat(N, K, 0), np.repeat(w4, K, 0)).reshape(n, K, 3)
    col = col * (1 - (0.08 + 0.4 * np.minimum(F, 0.4))[:, None] * (1 - TT ** 0.7) + 0.03)[..., None] ** np.array([0.8, 1.0, 1.15]) * R.uniform(0.97, 1.03, n)[:, None, None]; col = np.clip(col + (1 - col) * (0.06 * TT ** 3)[..., None], 0, 1)
    q = []
    for r in range(4):
        for i in range(4): a, b, c, d = r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + i, r * 4 + 4 + (i + 1) % 4; q += [a, b, c, b, d, c]
    for i in range(4): q += [16 + i, 16 + (i + 1) % 4, 20]
    idx = (np.array(q)[None] + np.arange(n)[:, None] * K).ravel(); e1, e2 = V.reshape(-1, 3)[idx.reshape(-1, 3)[:, 1]] - V.reshape(-1, 3)[idx.reshape(-1, 3)[:, 0]], V.reshape(-1, 3)[idx.reshape(-1, 3)[:, 2]] - V.reshape(-1, 3)[idx.reshape(-1, 3)[:, 0]]
    if (np.cross(e1, e2) * NN.reshape(-1, 3)[idx.reshape(-1, 3)[:, 0]]).sum() < 0: idx = idx.reshape(-1, 3)[:, ::-1].ravel()
    top = np.argsort(-w4, 1)[:, :4]; ww = np.take_along_axis(w4, top, 1); ww /= ww.sum(1, keepdims=True); w8 = np.round(ww * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    FX = []
    for dv, dn in fixes:
        root, to = mix(dv), N + mix(dn); to /= length(to)[:, None] + 1e-6; T = turn(N, to); off = V - P[:, None]
        FX.append((root[:, None] + np.einsum('nij,nkj->nki', T, off) - off, np.einsum('nij,nkj->nki', T, NN) - NN))
    lo = V.reshape(-1, 3).min(0); ext = float((V.reshape(-1, 3).max(0) - lo).max()); far = float(max(np.abs(a).max() for a, _ in FX)); M = n * K
    p4 = lambda a, k: np.concatenate([a.reshape(M, 3), np.zeros((M, 1)) + k], 1)
    js = json.dumps(dict(verts=M, index=len(idx), bare=int((J < 0.5).sum()) * len(q), lo=lo.tolist(), ext=ext, far=far), separators=(',', ':')).encode(); js += b' ' * (-(len(js) + 4) % 4)
    b = [struct.pack('<I', len(js)), js, np.round(p4((V - lo) / ext, 0) * 65535).astype(np.uint16).tobytes()]
    b += [np.round(p4(a / far, 0) * 32767).astype(np.int16).tobytes() for a, _ in FX]
    b += [np.round(p4(NN, 0) * 127).astype(np.int8).tobytes()] + [np.clip(np.round(p4(a, 0) * 63), -127, 127).astype(np.int8).tobytes() for _, a in FX]
    b += [np.round(p4(col, 1) * 255).astype(np.uint8).tobytes(), np.repeat(top, K, 0).astype(np.uint8).tobytes(), np.repeat(w8, K, 0).astype(np.uint8).tobytes(), idx.astype(np.uint16).tobytes()]
    data = gzip.compress(b''.join(b), 9, mtime=0); open(os.path.join(out, 'tufts.mesh'), 'wb').write(data); say('ปอยขน', n, 'ปอย', M, 'จุด', len(idx) // 3, 'สามเหลี่ยม', len(data) // 1024, 'KB')
