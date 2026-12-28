"""ลดสามเหลี่ยม คลี่ผิว อบภาพสี/ความนูน แล้วเขียนไฟล์ให้เกม"""
import gzip, json, os, struct, time
import bpy, numpy as np
import parts, hair, wardrobe
from build import mesh_sdf, grad, obj, B, G_
from sdf import *

SIZE = int(os.environ.get('TEX', 2048))
BONES = ['hips', 'chest', 'neck', 'head', 'hat'] + [a + s for s in 'LR' for a in ('arm', 'fore', 'hand', 'leg', 'shin', 'foot')] + ['cape1', 'cape2', 'cape3', 'wingL', 'wingR']
# ไฟล์หลักโหลดก่อนเริ่มเกม ไฟล์ชุดโหลดเบื้องหลัง
SETS = {
    'hero': (parts.PIECES, ['locks', 'locksShort'], ['skin', 'face', 'hair', 'short', 'vest', 'pouch', 'legs', 'boots', 'straw', 'smile', 'open']),
    'wardrobe': (wardrobe.PIECES, ['locksBraid', 'locksLong'], ['plumeria', 'glowcap', 'leaf', 'jewel', 'silk', 'wings', 'sandals', 'moss', 'braid', 'long']),
}
# ช่องย้อมสี: 1 หัว 2 ตัว 3 หลัง 4 เท้า 5 ผิว 6 ผม
TINT = dict(hat=1, flower=1, mush=1, shirt=2, scarf=2, leaves=2, shell=2, pauld=2, pouch=3, cape=3, wings=3, boots=4, sandal=4, moss=4, head=5, legs=5, hands=5, arms=5, barefoot=5, scalp=6, brow=6, braid=6, **{k: 6 for k in hair.SETS})
SHINE, GLOW = {'shell', 'pauld'}, {'mush', 'buds'}
# ความละเอียดสัมพัทธ์ของแต่ละชิ้น: หน้าและเสื้อกั๊กคมสุด ส่วนที่ถูกบังหยาบได้
DENS = dict(head=1.35, smile=1.3, open=1.9, brow=0.8, glasses=0.8, scalp=0.3, hat=1.05, band=1.1, goggles=0.8, gogglass=0.6, shirt=0.95, vest=1.4, scarf=1.2, clasp=1.4, marble=2.2, pouch=1.1, shorts=1.1, legs=0.55, socks=0.8, boots=1.25, hands=0.8, locks=0.85, locksShort=0.85, flower=0.85, calyx=0.8, mush=0.9, buds=0.7, arms=0.7, linen=0.8, leaves=1.05, twine=0.7, quilt=0.85, shell=1.15, pauld=1.0, gorget=0.6, cape=1.1, amber=1.2, wings=1.1, yoke=0.9, barefoot=1.0, sandal=1.1, moss=1.1, tie=0.7, sprout=0.6, braid=1.0, ties=0.5, locksBraid=0.8, locksLong=0.75)
FLESH = {'head', 'legs', 'hands', 'arms', 'barefoot'}  # ผิวนุ่มรับแสงทะลุ ผมครึ่งหนึ่ง

