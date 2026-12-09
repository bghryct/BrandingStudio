"""
Cloth-simulated garments for the Branding Studio mockups: a T-shirt, a hoodie and a tote bag.

Each is sewn from two layers cut from the app's own flat pattern (tools/blender/data/
garments_M.json, size M), inflated with Blender's cloth solver (pressure + mild gravity, the
shoulders or the bag's top hem pinned) and exported as one mesh "garment" with two material
slots, "front" and "back".

    Blender -b --python tools/blender/cloth.py -- tee|hoodie|tote [--frames N] [--preview out_dir]

The defaults reproduce the shipped GLBs (no environment needed). The garments hang on a ghost-
mannequin body form with a real torso's side profile (~22–24 cm deep at the chest for size M,
shallower at the neck and waist; body_collider), shoulders wider than the chest and arms that
follow the armholes in. Environment overrides for experiments: DEPTH, FORM (body | slab),
FORM_EASE, FORM_SHOULDER, ARM_INSET, ARM_FILL, ARM_TAPER, ARM_BEYOND, SHOULDER_PIN, SHOULDER_DROP,
HOOD_SHELL, OUT_DIR, DEBUG=<dir>.

Output contract (three.js after the glTF exporter's Y-up conversion; 1 unit = 1 mm):
  x = pattern x (viewer's right in the front view, x = 0 the centre line)
  y = up, the rest pattern's shoulder/neck high point at y = 0 (y = -gy); tote: bottom at 0, top hem 420
  z = toward the viewer for the front layer
  TEXCOORD_0 = rest pattern position in front-view coordinates for BOTH layers:
      u = (gx - X0) / W, v = 1 - (gy - Y0) / H   (garments; box in data/<name>.uvbox.json)
      u = (x + 190) / 380, v = 1 - gy / 420     (tote; gy measured down from the top hem)
"""
import bpy
import bmesh
import json
import math
import os
import random
import sys

from mathutils import Vector, geometry

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DATA = os.path.join(HERE, 'data')
OUT = os.path.join(ROOT, 'public', 'models')
MM = 0.001  # simulate in metres (gravity and pressure behave physically), export in mm


# --------------------------------------------------------------------------- geometry helpers

