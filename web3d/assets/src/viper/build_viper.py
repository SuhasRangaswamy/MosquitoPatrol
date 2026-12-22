"""Builds a Bell AH-1Z Viper in Blender, in real metres, and saves viper.blend.

    python viper_texture.py TEXDIR
    blender --background --python build_viper.py -- TEXDIR viper.blend

Frame: +x forward from the rotor mast, +y left, +z up from the bottom of the skids.
Sources: published figures (rotor 14.63 m, overall 17.75 m, height 4.37 m, tail rotor 2.97 m), the Wikimedia
Commons three-view line drawing, and photographs. The line drawing's tail boom is about 0.3 m too long for the
published overall length and height, so everything aft of x = -3 is scaled by bx() and the tail rotor hub sits at
x = -8.95, z = 2.88.

Objects: "main_rotor" (origin on the hub, spins about z), "tail_rotor" (origin on its hub, spins about y), the
rest hangs from the empty "AH-1Z". Collections: airframe, rotors, stores, tip_missiles.
"""
import math
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
TEX, OUT = ARGS[0], ARGS[1]
PPM, X0, X1, ZH, YH = 400, -9.9, 5.1, 3.9, 2.4      # must match viper_texture.py
ATLAS_H = 2 * ZH + 2 * YH

HUB = Vector((0, 0, 3.90))
TAIL_HUB = Vector((-8.95, .50, 2.88))
R_MAIN, R_TAIL = 7.315, 1.486

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COL = {}
for n in ('airframe', 'rotors', 'stores', 'tip_missiles'):
    COL[n] = bpy.data.collections.new(n)
    scene.collection.children.link(COL[n])
root = bpy.data.objects.new('AH-1Z', None)
COL['airframe'].objects.link(root)


def bx(x):
    return x if x > -3 else -3 + (x + 3) * .952


# ------------------------------------------------------------------ materials
def lin(h):
    f = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)


def mat(name, color, rough=.5, metal=0., alpha=1.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = m.diffuse_color = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Alpha'].default_value = alpha
    return m


PAINT = mat('paint', '#8f969a', .55)
nt = PAINT.node_tree
bsdf = nt.nodes['Principled BSDF']
for fn, sock in (('viper_skin.jpg', 'Base Color'), ('viper_height.jpg', None)):
    img = bpy.data.images.load(TEX + '/' + fn)
    img.pack()
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    if sock:
        nt.links.new(t.outputs['Color'], bsdf.inputs[sock])
    else:
        img.colorspace_settings.name = 'Non-Color'
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = .004
        bump.inputs['Strength'].default_value = .5
        nt.links.new(t.outputs['Color'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

GREY = mat('grey', '#8d9498', .5)
FRAME = mat('sensor_grey', '#9aa0a2', .45)
DARK = mat('dark_metal', '#25272a', .42, .55)
BLACK = mat('black', '#0b0c0d', .6)
RUBBER = mat('walkway_black', '#1c1d1e', .85)
BLADE = mat('blade', '#4a4d4e', .5)
CUFF = mat('cuff', '#34373a', .45)
STEEL = mat('steel', '#74787a', .35, .8)
OLIVE = mat('olive_drab', '#4b5230', .55)
MISSILE = mat('missile_black', '#1a1b1c', .45)
WHITE = mat('missile_white', '#c9ccca', .45)
BLUE = mat('training_blue', '#3f7898', .5)
LENS = mat('lens', '#06080c', .04, .2)
SEEKER = mat('seeker', '#23282b', .18, .2)
CKPT = mat('cockpit', '#26292b', .75)
SEAT = mat('seat', '#33372f', .85)
SCREEN = mat('screen', '#0a1614', .1)
YELLOW = mat('yellow', '#a88f3a', .6)
STRIP = mat('formation_light', '#a5a48f', .5)
GLASS = mat('canopy_glass', '#141b1c', .03, 0, .55)
if hasattr(GLASS, 'surface_render_method'):
    GLASS.surface_render_method = 'BLENDED'


# ------------------------------------------------------------------ mesh helpers
def pchip(t, y, q):
    """Monotone cubic interpolation, columns of y against t."""
    t, y, q = np.asarray(t, float), np.asarray(y, float), np.asarray(q, float)
    h = np.diff(t)[:, None]
    d = np.diff(y, axis=0) / h
    m = np.zeros_like(y)
    m[0], m[-1] = d[0], d[-1]
    if len(t) > 2:
        a, b = d[:-1], d[1:]
        w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
        with np.errstate(all='ignore'):
            v = (w1 + w2) / (w1 / a + w2 / b)
        m[1:-1] = np.where(a * b > 0, v, 0)
    i = np.clip(np.searchsorted(t, q, 'right') - 1, 0, len(t) - 2)
    hh = h[i]
    s = ((q - t[i])[:, None]) / hh
    return ((1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * hh * m[i]
            + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * hh * m[i + 1])


def link(me, name, material, col='airframe', smooth=40, parent=root, uv=None):
    o = bpy.data.objects.new(name, me)
    COL[col].objects.link(o)
    if material and not me.materials:
        me.materials.append(material)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth))
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    if uv or (uv is None and PAINT.name in [m.name for m in me.materials]):
        project_uv(me)
    return o


def project_uv(me):
    """Side or top projection on to the atlas, chosen per face from its normal."""
    lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        for li in p.loop_indices:
            x, y, z = me.vertices[me.loops[li].vertex_index].co
            if abs(n.z) > .80:
                u, v = (X1 - x), 2 * ZH + YH - y
            elif n.y >= 0:
                u, v = (X1 - x), ZH - z
            else:
                u, v = (x - X0), 2 * ZH - z
            lay.data[li].uv = (u / (X1 - X0), 1 - v / ATLAS_H)


def raw(verts, faces, name='m', mi=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    if mi is not None:
        me.polygons.foreach_set('material_index', mi)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return me


def rings(rs, name='loft', cap=(True, True), mi=None):
    """Skin closed rings of equal length. mi gives a material index per span (caps use the end spans)."""
    n, k = len(rs[0]), len(rs)
    v = np.concatenate(rs)
    f, m = [], []
    for i in range(k - 1):
        for j in range(n):
            f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
            m.append(mi[i] if mi else 0)
    if cap[0]:
        f.append(tuple(range(n)))
        m.append(mi[0] if mi else 0)
    if cap[1]:
        f.append(tuple((k - 1) * n + j for j in range(n))[::-1])
        m.append(mi[-1] if mi else 0)
    return raw(v, f, name, m if mi else None)


def spow(a, e):
    return np.sign(a) * np.abs(a) ** e


def oval(ca, cb, ra, rb, n=2., seg=48):
    """Superellipse in a plane: two coordinate arrays."""
    t = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    return ca + ra * spow(np.cos(t), 2 / n), cb + rb * spow(np.sin(t), 2 / n)


def xloft(st, seg=48, sub=6, sy=1):
    """Loft along x. Station: x, yc, zc, half width, half height, exponent."""
    st = np.array(st, float)
    q = np.linspace(0, len(st) - 1, (len(st) - 1) * sub + 1)
    out = []
    for x, yc, zc, a, b, n in pchip(np.arange(len(st)), st, q):
        y, z = oval(yc * sy, zc, a, b, n, seg)
        out.append(np.stack([np.full(seg, x), y, z], 1))
    return out


def zloft(st, seg=48, sub=6, yc=0):
    """Loft along z. Station: z, x front, x rear, half width, exponent."""
    st = np.array(st, float)
    q = np.linspace(0, len(st) - 1, (len(st) - 1) * sub + 1)
    out = []
    for z, xf, xr, w, n in pchip(np.arange(len(st)), st, q):
        x, y = oval((xf + xr) / 2, yc, (xf - xr) / 2, w, n, seg)
        out.append(np.stack([x, y, np.full(seg, z)], 1))
    return out


def tube(path, r, name, material, seg=12, col='airframe', parent=root, sub=8, flat=1.0, caps=True, uv=None):
    """Sweep an ellipse along a smooth path. r may be a list; flat squashes the section sideways to x."""
    path = np.array(path, float)
    r = np.array(r if hasattr(r, '__len__') else [r] * len(path), float)
    t = np.arange(len(path))
    q = np.linspace(0, len(path) - 1, (len(path) - 1) * sub + 1)
    p = pchip(t, path, q)
    rr = pchip(t, r[:, None], q)[:, 0]
    tan = np.gradient(p, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    ref = np.array([1., 0, 0]) if abs(tan[:, 0]).max() < .8 else np.array([0, 0, 1.])
    out = []
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    for c, d, w in zip(p, tan, rr):
        u = ref - d * ref.dot(d)
        u /= np.linalg.norm(u)
        s = np.cross(d, u)
        out.append(c + w * np.cos(a)[:, None] * u + w * flat * np.sin(a)[:, None] * s)
    return link(rings(out, name, (caps, caps)), name, material, col, parent=parent, uv=uv)


def rod(a, b, r, name, material, r2=None, seg=20, col='airframe', parent=root):
    r2 = r if r2 is None else r2
    return tube([a, b], [r, r2], name, material, seg, col, parent, sub=1)


def lathe(profile, origin, name, material, col='airframe', parent=root, seg=32, mi=None):
    """Spin (x, r) around the x axis through origin."""
    o = np.array(origin, float)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    rs = [o + np.stack([np.full(seg, x), r * np.cos(a), r * np.sin(a)], 1) for x, r in profile]
    me = rings(rs, name, mi=mi)
    if isinstance(material, (list, tuple)):
        for m in material:
            me.materials.append(m)
        material = None
    return link(me, name, material, col, parent=parent)


def box(c, s, name, material, bevel=.0, rot=(0, 0, 0), col='airframe', parent=root, seg=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=.5, affect='EDGES')
    M = Matrix.Translation(c) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(me, name, material, col, parent=parent)


def ball(c, r, name, material, col='airframe', parent=root, seg=40):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1)
    bmesh.ops.scale(bm, vec=r if hasattr(r, '__len__') else (r, r, r), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(me, name, material, col, parent=parent)


def prism(poly, axis, a, b, name='prism'):
    """Extrude a 2D polygon: axis 'y' takes (x, z) points, axis 'z' takes (x, y), axis 'x' takes (y, z)."""
    f = {'y': lambda p, h: (p[0], h, p[1]), 'z': lambda p, h: (p[0], p[1], h), 'x': lambda p, h: (h, p[0], p[1])}[axis]
    n = len(poly)
    v = [f(p, a) for p in poly] + [f(p, b) for p in poly]
    fc = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]]
    fc += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return raw(v, fc, name)


def rounded(poly, r=.06, k=5):
    out = []
    n = len(poly)
    P = [np.array(p, float) for p in poly]
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        u, w = a - b, c - b
        rr = min(r, .4 * np.linalg.norm(u), .4 * np.linalg.norm(w))
        s, e = b + u / np.linalg.norm(u) * rr, b + w / np.linalg.norm(w) * rr
        for t in np.linspace(0, 1, k):
            out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e))
    return out


