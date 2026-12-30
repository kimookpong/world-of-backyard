"""ลดสามเหลี่ยม คลี่ผิว หาทรงเฉพาะท่า ลงลาย แล้วเขียนไฟล์ให้เกม"""
import hashlib, pickle
import gzip, json, os, struct, time
import bpy, numpy as np
import paint, shape, tufts
from sculpt import B, G_, clear, grad, mesh_sdf, obj
from sdf import *
from shape import AX, COL

SIZE = int(os.environ.get('TEX', 1024)); TRIS = int(os.environ.get('TRIS', 21000))
FIX = ['sit', 'loaf', 'stalk']

def nose():
    """ปลายจมูก: สามเหลี่ยมมนมีรูจมูก"""
    def f(P):
        q = bend = P.copy(); q[:, 0] = np.abs(q[:, 0])
        d = smin(ell(q, (0, -0.95, 7.0), (0.95, 0.5, 0.62)), ell(q, (0, -1.35, 7.15), (0.45, 0.52, 0.5)), 0.35)
        d = smin(d, ell(q, (0.62, -1.12, 6.95), (0.42, 0.36, 0.45)), 0.2)
        d = smax(d, -ell(q, (0.52, -1.22, 7.42), (0.24, 0.13, 0.3), rot(z=0.5)), 0.12)
        return smax(d, -cap(q, (0, -1.2, 7.85), (0, -1.9, 7.75), 0.07), 0.08)
    v, q = mesh_sdf(f, (-1.3, -2.1, 6), (1.3, -0.2, 8), 0.07)
    o = obj('nose', v, q); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 1100 / (2 * len(q)))
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = G_(v.reshape(-1, 3))
    me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
    n = grad(f, v, 0.02); x = np.abs(v[:, 0])
    dark = 1 - ss(np.minimum(ell(np.stack([x, v[:, 1], v[:, 2]], 1), (0.52, -1.22, 7.42), (0.24, 0.13, 0.3), rot(z=0.5)), 1), -0.02, 0.1)
    c = mixc(mixc(flat(v, '#e8978a'), flat(v, '#cd7468'), ss(-v[:, 1], 1.0, 1.7)), flat(v, '#4b1d1b'), dark)
    bpy.data.objects.remove(o)
    v = v - A(0, 0, 0.22)
    return v.astype(np.float32), n.astype(np.float32), c.astype(np.float32), t.astype(np.uint16)

def collar():
    """รัศมีรอบคอ 40 มุม เอาค่าที่กว้างที่สุดของทุกท่า ปลอกคอจึงไม่จมและไม่ลอย"""
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False); fr = A(0, -AX[2], AX[1])
    d = np.sin(a)[:, None] * A(1, 0, 0) + np.cos(a)[:, None] * fr; r = np.linspace(3.5, 9.5, 121); R = []
    for p in ('stand', 'sit', 'loaf'):
        m = np.array(shape.RIG['poses'][p][shape.NAMES.index('neck')], np.float32); f = shape.field(p)
        P = (COL + d[:, None] * r[None, :, None]).reshape(-1, 3).astype(np.float32) @ m[:, :3].T + m[:, 3]
        D = f(P.astype(np.float32)).reshape(40, -1); i = np.argmax(D > 0, 1); R.append(np.where((D > 0).any(1), r[i], 9.5)); print('>> คอ', p, np.round(R[-1][::5], 1))
    return np.round(np.minimum(np.mean(R, 0) + 0.05, 7.0), 3).tolist()

def smooth(X, e, it, keep=None):
    n = len(X); deg = np.bincount(e.ravel(), minlength=n)[:, None]
    for _ in range(it):
        s = np.zeros_like(X); np.add.at(s, e[:, 0], X[e[:, 1]]); np.add.at(s, e[:, 1], X[e[:, 0]])
        X = X * 0.4 + s / np.maximum(deg, 1) * 0.6
    return X