def resample(chain, step):
    """Points along an open polyline every ~step (mm), both ends included."""
    out = [chain[0]]
    for a, b in zip(chain, chain[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, round(L / step))
        for k in range(1, n + 1):
            t = k / n
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def inside(poly, x, y):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def seg_dist(px, py, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(px - a[0] - t * dx, py - a[1] - t * dy)


def edge_dist(poly, x, y):
    return min(seg_dist(x, y, poly[i - 1], poly[i]) for i in range(len(poly)))


def interior_points(poly, step, seed=0):
    """Jittered hexagonal grid inside a polygon, away from its edges."""
    rnd = random.Random(seed)
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    pts = []
    dy = step * math.sqrt(3) / 2
    row = 0
    y = min(ys) + dy * 0.5
    while y < max(ys):
        x = min(xs) + (step / 2 if row % 2 else 0)
        while x < max(xs):
            jx, jy = x + rnd.uniform(-0.12, 0.12) * step, y + rnd.uniform(-0.12, 0.12) * step
            if inside(poly, jx, jy) and edge_dist(poly, jx, jy) > step * 0.62:
                pts.append((jx, jy))
            x += step
        y += dy
        row += 1
    return pts


def triangulate(boundary, interior):
    """Constrained Delaunay inside `boundary` (a closed loop of 2D points)."""
    verts = [Vector((p[0], p[1])) for p in boundary + interior]
    n = len(boundary)
    edges = [(i, (i + 1) % n) for i in range(n)]
    res = geometry.delaunay_2d_cdt(verts, edges, [list(range(n))], 1, 1e-4)
    out_verts, _, faces, orig_verts = res[0], res[1], res[2], res[3]
    remap = []
    for i, ov in enumerate(orig_verts):
        remap.append(ov[0] if ov else None)
    tris = []
    for f in faces:
        ids = [remap[i] for i in f]
        if None in ids:
            raise RuntimeError('triangulation created a new vertex; boundary self-intersects?')
        tris.append(ids)
    return tris


# --------------------------------------------------------------------------- colliders

def ring_mesh(name, rings, cap=True):
    """A tube from rings of 3D points (metres); optional end caps. Returns the object."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(vs[0][::-1])
        bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def collider(ob, grow_frames, friction=None):
    """Collision object that grows from a sliver to full depth (blender Y) over grow_frames."""
    mod = ob.modifiers.new('Collision', 'COLLISION')
    ob.collision.thickness_outer = 0.0012
    ob.collision.thickness_inner = 0.05
    ob.collision.cloth_friction = friction if friction is not None else float(os.environ.get('FRICTION', 0.1))
    ob.collision.damping = 0.4
    ob.scale = (1, 0.004, 1)
    ob.keyframe_insert('scale', frame=1)
    ob.scale = (1, 1, 1)
    ob.keyframe_insert('scale', frame=grow_frames)
    ob.hide_render = True
    return mod


# Side profile of the ghost-mannequin body form (size M; mm below the shoulder line → share of
# the chest's half depth), in front of the side seams and behind them: neck base, upper chest and
# shoulder blades, the chest (deepest just above the underarm), the waist and the hips. Without
# it the form was a constant-depth slab and the garment a thin column from the side.
FRONT_PROFILE = [(0, 0.40), (40, 0.58), (90, 0.80), (160, 0.96), (230, 1.0), (300, 0.97), (390, 0.91), (470, 0.87), (560, 0.88), (660, 0.92), (760, 0.93)]
BACK_PROFILE = [(0, 0.50), (40, 0.72), (90, 0.91), (160, 1.0), (230, 0.98), (300, 0.93), (390, 0.88), (470, 0.85), (560, 0.88), (660, 0.92), (760, 0.93)]


def profile_at(keys, gy):
    """Catmull–Rom through (gy, value) keys, clamped at the ends."""
    if gy <= keys[0][0]:
        return keys[0][1]
    if gy >= keys[-1][0]:
        return keys[-1][1]
    for i in range(len(keys) - 1):
        g0, v1 = keys[i]
        g1, v2 = keys[i + 1]
        if gy <= g1:
            v0 = keys[max(0, i - 1)][1]
            v3 = keys[min(len(keys) - 1, i + 2)][1]
            t = (gy - g0) / (g1 - g0)
            return 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t * t + (-v0 + 3 * v1 - 3 * v2 + v3) * t * t * t)
    return keys[-1][1]


def body_section(a, bf, bb, n):
    """A torso cross-section (mm): half width a, half depths bf in front (−Y, the viewer) and bb
    behind; super-elliptic (fuller than an ellipse, a little flatter across the back)."""
    pts = []
    for i in range(n):
        th = 2 * math.pi * i / n
        c, s = math.cos(th), math.sin(th)
        e = 2 / (FORM_SQUARE_FRONT if s < 0 else FORM_SQUARE_BACK)
        pts.append((a * math.copysign(abs(c) ** e, c), (bf if s < 0 else bb) * math.copysign(abs(s) ** e, s)))
    return pts


def perimeter(pts):
    return sum(math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) for i in range(len(pts)))


def fit_half_width(target, bf, bb):
    """Half width of the section whose girth is `target` (mm) at these depths."""
    lo, hi = 20.0, 800.0
    for _ in range(48):
        mid = (lo + hi) / 2
        if perimeter(body_section(mid, bf, bb, 96)) < target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def body_collider(g, depth, sleeve):
    """Ghost-mannequin body form under the garment: a real torso's side profile (FRONT_PROFILE /
    BACK_PROFILE, `depth` mm deep at the chest) with a rounded shoulder cap narrowing to the neck.
    Below the underarm its girth follows the garment's own (the side seams' width × 4, less
    FORM_EASE), so the deeper the body the narrower its front, as a cloth tube of fixed girth
    wraps it; it stops a little above the hem so the hem hangs instead of riding up."""
    cw, length, neck = g['chest'], g['length'], g['neckW']
    sx, sy = sleeve[0]
    ux, uy = sleeve[3]
    hx, hy = g['front'][5]['x'], g['front'][5]['y']
    sm = lambda t: (lambda u: u * u * (3 - 2 * u))(max(0.0, min(1.0, t)))
    half = depth / 2

    def side_x(gy):
        t = max(0.0, min(1.0, (gy - uy) / max(1.0, hy - uy)))
        return ux + (hx - ux) * t

    def depths(gy):
        return half * profile_at(FRONT_PROFILE, gy), half * profile_at(BACK_PROFILE, gy)

    def girth_a(gy):
        bf, bb = depths(gy)
        # Snug at the chest, filling the garment towards the hem: a cloth tube with girth to spare
        # there billows out at the back, as if the garment leaned.
        ease = FORM_EASE + (FORM_EASE_HEM - FORM_EASE) * sm((gy - uy) / max(1.0, hy - uy))
        return fit_half_width(ease * 4 * side_x(gy), bf, bb)

    a_chest = girth_a(uy)
    # Shoulders are wider than the chest (deltoids): the form narrows from them into the armpits.
    top = sx * SHOULDER_FIT * FORM_SHOULDER[g['kind']]
    rings = []
    n = 48
    stations = [2, 6, 12, 20, 30, sy, sy + 14, sy + 30, 70, 100, 130, 165, 200, 235, uy, 300, 350, 400, 450, 500, 560, 620, length - 90, length - 45]
    for gy in sorted(set(s for s in stations if 0 < s <= length - 45)):
        if gy <= sy + 30:
            # Rounded shoulder cap: the top narrows to the neck along a quarter ellipse.
            t = max(0.0, min(1.0, gy / (sy + 30)))
            a = neck * 0.95 + (top - neck * 0.95) * math.sin(t * math.pi / 2)
        elif gy < uy:
            a = top + (a_chest - top) * sm((gy - sy - 30) / max(1.0, uy - sy - 30))
        else:
            a = girth_a(gy)
        bf, bb = depths(gy)
        rings.append([(x * MM, y * MM, -gy * MM) for x, y in body_section(a, bf, bb, n)])
    if os.environ.get('DEBUG'):
        for gy in (2, sy + 30, uy, 450, length - 45):
            bf, bb = depths(gy)
            print(f'form gy {gy}: depth {bf + bb:.0f} (front {bf:.0f}, back {bb:.0f}), width {2 * (girth_a(gy) if gy >= uy else a_chest):.0f}')
    return ring_mesh('torso', rings), a_chest


def torso_collider(cw, length, depth, neck, shoulder):
    """(FORM=slab, the earlier form: a constant-depth slab, thin from the side.)
    Ghost-mannequin torso sized to the flat pattern: the top follows the shoulder line from the
    neck to the shoulder point, then the chest at ~95 % of the pattern's half width with a flat-ish
    elliptic section (the cloth's circumference wraps it with a little ease, so the garment keeps
    its flat width), running a little past the hem so the hem hangs instead of riding up."""
    sx, sy = shoulder
    sm = lambda t: (lambda u: u * u * (3 - 2 * u))(max(0.0, min(1.0, t)))
    rings = []
    n = 44
    stations = [2, 6, 12, 18, sy, sy + 14, sy + 32, 70, 100, 140, 200, 300, 420, 540, length - 90, length - 45]
    rnd = ROUND_SHOULDERS
    for gy in sorted(set(stations)):
        if rnd > 0:
            # A rounded shoulder cap: the top narrows to the neck along a quarter ellipse and the
            # section is already body-deep at the shoulder line, so the cloth drapes over a
            # curve instead of breaking over a corner.
            top = sx * SHOULDER_FIT * (1 - 0.12 * rnd)
            if gy <= sy + 30:
                t = max(0.0, min(1.0, gy / (sy + 30)))
                a = neck * 0.95 + (top - neck * 0.95) * math.sin(t * math.pi / 2)
            else:
                a = top + (cw * CHEST_FIT - top) * sm((gy - sy - 30) / 50.0)
            b0 = 9.0 + 26.0 * rnd
            b = b0 + (depth / 2 - b0) * sm(gy / (80.0 - 20.0 * rnd))
        elif gy <= sy:
            a = neck * 0.95 + (sx * SHOULDER_FIT - neck * 0.95) * sm(gy / sy)
            b = 9.0 + (depth / 2 - 9.0) * sm(gy / 80.0)
        else:
            a = sx * SHOULDER_FIT + (cw * CHEST_FIT - sx * SHOULDER_FIT) * sm((gy - sy) / 46.0)
            b = 9.0 + (depth / 2 - 9.0) * sm(gy / 80.0)
        rings.append([(a * math.cos(2 * math.pi * i / n) * MM, b * math.sin(2 * math.pi * i / n) * MM, -gy * MM) for i in range(n)])
    return ring_mesh('torso', rings)


def arm_collider(name, sleeve_poly, back=60.0, beyond=120.0, fill=0.25, taper=0.0, mirror=False, drop=0.0, frames=(20, 34), inset=0.0, inset_frames=(6, 30)):
    """An arm inside the sleeve: at each station along the sleeve axis the ring is centred
    between the sleeve's top and under seams and sized to the flat sleeve width (a tube of
    flat width w has radius w / pi; fill 0.3 leaves a little ease; `taper` slims it towards the
    cuff). It then swings down by
    `drop` degrees about the armhole, taking the sleeve with it (a relaxed ghost-mannequin arm)."""
    sh, outer, inner, under = [(p[0] * (-1 if mirror else 1), p[1]) for p in sleeve_poly]

    def lerp(a, b, t):
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    pivot = lerp(sh, under, 0.5)
    rings = []
    n = 28
    stations = [-back / 300.0, 0.0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.0 + beyond / 500.0]
    for t in stations:
        tc = max(0.0, min(1.0, t))
        top, bot = lerp(sh, outer, tc), lerp(under, inner, tc)
        c = lerp(top, bot, 0.5)
        ax = (lerp(outer, inner, 0.5)[0] - lerp(sh, under, 0.5)[0], lerp(outer, inner, 0.5)[1] - lerp(sh, under, 0.5)[1])
        L = math.hypot(*ax)
        ux, uy = ax[0] / L, ax[1] / L
        # The sleeve's width across its axis (the seam-to-seam diagonal overstates it at the armhole).
        w = abs((top[0] - bot[0]) * uy - (top[1] - bot[1]) * ux)
        if t < 0:
            c = (c[0] + ux * t * 300.0, c[1] + uy * t * 300.0)
        elif t > 1:
            c = (c[0] + ux * (t - 1) * 500.0, c[1] + uy * (t - 1) * 500.0)
        # A real arm is slimmer than the sleeve and narrows towards the elbow: the sleeve drapes
        # over it instead of being held open as a round tube.
        r = fill * w * (1.0 - taper * tc)
        px, py = uy, -ux  # across the sleeve, in plane
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            gx, gy = c[0] + px * r * math.cos(a), c[1] + py * r * math.cos(a)
            ring.append(((gx - pivot[0]) * MM, r * math.sin(a) * MM, -(gy - pivot[1]) * MM))
        rings.append(ring)
    ob = ring_mesh(name, rings)
    ob.location = (pivot[0] * MM, 0, -pivot[1] * MM)
    if inset:
        # The body form is narrower than the flat pattern (its girth wraps a deep chest): the arm
        # moves in with the armhole as the form grows, taking the sleeve with it.
        ob.keyframe_insert('location', frame=inset_frames[0])
        ob.location.x += (inset if mirror else -inset) * MM
        ob.keyframe_insert('location', frame=inset_frames[1])
    if drop:
        ob.rotation_euler = (0, 0, 0)
        ob.keyframe_insert('rotation_euler', frame=frames[0])
        ob.rotation_euler = (0, math.radians(-drop if mirror else drop), 0)
        ob.keyframe_insert('rotation_euler', frame=frames[1])
    return ob


def head_collider(neck):
    """A head-sized ellipsoid behind and above the neck that fills the hood."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, diameter=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * 0.082, v.co.y * 0.09 + 0.012, v.co.z * 0.11 + 0.105))
    me = bpy.data.meshes.new('head')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('head', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# --------------------------------------------------------------------------- garment build

class Sewn:
    """Two (or more) layers sharing seam vertices; rest pattern coordinates kept for the UVs."""

    def __init__(self):
        self.bm = bmesh.new()
        self.rest = {}  # BMVert -> (gx, gy)
        self.shared = {}  # rounded (gx, gy) -> BMVert (seam vertices)
        self.pins = set()

    def vert(self, gx, gy, depth=0.0, key=None):
        if key is not None and key in self.shared:
            return self.shared[key]
        v = self.bm.verts.new((gx * MM, depth * MM, -gy * MM))
        self.rest[v] = (gx, gy)
        if key is not None:
            self.shared[key] = v
        return v

    def layer(self, chains, step, side, material, seed, bulge=8.0, poly_override=None):
        """chains: list of (points, shared) forming the closed outline in order. side -1 = front (toward -Y = viewer)."""
        boundary, kinds = [], []
        for pts, shared in chains:
            pts = resample(pts, step)
            for i, p in enumerate(pts[:-1]):
                boundary.append(p)
                # Chain ends are always shared (they are seam corners).
                kinds.append(shared or i == 0)
        poly = poly_override or boundary
        interior = interior_points(poly, step, seed)
        tris = triangulate(boundary, interior)
        verts = []
        for i, p in enumerate(boundary):
            key = (round(p[0], 3), round(p[1], 3))
            # Open edges (hem, cuffs, neckline) start off the mid-plane with their layer, so the
            # growing forms push them out with the rest instead of pinching them.
            verts.append(self.vert(p[0], p[1], 0.0 if kinds[i] else side * bulge, key if kinds[i] else None))
        for p in interior:
            d = edge_dist(poly, p[0], p[1])
            # Start the layers apart (the colliders grow out of the gap between them).
            verts.append(self.vert(p[0], p[1], side * bulge * min(1.0, d / 25.0)))
        self.last = verts
        for t in tris:
            a, b, c = verts[t[0]], verts[t[1]], verts[t[2]]
            if len({a, b, c}) < 3:
                continue
            try:
                f = self.bm.faces.new((a, b, c))
            except ValueError:
                continue
            f.material_index = material
            # Orient: front faces look toward -Y (the viewer), back faces toward +Y.
            n = (b.co - a.co).cross(c.co - a.co)
            if n.y * side < 0:
                f.normal_flip()
        return boundary


def chains_for(poly, nw_idx_neck_start=13):
    """Split the app's 29-point garment outline into its seams and openings."""
    P = [(p['x'], p['y']) for p in poly]
    return {
        'seam_r': [P[0], P[1], P[2]],       # neck point -> shoulder -> outer cuff
        'cuff_r': [P[2], P[3]],
        'side_r': [P[3], P[4], P[5]],       # inner cuff -> underarm -> hem
        'hem': [P[5], P[6], P[7], P[8]],
        'side_l': [P[8], P[9], P[10]],
        'cuff_l': [P[10], P[11]],
        'seam_l': [P[11], P[12], P[13]],
        'neck': [P[13]] + P[14:] + [P[0]],
    }


def build_garment(kind, step):
    g = json.load(open(os.path.join(DATA, 'garments_M.json')))[kind]
    F = chains_for(g['front'])
    B = chains_for(g['back'])
    s = Sewn()
    front_chain = [(F['seam_r'], True), (F['cuff_r'], False), (F['side_r'], True), (F['hem'], False), (F['side_l'], True), (F['cuff_l'], False), (F['seam_l'], True), (F['neck'], False)]
    s.layer(front_chain, step, -1, 0, 1)
    if kind == 'hoodie' and HOOD_SHELL:
        # The hood is sewn on and draped in a second pass (add_hood): the body gets a plain
        # back neckline here.
        back_chain = [(B['seam_r'], True), (B['cuff_r'], False), (B['side_r'], True), (B['hem'], False), (B['side_l'], True), (B['cuff_l'], False), (B['seam_l'], True), (B['neck'], False)]
        s.layer(back_chain, step, +1, 1, 2)
    elif kind == 'hoodie':
        hood = [(p['x'], p['y']) for p in g['hood']]
        arc = hood[1:-1]  # (-133,-20) over the head to (133,-20)
        nl = B['seam_l'][-1]  # (-nw, 0)
        nr = B['seam_r'][0]   # (nw, 0)
        back_neck = [nl] + arc + [nr]
        back_chain = [(B['seam_r'], True), (B['cuff_r'], False), (B['side_r'], True), (B['hem'], False), (B['side_l'], True), (B['cuff_l'], False), (B['seam_l'], True), (list(reversed(back_neck)) if False else back_neck, True)]
        # Back + hood (one layer); the hood arc is a seam shared with the hood lining.
        s.layer(back_chain, step, +1, 1, 2)
        # Hood lining: the inside of the hood, sewn to the back along the arc, open along the face.
        lining_chain = [(arc, True), ([arc[-1], arc[0]], False)]
        s.layer(lining_chain, step, -1, 1, 3, bulge=10.0)
        # Hood DOWN: fold everything above the neck line back over the shoulders, so it drapes
        # down the back with its opening showing instead of standing up like a head.
        phi = math.radians(float(os.environ.get('HOOD_FOLD', 100)))
        for v, (gx, gy) in s.rest.items():
            if gy < 0:
                y, z = v.co.y, v.co.z
                v.co.y = y * math.cos(phi) + z * math.sin(phi)
                v.co.z = -y * math.sin(phi) + z * math.cos(phi)
    else:
        back_chain = [(B['seam_r'], True), (B['cuff_r'], False), (B['side_r'], True), (B['hem'], False), (B['side_l'], True), (B['cuff_l'], False), (B['seam_l'], True), (B['neck'], False)]
        s.layer(back_chain, step, +1, 1, 2)
    # Pin the shoulder seams between the neck and the shoulder points (an invisible form).
    shoulder = resample([F['seam_r'][0], F['seam_r'][1]], step) + resample([F['seam_l'][1], F['seam_l'][2]], step)
    sx = F['seam_r'][1][0]
    for p in shoulder:
        key = (round(p[0], 3), round(p[1], 3))
        if key in s.shared:
            v = s.shared[key]
            # Pinned from the neck out to SHOULDER_PIN mm: beyond it the seam rests on the form's
            # rounded shoulder instead of being held up in a straight ridge.
            if abs(p[0]) - g['neckW'] <= SHOULDER_PIN[kind]:
                s.pins.add(v)
            # A natural shoulder slopes more than the flat pattern's seam: lower the pinned seam
            # towards the shoulder point on an easing curve (rounded, not a corner).
            t = max(0.0, (abs(p[0]) - g['neckW']) / max(1.0, sx - g['neckW']))
            v.co.z -= SHOULDER_DROP[kind] * MM * (t ** 1.5)
    allpts = [(p['x'], p['y']) for p in g['front']] + ([(p['x'], p['y']) for p in g['hood']] if kind == 'hoodie' else [])
    X0, X1 = min(p[0] for p in allpts) - 6, max(p[0] for p in allpts) + 6
    Y0, Y1 = min(p[1] for p in allpts) - 6, max(p[1] for p in allpts) + 6
    box = {'X0': X0, 'Y0': Y0, 'W': X1 - X0, 'H': Y1 - Y0}
    uvf = lambda gx, gy: ((gx - box['X0']) / box['W'], 1 - (gy - box['Y0']) / box['H'])

    def colliders():
        sp = [(p['x'], p['y']) for p in g['sleevePoly']]  # shoulder, outer cuff, inner cuff, underarm
        if FORM == 'body':
            depth = float(os.environ.get('DEPTH', FORM_DEPTH[kind]))
            form, a_chest = body_collider(g, depth, sp)
            obs = [form]
            # The underarm seam follows the form's side in: so do the arms (less a little room).
            inset = max(0.0, sp[3][0] - a_chest - ARM_ROOM[kind]) * ARM_INSET
        else:
            depth = float(os.environ.get('DEPTH', 92.0 if kind == 'tee' else 96.0))
            obs = [torso_collider(g['chest'], g['length'], depth, g['neckW'], sp[0])]
            inset = 0.0
        if ARMS.get(kind, True):
            drop = DROP[kind]
            obs.append(arm_collider('arm_r', sp, fill=ARM_FILL[kind], taper=ARM_TAPER[kind], beyond=ARM_BEYOND, drop=drop, inset=inset))
            obs.append(arm_collider('arm_l', sp, fill=ARM_FILL[kind], taper=ARM_TAPER[kind], beyond=ARM_BEYOND, mirror=True, drop=drop, inset=inset))
        return obs

    return s, box, uvf, colliders


def build_tote(step):
    W, H = 380.0, 420.0
    s = Sewn()
    L, R = -W / 2, W / 2
    # gy measured downward from the top hem (0 .. 420).
    chain = [([(R, 0), (R, H)], True), ([(R, H), (L, H)], True), ([(L, H), (L, 0)], True), ([(L, 0), (R, 0)], False)]
    shared = set()
    for side, mat, seed in ((-1, 0, 1), (+1, 1, 2)):
        s.layer(chain, step, side, mat, seed, bulge=6.0)
        # Open the mouth a little: this layer's own top-hem vertices start apart.
        for v in s.last:
            gx, gy = s.rest[v]
            if gy < 1e-6 and v not in s.shared.values():
                v.co.y = side * 7 * MM
    # Held by the handles: pin the top hem only around the four strap ends (x = ±95 mm).
    for v, (gx, gy) in s.rest.items():
        if gy < 1e-6 and min(abs(gx - 95), abs(gx + 95)) < 22:
            s.pins.add(v)
    box = {'X0': L, 'Y0': 0.0, 'W': W, 'H': H}
    uvf = lambda gx, gy: ((gx + 190) / 380, 1 - gy / 420)
    return s, box, uvf, lambda: []


# --------------------------------------------------------------------------- simulation

def make_object(s, uvf, name='garment'):
    bm = s.bm
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for l in f.loops:
            gx, gy = s.rest[l.vert]
            l[uv].uv = uvf(gx, gy)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    pins = [v.index for v in bm.verts if v in s.pins]
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    for nm in ('front', 'back'):
        m = bpy.data.materials.new(nm)
        me.materials.append(m)
    vg = ob.vertex_groups.new(name='pin')
    vg.add(pins, 1.0, 'REPLACE')
    # Hems, cuffs and the neckband are double-stitched: stiffer to bend near the free edges.
    bm2 = bmesh.new()
    bm2.from_mesh(me)
    edge = set(v for v in bm2.verts if v.is_boundary)
    ring = set(edge)
    for _ in range(2):
        ring |= set(e.other_vert(v) for v in list(ring) for e in v.link_edges)
    hem = ob.vertex_groups.new(name='hem')
    hem.add([v.index for v in ring], 1.0, 'REPLACE')
    bm2.free()
    return ob


def simulate(ob, frames, pressure, gravity, bending, mass=0.25, gravity_delay=True):
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    mod = ob.modifiers.new('Cloth', 'CLOTH')
    cs = mod.settings
    cs.quality = 10
    cs.mass = mass
    cs.air_damping = 2.0
    cs.tension_stiffness = 20
    cs.compression_stiffness = 20
    cs.shear_stiffness = 8
    cs.bending_stiffness = bending
    cs.vertex_group_bending = 'hem'
    cs.bending_stiffness_max = 12.0
    cs.tension_damping = 5
    cs.compression_damping = 5
    cs.shear_damping = 5
    cs.bending_damping = 0.5
    cs.use_pressure = True
    cs.uniform_pressure_force = pressure
    cs.pressure_factor = 1.0
    # No gravity while the form grows inside the garment (the sleeves would swing off the arms),
    # then let it settle.
    if gravity_delay:
        cs.effector_weights.gravity = 0.0
        cs.effector_weights.keyframe_insert('gravity', frame=1)
        cs.effector_weights.keyframe_insert('gravity', frame=26)
        cs.effector_weights.gravity = gravity
        cs.effector_weights.keyframe_insert('gravity', frame=36)
    else:
        cs.effector_weights.gravity = gravity
    cs.vertex_group_mass = 'pin'
    cs.pin_stiffness = 1.0
    co = mod.collision_settings
    co.use_collision = True
    co.distance_min = 0.0015
    co.use_self_collision = True
    co.self_distance_min = 0.0018
    co.self_friction = 5
    co.collision_quality = 4
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def smooth_open_edges(ob, rings=4, iterations=14):
    """Relax the ragged free edges (hem, cuffs, neck, face opening) the solver leaves crumpled."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    band = set(v for v in bm.verts if v.is_boundary)
    frontier = set(band)
    for _ in range(rings):
        nxt = set()
        for v in frontier:
            for e in v.link_edges:
                o = e.other_vert(v)
                if o not in band:
                    nxt.add(o)
        band |= nxt
        frontier = nxt
    for _ in range(iterations):
        new = {}
        for v in band:
            ns = [e.other_vert(v) for e in v.link_edges]
            if v.is_boundary:
                ns = [o for o in ns if o.is_boundary]  # slide along the edge, keep the outline
            if not ns:
                continue
            avg = sum((o.co for o in ns), Vector()) / len(ns)
            new[v] = v.co.lerp(avg, 0.5)
        for v, c in new.items():
            v.co = c
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def relax_sleeves(ob, box, sleeve_poly, below, iterations=12):
    """Taubin-smooth the sleeves and the body just inside the armholes (above rest y `below`):
    the solver leaves small crumples where the sleeve meets the shoulder and under the arm, which
    read as lumps on a ghost mannequin. Taubin's alternating shrink / inflate passes take out the
    high-frequency crumple and keep the drape (no shrinkage); the free edges slide along themselves."""
    rest = rest_coords(ob, box)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()

    (sx, sy), (ux, uy) = (sleeve_poly[0]['x'], sleeve_poly[0]['y']), (sleeve_poly[3]['x'], sleeve_poly[3]['y'])

    def weight(v):
        gx, gy = rest.get(v.index, (0.0, 1e9))
        # Full strength over the sleeves, fading out over 50 mm inside the armhole seam (shoulder
        # point to underarm) and above `below`, so there is no visible border.
        ax = sx + (ux - sx) * max(0.0, min(1.0, (gy - sy) / max(1.0, uy - sy)))
        wx = max(0.0, min(1.0, (abs(gx) - ax + 50) / 50.0))
        wy = max(0.0, min(1.0, (below - gy) / 60.0))
        return wx * wy

    ws = {v: weight(v) for v in bm.verts}
    band = [v for v in bm.verts if ws[v] > 0]
    for it in range(iterations * 2):
        k = 0.5 if it % 2 == 0 else -0.53
        new = {}
        for v in band:
            ns = [e.other_vert(v) for e in v.link_edges]
            if v.is_boundary:
                ns = [o for o in ns if o.is_boundary]
            if not ns:
                continue
            avg = sum((o.co for o in ns), Vector()) / len(ns)
            new[v] = v.co + (avg - v.co) * (k * ws[v])
        for v, c in new.items():
            v.co = c
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def round_shoulder_points(ob, box, shoulder, radius, iterations=30):
    """Round off the shoulder points: where the shoulder seam meets a steep sleeve the cloth keeps a
    little peak (the pattern's corner). Plain Laplacian smoothing, strongest at the corner and
    fading out over `radius` mm of the rest pattern, pulls the peak into the curve around it."""
    rest = rest_coords(ob, box)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    sx, sy = shoulder
    ws = {}
    for v in bm.verts:
        gx, gy = rest.get(v.index, (0.0, 1e9))
        d = math.hypot(abs(gx) - sx, gy - sy)
        if d < radius:
            u = d / radius
            ws[v] = (1 - u * u) ** 2
    for _ in range(iterations):
        new = {}
        for v, w in ws.items():
            ns = [e.other_vert(v) for e in v.link_edges]
            if not ns:
                continue
            avg = sum((o.co for o in ns), Vector()) / len(ns)
            new[v] = v.co.lerp(avg, 0.6 * w)
        for v, c in new.items():
            v.co = c
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()


def measure(ob, band, rest=None):
    """Front-to-back depth in mm within a band of rest heights (three y = -gy)."""
    me = ob.data
    if rest is not None:
        uv = me.uv_layers.active.data
        hem = []
        for poly in me.polygons:
            for li in poly.loop_indices:
                if uv[li].uv[1] < 0.03:
                    hem.append(me.vertices[me.loops[li].vertex_index].co.z / MM)
        print('hem avg z', sum(hem) / max(1, len(hem)), 'n', len(hem))
    ys = [v.co.y / MM for v in me.vertices if band[0] <= -v.co.z / MM <= band[1]]
    xs = [v.co.x / MM for v in me.vertices]
    zs = [v.co.z / MM for v in me.vertices]
    return {'depth': (max(ys) - min(ys)) if ys else 0, 'width': max(xs) - min(xs), 'top': max(zs), 'bottom': min(zs)}


def measure_pattern(ob, box, cw, length):
    """Chest width (body only, rest gy 180–320) and the hem's height, read through the UVs."""
    me = ob.data
    uv = me.uv_layers.active.data
    rest = {}
    for poly in me.polygons:
        for li in poly.loop_indices:
            u, v = uv[li].uv
            rest[me.loops[li].vertex_index] = (box['X0'] + u * box['W'], box['Y0'] + (1 - v) * box['H'])
    chest = [me.vertices[i].co.x / MM for i, (gx, gy) in rest.items() if abs(gx) < cw * 0.98 and 180 <= gy <= 320]
    hem = [me.vertices[i].co.z / MM for i, (gx, gy) in rest.items() if gy > length - 6 and abs(gx) < cw]
    deep = [me.vertices[i].co.y / MM for i, (gx, gy) in rest.items() if abs(gx) < cw * 0.5 and 180 <= gy <= 320]
    out = {
        'chest_width': round(max(chest) - min(chest), 1) if chest else None, 'pattern_chest': 2 * cw,
        'hem_y': round(sum(hem) / len(hem), 1) if hem else None, 'pattern_hem': -length,
        'chest_depth': round(max(deep) - min(deep), 1) if deep else None,
        'overall_width': round((max(v.co.x for v in me.vertices) - min(v.co.x for v in me.vertices)) / MM, 1),
        'top_y': round(max(v.co.z for v in me.vertices) / MM, 1),
    }
    return out


def rest_coords(ob, box):
    """Vertex index -> rest pattern position (gx, gy), read back through the UVs."""
    me = ob.data
    uv = me.uv_layers.active.data
    rest = {}
    for poly in me.polygons:
        for li in poly.loop_indices:
            u, v = uv[li].uv
            rest[me.loops[li].vertex_index] = (box['X0'] + u * box['W'], box['Y0'] + (1 - v) * box['H'])
    return rest


def add_hood(body, box, gap=22.0, height=330.0, rows=22, cols_half=20, frames=int(os.environ.get('HOOD_FRAMES', 110))):
    """A hood sewn round the neckline (all but a small gap at the front centre), built standing
    as if over a head, then draped with gravity onto the garment it is sewn to: it falls back over
    the shoulders as a rolled collar with its face opening round the neck, as on a ghost mannequin.
    Returns the hood object (metres, material 'hood') and its front-corner anchor points."""
    rest = rest_coords(body, box)
    me = body.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    neck = [v.co.copy() for v in bm.verts if v.is_boundary and v.index in rest and rest[v.index][1] < 110 and abs(rest[v.index][0]) < 130]
    bm.free()
    cx = sum(p.x for p in neck) / len(neck)
    cy = sum(p.y for p in neck) / len(neck)
    # Arc-length polyline; keep the span outside the front gap.
    span = [p for p in neck if not (p.y < cy and abs(p.x - cx) < gap * MM)]
    # From one side of the front gap round the back to the other: by angle from the front centre.
    span.sort(key=lambda p: (math.atan2(-(p.x - cx), -(p.y - cy)) + 2 * math.pi) % (2 * math.pi))
    L = [0.0]
    for a, b in zip(span, span[1:]):
        L.append(L[-1] + (b - a).length)
    n = 2 * cols_half + 1

    def at(s):
        s = max(0.0, min(L[-1], s))
        for i in range(1, len(L)):
            if L[i] >= s:
                t = (s - L[i - 1]) / max(1e-9, L[i] - L[i - 1])
                return span[i - 1].lerp(span[i], t)
        return span[-1].copy()

    ring = [at(L[-1] * i / (n - 1)) for i in range(n)]
    back_i = cols_half
    up = Vector((0, 0, 1))
    zb = ring[back_i].z
    H = height * MM
    flare = float(os.environ.get('HOOD_FLARE', 70))  # how far the standing hood bulges round a head (mm)
    hb = bmesh.new()
    grid = []
    for k in range(rows + 1):
        t = k / rows
        row = []
        for i in range(n):
            if k == rows and i > back_i:
                row.append(row[2 * back_i - i])  # sewn over the top: the crown seam
                continue
            p = ring[i]
            d = Vector((p.x - cx, p.y - cy, 0))
            d = d.normalized() if d.length > 1e-9 else Vector((0, 1, 0))
            j = abs(i - back_i) / back_i  # 0 at the back, 1 at the face opening
            q = p + up * (H * t) + Vector((0, 40 * MM * t, 0)) + d * (flare * MM * math.sin(math.pi * t) * (1 - 0.4 * j))
            seam = Vector((cx, cy + (110 - 150 * j) * MM, zb + H - 60 * MM * j * j))
            w = 0.0 if t < 0.6 else ((t - 0.6) / 0.4) ** 2 * (3 - 2 * (t - 0.6) / 0.4)
            row.append(hb.verts.new(q.lerp(seam, w)) if k > 0 else hb.verts.new(p))
        grid.append(row)
    for k in range(rows):
        for i in range(n - 1):
            a, b, c, d2 = grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]
            for tri in ((a, b, c), (a, c, d2)):
                if len(set(tri)) == 3:
                    try:
                        hb.faces.new(tri)
                    except ValueError:
                        pass
    bmesh.ops.recalc_face_normals(hb, faces=hb.faces[:])
    hb.verts.index_update()
    hme = bpy.data.meshes.new('hood')
    hb.to_mesh(hme)
    pinned = [v.index for v in grid[0]]
    corners = [grid[2][0].index, grid[2][n - 1].index]
    hb.free()
    hood = bpy.data.objects.new('hood', hme)
    bpy.context.scene.collection.objects.link(hood)
    for p in hme.polygons:
        p.use_smooth = True
    hme.materials.append(bpy.data.materials.new('hood'))
    uvl = hme.uv_layers.new(name='UVMap')
    for l in uvl.data:
        l.uv = (0.01, 0.99)  # plain fabric corner of the panel canvas
    vg = hood.vertex_groups.new(name='pin')
    vg.add(pinned, 1.0, 'REPLACE')
    # Its free edges (face opening) are a stiffer, double-stitched hem.
    hb2 = bmesh.new()
    hb2.from_mesh(hme)
    edge = set(v for v in hb2.verts if v.is_boundary)
    hem = hood.vertex_groups.new(name='hem')
    hem.add([v.index for v in edge], 1.0, 'REPLACE')
    hb2.free()
    # The garment is what it falls onto.
    col = body.modifiers.new('Collision', 'COLLISION')
    body.collision.thickness_outer = 0.0025
    body.collision.cloth_friction = 2.0
    simulate(hood, frames, pressure=0.0, gravity=float(os.environ.get('HOOD_GRAVITY', 1.0)), bending=float(os.environ.get('HOOD_BENDING', 2.2)), gravity_delay=False)
    body.modifiers.remove(col)
    anchors = [hood.data.vertices[i].co.copy() for i in corners]
    return hood, anchors


def add_cords(body, anchors, length=300.0, radius=3.5):
    """Drawcords from the hood's front corners, lying down the chest over the garment."""
    me = body.data
    verts = [v.co for v in me.vertices]
    cy = sum(v.y for v in verts) / len(verts)
    objs = []
    for a in anchors:
        side = 1 if a.x > 0 else -1
        pts = []
        steps = int(length / 10)
        prev_y = a.y
        for k in range(steps + 1):
            s = k / steps
            x = a.x * 0.85 + side * 12 * MM * s
            z = a.z - length * MM * s - 6 * MM
            near = [v.y for v in verts if v.y < cy and abs(v.x - x) < 14 * MM and abs(v.z - z) < 14 * MM]
            y = (min(near) - (radius + 1.5) * MM) if near else prev_y
            if k == 0:
                y = min(y, a.y - 2 * MM)
            prev_y = y
            pts.append(Vector((x, y, z)))
        cu = bpy.data.curves.new('cord', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = radius * MM
        cu.bevel_resolution = 2
        cu.use_fill_caps = True
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (p.x, p.y, p.z, 1)
        ob = bpy.data.objects.new('cord', cu)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
        # Aglet: a slightly thicker tip.
        tip = pts[-1]
        bpy.ops.mesh.primitive_cylinder_add(radius=(radius + 0.7) * MM, depth=24 * MM, location=(tip.x, tip.y, tip.z + 10 * MM), vertices=12)
        objs.append(bpy.context.active_object)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    cords = bpy.context.view_layer.objects.active
    cords.name = 'cords'
    cords.data.materials.clear()
    cords.data.materials.append(bpy.data.materials.new('cord'))
    for p in cords.data.polygons:
        p.use_smooth = True
    return cords


def finish_and_export(ob, name, box, max_tris, extras=()):
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > max_tris:
        dec = ob.modifiers.new('Decimate', 'DECIMATE')
        dec.ratio = max_tris / tris * 0.98
        dec.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=dec.name)
    # Back to millimetres.
    ob.scale = (1 / MM, 1 / MM, 1 / MM)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob['uvbox'] = json.dumps(box)
    bpy.context.scene['uvbox'] = json.dumps(box)
    with open(os.path.join(DATA, f'{name}.uvbox.json'), 'w') as f:
        json.dump(box, f, indent=1)
    for e in extras:
        e.scale = (1 / MM, 1 / MM, 1 / MM)
        bpy.ops.object.select_all(action='DESELECT')
        e.select_set(True)
        bpy.context.view_layer.objects.active = e
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    path = os.path.join(OUT, f'{name}.glb')
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    for e in extras:
        e.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_normals=True,
                              export_texcoords=True, export_materials='EXPORT', export_yup=True, export_extras=True,
                              export_cameras=False, export_lights=False)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print(f'[{name}] wrote {path} {os.path.getsize(path)} bytes, {tris} tris, box {box}')
    return path