def boolean(o, cutter_me, op='DIFFERENCE'):
    c = bpy.data.objects.new('cutter', cutter_me)
    scene.collection.objects.link(c)
    m = o.modifiers.new('b', 'BOOLEAN')
    m.operation, m.solver, m.object = op, 'EXACT', c
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    bpy.data.objects.remove(c)
    return o


def mirror(fn):
    for s in (1, -1):
        fn(s, 'L' if s > 0 else 'R')


# ------------------------------------------------------------------ fuselage: one skin from nose to fin
#        x      ztop  zbot  zmid  halfw  ntop nbot
FUS = [(4.50, 1.86, 1.10, 1.46, .355, 3.6, 3.2),
       (4.30, 1.89, 1.06, 1.46, .400, 3.4, 3.4),
       (4.08, 1.94, 1.01, 1.47, .440, 2.9, 3.6),
       (3.90, 2.10, .96, 1.50, .458, 2.6, 4.0),
       (3.60, 2.33, .90, 1.54, .475, 2.5, 4.5),
       (3.30, 2.50, .86, 1.58, .487, 2.5, 4.5),
       (3.00, 2.605, .72, 1.60, .492, 2.6, 4.5),
       (2.60, 2.635, .62, 1.62, .495, 2.7, 4.5),
       (1.90, 2.68, .60, 1.65, .500, 2.8, 4.5),
       (1.10, 2.73, .60, 1.65, .510, 3.0, 4.5),
       (0.10, 2.735, .595, 1.60, .540, 3.4, 4.5),
       (-1.40, 2.72, .59, 1.50, .560, 3.4, 4.2),
       (-2.10, 2.66, .64, 1.40, .550, 3.0, 4.0),
       (-2.50, 2.42, .67, 1.35, .520, 2.7, 3.6),
       (-2.90, 1.98, .72, 1.32, .475, 2.7, 3.2),
       (-3.30, 1.76, .76, 1.30, .430, 3.0, 2.9),
       (-4.20, 1.74, .84, 1.32, .385, 3.0, 2.7),
       (bx(-5.6), 1.73, .94, 1.36, .315, 2.8, 2.5),
       (bx(-6.85), 1.72, 1.04, 1.42, .250, 2.7, 2.4),
       (bx(-8.0), 1.70, 1.26, 1.50, .190, 2.5, 2.3),
       (bx(-8.7), 1.68, 1.39, 1.54, .120, 2.3, 2.2),
       (bx(-9.0), 1.62, 1.46, 1.54, .050, 2.2, 2.2)]
