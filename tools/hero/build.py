"""blender -b --factory-startup -P build.py -- preview ออก.png [ชิ้น,ชิ้น]  |  -- export ปลายทาง"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
import openvdb as vdb
import parts, hair
from sdf import *

def mesh_sdf(f, lo, hi, h):
    lo, hi = np.array(lo) - 3 * h, np.array(hi) + 3 * h
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [np.float32(lo[i] + h * np.arange(n[i])) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f(G[i : i + 400000]) for i in range(0, len(G), 400000)]).astype(np.float32).reshape(n)
    g = vdb.FloatGrid(4 * h)
    g.copyFromArray(np.clip(d, -4 * h, 4 * h))
    v, q = g.convertToQuads(isovalue=0.0)
    return np.float32(v * h + lo), q[:, ::-1].astype(int)

def grad(f, P, e=0.0012):
    g = np.stack([f(P + A(*(e * (i == k) for k in range(3)))) - f(P - A(*(e * (i == k) for k in range(3)))) for i in range(3)], 1)
    return g / (np.linalg.norm(g, axis=1)[:, None] + 1e-9)

B = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)  # เกม -> Blender
G_ = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)

def outward(v, F):
    """กลับด้านถ้าปริมาตรติดลบ ให้หน้าผิวหันออกเสมอ"""
    f = np.array([g[:3] for g in F if len(g) == 4])
    vol = np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]]))
    return F if vol > 0 else [tuple(g)[::-1] for g in F]

def obj(name, v, faces):
    faces = outward(v - v.mean(0), faces)
    me = bpy.data.meshes.new(name)
    me.from_pydata(B(v).tolist(), [], [list(map(int, f)) for f in faces])
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.shade_smooth()
    return o

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def material(name, rough, skin=False, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; b = n['Principled BSDF']
    a = n.new('ShaderNodeAttribute'); a.attribute_name = 'col'
    m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if skin:
        b.inputs['Subsurface Weight'].default_value = 0.35
        b.inputs['Subsurface Radius'].default_value = (0.05, 0.02, 0.012)
        b.inputs['Subsurface Scale'].default_value = 1.0
    return m

def preview(out, only):
    sc = bpy.context.scene
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    skip = {'open'}
    for name, (f, col, w, lo, hi, h, tri, slot) in parts.PIECES.items():
        if name in skip or (only and name not in only): continue
        t = time.time()
        v, q = mesh_sdf(f, lo, hi, h * 0.8)
        n = grad(f, v)
        c, hh, r = col(v)
        v2 = v + n * np.asarray(hh)[:, None]
        o = obj(name, v2, q)
        at = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([lin(np.clip(c, 0, 1)), np.ones((len(c), 1))], 1).astype(np.float32).ravel())
        o.data.materials.append(material(name, float(np.mean(r)), slot == 'skin', 0.9 if name in ('goggles', 'clasp') else 0))
        print(name, len(v), len(q), round(time.time() - t, 2), flush=True)
    if not only or 'hair' in only:
        V, F, C = [], [], []; k = 0
        for v, f, u in hair.locks():
            c, hh, r = hair.c_hair(u[:, 0], u[:, 1], u[:, 2], v)
            V.append(v); C.append(c); F += [[i + k for i in g] for g in f]; k += len(v)
        o = obj('hair', np.concatenate(V), F)
        c = np.concatenate(C)
        at = o.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', np.concatenate([lin(np.clip(c, 0, 1)), np.ones((len(c), 1))], 1).astype(np.float32).ravel())
        md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = 1
        o.data.materials.append(material('hair', 0.5))
    # แสงและกล้อง
    from mathutils import Vector
    fl = bpy.data.meshes.new('fl'); fl.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new('fl', fl); sc.collection.objects.link(fo)
    m = bpy.data.materials.new('fl'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.55, 0.42, 0.3, 1); fl.materials.append(m)
    def area(p, t, e, s, c):
        l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = e, s, c
        o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
    area((2.6, -3.2, 3.6), (0, 0, 1.2), 190, 1.6, (1, 0.93, 0.82))
    area((-3, -2.4, 1.6), (0, 0, 1.2), 55, 2.5, (1, 0.86, 0.8))
    area((-1.5, 3, 3), (0, 0, 1.4), 170, 1.2, (1, 0.85, 0.65))
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.62, 0.5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.55; sc.world = w
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
        for d in pr.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e: print('cpu', e)
    sc.view_settings.view_transform = 'Standard'
    views = {'f': ((0.35, -5.2, 1.5), (0, 0, 1.06), 62, 760, 960), 'h': ((0.25, -3.2, 1.62), (0, 0, 1.72), 72, 900, 760), 's': ((5, -1.2, 1.5), (0, 0, 1.06), 62, 560, 960), 'b': ((-1.4, 5, 2.0), (0, 0, 1.06), 62, 660, 960)}
    vs = os.environ.get('VIEWS', 'fhsb')
    for k, (p, t, lens, wx, wy) in views.items():
        if k not in vs: continue
        cam.location = p; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cd.lens = lens
        sc.render.resolution_x, sc.render.resolution_y = wx, wy
        sc.render.filepath = out.replace('.png', f'-{k}.png'); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1 :]
    if a[0] == 'preview': preview(a[1], set(a[2].split(',')) if len(a) > 2 else None)
    else:
        import export; export.run(a[1])