def run(out, which):
    table, manes, ORDER = SETS[which]
    t0 = time.time(); say = lambda *a: print('>>', round(time.time() - t0, 1), *a, flush=True)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    P = dict(table); names, slots, objs = [], [], []
    for name, (f, col, w, lo, hi, h, tri, slot) in P.items():
        v, q = mesh_sdf(f, lo, hi, h)
        o = obj(name, v, q)
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tri / (2 * len(q)))
        names.append(name); slots.append(slot); objs.append(o)
    HU = {}
    for hn in manes:
        make, slot = hair.SETS[hn]
        V, F, U, k = [], [], [], 0
        for v, f, u in make():
            V.append(v); U.append(u); F += [[i + k for i in g] for g in f]; k += len(v)
        objs.append(obj(hn, np.concatenate(V), F)); names.append(hn); slots.append(slot); HU[hn] = np.concatenate(U)
    dg = bpy.context.evaluated_depsgraph_get()
    for i, o in enumerate(objs):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        n = len(me.vertices)
        v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); v = G_(v.reshape(-1, 3))
        if names[i] not in HU:
            f = P[names[i]][0]
            for _ in range(2): v = v - grad(f, v) * np.clip(f(v), -0.004, 0.004)[:, None]
            me.vertices.foreach_set('co', B(v).astype(np.float32).ravel()); me.update()
        a = me.attributes.new('piece', 'INT', 'POINT'); a.data.foreach_set('value', np.full(n, i, np.int32))
        a = me.attributes.new('hu', 'FLOAT_VECTOR', 'POINT')
        if names[i] in HU: a.data.foreach_set('vector', HU[names[i]].astype(np.float32).ravel())
    say('ลดแล้ว', {n: len(o.data.polygons) for n, o in zip(names, objs)})
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0, area_weight=0.6)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data; nt, nv = len(me.polygons), len(me.vertices)
    pcs = np.empty(nv, np.int32); me.attributes['piece'].data.foreach_get('value', pcs)
    lv = np.empty(nt * 3, np.int32); me.loops.foreach_get('vertex_index', lv)
    dens = np.array([DENS[n] for n in names], np.float32)
    ul = me.uv_layers.active.data; u0 = np.empty(nt * 6, np.float32); ul.foreach_get('uv', u0)
    ul.foreach_set('uv', (u0.reshape(-1, 2) * dens[pcs[lv]][:, None]).astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=0.0016, rotate=True, rotate_method='ANY', shape_method='CONCAVE', scale=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data
    get = lambda c, k, n, t=np.float32: (lambda a: (c.foreach_get(k, a), a)[1])(np.empty(n, t))
    tri = get(me.loops, 'vertex_index', nt * 3, np.int32).reshape(-1, 3)
    v = G_(get(me.vertices, 'co', nv * 3).reshape(-1, 3))
    uv = get(me.uv_layers.active.data, 'uv', nt * 6).reshape(-1, 3, 2)
    piece = get(me.attributes['piece'].data, 'value', nv, np.int32)
    hu = get(me.attributes['hu'].data, 'vector', nv * 3).reshape(-1, 3)
    # แนวผิวจากสนามจริง ไม่ใช่จากสามเหลี่ยม
    nor = np.zeros_like(v); jw = np.zeros((nv, len(BONES)), np.float32)
    vn = G_(get(me.vertices, 'normal', nv * 3).reshape(-1, 3))
    for i, n in enumerate(names):
        m = piece == i
        if n in HU:  # ผมรับแสงเป็นก้อนเดียว ไม่แตกเป็นแผ่น
            q = (v[m] - parts.HC) / parts.HR; q[:, 1] = np.maximum(q[:, 1] * 0.6, -0.35); q /= np.linalg.norm(q, axis=1)[:, None]
            q = vn[m] * 0.6 + q * 0.75; nor[m] = q / np.linalg.norm(q, axis=1)[:, None]
        else: nor[m] = grad(P[n][0], v[m], 0.003)
        w = P[n][2](v[m]) if n not in HU else hair.w_locks(v[m]) if n == 'locksLong' else {'head': np.ones(m.sum())}
        for b, a in w.items(): jw[m, BONES.index(b)] = a
    say('คลี่ผิว', nt, 'สามเหลี่ยม')

    # เงาซอก
    img = bpy.data.images.new('ao', SIZE // 2, SIZE // 2, float_buffer=True)
    mt = bpy.data.materials.new('m'); mt.use_nodes = True
    tn = mt.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; mt.node_tree.nodes.active = tn
    me.materials.clear(); me.materials.append(mt)
    op = names.index('open') if 'open' in names else -1
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.render.bake.margin = 6
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 0.28
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception: pass
    keep = o.copy(); keep.data = me.copy()
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.verts.layers.int['piece']
    if op >= 0: bmesh.ops.delete(bm, geom=[x for x in bm.verts if x[lay] == op], context='VERTS')
    if which != 'hero':  # ชุดที่ใส่พร้อมกันไม่ได้ต้องไม่บังแสงกัน
        far = [6.0 * ORDER.index(t) for t in slots]
        for x in bm.verts: x.co.x += far[x[lay]]
    tmp = bpy.data.meshes.new('t'); bm.to_mesh(tmp); bm.free(); tmp.materials.append(mt); o.data = tmp
    bpy.ops.object.bake(type='AO')
    ao = np.array(img.pixels[:], np.float32).reshape(SIZE // 2, SIZE // 2, 4)[..., 0]
    a = np.pad(ao, 1, mode='edge'); ao = (a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:] + 2 * a[1:-1, 1:-1]) / 6
    ao = ao.repeat(2, 0).repeat(2, 1)
    say('อบเงา')

    # ระบายลงแผ่น: จุดภาพทุกจุดรู้ตำแหน่ง 3 มิติของตัวเอง
    ids = np.full((SIZE, SIZE), -1, np.int32); bar = np.zeros((SIZE, SIZE, 3), np.float32)
    T = uv * SIZE - 0.5
    pad = 1.0
    for i in range(nt):
        a, b, c = T[i]
        x0, y0 = np.maximum(np.floor(T[i].min(0) - pad), 0).astype(int); x1, y1 = np.minimum(np.ceil(T[i].max(0) + pad), SIZE - 1).astype(int)
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9: continue
        X = np.arange(x0, x1 + 1); Y = np.arange(y0, y1 + 1)[:, None]
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        l2 = 1 - l0 - l1
        mn = np.minimum(np.minimum(l0, l1), l2)
        sub = ids[y0 : y1 + 1, x0 : x1 + 1]
        inside = mn >= 0
        m = inside | ((sub < 0) & (mn > -0.6))
        sub[m] = i; w3 = np.maximum(np.stack([l0, l1, l2], -1)[m], 0); bar[y0 : y1 + 1, x0 : x1 + 1][m] = w3 / w3.sum(-1, keepdims=True)
    say('ระบาย', round(float((ids >= 0).mean()), 2))
    on = ids >= 0; ti, bb = ids[on], bar[on]
    mixb = lambda A_: (A_[tri[ti]] * bb[:, :, None]).sum(1)
    pp, nn, hh = mixb(v).astype(np.float32), mixb(nor), mixb(hu)
    nn /= np.linalg.norm(nn, axis=1)[:, None] + 1e-9
    pc = piece[tri[ti, 0]]
    C = np.zeros((len(pp), 3), np.float32); H = np.zeros(len(pp), np.float32); R = np.full(len(pp), 0.6, np.float32)
    for i, n in enumerate(names):
        for m in np.array_split(np.nonzero(pc == i)[0], 1 + (pc == i).sum() // 400000):
            if not len(m): continue
            if n in HU:
                c, h, r = hair.c_hair(hh[m, 0], hh[m, 1], np.round(hh[m, 2]), pp[m])
            else:
                q = pp[m]; q = q - nn[m] * np.clip(P[n][0](q), -0.006, 0.006)[:, None]
                c, h, r = P[n][1](q.astype(np.float32))
            C[m], H[m], R[m] = c, h, r
    # ข้อเท้ากับข้อมือไม่เก็บเงาของถุงเท้าและแขนเสื้อ เพราะอาจใส่ชิ้นอื่น
    shade = np.clip(ao[on], 0, 1)
    if 'legs' in names:
        m = pc == names.index('legs'); u = ss(pp[m, 1], 0.41, 0.5); shade[m] = 1 - (1 - shade[m]) * u
        m = pc == names.index('hands'); u = ss(np.maximum(parts.armuv(pp[m], 1)[0], parts.armuv(pp[m], -1)[0]) - parts.UP - parts.FO, 0.045, 0.09); shade[m] = 1 - (1 - shade[m]) * u
    k = np.where(pc == op, 1.0, 0.36 + 0.64 * shade ** 0.8)
    sk = np.isin(pc, [i for i, n in enumerate(names) if n in FLESH or n in HU or n in ('scarf', 'flower', 'braid', 'cape')])
    k = np.where(sk, k ** 0.55, k)
    # ในซอกอุ่นขึ้น ไม่ใช่เทาลง
    gray = C.mean(1, keepdims=True); C = gray + (C - gray) * 1.12
    C = np.clip(C, 0, 1) * np.stack([k ** 0.62, k ** 0.95, k], 1)
    # สีกลางของชิ้นที่ย้อมได้ (เชิงเส้น) เกมใช้เทียบความสว่างตอนย้อม
    tone = {n: [round(float(x), 4) for x in np.where(C[pc == i] <= 0.04045, C[pc == i] / 12.92, ((C[pc == i] + 0.055) / 1.055) ** 2.4).mean(0)] for i, n in enumerate(names) if n in TINT}
    say('ลงสี')
    col = np.zeros((SIZE, SIZE, 3), np.float32); hei = np.zeros((SIZE, SIZE), np.float32); rou = np.full((SIZE, SIZE), 0.6, np.float32)
    col[on], hei[on], rou[on] = C, H, R
    # ขยายขอบเกาะ
    fill = on.copy()
    for _ in range(6):
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(fill, (dy, dx), (0, 1)) & ~fill
            for M in (col, hei, rou): M[s] = np.roll(M, (dy, dx), (0, 1))[s]
            fill |= s
    e1, e2 = v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]
    aw = np.linalg.norm(np.cross(e1, e2), axis=1)
    g1, g2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    au = np.abs(g1[:, 0] * g2[:, 1] - g1[:, 1] * g2[:, 0])
    tp = piece[tri[:, 0]]
    per = np.array([np.sqrt(aw[tp == i].sum() / au[tp == i].sum()) / SIZE for i in range(len(names))], np.float32)
    pm = np.full((SIZE, SIZE), -1); pm[on] = pc
    texel = np.where(pm >= 0, per[np.maximum(pm, 0)], 0.003)
    gx = (np.roll(hei, -1, 1) - np.roll(hei, 1, 1)) / (2 * texel); gy = (np.roll(hei, -1, 0) - np.roll(hei, 1, 0)) / (2 * texel)
    l = np.sqrt(gx * gx + gy * gy + 1); nx, ny = np.clip(-gx / l, -0.85, 0.85), np.clip(-gy / l, -0.85, 0.85)
    os.makedirs(out, exist_ok=True)
    def save(name, r, g, b, q):
        im = bpy.data.images.new(name, SIZE, SIZE); im.colorspace_settings.name = 'sRGB'
        im.pixels.foreach_set(np.stack([r, g, b, np.ones_like(r)], -1).astype(np.float32).ravel())
        im.file_format = 'WEBP'; im.save(filepath=os.path.join(out, name + '.webp'), quality=q)
    save(which + '-color', col[..., 0], col[..., 1], col[..., 2], 88)
    save(which + '-relief', nx * 0.5 + 0.5, ny * 0.5 + 0.5, rou, 86)
    say('ขนาดจุดภาพ', {n: round(float(p), 4) for n, p in zip(names, per)})

    # ไฟล์รูปทรง
    slot = np.array([ORDER.index(slots[i]) for i in piece[tri[:, 0]]]); od = np.argsort(slot, kind='stable')
    flat_v = tri[od].ravel(); quv = np.round(np.clip(uv[od].reshape(-1, 2), 0, 1) * 65535).astype(np.uint16)
    key = np.stack([flat_v.astype(np.int64), quv[:, 0], quv[:, 1]], 1)
    un, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    # เรียงจุดตามลำดับใช้งาน
    rank = np.full(len(un), -1); order = np.argsort(first); rank[order] = np.arange(len(un)); idx = rank[inv]; vi = un[order][:, 0]
    lo, hi = v.min(0), v.max(0); ext = float((hi - lo).max())
    pos = np.round((v[vi] - lo) / ext * 65535).astype(np.uint16)
    soft = np.array([1.0 if n in FLESH else 0.5 if TINT.get(n) == 6 and n != 'brow' else 0 for n in names])[piece[vi]]
    trait = np.array([TINT.get(n, 0) + 16 * (n in SHINE) + 32 * (n in GLOW) for n in names], np.uint16)[piece[vi]]
    nq = np.concatenate([np.round(nor[vi] * 127), np.round(soft * 127)[:, None]], 1).astype(np.int8)
    top = np.argsort(-jw[vi], 1)[:, :4]; w4 = np.take_along_axis(jw[vi], top, 1); w4 /= w4.sum(1)[:, None]
    w8 = np.round(w4 * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
    pos4 = np.concatenate([pos, trait[:, None]], 1)
    small = len(vi) < 65536
    cnt = np.bincount(slot, minlength=len(ORDER)) * 3; st = np.concatenate([[0], np.cumsum(cnt)[:-1]])
    head = dict(verts=len(vi), index=len(idx), wide=0 if small else 1, lo=lo.tolist(), ext=ext, bones=BONES, joints={k: [round(float(x), 5) for x in p] for k, p in parts.JOINTS.items()}, splay=parts.TH, tone=tone, groups={n: [int(a), int(b)] for n, a, b in zip(ORDER, st, cnt)})
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-(len(js) + 4) % 4)
    data = b''.join([struct.pack('<I', len(js)), js, pos4.tobytes(), nq.tobytes(), quv[first[order]].tobytes(), top.astype(np.uint8).tobytes(), w8.astype(np.uint8).tobytes(), idx.astype(np.uint16 if small else np.uint32).tobytes()])
    data = gzip.compress(data, 9, mtime=0)
    open(os.path.join(out, which + '.mesh'), 'wb').write(data)
    say('เสร็จ', len(vi), 'จุด', nt, 'สามเหลี่ยม', len(data) // 1024, 'KB', head['groups'])