FUS_X = -np.array([s[0] for s in FUS])
FUS_V = np.array([s[1:] for s in FUS])


def fus_params(x):
    return pchip(FUS_X, FUS_V, [-x])[0]


def pinch(x, y, z):
    """Cabin sides tuck in slightly along the canopy sill, so the glazing bows outward."""
    k = np.clip((x - .9) / .5, 0, 1) * np.clip((4.2 - x) / .5, 0, 1)
    sill = 1.66 + (3.9 - x) * .17
    return y * (1 - .055 * k * np.exp(-((z - sill) / .20) ** 2))


def nose_shear(x, z):
    k = np.clip((x - 4.15) / .35, 0, 1)
    return x + k * (z - 1.46) * .20


def fus_ring(x, inset=0., floor=None, seg=96):
    zt, zb, zm, w, n1, n2 = fus_params(x)
    zt, w = zt - inset, w - inset
    if floor is None:
        t = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    else:
        t = np.linspace(0, np.pi, seg)
    c, s = np.cos(t), np.sin(t)
    n = np.where(s >= 0, n1, n2)
    y = w * spow(c, 2 / n)
    z = zm + np.where(s >= 0, zt - zm, zm - (zb + inset)) * spow(s, 2 / n)
    y = pinch(x, y, z)
    if floor is not None:
        y = np.concatenate([y, [y[-1], y[0]]])
        z = np.concatenate([z, [floor, floor]])
    return np.stack([np.full(len(y), x) if floor is not None else nose_shear(x, z), y, z], 1)


xs = np.concatenate([np.arange(4.5, -3.4, -.05), np.linspace(-3.4, bx(-9.0), 70)])
fus = link(rings([fus_ring(x) for x in xs], 'fuselage'), 'fuselage', PAINT)
# cockpit cavity, then the window openings
boolean(fus, rings([fus_ring(x, .035, 1.40, 60) for x in np.arange(3.98, 1.12, -.05)]))
BOW = [(3.10, 2.70), (2.83, 1.885)]                          # canopy bow, top and bottom of its front edge
SIDE_F = rounded([(4.03, 1.96), (3.87, 1.685), (2.86, 1.905), (3.10, 2.75), (3.45, 2.75), (4.06, 2.30)], .05)
SIDE_R = rounded([(2.73, 1.955), (1.36, 2.15), (1.12, 2.40), (1.14, 2.90), (3.02, 2.90)], .07)
for s in (1, -1):
    for poly in (SIDE_F, SIDE_R):
        boolean(fus, prism(poly, 'y', s * .235, s * 1.0))
W = .185
boolean(fus, prism(rounded([(4.045, W), (3.10, W), (3.10, -W), (4.045, -W)], .03), 'z', 1.90, 3.2))
boolean(fus, prism(rounded([(3.00, W), (1.75, W), (1.75, -W), (3.00, -W)], .03), 'z', 2.2, 3.2))
project_uv(fus.data)
for p in fus.data.polygons:
    p.use_smooth = True
fus.data.set_sharp_from_angle(angle=math.radians(35))
link(rings([fus_ring(x, .014, 1.62, 72) for x in np.arange(4.06, 1.05, -.04)], cap=(False, False)),
     'canopy_glass', GLASS, smooth=60)
g = bpy.data.objects['canopy_glass'].data                    # drop the open floor strip of the glass shell
bm = bmesh.new()
bm.from_mesh(g)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 1.66], context='FACES')
bm.to_mesh(g)
bm.free()

# cockpit
box((2.56, 0, 1.43), (2.80, .86, .05), 'cockpit_floor', CKPT)
box((1.14, 0, 1.95), (.05, .84, 1.10), 'aft_bulkhead', CKPT, .02)
for i, (x, z) in enumerate(((2.92, 1.47), (1.62, 1.72))):
    n = 'gunner' if i == 0 else 'pilot'
    box((x, 0, z + .11), (.46, .44, .16), n + '_seat_pan', SEAT, .04)
    box((x - .27, 0, z + .43), (.12, .44, .62), n + '_seat_back', SEAT, .05, (0, math.radians(-12), 0))
    box((x - .36, 0, z + .80), (.09, .26, .18), n + '_headrest', SEAT, .035, (0, math.radians(-12), 0))
    for s in (1, -1):
        box((x - .20, s * .25, z + .42), (.30, .025, .46), n + '_armour', CKPT, .01)
        box((x + .20, s * .355, z + .17), (.85, .13, .16), n + '_console', CKPT, .02)
        rod((x + .28, s * .33, z + .24), (x + .24, s * .30, z + .40), .018, n + '_grip', BLACK)
    px = x + .66
    box((px, 0, z + .30), (.16, .66, .40), n + '_panel', CKPT, .04, (0, math.radians(-14), 0))
    box((px + .03, 0, z + .51), (.30, .56, .05), n + '_coaming', BLACK, .02, (0, math.radians(6), 0))
    for s in (1, -1):
        box((px - .085, s * .15, z + .34), (.012, .20, .17), n + '_display', SCREEN, 0, (0, math.radians(-14), 0))
for s in (1, -1):                                            # canopy defog/handle rails
    tube([(3.95, s * .33, 1.72), (3.4, s * .40, 1.80), (2.9, s * .42, 1.90)], .012, 'rail', BLACK, 8)

# ------------------------------------------------------------------ nose: hood, sight turret, probes
hood = []
for x, yc, zc, a, b, n in pchip(np.arange(6), np.array([
        (3.98, 0, 1.80, .40, .06, 3), (4.25, 0, 1.79, .395, .105, 3.6), (4.60, 0, 1.785, .37, .105, 4),
        (4.80, 0, 1.765, .345, .090, 4), (4.93, 0, 1.745, .305, .060, 3.4), (4.965, 0, 1.738, .26, .025, 2.6)], float),
        np.linspace(0, 5, 41)):
    y, z = oval(yc, zc, a, b, n, 48)
    hood.append(np.stack([x - .10 * (y / .37) ** 2 * np.clip((x - 4.3) / .5, 0, 1), y, z], 1))
link(rings(hood, 'tss_hood'), 'tss_hood', PAINT)
# target sight system: a drum that turns about the vertical axis, rounded underneath
TB = (4.56, 0)
drum = [(1.70, .315), (1.46, .325), (1.36, .325), (1.27, .310), (1.17, .270), (1.09, .205), (1.045, .13), (1.025, .05)]
rs = []
for z, r in pchip(np.arange(len(drum)), np.array(drum), np.linspace(0, len(drum) - 1, 50)):
    x, y = oval(TB[0], 0, r, r * .92, 2.15, 56)
    rs.append(np.stack([x, y, np.full(56, z)], 1))
