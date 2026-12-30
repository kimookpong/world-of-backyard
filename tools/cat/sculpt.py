"""blender -b --factory-startup -P tools/cat/sculpt.py -- clay ออก.png [ท่า,ท่า]  |  -- export ปลายทาง
ต้องตั้ง POSES=ไฟล์จาก tools/cat/poses.mjs ก่อน"""
import os, sys, time
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'hero')]
import bpy, numpy as np
import openvdb as vdb
from mathutils import Vector
import shape
from sdf import *

B = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
G_ = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)

def mesh_sdf(f, lo, hi, h):
    lo, hi = np.array(lo, np.float32) - 3 * h, np.array(hi, np.float32) + 3 * h
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [np.float32(lo[i] + h * np.arange(n[i])) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = np.concatenate([f(G[i : i + 300000]) for i in range(0, len(G), 300000)]).astype(np.float32).reshape(n)
    g = vdb.FloatGrid(4 * h); g.copyFromArray(np.clip(d, -4 * h, 4 * h))
    v, q = g.convertToQuads(isovalue=0.0)
    return np.float32(v * h + lo), q[:, ::-1].astype(int)

def grad(f, P, e=0.03):
    g = np.stack([f(P + A(*(e * (i == k) for k in range(3)))) - f(P - A(*(e * (i == k) for k in range(3)))) for i in range(3)], 1)
    return g / (np.linalg.norm(g, axis=1)[:, None] + 1e-9)

def obj(name, v, F):
    f = np.asarray(F); vol = np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]]))
    if vol < 0: f = f[:, ::-1]
    me = bpy.data.meshes.new(name); me.from_pydata(B(v).tolist(), [], f.tolist()); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.shade_smooth()
    return o

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)

BOX = {'stand': ((-9, -0.5, -49), (9, 42, 23)), 'sit': ((-19, -0.5, -19), (19, 42, 16)), 'loaf': ((-19, -0.5, -20), (19, 27, 22)), 'stalk': ((-9, -0.5, -49), (9, 29, 26)), 'peek': ((-9, -0.5, -49), (9, 34, 28))}

def clay(out, poses):
    sc = bpy.context.scene; clear()
    dx = 0
    for p in poses:
        t = time.time(); f = shape.field(p); v, q = mesh_sdf(f, *BOX[p], 0.3)
        o = obj(p, v, q)
        m = bpy.data.materials.new(p); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (0.75, 0.42, 0.2, 1); b.inputs['Roughness'].default_value = 0.6; o.data.materials.append(m)
        E = bpy.data.meshes.new('e')
        M = np.array(shape.RIG['poses'][p][shape.NAMES.index('head')])
        for s in (1, -1):
            c = M[:, :3] @ (shape.HEAD + np.array([shape.EYE[0] * s, *shape.EYE[1:]])) + M[:, 3]
            bpy.ops.mesh.primitive_uv_sphere_add(radius=shape.EYE_R, location=(c[0], -c[2], c[1]), segments=40, ring_count=24)
            e = bpy.context.object; e.data.shade_smooth(); me = bpy.data.materials.new('e'); me.use_nodes = True; z = me.node_tree.nodes['Principled BSDF']; z.inputs['Base Color'].default_value = (0.05, 0.12, 0.02, 1); z.inputs['Roughness'].default_value = 0.05; e.data.materials.append(me); e['pose'] = p
        o['pose'] = p; print(p, len(v), round(time.time() - t, 1), flush=True)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.7, 0.75, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6; sc.world = w
    l = bpy.data.lights.new('l', 'SUN'); l.energy, l.angle = 3.2, 0.2; lo = bpy.data.objects.new('l', l); lo.rotation_euler = (0.8, 0.25, -0.6); sc.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 70; cd.clip_end = 1000
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = True
    sc.cycles.device = 'GPU'; sc.render.resolution_x = sc.render.resolution_y = 560; sc.view_settings.view_transform = 'Standard'
    views = {'f': (0.12, 0.05), 'q': (0.75, 0.12), 's': (1.57, 0.08), 'b': (2.6, 0.3)}
    for p in poses:
        for o in bpy.data.objects:
            if 'pose' in o: o.hide_render = o['pose'] != p
        c = Vector((0, 0, {'sit': 18, 'loaf': 10, 'stalk': 13}.get(p, 18)))
        if p != 'sit': c.y = -2 if p == 'loaf' else 8
        for k, (a, e) in views.items():
            D = 100 if p == 'sit' else 95 if p == 'loaf' else 135
            cam.location = c + Vector((np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e))) * D
            cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = out.replace('.png', f'-{p}-{k}.png'); bpy.ops.render.render(write_still=True)
        # หน้า
        h = np.array(shape.RIG['poses'][p][shape.NAMES.index('head')]); hc = h[:, :3] @ shape.HEAD + h[:, 3]
        c = Vector((hc[0], -hc[2], hc[1] + 0.8))
        cam.location = c + Vector((np.sin(0.45), -np.cos(0.45), 0.08)) * 48
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = out.replace('.png', f'-{p}-h.png'); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1 :]
    if a[0] == 'clay': clay(a[1], a[2].split(',') if len(a) > 2 else list(BOX))
    else:
        import ship; ship.run(a[1])
