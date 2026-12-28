"""เครื่องมือปั้นแบบสนามระยะ: ทุกฟังก์ชันรับจุด P (N,3) ในพิกัดเกม (x ซ้ายของตัวละคร, y ขึ้น, z หน้า)"""
import numpy as np

A = lambda *v: np.array(v, np.float32)


def rot(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return (Z @ Y @ X).astype(np.float32)


def local(P, c, R=None):
    q = P - A(*c)
    return q if R is None else q @ R  # R^T q


def length(q):
    return np.sqrt((q * q).sum(-1))


def ell(P, c, r, R=None):
    q = local(P, c, R)
    r = A(*r)
    k0 = length(q / r)
    k1 = length(q / (r * r)) + 1e-6
    return k0 * (k0 - 1) / k1


def ell2(x, z, a, b):
    k0 = np.sqrt((x / a) ** 2 + (z / b) ** 2)
    k1 = np.sqrt((x / (a * a)) ** 2 + (z / (b * b)) ** 2) + 1e-6
    return k0 * (k0 - 1) / k1


def seg(P, a, b):
    a, b = A(*a), A(*b)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return t, length(P - a - t[:, None] * ab)


def cap(P, a, b, r0, r1=None):
    t, d = seg(P, a, b)
    return d - (r0 + ((r0 if r1 is None else r1) - r0) * t)


def torus(P, c, R0, r, R=None, sx=1.0):
    """วงแหวนรอบแกน z ของ R"""
    q = local(P, c, R)
    return np.sqrt((np.sqrt((q[:, 0] / sx) ** 2 + q[:, 1] ** 2) - R0) ** 2 + q[:, 2] ** 2) - r


def box(P, c, h, r=0.01, R=None):
    q = np.abs(local(P, c, R)) - (A(*h) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def many(f, k, *ds):
    o = ds[0]
    for d in ds[1:]:
        o = f(o, d, k)
    return o


def ss(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bump(x, w):
    """เนิน 1 ที่ศูนย์ หมดที่ ±w"""
    return 1 - ss(np.abs(x), 0, w)


def noise(P, f, seed=0):
    r = np.random.RandomState(seed)
    o = 0
    for i in range(5):
        k = r.normal(size=3)
        k *= f * (0.7 + 0.25 * i) / np.linalg.norm(k)
        o = o + np.sin(P @ k.astype(np.float32) + r.uniform(0, 6.3)) / 5
    return o


def rgb(h):
    h = h.lstrip('#')
    return A(*(int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)))


def mixc(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]


def flat(P, h):
    return np.repeat(rgb(h)[None], len(P), 0)