# The body form: 'body' = a torso with a real side profile and the garment's girth (body_collider);
# 'slab' = the older constant-depth elliptic form (torso_collider, sized by CHEST_FIT / DEPTH).
FORM = os.environ.get('FORM', 'body')
# Chest depth of the body form, mm (size M); the garment adds its own ease and thickness.
FORM_DEPTH = {'tee': 222.0, 'hoodie': 232.0}
# The form's girth as a share of the garment's (cloth thickness and collision distance take ~1.5 %).
FORM_EASE = float(os.environ.get('FORM_EASE', 0.95))
FORM_EASE_HEM = float(os.environ.get('FORM_EASE_HEM', 1.0))
# The form's shoulder width as a share of the pattern's shoulder point (× SHOULDER_FIT).
# The hoodie's narrower form lets the heavier fleece roll over the shoulder into its steep sleeves
# instead of standing out in a square shelf.
FORM_SHOULDER = {'tee': float(os.environ.get('FORM_SHOULDER', 1.0)), 'hoodie': float(os.environ.get('FORM_SHOULDER', 0.88))}
# How far the arms follow the form's side in from the flat pattern's underarm (share of the
# difference), and the room they keep from the form (mm).
ARM_INSET = float(os.environ.get('ARM_INSET', 0.5))
# The arm's radius as a share of the flat sleeve width (a tube of flat width w has radius w / pi,
# 0.318 w), how much slimmer it gets from the armhole to the cuff, and how far it runs past the cuff.
# The tee's arm is slimmer than its sleeve and tapers (0.24 → 0.20): the jersey drapes over it and
# the cuff falls to a soft oval. Filling the sleeve (0.3, no taper) held it open as a round bell.
ARM_FILL = {'tee': float(os.environ.get('ARM_FILL', 0.24)), 'hoodie': float(os.environ.get('ARM_FILL', 0.3))}
ARM_TAPER = {'tee': float(os.environ.get('ARM_TAPER', 0.15)), 'hoodie': float(os.environ.get('ARM_TAPER', 0.0))}
ARM_BEYOND = float(os.environ.get('ARM_BEYOND', 120.0))
ARM_ROOM = {'tee': float(os.environ.get('ARM_ROOM', 20)), 'hoodie': float(os.environ.get('ARM_ROOM', 20))}
# Section squareness (2 = ellipse): a torso is fuller than an ellipse, flatter across the back.
FORM_SQUARE_FRONT = float(os.environ.get('FORM_SQUARE_FRONT', 2.3))
FORM_SQUARE_BACK = float(os.environ.get('FORM_SQUARE_BACK', 2.6))
# The torso's half width as a share of the pattern's: with a body-deep section the cloth's fixed
# circumference wraps a narrower front, as on a real ghost mannequin (0.95 + a flat section keeps
# the flat-lay width instead). FORM=slab only.
CHEST_FIT = float(os.environ.get('CHEST_FIT', 0.95))
# 0 = the original shoulder line; 1 = a rounded shoulder cap, body-deep at the shoulder line
# (FORM=slab; the body form always has the rounded cap).
ROUND_SHOULDERS = float(os.environ.get('ROUND_SHOULDERS', 0))
# Extra drop of the shoulder seam at the shoulder point (mm) over the pattern's slope.
SHOULDER_DROP = {'tee': float(os.environ.get('SHOULDER_DROP', 12)), 'hoodie': float(os.environ.get('SHOULDER_DROP', 40))}
# The shoulder seam is pinned this far out from the neck (mm); beyond, it rests on the form.
# (The tee's seam rests on the form beyond the neck, for a natural slope; the hoodie's stays pinned
# most of the way, so the heavier hood drapes back over a supported neckline, and its last 45 mm
# roll over the shoulder: pinned to the point, the shoulders stood out square.)
SHOULDER_PIN = {'tee': float(os.environ.get('SHOULDER_PIN', 60)), 'hoodie': float(os.environ.get('SHOULDER_PIN', 105))}
# Hoodie: a real hood sewn round the whole neckline and draped down (add_hood) instead of the
# flat pattern flap folded over the back.
HOOD_SHELL = os.environ.get('HOOD_SHELL', '1') == '1'
# Where the GLBs go (default public/models); iterate elsewhere with OUT_DIR=…
OUT = os.environ.get('OUT_DIR', OUT)
# The form's shoulder point as a share of the pattern's: a little inside rounds the shoulder.
SHOULDER_FIT = float(os.environ.get('SHOULDER_FIT', 0.97))
# Long, steep hoodie sleeves are filled by pressure (arm forms poke through them); tee sleeves
# hang on short arm forms.
ARMS = {'tee': True, 'hoodie': os.environ.get('ARMS', '1') == '1'}
PRESSURE = {'tee': float(os.environ.get('PRESSURE', 0.0)), 'hoodie': float(os.environ.get('PRESSURE', 0.0))}
# Sleeves swing down from the flat pattern's angle to a relaxed ghost-mannequin pose:
# tee 32° → ~58° below horizontal (a relaxed arm, as product photographers pose it); hoodie 66° → ~72°.
DROP = {'tee': float(os.environ.get('DROP', 26)), 'hoodie': float(os.environ.get('DROP', 6))}
# Radius (mm of the rest pattern) round each shoulder point that is smoothed into a curve (0 = off).
SHOULDER_ROUND = {'tee': float(os.environ.get('SHOULDER_ROUND', 0)), 'hoodie': float(os.environ.get('SHOULDER_ROUND', 55))}
# Taubin smoothing passes over the shoulders and sleeves after the solve (crumples, not drape).
SLEEVE_SMOOTH = {'tee': int(os.environ.get('SLEEVE_SMOOTH', 16)), 'hoodie': int(os.environ.get('SLEEVE_SMOOTH', 20))}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    name = argv[0] if argv else 'tee'
    frames = int(argv[argv.index('--frames') + 1]) if '--frames' in argv else (50 if name == 'tote' else 70)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    extras = []
    sc.gravity = (0, 0, -9.81)
    if name == 'tote':
        s, box, uvf, make_colliders = build_tote(step=7.0)
        ob = make_object(s, uvf)
        simulate(ob, frames, pressure=float(os.environ.get('PRESSURE', 5.0)), gravity=float(os.environ.get('GRAVITY', 1.0)), bending=0.6, mass=0.2)
        smooth_open_edges(ob, rings=2, iterations=6)
        m = measure(ob, (200, 300))
        # Contract: bottom of the rest pattern at y = 0, top hem at y = 420.
        for v in ob.data.vertices:
            v.co.z += 420 * MM
    else:
        s, box, uvf, make_colliders = build_garment(name, step=8.0)
        ob = make_object(s, uvf)
        cols = [] if os.environ.get('NOCOL') else make_colliders()
        for c in cols:
            # Sleeves hang on the arms: grip there, slide freely on the torso.
            collider(c, 18 if name == 'tee' else 24, friction=2.5 if c.name.startswith("arm") else None)
        simulate(ob, frames, pressure=PRESSURE.get(name, 1.5), gravity=float(os.environ.get('GRAVITY', 1.6)), bending=0.3 if name == 'tee' else 0.8, gravity_delay=True)
        for c in cols:
            if os.environ.get('DEBUG'):
                bb = [c.matrix_world @ Vector(b) for b in c.bound_box]
                print('collider', c.name, 'x', round(min(v.x for v in bb) / MM), round(max(v.x for v in bb) / MM), 'y', round(min(v.y for v in bb) / MM), round(max(v.y for v in bb) / MM), 'z', round(min(v.z for v in bb) / MM), round(max(v.z for v in bb) / MM))
        if os.environ.get('DEBUG'):
            uv = ob.data.uv_layers.active.data
            cuff = [ob.data.vertices[ob.data.loops[li].vertex_index].co for poly in ob.data.polygons for li in poly.loop_indices if uv[li].uv[0] > 0.93]
            print('cuff-ish verts', len(cuff), 'x', round(min(v.x for v in cuff) / MM), round(max(v.x for v in cuff) / MM), 'z', round(min(v.z for v in cuff) / MM), round(max(v.z for v in cuff) / MM))
            bpy.ops.wm.save_as_mainfile(filepath='/tmp/cloth_debug.blend'.replace('/tmp', os.environ['DEBUG']))
        for c in cols:
            bpy.data.objects.remove(c, do_unlink=True)
        smooth_open_edges(ob, rings=6, iterations=28)
        g = json.load(open(os.path.join(DATA, 'garments_M.json')))[name]
        if SLEEVE_SMOOTH.get(name, 0) > 0:
            relax_sleeves(ob, box, g['sleevePoly'], g['sleevePoly'][3]['y'] + 60, iterations=SLEEVE_SMOOTH[name])
        if SHOULDER_ROUND.get(name, 0) > 0:
            round_shoulder_points(ob, box, (g['sleevePoly'][0]['x'], g['sleevePoly'][0]['y']), SHOULDER_ROUND[name])
        m = measure_pattern(ob, box, g['chest'], g['length'])
        if name == 'hoodie' and HOOD_SHELL:
            hood, anchors = add_hood(ob, box)
            smooth_open_edges(hood, rings=2, iterations=8)
            extras.append(hood)
            if os.environ.get('CORDS', '1') == '1':
                extras.append(add_cords(ob, anchors))
            m['hood_top'] = round(max(v.co.z for v in hood.data.vertices) / MM, 1)
    print(f'[{name}] measure {m}')
    os.makedirs(OUT, exist_ok=True)
    finish_and_export(ob, name, box, 25000, extras)


main()