link(rings(rs, 'tss_turret'), 'tss_turret', FRAME)
lathe([(4.70, .30), (4.893, .30), (4.893, .285), (4.885, .28)], (0, 0, 1.36), 'x', FRAME).hide_render = True
bpy.data.objects.remove(bpy.data.objects['x'])
rod((4.70, 0, 1.275), (4.900, 0, 1.275), .138, 'tss_flir_ring', DARK, seg=40)
ball((4.875, 0, 1.275), (.050, .118, .118), 'tss_flir_lens', LENS)
box((4.80, .005, 1.510), (.150, .47, .245), 'tss_window_plate', DARK, .05)
for y, r in ((.115, .100), (-.120, .085)):                   # TV camera and laser windows
    rod((4.80, y, 1.515), (4.895, y, 1.515), r, 'tss_window_ring', BLACK, seg=36)
    ball((4.880, y, 1.515), (.035, r * .88, r * .88), 'tss_window_lens', LENS)
rod((4.78, .185, 1.345), (4.880, .185, 1.345), .030, 'tss_laser_spot', LENS)
for s in (1, -1):                                            # recessed walls each side of the sight
    link(prism(rounded([(4.30, 1.68), (4.78, 1.68), (4.60, 1.30), (4.40, 1.09), (4.25, 1.09)], .04), 'y',
               s * .325, s * .372), 'tss_cheek', PAINT)


def nose_side(s, t):
    # missile-warning sensors on the forward fuselage and laser/radar receivers
    rod((4.12, s * .40, 1.47), (4.34, s * .47, 1.47), .055, 'warning_sensor_' + t, PAINT, .062)
    ball((4.345, s * .472, 1.47), .052, 'warning_lens_' + t, LENS)
    rod((3.42, s * .47, 1.40), (3.66, s * .535, 1.40), .05, 'aar47_' + t, PAINT, .075)
    rod((3.655, s * .534, 1.40), (3.675, s * .539, 1.40), .060, 'aar47_lens_' + t, BLACK)
    ball((3.0, s * .545, 1.20), (.09, .03, .03), 'step_' + t, GREY, seg=16)
    ball((4.05, s * .435, 1.66), (.05, .02, .02), 'latch_' + t, DARK, seg=16)


mirror(nose_side)
# low-airspeed probe on the left of the windscreen
tube([(4.04, .39, 1.84), (4.02, .43, 2.28), (4.02, .44, 2.58), (4.08, .44, 2.67), (4.20, .44, 2.69)], .024, 'air_data_mast', GREY)
rod((4.18, .44, 2.69), (4.38, .44, 2.68), .016, 'air_data_probe', DARK)
rod((4.20, .36, 2.69), (4.20, .52, 2.69), .014, 'air_data_cross', DARK)
ball((4.20, .44, 2.69), .038, 'air_data_head', DARK, seg=20)

# ------------------------------------------------------------------ gun turret and ammunition bay
tur = []
for z, k in pchip(np.arange(6), np.array([(.98, .97), (.70, 1), (.56, .985), (.485, .93), (.448, .84), (.435, .70)]), np.linspace(0, 5, 31)):
    x, y = oval(3.37, 0, .36, .385, 3.4, 56)
    tur.append(np.stack([3.37 + (x - 3.37) * k, y * k, np.full(56, z)], 1))
link(rings(tur, 'gun_turret'), 'gun_turret', PAINT)
GA = math.radians(4)
gd = np.array([math.cos(GA), 0, math.sin(GA)])
g0 = np.array([3.64, 0, .70])
rod(g0, g0 + gd * .12, .135, 'gun_port', BLACK, .125, 32)
rod(g0 + gd * .05, g0 + gd * .30, .085, 'gun_cradle', DARK, .070)
for i in range(3):
    a = math.radians(90 + 120 * i)
    off = np.array([0, .048 * math.cos(a), .048 * math.sin(a)])
    rod(g0 + off, g0 + off + gd * 1.44, .0165, 'gun_barrel_%d' % i, DARK, seg=14)
    rod(g0 + off + gd * 1.44, g0 + off + gd * 1.445, .010, 'gun_bore_%d' % i, BLACK, seg=12)
for d in (.55, 1.34):
    rod(g0 + gd * d, g0 + gd * (d + .035), .074, 'gun_clamp', DARK, seg=24)
link(rings(xloft([(3.10, 0, .80, .43, .30, 6), (3.02, 0, .80, .545, .305, 7), (2.4, 0, .80, .555, .31, 7),
                  (2.0, 0, .80, .555, .305, 7), (1.86, 0, .84, .54, .25, 6), (1.70, 0, .88, .50, .20, 5)], 72), 'ammo_bay'), 'ammo_bay', PAINT)
link(rings(xloft([(3.16, 0, 1.20, .40, .16, 4), (3.05, 0, 1.18, .535, .17, 5), (1.7, 0, 1.18, .560, .17, 5), (1.2, 0, 1.15, .56, .17, 5)], 72), 'side_bay'), 'side_bay', PAINT)


def cheek(s, t):
    link(rings(xloft([(1.96, .38, 1.17, .15, .28, 4), (1.86, .40, 1.17, .205, .36, 4), (1.68, .40, 1.17, .245, .41, 4.2),
                      (1.0, .40, 1.17, .255, .43, 4.2), (.55, .40, 1.17, .235, .40, 4), (.20, .38, 1.17, .17, .30, 3.4)],
                     56, sy=s), 'cheek_fairing_' + t), 'cheek_fairing_' + t, PAINT)
    # formation light strip
    box((2.35, s * .563, 1.238), (.60, .006, .045), 'formation_light_' + t, STRIP, 0)


mirror(cheek)

# ------------------------------------------------------------------ rotor pylon and rear decking
link(rings(zloft([(2.62, 1.30, -1.30, .40, 2.3), (2.80, 1.14, -1.30, .365, 2.3), (3.00, .97, -1.25, .345, 2.4),
                  (3.18, .82, -1.12, .352, 2.5), (3.34, .70, -.90, .405, 2.6), (3.46, .63, -.70, .490, 2.6),
                  (3.55, .60, -.52, .575, 2.6), (3.58, .58, -.48, .580, 2.6), (3.585, .48, -.38, .48, 2.4)], 72), 'rotor_pylon'),
     'rotor_pylon', PAINT)