def form(say):
    """ปั้นผิว คลี่ผิว น้ำหนักกระดูก และทรงเฉพาะท่า ขึ้นกับ shape.py และท่าเท่านั้น"""
    clear(); f = shape.field('bind'); sc = bpy.context.scene
    v, q = mesh_sdf(f, (-10, -0.3, -50), (10, 42, 23), 0.27); o = obj('cat', v, q); say('ปั้น', len(v))
    # หน้า หู อุ้งเท้าต้องละเอียดกว่าลำตัว
    vg = o.vertex_groups.new(name='k'); hz = v - shape.HEAD
    keep = np.maximum(ss(hz[:, 2], 0, 4) * ss(hz[:, 1], -6, -3), 0.7 * ss(hz[:, 1], 2, 5)) ; keep = np.maximum(keep, 0.75 * (1 - ss(v[:, 1], 2.5, 5)))
    for lv in range(1, 11): vg.add(np.nonzero(np.round(keep * 10) == lv)[0].tolist(), lv / 10, 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = TRIS / (2 * len(q)); m.vertex_group = 'k'; m.invert_vertex_group = True; m.vertex_group_factor = 2.2
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = G_(v.reshape(-1, 3))
    for _ in range(2): v = v - grad(f, v) * np.clip(f(v), -0.15, 0.15)[:, None]
    me.vertices.foreach_set('co', B(v).astype(np.float32).ravel()); me.update()
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.uv.smart_project(angle_limit=1.3, island_margin=0.0, area_weight=0.7); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data; nv, nt = len(me.vertices), len(me.polygons)
    get = lambda c, k, n, t=np.float32: (lambda a: (c.foreach_get(k, a), a)[1])(np.empty(n, t))
    tri = get(me.loops, 'vertex_index', nt * 3, np.int32).reshape(-1, 3)
    # หน้าได้พื้นที่ภาพมากกว่า ขยายทั้งเกาะ
    uv = get(me.uv_layers.active.data, 'uv', nt * 6).reshape(-1, 3, 2)
    lab = np.arange(nt * 3); key = np.concatenate([np.round(uv.reshape(-1, 2) * 1e5), tri.reshape(-1, 1)], 1); _, cor = np.unique(key, axis=0, return_inverse=True); cor = cor.ravel().reshape(-1, 3)
    par = np.arange(cor.max() + 1)
    for _ in range(60):
        mn = par[cor].min(1); new = par.copy(); [np.minimum.at(new, cor[:, i], mn) for i in range(3)]
        if (new == par).all(): break
        par = new
    isl = par[cor[:, 0]]; c3 = v[tri].mean(1) - shape.HEAD; hot = (ss(c3[:, 2], 1, 4) * ss(c3[:, 1], -5, -3))
    ids, inv = np.unique(isl, return_inverse=True); inv = inv.ravel(); sc_ = 1 + 0.9 * np.bincount(inv, hot) / np.bincount(inv)
    me.uv_layers.active.data.foreach_set('uv', (uv * sc_[inv][:, None, None]).astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=0.003, rotate=True, rotate_method='ANY', shape_method='CONCAVE', scale=True); bpy.ops.object.mode_set(mode='OBJECT')
    uv = get(o.data.uv_layers.active.data, 'uv', nt * 6).reshape(-1, 3, 2)
    say('คลี่ผิว', nv, nt)
    e = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
    nor = grad(f, v, 0.12); W = shape.weights(v); W = smooth(W, e, 3)
    # หัวแข็งทั้งก้อน ยกเว้นท้ายทอยที่ต่อกับคอ
    top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 = w4 / w4.sum(1, keepdims=True)
    W4 = np.zeros_like(W); np.put_along_axis(W4, top, w4, 1)
    # ทรงเฉพาะท่า: ดันผิวที่ยืดผิดรูปกลับเข้าหาก้อนที่ปั้นไว้ในท่านั้น
    fixes = []
    for p in FIX:
        M = np.array(shape.RIG['poses'][p], np.float32); g = shape.field(p)
        S = np.einsum('vb,bij->vij', W4, M); R = S[:, :, :3]; vp = np.einsum('vij,vj->vi', R, v) + S[:, :, 3]
        x = vp.copy()
        for it in range(6):
            d = g(x); w = ss(d, -3.4, -1.6); x = x - grad(g, x, 0.08) * (np.clip(d, -1.2, 1.2) * w)[:, None]
            if it < 4: x = vp + smooth(x - vp, e, 3)
        x[:, 1] = np.maximum(x[:, 1], 0.02)
        Ri = np.linalg.inv(R); dv = np.einsum('vij,vj->vi', Ri, x - vp)
        gn = grad(g, x, 0.15); on = ss(g(x), -1.2, -0.3)[:, None]; bn = np.einsum('vij,vj->vi', R, nor); bn /= length(bn)[:, None] + 1e-6
        gn = gn * on + bn * (1 - on); nb = np.einsum('vij,vj->vi', Ri, gn); nb /= length(nb)[:, None] + 1e-6
        fixes.append((dv.astype(np.float32), (nb - nor).astype(np.float32))); say(p, 'ดันไกลสุด', round(float(length(dv).max()), 2), 'เหลือห่าง', round(float(np.abs(g(x))[g(x) > -1].mean()), 3))
    return v, tri, uv, nor, W, W4, w4, top, e, fixes

def run(out):
    t0 = time.time(); say = lambda *a: print('>>', round(time.time() - t0, 1), *a, flush=True)
    f = shape.field('bind'); here = os.path.dirname(os.path.abspath(__file__)); hsh = hashlib.sha1()
    # CACHE=โฟลเดอร์ เก็บผลปั้นไว้ แก้แค่ลายหรือปอยขนก็ไม่ต้องปั้นใหม่
    for n in ('shape.py', 'ship.py', '../hero/sdf.py'): hsh.update(open(os.path.join(here, n), 'rb').read())
    hsh.update(json.dumps([shape.RIG['poses'][p] for p in ['bind'] + FIX]).encode()); keep = os.environ.get('CACHE') and os.path.join(os.environ['CACHE'], 'form-' + hsh.hexdigest()[:12] + '.pkl')
    if keep and os.path.exists(keep): got = pickle.load(open(keep, 'rb'))
    else:
        got = form(say)
        if keep: pickle.dump(got, open(keep, 'wb'))
    v, tri, uv, nor, W, W4, w4, top, e, fixes = got; nt = len(tri)
    L, D = paint.coat(v, nor, W); L = smooth(L[:, None].astype(np.float32), e, 1)[:, 0]
    tufts.build(out, f, v, tri, nor, W, W4, fixes, say)
    # ลงลาย
    idm = np.full((SIZE, SIZE), -1, np.int32); bar = np.zeros((SIZE, SIZE, 3), np.float32); T = uv * SIZE - 0.5
    for i in range(nt):
        a, b, c = T[i]; x0, y0 = np.maximum(np.floor(T[i].min(0) - 1), 0).astype(int); x1, y1 = np.minimum(np.ceil(T[i].max(0) + 1), SIZE - 1).astype(int)
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        X = np.arange(x0, x1 + 1); Y = np.arange(y0, y1 + 1)[:, None]
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; l2 = 1 - l0 - l1
        mn = np.minimum(np.minimum(l0, l1), l2); sub = idm[y0 : y1 + 1, x0 : x1 + 1]; k = (mn >= 0) | ((sub < 0) & (mn > -0.6)); sub[k] = i
        w3 = np.maximum(np.stack([l0, l1, l2], -1)[k], 0); bar[y0 : y1 + 1, x0 : x1 + 1][k] = w3 / w3.sum(-1, keepdims=True)
    on = idm >= 0; mixb = lambda A_: (A_[tri[idm[on]]] * bar[on][:, :, None]).sum(1).astype(np.float32)
    pp, nn = mixb(v), mixb(nor); nn /= length(nn)[:, None] + 1e-6
    C = paint.color(pp, nn, mixb(W4))
    ao = np.ones(len(pp)); 
    for h, k in ((0.35, 0.5), (0.9, 0.35), (2.0, 0.25)): ao -= k * np.clip(h - f(pp + nn * h), 0, h) / h
    ao = np.clip(ao, 0, 1); a = (0.5 + 0.5 * ao)[:, None]; C = C * np.concatenate([a ** 0.6, a ** 0.95, a], 1)
    img = np.zeros((SIZE, SIZE, 3), np.float32); img[on] = C; fill = on.copy()
    for _ in range(8):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(fill, (dy, dx), (0, 1)) & ~fill; img[s] = np.roll(img, (dy, dx), (0, 1))[s]; fill |= s
    img[~fill] = rgb(paint.ORANGE)
    os.makedirs(out, exist_ok=True)
    im = bpy.data.images.new('cat', SIZE, SIZE); im.colorspace_settings.name = 'sRGB'; im.pixels.foreach_set(np.concatenate([img, np.ones((SIZE, SIZE, 1), np.float32)], 2).ravel()); im.file_format = 'WEBP'; im.save(filepath=os.path.join(out, 'cat-color.webp'), quality=90)
    aw = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1); g1, g2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; au = np.abs(g1[:, 0] * g2[:, 1] - g1[:, 1] * g2[:, 0])
    unit = float(np.sqrt(aw.sum() / au.sum())); say('ลงลาย', 'เต็มแผ่น', round(float(on.mean()), 2), 'หนึ่ง uv ยาว', round(unit, 1))
    # ไฟล์
    quv = np.round(np.clip(uv.reshape(-1, 2), 0, 1) * 65535).astype(np.uint16); fv = tri.ravel()
    key = np.stack([fv.astype(np.int64), quv[:, 0], quv[:, 1]], 1); un, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    order = np.argsort(first); rank = np.empty(len(un), int); rank[order] = np.arange(len(un)); idx = rank[inv]; vi = un[order][:, 0]
    lo = v.min(0); ext = float((v.max(0) - lo).max()); far = float(max(np.abs(a).max() for a, _ in fixes))
    w8 = np.round(w4[vi] * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    pos = np.concatenate([np.round((v[vi] - lo) / ext * 65535), np.round(L[vi] / paint.L_MAX * 65535)[:, None]], 1).astype(np.uint16)
    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1))], 1)
    nv_, nn_, nc_, ni_ = nose()
    head = dict(verts=len(vi), index=len(idx), lo=lo.tolist(), ext=ext, far=far, furMax=paint.L_MAX, unit=unit, bones=shape.NAMES, fixes=FIX, eye=[*shape.EYE, shape.EYE_R], nose=[len(nv_), len(ni_)], collar=dict(at=COL.tolist(), axis=AX.tolist(), r=collar()))
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-(len(js) + 4) % 4)
    blob = [struct.pack('<I', len(js)), js, nv_.tobytes(), nn_.tobytes(), nc_.tobytes(), pos.tobytes()]
    for dv, dn in fixes: blob += [pad(np.round(dv[vi] / far * 32767)).astype(np.int16).tobytes()]
    blob += [quv[first[order]].tobytes(), pad(np.round(nor[vi] * 127)).astype(np.int8).tobytes(), pad(np.round(D[vi] * 127)).astype(np.int8).tobytes()]
    for dv, dn in fixes: blob += [pad(np.clip(np.round(dn[vi] * 63), -127, 127)).astype(np.int8).tobytes()]
    blob += [top[vi].astype(np.uint8).tobytes(), w8.astype(np.uint8).tobytes(), idx.astype(np.uint16).tobytes(), ni_.tobytes()]
    data = gzip.compress(b''.join(blob), 9, mtime=0); open(os.path.join(out, 'cat.mesh'), 'wb').write(data)
    say('เสร็จ', len(vi), 'จุด', nt, 'สามเหลี่ยม', len(data) // 1024, 'KB')