link(rings(xloft([(.30, 0, 2.86, .30, .28, 3), (-.10, 0, 2.90, .36, .32, 3.6), (-1.2, 0, 2.90, .385, .305, 4),
                  (-1.80, 0, 2.88, .375, .27, 4), (-2.02, 0, 2.84, .35, .22, 3.4), (-2.14, 0, 2.76, .28, .10, 2.6)], 60), 'rear_deck'), 'rear_deck', PAINT)
lathe([(-1.85, .10), (-2.27, .115), (-2.27, .095), (-2.05, .085)], (0, 0, 2.95), 'deck_exhaust', DARK)
rod((-2.06, 0, 2.95), (-2.05, 0, 2.95), .09, 'deck_exhaust_core', BLACK)
# intake grille and sensor on the front of the pylon
grille = rounded([(-.16, 3.02), (.16, 3.02), (.16, 3.13), (-.16, 3.13)], .05)


def pylon_patch(poly, out, name, material):
    """A piece of the pylon's own front surface, lifted by `out`, so fittings follow its curve."""
    me = bpy.data.objects['rotor_pylon'].data.copy()
    me.materials.clear()
    me.transform(Matrix.Translation((out, 0, 0)))
    o = link(me, name, material)
    boolean(o, prism(poly, 'x', .5, 1.3), 'INTERSECT')
    o.data.materials.clear()
    o.data.materials.append(material)


pylon_patch(grille, .004, 'pylon_grille', BLACK)
for z in (3.045, 3.075, 3.105):
    pylon_patch([(-.14, z - .005), (.14, z - .005), (.14, z + .005), (-.14, z + .005)], .010, 'grille_bar', GREY)
ball((.60, 0, 3.47), (.10, .06, .07), 'pylon_light', GREY, seg=20)
# exhaust stack and swept aerials on top
rod((-.62, 0, 3.38), (-.62, 0, 3.72), .085, 'apu_stack', DARK)
rod((-.62, 0, 3.72), (-.62, 0, 3.76), .15, 'apu_cap', DARK, .15)


def blade_plate(poly, y, th, name, material=GREY):
    link(prism(poly, 'y', y - th / 2, y + th / 2), name, material)


blade_plate([(1.24, 2.70), (1.42, 3.00), (1.44, 3.01), (1.12, 2.80), (1.06, 2.70)], 0, .022, 'wire_cutter_top')
blade_plate([(2.66, .52), (3.02, .16), (3.05, .15), (2.50, .52)], 0, .022, 'wire_cutter_bottom', DARK)

# ------------------------------------------------------------------ engines


def engine(s, t):
    st = [(-.30, .650, 2.29, .100, .25, 2.8), (.02, .650, 2.31, .125, .300, 2.8), (.10, .650, 2.315, .140, .318, 2.8),
          (.135, .650, 2.315, .172, .345, 2.8), (.115, .650, 2.31, .208, .378, 2.8), (.02, .648, 2.30, .250, .415, 2.7),
          (-.30, .645, 2.285, .300, .450, 2.6), (-.93, .635, 2.275, .315, .465, 2.6), (-1.70, .635, 2.27, .315, .468, 2.6),
          (-2.22, .640, 2.27, .315, .460, 2.5), (-2.45, .665, 2.265, .313, .415, 2.4), (-2.66, .705, 2.258, .298, .335, 2.35),
          (-2.84, .745, 2.25, .275, .275, 2.35), (-3.06, .790, 2.24, .250, .235, 2.4), (-3.09, .796, 2.24, .247, .232, 2.4),
          (-3.18, .812, 2.24, .247, .232, 2.4), (-3.19, .814, 2.24, .226, .212, 2.4), (-2.85, .745, 2.24, .212, .196, 2.4)]
    st = [(a, b - .065, *c) for a, b, *c in st]
    sub = 6
    mi = [1] * (2 * sub) + [0] * (12 * sub) + [2] * (2 * sub) + [1] * sub
    me = rings(xloft(st, 64, sub, s), 'engine_' + t, mi=mi)
    for m in (PAINT, BLACK, DARK):
        me.materials.append(m)
    link(me, 'engine_' + t, None)
    # saddle that joins the nacelle to the fuselage
    link(rings(xloft([(-.36, .45, 2.00, .10, .20, 3), (-.7, .46, 1.98, .16, .28, 3), (-1.8, .46, 1.96, .17, .28, 3),
                      (-2.6, .44, 1.95, .16, .24, 3), (-3.0, .36, 1.88, .10, .12, 3)], 40, 6, s), 'engine_saddle_' + t), 'engine_saddle_' + t, PAINT)


mirror(engine)

# ------------------------------------------------------------------ tail: drive-shaft cover, fin, stabiliser, bumper
link(rings(xloft([(-2.2, 0, 1.95, .10, .30, 3), (-2.9, 0, 1.85, .125, .14, 3), (-3.3, 0, 1.80, .11, .11, 3),
                  (-5.5, 0, 1.79, .10, .10, 3), (bx(-7.7), 0, 1.78, .09, .095, 3), (bx(-8.3), 0, 1.78, .06, .07, 3)], 32), 'driveshaft_cover'), 'driveshaft_cover', PAINT)
for x in (-3.9, -5.2, -6.5):
    box((x, 0, 1.79), (.03, .225, .212), 'cover_band', GREY, .01)
fin = []
FIN = [(1.42, -7.70, -8.47, .125), (1.60, -7.60, -8.62, .135), (1.87, -7.66, -8.72, .125), (2.30, -8.13, -8.90, .108),
       (2.62, -8.49, -9.03, .100), (2.74, -8.62, -9.07, .098), (2.79, -8.70, -9.05, .08)]
for z, xf, xr, w in pchip(np.arange(len(FIN)), np.array(FIN), np.linspace(0, len(FIN) - 1, 43)):
    x, y = oval(0, 0, 1, 1, 2, 48)
    u = (1 - x) / 2                                          # 0 leading edge, 1 trailing edge
    y = np.sign(y) * w * np.sqrt(np.clip(u, 0, 1)) * (1 - u ** 2.2 * .72) * 1.55 * np.where(u > .999, .0, 1)
    fin.append(np.stack([xf + (xr - xf) * u, np.clip(y, -w, w), np.full(48, z)], 1))
link(rings(fin, 'fin'), 'fin', PAINT)
# tail rotor gearbox and shaft
rod((-8.93, .02, 2.70), (-8.93, .02, 2.98), .125, 'tail_gearbox', DARK, .115, 28)
rod((-8.93, -.16, 2.88), (-8.93, .20, 2.88), .115, 'tail_gearbox_cross', DARK, .10, 28)
ball((-8.93, -.17, 2.88), (.10, .05, .10), 'tail_gearbox_cap', DARK, seg=20)
rod((-8.95, .18, 2.88), (-8.95, .50, 2.88), .045, 'tail_shaft', STEEL)
box((-8.80, .13, 3.0), (.12, .14, .08), 'tail_servo', DARK, .02)
for a in (0, 2.1, 4.2):
    rod((-8.93 + .10 * math.cos(a), .15, 2.88 + .10 * math.sin(a)), (-8.93 + .085 * math.cos(a), .34, 2.88 + .085 * math.sin(a)), .012, 'tail_link', DARK, seg=8)
rod((-8.58, 0, 1.70), (-8.68, 0, 1.70), .035, 'tail_light', LENS)


def airfoil(chord, th, n=40):
    """Closed section: x from 0 (leading edge) to -chord, z thickness."""
    u = (1 - np.cos(np.linspace(0, np.pi, n // 2))) / 2
    h = 5 * th * (.2969 * np.sqrt(u) - .126 * u - .3516 * u ** 2 + .2843 * u ** 3 - .1036 * u ** 4)
    return np.concatenate([-u, -u[-2:0:-1]]) * chord, np.concatenate([h, -h[-2:0:-1]]) * chord


def panel(st, sub=5, twist=None):
    """Lifting surface along y. Station: y, leading-edge x, chord, thickness ratio, z."""
    st = np.array(st, float)
    out = []
    for y, xl, c, th, z in pchip(np.arange(len(st)), st, np.linspace(0, len(st) - 1, (len(st) - 1) * sub + 1)):
        x, h = airfoil(c, th)
        out.append(np.stack([xl + x, np.full(len(x), y), z + h], 1))
    return out


def stab(s, t):
    link(rings(panel([(s * .10, -6.66, .85, .13, 1.47), (s * .60, -6.66, .85, .12, 1.47), (s * 1.10, -6.76, .75, .12, 1.47),
                      (s * 1.45, -6.90, .61, .12, 1.47), (s * 1.57, -6.98, .53, .11, 1.47), (s * 1.60, -7.05, .45, .05, 1.47)])), 'stabiliser_' + t, PAINT)


mirror(stab)
link(rings([np.stack([np.full(24, x), *oval(0, zc, a, b, 2.2, 24)], 1) for x, _, zc, a, b, _ in pchip(np.arange(5), np.array([
    (-8.0, 0, 1.34, .10, .10, 0), (-8.35, 0, 1.24, .065, .085, 0), (-8.55, 0, 1.17, .045, .055, 0),
    (-8.9, 0, 1.075, .04, .03, 0), (-9.22, 0, 1.01, .045, .022, 0)], float), np.linspace(0, 4, 33))], 'tail_bumper'), 'tail_bumper', PAINT)
rod((-9.18, 0, 1.018), (-9.27, 0, 1.0), .035, 'tail_bumper_shoe', DARK)

# belly fittings
box((-1.62, 0, .56), (.50, .36, .14), 'belly_fairing', PAINT, .04)
box((-3.32, 0, .66), (.20, .10, .24), 'belly_antenna', BLACK, .02)
box((-3.32, 0, .54), (.28, .16, .03), 'belly_antenna_foot', BLACK, .01)
blade_plate([(-4.6, .90), (-4.72, .66), (-4.82, .66), (-4.80, .90)], 0, .015, 'vhf_blade')
rod((1.0, 0, .62), (1.0, 0, .52), .06, 'belly_light', LENS)
for s in (1, -1):
    box((bx(-5.7), s * .315, 1.60), (.16, .06, .06), 'boom_light', WHITE, .015)
    rod((-3.55, s * .40, 1.63), (-3.68, s * .42, 1.63), .035, 'boom_sensor', GREY)

# ------------------------------------------------------------------ skids


def skid(s, t):
    y = s * 1.02
    tube([(2.74, y, .190), (2.62, y, .135), (2.42, y, .080), (2.15, y, .058), (0, y, .055), (-.86, y, .055)], .055, 'skid_' + t, GREY, 16)
    rod((2.73, y, .186), (2.84, y, .220), .030, 'skid_eye_' + t, STEEL, .012)
    box((.75, y, .110), (2.7, .055, .018), 'skid_tread_' + t, RUBBER)
    rod((-.84, y, .055), (-.89, y, .055), .058, 'skid_cap_' + t, STEEL)
    for x in (2.0, 1.75, .2, -.3):
        rod((x, y, .10), (x, y, .155), .012, 'skid_lug', STEEL, seg=8)
    for x, n in ((1.32, 'front'), (-.80, 'rear')):
        # bowed cross tube, streamlined section, 0.20 m wide at the fuselage
        tube([(x, s * .42, .70), (x, s * .60, .675), (x, s * .80, .55), (x, s * .94, .34), (x, s * 1.005, .12)],
             [.105, .105, .098, .09, .085], 'strut_%s_%s' % (n, t), GREY, 20, flat=.36)
        link(prism(rounded([(x - .16, .10), (x + .16, .10), (x + .085, .27), (x - .085, .27)], .02), 'y', s * .965, s * 1.045), 'skid_shoe', GREY)


mirror(skid)

# ------------------------------------------------------------------ stub wings and stores


def wing(s, t):
    out = []
    for y, xl, c, h, zt in pchip(np.arange(4), np.array([(.40, .97, 1.38, .395, 1.815), (.90, .94, 1.36, .350, 1.815),
                                                         (1.6, .90, 1.16, .290, 1.815), (2.08, .88, 1.08, .255, 1.815)]), np.linspace(0, 3, 25)):
        u, z = airfoil(1, 1.0, 48)
        z = np.sign(z) * np.minimum(np.abs(z) / np.abs(z).max(), 1) ** .75
        out.append(np.stack([xl + u * c, np.full(len(u), y * s), zt - h / 2 + z * h / 2], 1))
    link(rings(out, 'stub_wing_' + t), 'stub_wing_' + t, PAINT)
    # wing-tip fitting: tall rounded box that carries the outer pylon and the missile rail
    link(rings(xloft([(1.06, 2.15, 1.67, .06, .09, 3), (1.0, 2.15, 1.67, .095, .16, 3.4), (.7, 2.15, 1.665, .105, .185, 4),
                      (-.15, 2.15, 1.665, .10, .18, 4), (-.60, 2.15, 1.69, .05, .11, 3)], 40, 6, s), 'wing_tip_' + t), 'wing_tip_' + t, PAINT)
    for y, n in ((1.45, 'inner'), (2.07, 'outer')):
        link(prism(rounded([(.55, 1.60), (.48, 1.36), (-.42, 1.36), (-.50, 1.60)], .05), 'y', s * y - .05, s * y + .05), 'pylon_%s_%s' % (n, t), PAINT)
        for x in (.32, -.26):
            rod((x, s * y - .09, 1.36), (x, s * y + .09, 1.36), .018, 'sway_brace', DARK, seg=8, col='stores')


mirror(wing)


def rocket_pod(s, t):
    c = np.array([0, s * 2.07, 1.155])
    R = .205
    lathe([(.60, R * .97), (.70, R), (.69, R * .93), (.64, R * .92)], c, 'pod_rim_' + t, DARK, 'stores')
    lathe([(.62, R), (.60, R * 1.012), (.54, R * 1.012), (.53, R), (-.80, R), (-.98, R * .84), (-.99, R * .78), (-.90, R * .7)], c, 'rocket_pod_' + t, OLIVE, 'stores')
    rod(c + (.655, 0, 0), c + (.60, 0, 0), R * .955, 'pod_face_' + t, DARK, col='stores', seg=32)
    pts = [(0, 0)] + [(.076 * math.cos(a), .076 * math.sin(a)) for a in np.arange(6) * math.pi / 3] \
        + [(.150 * math.cos(a), .150 * math.sin(a)) for a in np.arange(12) * math.pi / 6 + .26]
    for y, z in pts:
        rod(c + (.60, y, z), c + (.668, y, z), .036, 'pod_tube', STEEL, col='stores', seg=16)
        rod(c + (.60, y, z), c + (.670, y, z), .031, 'pod_bore', BLACK, col='stores', seg=16)
        ball(c + (.664, y, z), (.045, .021, .021), 'rocket_nose', OLIVE, 'stores', seg=12)


def hellfire(c, col='stores'):
    c = np.array(c, float)
    r = .089
    lathe([(.815, .005), (.808, .035), (.785, .062), (.75, .080), (.70, r), (-.80, r), (-.815, .07)], c, 'hellfire', [MISSILE, SEEKER], col, seg=24, mi=[1, 1, 1, 0, 0, 0])
    lathe([(.40, r * 1.01), (.35, r * 1.01)], c, 'hellfire_band', YELLOW, col, seg=24)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        M = Matrix.Translation(c) @ Matrix.Rotation(a, 4, 'X')
        for nm, poly in (('canard', [(.50, .08), (.44, .155), (.38, .155), (.38, .08)]), ('fin', [(-.38, .08), (-.52, .165), (-.80, .165), (-.80, .08)])):
            me = prism(poly, 'y', -.005, .005)
            me.transform(M)
            link(me, 'hellfire_' + nm, MISSILE, col)


def launcher(s, t):
    y, z = s * 1.45, 1.00                                    # M299: central spine, two rails each side
    box((-.02, y, z + .10), (1.30, .09, .10), 'm299_spine_' + t, DARK, .015, col='stores')
    box((-.02, y, z - .06), (.80, .06, .44), 'm299_web_' + t, DARK, .015, col='stores')
    for x in (.30, -.26):
        box((x, y, 1.23), (.10, .07, .30), 'm299_lug', DARK, .01, col='stores')
        for dz in (.115, -.255):
            box((x, y, z + dz), (.07, .40, .05), 'm299_arm', DARK, .01, col='stores')
    for sy in (1, -1):
        for zz in (.02, -.35):
            box((-.02, y + sy * .165, z + zz + .098), (1.55, .06, .035), 'm299_rail', DARK, .008, col='stores')
            hellfire((.05, y + sy * .165, z + zz - .02))


def sidewinder(s, t):
    y, z = s * 2.42, 1.71
    c = np.array([-.10, y, z])
    r = .0635
    col = 'tip_missiles'
    box((-.15, s * 2.31, z), (2.3, .07, .10), 'lau7_rail_' + t, GREY, .02, col=col)
    box((.05, s * 2.25, z), (.60, .10, .09), 'lau7_mount_' + t, GREY, .02, col=col)
    lathe([(1.435, .012), (1.425, .030), (1.395, .046), (1.25, r), (.82, r), (.82, r), (-.55, r), (-.55, r), (-1.42, r), (-1.43, .045)], c, 'aim9_' + t,
          [WHITE, SEEKER, BLUE, MISSILE], col, seg=24, mi=[1, 1, 3, 3, 3, 2, 2, 0, 0])
    for k in range(4):
        M = Matrix.Translation(c) @ Matrix.Rotation(math.pi / 4 + k * math.pi / 2, 4, 'X')
        for nm, poly, m in (('canard', [(1.10, .05), (.90, .235), (.84, .235), (.86, .05)], WHITE),
                            ('fin', [(-.82, .05), (-1.08, .315), (-1.40, .315), (-1.40, .05)], WHITE)):
            me = prism(poly, 'y', -.005, .005)
            me.transform(M)
            link(me, 'aim9_' + nm, m, col)


for f in (rocket_pod, launcher, sidewinder):
    mirror(f)

# ------------------------------------------------------------------ main rotor
bpy.context.view_layer.update()


def rotor_root(name, loc):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = .5
    COL['rotors'].objects.link(e)
    e.location = loc
    e.parent = root
    bpy.context.view_layer.update()
    return e


mr = rotor_root('main_rotor', HUB)
K = dict(col='rotors', parent=mr)


def to_hub(o, az, at=HUB):
    """Geometry built around the origin pointing along +x: turn to azimuth, move to the hub."""
    o.data.transform(Matrix.Rotation(az, 4, 'Z'))
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.location = (0, 0, 0)
    return o


def zcyl(z0, z1, r0, r1, name, m, seg=40):
    return to_hub(rod((0, 0, z0), (0, 0, z1), r0, name, m, r1, seg, **K), 0)


zcyl(-.42, .12, .105, .105, 'mast', STEEL)
zcyl(-.37, -.27, .30, .30, 'swashplate_fixed', DARK)
zcyl(-.27, -.20, .27, .25, 'swashplate_rotating', STEEL)
zcyl(-.10, .06, .22, .22, 'hub_lower', DARK)
zcyl(.06, .12, .17, .13, 'hub_cap', DARK)
zcyl(.12, .15, .07, .06, 'hub_nut', STEEL)


def section(r, le, te, h, z, tw, n=40, squash=1.0):
    """Blade section at radius r; leading edge towards +y (the rotor turns anticlockwise seen from above)."""
    c = le - te
    u, t = airfoil(c, h)
    y = le + u
    p = np.stack([np.full(len(y), r), y, t], 1)
    a = math.radians(tw)
    y0 = le - c * .3
    yy, zz = p[:, 1] - y0, p[:, 2]
    p[:, 1], p[:, 2] = y0 + yy * math.cos(a) - zz * math.sin(a), z + yy * math.sin(a) + zz * math.cos(a)
    return p


def loft_y(st, sub):
    st = np.array(st, float)
    q = np.linspace(0, len(st) - 1, (len(st) - 1) * sub + 1)
    return pchip(np.arange(len(st)), st, q)


for i in range(4):
    az = i * math.pi / 2
    up = 0 if i % 2 == 0 else .07                             # two yokes, stacked
    zb = lambda r: up * max(0, 1 - r / 1.6) + .006 * r        # slight pre-cone
    t = '_%d' % i
    to_hub(box((.24, 0, up + .02), (.48, .25, .085), 'yoke' + t, DARK, .03, **K), az)
    # cuff: fat oval tube from the hub to the fold hinge
    cs = []
    for r, w, h, dz in loft_y([(.38, .15, .070, .02), (.52, .165, .090, .02), (.80, .150, .090, .01), (1.2, .125, .080, .0),
                               (1.62, .115, .074, .0), (1.80, .12, .070, .0)], 6):
        y, z = oval(0, zb(r) + dz * .6, w, h, 2.4, 32)
        cs.append(np.stack([np.full(32, r), y, z], 1))
    to_hub(link(rings(cs, 'cuff' + t), 'cuff' + t, CUFF, **K), az)
    # elastomeric damper and pitch horn
    to_hub(rod((.46, 0, up + .07), (.46, 0, up + .145), .075, 'damper' + t, DARK, .065, 24, **K), az)
    to_hub(rod((.46, 0, up + .145), (.46, 0, up + .165), .045, 'damper_bolt' + t, STEEL, **K), az)
    to_hub(box((.44, .22, up - .04), (.10, .22, .07), 'pitch_horn' + t, DARK, .015, **K), az)
    to_hub(rod((.44, .30, up - .06), (.20, .135, -.225), .022, 'pitch_link' + t, STEEL, seg=12, **K), az)
    # folding hinge
    zc = zb(1.87)
    to_hub(box((1.87, 0, zc), (.17, .27, .135), 'fold_block' + t, DARK, .03, **K), az)
    for y in (.13, -.13):
        to_hub(rod((1.87, y, zc - .10), (1.87, y, zc + .10), .050, 'fold_pin' + t, DARK, seg=16, **K), az)
    to_hub(box((1.99, 0, zc), (.16, .22, .12), 'fold_fork' + t, DARK, .02, **K), az)
    # blade: chord 0.64 m, root cut-out on the trailing side, swept tapered tip
    bs = []
    for r, le, te, h, tw in loft_y([(1.95, .13, -.13, .42, 7), (2.10, .16, -.15, .30, 7), (2.30, .18, -.26, .19, 7), (2.55, .19, -.42, .13, 6.5),
                                    (2.80, .19, -.45, .115, 6), (4.6, .19, -.45, .105, 2.5), (6.55, .19, -.45, .095, -1),
                                    (6.75, .175, -.45, .09, -1.4), (7.0, .06, -.45, .085, -1.8), (7.22, -.09, -.45, .08, -2.2), (7.315, -.18, -.44, .05, -2.4)], 6):
        bs.append(section(r, le, te, h, zb(r), tw))
    to_hub(link(rings(bs, 'blade' + t), 'blade' + t, BLADE, **K), az)
    to_hub(box((6.42, -.475, zb(6.4) + .005), (.34, .08, .010), 'trim_tab' + t, BLADE, rot=(math.radians(-1), 0, 0), **K), az)

# shape key "droop": 1 = parked blades hanging under their own weight, -1 = coned up in hard flight
for o in list(COL['rotors'].objects):
    if o.name.startswith(('blade', 'trim_tab')):
        o.shape_key_add(name='Basis')
        k = o.shape_key_add(name='droop')
        k.slider_min = -1.5
        for v in k.data:
            v.co.z -= .42 * max(0, (v.co.to_2d().length - 1.9) / 5.4) ** 1.7

# ------------------------------------------------------------------ tail rotor (turns about y)
tr = rotor_root('tail_rotor', TAIL_HUB)
KT = dict(col='rotors', parent=tr)


def to_tail(o, a):
    o.data.transform(Matrix.Rotation(a, 4, 'Y'))
    o.matrix_parent_inverse = Matrix.Identity(4)
    return o


to_tail(rod((0, -.10, 0), (0, .12, 0), .085, 'tr_hub', DARK, .075, 24, **KT), 0)
for i in range(4):
    a, oy, t = i * math.pi / 2 + math.radians(35), (.05 if i % 2 else -.05), '_%d' % i
    to_tail(box((.13, oy, 0), (.26, .075, .14), 'tr_yoke' + t, DARK, .02, **KT), a)
    to_tail(rod((.20, oy - .02, .10), (.05, -.16, .06), .012, 'tr_link' + t, STEEL, seg=8, **KT), a)
    st = []
    for r, le, te, h, tw in loft_y([(.22, .05, -.05, .5, 9), (.33, .09, -.11, .16, 9), (.42, .09, -.115, .12, 8.5), (1.0, .09, -.115, .11, 4), (1.47, .09, -.115, .10, 0), (R_TAIL, .08, -.11, .05, 0)], 5):
        p = section(r, le, te, h, 0, tw)
        st.append(np.stack([p[:, 0], p[:, 2] + oy, p[:, 1]], 1))
    to_tail(link(rings(st, 'tr_blade' + t), 'tr_blade' + t, GREY, **KT), a)

# ------------------------------------------------------------------ checks and save
bpy.context.view_layer.update()
lo, hi = np.full(3, 1e9), np.full(3, -1e9)
tris = 0
for o in scene.objects:
    if o.type == 'MESH':
        v = np.array([o.matrix_world @ x.co for x in o.data.vertices])
        lo, hi = np.minimum(lo, v.min(0)), np.maximum(hi, v.max(0))
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
fv = np.array([v.co for v in fus.data.vertices])
print('bounds', lo.round(3), hi.round(3), 'triangles', tris, 'objects', len(scene.objects))
print('fuselage verts', len(fv), 'overall length (rotors turning)', round(R_MAIN - TAIL_HUB.x + R_TAIL, 3), 'height', round(TAIL_HUB.z + R_TAIL, 3))
bm = bmesh.new()
bm.from_mesh(fus.data)
print('fuselage open edges', sum(1 for e in bm.edges if len(e.link_faces) != 2))
bm.free()

# ready-to-render view
COL['view'] = bpy.data.collections.new('view')
scene.collection.children.link(COL['view'])
w = bpy.data.worlds.new('sky')
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .88, 1)
scene.world = w
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle = 3.5, .012
sun.rotation_euler = Vector((.5, -.6, .9)).to_track_quat('Z', 'Y').to_euler()
cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
cam.location = (17, -15, 6.5)
cam.rotation_euler = (Vector((-1.2, 0, 2.1)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.lens = 48
for o in (sun, cam):
    COL['view'].objects.link(o)
scene.camera = cam
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_denoising = 64, True
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.view_settings.look = 'AgX - Medium High Contrast'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
