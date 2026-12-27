"""Smriti library, scene 1: modern red-brick exterior with a closed glass entrance.

blender -b --factory-startup -P exterior.py -- <assets dir> <work dir> <job> [options]
jobs:  preview <pct> <samples>        Cycles picture from the login camera
       bake <building px> <ground px> <samples>   light maps + model.glb
       trees <samples>                tree, shrub and skyline cut-outs in the same light

Units are metres. x right, y away from the reader, z up. The facade stands on y=0,
the reader on y=-34. Light is baked without surface colour, so the page can tile
sharp brick over it. Anything the reader will later move (the two door leaves) is
its own object with its origin on the hinge."""
import itertools, json, math, os, random, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector

A, WORK, JOB, *OPT = sys.argv[sys.argv.index("--") + 1:]
os.makedirs(WORK, exist_ok=True)
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
COL = S.collection

# ------------------------------------------------------------------ materials
# name: (texture folder or None, colour multiplier, metres per tile, roughness, metal)
MATS = {
    "brick":   ("red_brick", (.68, .64, .62), 1.4, .85, 0),
    "stone":   ("granular_concrete", (1.45, 1.42, 1.38), 2.4, .8, 0),
    "frame":   ("concrete_wall_008", (1.35, 1.36, 1.38), 2.7, .7, 0),
    "paving":  ("concrete_tiles_02", (1.15, 1.10, 1.04), 1.8, .7, 0),
    "terrace": ("floor_pavement", (1.25, 1.2, 1.14), 2.0, .6, 0),
    "grass":   ("leafy_grass", (.62, .74, .40), 2.0, 1, 0),
    "soffit":  (None, (.42, .235, .115), 1, .5, 0),
    "plaster": (None, (.74, .69, .62), 1, .9, 0),
    "floor":   (None, (.46, .36, .26), 1, .35, 0),
    "wood":    (None, (.27, .135, .062), 1, .5, 0),
    "metal":   (None, (.050, .046, .043), 1, .38, .6),
    "steel":   (None, (.62, .58, .52), 1, .25, 1),
    "blind":   (None, (.78, .78, .77), 1, .9, 0),
    "sign":    (None, (.80, .76, .68), 1, .3, .6),
    "lamp":    (None, (1.0, .80, .56), 1, .5, 0),
    "soil":    (None, (.06, .042, .03), 1, 1, 0),
    "books":   (None, (1, 1, 1), 1, .7, 0),
    # the rooms behind the windows, as interior.py has the lobby
    "white":   (None, (.78, .78, .77), 1, .32, 0),
    "black":   (None, (.020, .020, .021), 1, .5, 0),
    "ceiling": (None, (.22, .22, .22), 1, .95, 0),
    "tile":    (None, (.225, .225, .225), 1, .32, 0),                 # what the lobby's stone tiles come to from afar
    "fabric":  (None, (.075, .076, .080), 1, .95, 0),
    "led":     (None, (1.0, .96, .90), 1, .5, 0),
}
M = {}
for name, (tex, tint, tile, rough, metal) in MATS.items():
    m = bpy.data.materials.new(name); m.use_nodes = True; M[name] = m
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal if JOB == "preview" else 0
    b.inputs["Base Color"].default_value = (*tint, 1)
    if tex:
        t = N.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{A}/{tex}/Diffuse.jpg", check_existing=True)
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1; mx.clamp_result = False
        uv = N.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"; L.new(uv.outputs[0], t.inputs[0])
        L.new(t.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); L.new(mx.outputs[2], b.inputs["Base Color"])
        nt = N.new("ShaderNodeTexImage"); nt.image = bpy.data.images.load(f"{A}/{tex}/nor_gl.jpg", check_existing=True); nt.image.colorspace_settings.name = "Non-Color"
        L.new(uv.outputs[0], nt.inputs[0]); nm = N.new("ShaderNodeNormalMap"); nm.uv_map = "UVMap"; L.new(nt.outputs[0], nm.inputs[1])
        if JOB == "preview": L.new(nm.outputs[0], b.inputs["Normal"])
    if name == "books":
        v = N.new("ShaderNodeVertexColor"); v.layer_name = "Albedo"; L.new(v.outputs[0], b.inputs["Base Color"])
    if name in ("lamp", "led"):
        b.inputs["Emission Color"].default_value = (*tint, 1); b.inputs["Emission Strength"].default_value = 6 if name == "lamp" else 5
g = bpy.data.materials.new("glass"); g.use_nodes = True; M["glass"] = g
N, L = g.node_tree.nodes, g.node_tree.links; N.clear()
mix, tr, gl, fr, out = (N.new("ShaderNode" + k) for k in ("MixShader", "BsdfTransparent", "BsdfGlossy", "Fresnel", "OutputMaterial"))
tr.inputs[0].default_value = (.82, .86, .86, 1); gl.inputs["Roughness"].default_value = .01; fr.inputs[0].default_value = 1.9
L.new(fr.outputs[0], mix.inputs[0]); L.new(tr.outputs[0], mix.inputs[1]); L.new(gl.outputs[0], mix.inputs[2]); L.new(mix.outputs[0], out.inputs[0])

# ------------------------------------------------------------------ geometry
# Two kinds of surface: "map" quads get their own patch in the light map (walls,
# floors), "vert" quads store light on their corners (frames, books, handles).
DENS = {"brick": 30, "stone": 30, "frame": 30, "terrace": 26, "soffit": 22, "plaster": 9, "floor": 10, "wood": 12, "soil": 12, "white": 9, "ceiling": 9, "tile": 10}
class Part:
    def __init__(s, name, origin=(0, 0, 0)): s.name, s.o, s.q = name, Vector(origin), []
    def quad(s, p, mat, dens=None, col=None): s.q.append((p, mat, dens or DENS.get(mat, 0), col))
    def box(s, mat, x0, x1, y0, y1, z0, z1, faces="FLRTD", dens=None, col=None):
        """faces: F front (-y), K back, L left, R right, T top, D underside"""
        a = {"F": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], "K": [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
             "L": [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], "R": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
             "T": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], "D": [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)]}
        for f in faces: s.quad(a[f], mat, dens, col)
    def wall(s, mat, x0, x1, z0, z1, y, holes, depth, reveal):
        """front wall with rectangular openings and their reveals"""
        zs = sorted({z0, z1, *(h[2] for h in holes), *(h[3] for h in holes)})
        for a, b in zip(zs, zs[1:]):
            x = x0
            for h in sorted(h for h in holes if h[2] <= a and h[3] >= b):
                if h[0] > x: s.quad([(x, y, a), (h[0], y, a), (h[0], y, b), (x, y, b)], mat)
                x = h[1]
            if x1 > x: s.quad([(x, y, a), (x1, y, a), (x1, y, b), (x, y, b)], mat)
        for a, b, c, d in holes:
            y2 = y + depth
            s.quad([(a, y, c), (b, y, c), (b, y2, c), (a, y2, c)], reveal); s.quad([(a, y2, d), (b, y2, d), (b, y, d), (a, y, d)], reveal)
            s.quad([(a, y, c), (a, y2, c), (a, y2, d), (a, y, d)], reveal); s.quad([(b, y2, c), (b, y, c), (b, y, d), (b, y2, d)], reveal)

shell, trim, books, glass = Part("Building"), Part("Trim"), Part("Books"), Part("Glass")
doorL, doorR = Part("DoorLeft", (-1.72, .10, .45)), Part("DoorRight", (1.72, .10, .45))
gdoorL, gdoorR = Part("DoorLeftGlass", doorL.o), Part("DoorRightGlass", doorR.o)
LAMPS = []                                                         # (x, y, z, w, d, watts, colour)
WARM, NEUTRAL = (1, .52, .19), (1, .93, .84)                       # outside and by the doors; in the rooms, as in the lobby

# storeys: ground 4.7 m, then 3 x 3.45 m
FL = [.45, 5.15, 8.6, 12.05]; TOP = 15.5; XL, XR = -27.0, 27.0
BX0, BX1, BY, BZ0, BZ1 = -10.6, 9.4, -4.4, 11.75, 19.4            # the projecting brick box
LEG = -7.0                                                         # its left leg comes down to the ground

def tone(): return random.choice([(.33, .06, .045), (.08, .12, .20), (.42, .27, .11), (.10, .16, .10), (.50, .42, .30), (.20, .07, .09), (.055, .06, .075), (.55, .24, .08), (.16, .22, .26), (.62, .55, .42)])
def bookcase(x0, x1, y, z0, z1, step=.42, fine=1.0):
    """back wall of books: shelves, uprights and spines"""
    shell.quad([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], "wood", 7)
    z = z0 + .1
    while z + step < z1 + .02:
        trim.box("wood", x0, x1, y - .32, y, z - .03, z, "FTD")
        x = x0 + .04
        while x < x1 - .06:
            if random.random() < .07: x += random.uniform(.1, .5) * fine; continue
            w = random.uniform(.028, .062) * (1.0 if fine == 1 else 2.4); h = random.uniform(.6, .86) * step; c = [k * random.uniform(.75, 1.2) for k in tone()]
            d = random.uniform(.2, .26)
            books.box("books", x, min(x + w, x1 - .03), y - d, y, z, z + h, "FT", col=c); x += w + .002
        z += step
    x = x0
    while x <= x1 + .01: trim.box("wood", x - .025, x + .025, y - .34, y, z0, z1, "FLR"); x += (x1 - x0) / max(1, round((x1 - x0) / 1.15))

def window(x0, x1, z0, z1, y, mull=(.5,), transom=None, blind=0):
    """dark metal frame, glass and an optional roller blind"""
    t, d = .055, .09
    trim.box("metal", x0, x0 + t, y, y + d, z0, z1, "FR"); trim.box("metal", x1 - t, x1, y, y + d, z0, z1, "FL")
    trim.box("metal", x0 + t, x1 - t, y, y + d, z0, z0 + t, "FT"); trim.box("metal", x0 + t, x1 - t, y, y + d, z1 - t, z1, "FD")
    xs = [x0 + t] + [x0 + (x1 - x0) * k for k in mull] + [x1 - t]
    for x in xs[1:-1]: trim.box("metal", x - .03, x + .03, y - .012, y + d, z0 + t, z1 - t, "FLR")
    if transom: trim.box("metal", x0 + t, x1 - t, y - .006, y + d, transom - .03, transom + .03, "FTD")
    for a, b in zip(xs, xs[1:]):
        for c, e in ([(z0 + t, transom), (transom, z1 - t)] if transom else [(z0 + t, z1 - t)]): glass.quad([(a, y + .05, c), (b, y + .05, c), (b, y + .05, e), (a, y + .05, e)], "glass")
    if blind: trim.box("blind", x0 + .06, x1 - .06, y + .2, y + .21, z1 - blind * (z1 - z0), z1, "F")

# Every room is fitted out like the lobby (interior.py): white laminate, a slatted ceiling with lines of light set flush
# in it, and cabinets with the genres' own backs and books.
GENRES = itertools.cycle(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../web/features/library3d/data/interior.json"), encoding="utf8"))["genres"])
def rgb(h): return tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5))
SLAT, GAP = .09, .41
CASE, HEAD, STEP = 2.62, .25, .42                                  # a cabinet's height up to its black header, the header, one shelf
def cabinet(x0, x1, y, z0, r):
    """one genre's shelves against the back wall, simpler than the lobby's: nobody comes closer than the lawn"""
    gn = next(GENRES); back, tones = rgb(gn["back"]), [rgb(c) for c in gn["books"]]; n = max(1, round((x1 - x0) / 1.15)); bw = (x1 - x0) / n
    trim.box("black", x0, x1, y - .27, y, z0, z0 + .07, "F")
    for i in range(round((CASE - .1) / STEP)):
        z = z0 + .1 + i * STEP; trim.box("white", x0, x1, y - .32, y, z - .03, z, "FTD")
        LAMPS.append(((x0 + x1) / 2, y - .305, z + STEP - .042, x1 - x0 - .1, .012, .55 * (x1 - x0), NEUTRAL))   # the light strip under the shelf above
        for j in range(n):
            a, b = x0 + j * bw, x0 + (j + 1) * bw; books.quad([(a, y, z - .03), (b, y, z - .03), (b, y, z + STEP - .03), (a, y, z + STEP - .03)], "books", col=back)
            x = a + .03
            while x < b - .08:
                if r.random() < .06: x += r.uniform(.08, .3); continue
                w = r.uniform(.04, .09); c = [k * r.uniform(.78, 1.15) for k in r.choice(tones)]
                books.box("books", x, min(x + w, b - .028), y - r.uniform(.2, .26), y, z, z + r.uniform(.6, .86) * STEP, "FT", col=c); x += w + .002
    for j in range(n + 1): x = min(max(x0 + j * bw, x0 + .025), x1 - .025); trim.box("white", x - .025, x + .025, y - .34, y, z0, z0 + CASE, "FLR")
    trim.box("black", x0, x1, y - .34, y, z0 + CASE - .03, z0 + CASE + HEAD, "FTD")

def room(x0, x1, z0, z1, y0, y1, level, shelves, seed):
    """what the reader sees through a window; level: its lamps against the lobby's"""
    x0, x1 = x0 + .04, x1 - .04                                        # two rooms' walls in one place would shut out each other's light, and bake black
    r = random.Random(seed); w = x1 - x0; up = z0
    shell.quad([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], "tile"); shell.quad([(x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1)], "ceiling")
    shell.quad([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)][::-1], "white"); shell.quad([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)][::-1], "white")
    for i in range(1, 5):                                              # joints between the wall panels
        for x, f in ((x0 + .004, "R"), (x1 - .004, "L")): y = y0 + i * (y1 - y0) / 5; trim.box("black", x, x, y - .01, y + .01, z0, z1 - SLAT, f)
    if shelves:
        up += CASE + HEAD; n = max(1, round(w / 3.3)); rc = random.Random(seed + 1)
        for i in range(n): cabinet(x0 + i * w / n, x0 + (i + 1) * w / n, y1 - .02, z0, rc)
    shell.quad([(x0, y1, up), (x1, y1, up), (x1, y1, z1), (x0, y1, z1)], "white")
    n = int(w / GAP); at = x0 + (w - n * GAP) / 2
    for i in range(n): x = at + (i + .5) * GAP; trim.box("black", x - .022, x + .022, y0, y1, z1 - SLAT, z1, "LRD")
    k = max(1, round(w / (7 * GAP))); a, b = y0 + .5, y1 - .8
    for i in range(k):                                                 # between two slats, so never on one
        x = at + round((i + .5) * n / k) * GAP; trim.box("led", x - .05, x + .05, a, b, z1 - SLAT, z1, "D"); trim.box("black", x - .05, x + .05, a, b, z1 - SLAT, z1, "FLRK")
        LAMPS.append((x, (a + b) / 2, z1 - SLAT - .01, .1, b - a, 3.7 * level * w * (y1 - y0) / k, NEUTRAL))    # watts by floor area, as the lobby
    n = max(1, round(w / 3.3))
    for i in range(n):
        cx = x0 + (i + .5) * w / n
        if r.random() < .75:                                          # the lobby's reading table, turned to the window
            ty = y0 + 2.3; trim.box("black", cx - 1, cx + 1, ty - .42, ty + .42, z0 + .71, z0 + .75, "FLRT")
            for q in (-.85, .85): trim.box("metal", cx + q - .025, cx + q + .025, ty - .36, ty + .36, z0, z0 + .71, "FLR")
            trim.box("metal", cx - .012, cx + .012, ty - .012, ty + .012, z0 + .75, z0 + 1.12, "FLR"); trim.box("metal", cx - .45, cx + .45, ty - .07, ty + .07, z0 + 1.12, z0 + 1.17, "FLRT")
            trim.box("led", cx - .44, cx + .44, ty - .06, ty + .06, z0 + 1.105, z0 + 1.12, "FD"); LAMPS.append((cx, ty, z0 + 1.095, .85, .1, 3.3, NEUTRAL))
            if z0 > 1: continue                                        # chairs upstairs are below the sill
            for q in (-.5, .5):
                c = cx + q; trim.box("fabric", c - .22, c + .22, ty - .88, ty - .44, z0 + .43, z0 + .48, "FLRT"); trim.box("black", c - .21, c + .21, ty - .9, ty - .87, z0 + .56, z0 + .82, "FLRT")
                for ax in (-.19, .19): trim.box("metal", c + ax - .011, c + ax + .011, ty - .88, ty - .858, z0, z0 + .82, "FLR")

def wing(x0, x1, n, seed):
    """a run of bays: brick infill, large windows, pale concrete grid in front"""
    r = random.Random(seed); bay = (x1 - x0) / n
    for s in range(4):
        z0 = FL[s] if s else 0; z1 = FL[s + 1] if s < 3 else TOP; holes = []
        for i in range(n):
            c = x0 + (i + .5) * bay; w = bay * .37
            holes.append((c - w, c + w, FL[s] + (.35 if s == 0 else .72), z1 - (.85 if s == 0 else .55)))
        shell.wall("brick", x0, x1, z0, z1, 0, holes, .34, "brick")
        for h in holes: window(*h, .22, (.36,) if r.random() < .5 else (.64,), blind=r.choice([0, 0, 0, .18, .3, .42]) if s else 0)
        i = 0
        while i < n:                                                   # rooms span one to three bays
            k = min(n - i, r.choice([1, 2, 2, 3])); level = r.choice([.8, .9, 1, 1.1]) if s else 1
            room(x0 + i * bay, x0 + (i + k) * bay, FL[s], z1 - .3, .36, 6.2, level, True, r.random()); i += k
        if s: shell.box("frame", x0, x1, -.42, 0, z0 - .15, z0 + .15, "FTD")
    for i in range(1, n): shell.box("frame", x0 + i * bay - .12, x0 + i * bay + .12, -.52, 0, 0, TOP, "FLR")
    shell.box("frame", x0, x1, -.42, 0, 0, .3, "FT")

L0, R0 = XL + .95, XR - .95
wing(L0, BX0, 5, 3); wing(BX1, R0, 5, 8)
for x0, x1, f in ((XL, L0, "FLR"), (R0, XR, "FLR")): shell.box("stone", x0, x1, -.95, .5, 0, TOP + .75, f)       # speckled end frames
shell.box("stone", L0, BX0, -.95, .5, TOP, TOP + .75, "FTD"); shell.box("stone", BX1, R0, -.95, .5, TOP, TOP + .75, "FTD")
for x, f in ((XL, "L"), (XR, "R")): shell.box("brick", x + (.12 if f == "L" else -.12), x + (.12 if f == "L" else -.12), .5, 16, 0, TOP + .5, f, 14)
shell.box("soil", XL, XR, .5, 16, TOP, TOP + .1, "T", 2)

# --- the brick box: left leg to the ground, the rest cantilevers over the entrance
slots = []
for c in (-7.35, -3.35, .65, 4.65):
    for dx in (0, .95): slots += [(c + dx, c + dx + .5, 13.35, 15.4), (c + dx, c + dx + .5, 15.62, 17.75)]
shell.wall("brick", BX0, BX1, BZ0, BZ1, BY, slots, .55, "frame")
for h in slots: window(*h, BY + .42, ());
room(BX0 + .3, BX1 - .3, 12.6, 18.4, BY + .56, 2, .8, False, 1)
shell.box("brick", BX0, LEG, BY, 0, 0, BZ0, "FLR"); shell.box("brick", BX0, BX1, BY, 6, TOP - 4.2, BZ1, "LR")
shell.box("stone", BX0 - .04, BX1 + .04, BY - .04, 6, BZ1, BZ1 + .14, "FLRTD")
shell.quad([(LEG, 0, BZ0), (BX1, 0, BZ0), (BX1, BY, BZ0), (LEG, BY, BZ0)], "soffit")
for i in range(1, 14): trim.box("metal", LEG + i * 1.17 - .012, LEG + i * 1.17 + .012, BY + .1, -.1, BZ0 - .012, BZ0, "D")
for i in range(6):
    for y in (-3.3, -1.4):
        x = LEG + 1.4 + i * 2.75; trim.box("lamp", x - .11, x + .11, y - .11, y + .11, BZ0 - .03, BZ0 - .005, "FLRD"); LAMPS.append((x, y, BZ0 - .05, .2, .2, 42, WARM))

# --- two storeys of large windows behind the void
n = 5; bay = (BX1 - LEG) / n
for s in (1, 2):
    z0, z1 = FL[s], (FL[s + 1] if s < 2 else BZ0)
    holes = [(LEG + (i + .5) * bay - 1.2, LEG + (i + .5) * bay + 1.2, z0 + .55, z1 - .45) for i in range(n)]
    shell.wall("brick", LEG, BX1, z0, z1, 0, holes, .34, "brick")
    for k, h in enumerate(holes): window(*h, .22, (.36,), blind=[0, .2, 0, 0, .3][(k + s) % 5])
    room(LEG, BX1, z0, z1 - .3, .36, 6.4, 1, True, s)
    shell.box("frame", LEG, BX1, -.42, 0, z0 - .15, z0 + .15, "FTD")
for i in range(1, n): shell.box("frame", LEG + i * bay - .12, LEG + i * bay + .12, -.52, 0, FL[1], BZ0, "FLR")

# --- glazed lobby and the entrance: closed double doors in a deep bronze portal
GT = 4.62
def glazing(x0, x1, k):
    w = (x1 - x0) / k
    for i in range(k + 1): trim.box("metal", x0 + i * w - .04, x0 + i * w + .04, -.02, .16, .45, GT, "FLRK")
    for z in (.45, 3.62, GT - .1): trim.box("metal", x0, x1, 0, .14, z, z + .09, "FTDK")
    for i in range(k):
        for a, b in ((.54, 3.62), (3.71, GT - .1)): glass.quad([(x0 + i * w + .04, .07, a), (x0 + (i + 1) * w - .04, .07, a), (x0 + (i + 1) * w - .04, .07, b), (x0 + i * w + .04, .07, b)], "glass")
glazing(LEG, -2.15, 3); glazing(2.15, BX1, 4)
shell.quad([(LEG, -.02, GT), (BX1, -.02, GT), (BX1, -.02, FL[1]), (LEG, -.02, FL[1])], "frame")
PZ = 4.25
for s in (-1, 1): trim.box("metal", *sorted((s * 1.80, s * 2.15)), -.95, .3, .45, PZ, "FLRK")
trim.box("metal", -2.15, 2.15, -.95, .3, PZ, PZ + .36, "FLRTDK")
trim.box("steel", -2.15, 2.15, -.965, -.95, PZ + .02, PZ + .05, "FTD")
trim.box("lamp", -1.7, 1.7, -.52, -.40, PZ - .02, PZ - .004, "FLRD"); LAMPS.append((0, -.46, PZ - .04, 3.2, .1, 60, WARM))
DT = 3.55                                                            # door head; glazed panel above it
trim.box("metal", -1.80, 1.80, .02, .2, DT, DT + .1, "FTDK")
glass.quad([(-1.75, .1, DT + .1), (1.75, .1, DT + .1), (1.75, .1, PZ), (-1.75, .1, PZ)], "glass")
for s in (-1, 1): trim.box("metal", *sorted((s * 1.735, s * 1.80)), .02, .2, .45, PZ, "FLRK")
trim.box("steel", -1.8, 1.8, -.1, .25, .45, .47, "FT")
def leaf(p, gp, s):
    """one leaf, in world coordinates; s = -1 left, 1 right"""
    e = lambda a, b: sorted((s * a, s * b)); z0, z1 = .485, DT - .012; y0, y1 = .06, .14; o = .008
    for a, b in ((o, .115), (1.625, 1.728)): p.box("metal", *e(a, b), y0, y1, z0, z1, "FLRK")
    for a, b in ((z0, z0 + .30), (z1 - .13, z1), (1.42, 1.50)): p.box("metal", *e(.115, 1.625), y0 + (.012 if a > 1.4 and a < 2 else 0), y1, a, b, "FTDK")
    p.box("steel", *e(.13, 1.61), y0 - .006, y0, z0 + .03, z0 + .27, "FTLR")                          # kick plate
    for a, b in ((z0 + .30, 1.42), (1.50, z1 - .13)): gp.quad([(e(.115, 1.625)[0], .1, a), (e(.115, 1.625)[1], .1, a), (e(.115, 1.625)[1], .1, b), (e(.115, 1.625)[0], .1, b)], "glass")
    x = s * .20                                                        # tall round pull handle on stand-offs
    ring = [(x + .019 * math.cos(q * math.pi / 5), y0 - .085 + .019 * math.sin(q * math.pi / 5)) for q in range(10)]
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]): p.quad([(ax, ay, .95), (bx, by, .95), (bx, by, 2.55), (ax, ay, 2.55)], "steel")
    p.quad([(a, b, 2.55) for a, b in ring[:4]], "steel"); p.quad([(a, b, 2.55) for a, b in (ring[3], ring[4], ring[7], ring[0])], "steel")
    for z in (1.12, 2.38): p.box("steel", x - .013, x + .013, y0 - .085, y0, z - .013, z + .013, "LRTD")
    p.box("steel", *e(.03, .085), y0 - .012, y0, 1.02, 1.16, "FLRTD")                                # lock
    for z in (.75, 1.95, 3.2): p.box("steel", *e(1.722, 1.745), y0 - .02, y0 + .01, z - .07, z + .07, "FLRTD")   # hinges
    p.box("metal", *e(1.05, 1.6), y1, y1 + .06, z1 - .12, z1 - .04, "FLRTDK")                         # closer
leaf(doorL, gdoorL, -1); leaf(doorR, gdoorR, 1)

# --- lobby behind the glass
LY = 13.0; z0, z1 = .45, 4.55
shell.quad([(LEG, .16, z0), (BX1, .16, z0), (BX1, LY, z0), (LEG, LY, z0)], "floor", 14); shell.quad([(LEG, LY, z1), (BX1, LY, z1), (BX1, .1, z1), (LEG, .1, z1)], "plaster", 12)
shell.quad([(LEG, .1, z0), (LEG, LY, z0), (LEG, LY, z1), (LEG, .1, z1)], "wood", 12); shell.quad([(BX1, LY, z0), (BX1, .1, z0), (BX1, .1, z1), (BX1, LY, z1)], "wood", 12)
bookcase(LEG + .1, -1.9, LY - .02, z0, z1 - .15, .44, 1.0); bookcase(1.9, BX1 - .1, LY - .02, z0, z1 - .15, .44, 1.0)
shell.quad([(-1.9, LY, z0), (1.9, LY, z0), (1.9, LY, z1), (-1.9, LY, z1)], "plaster", 14)
for s in (-1, 1):                                                    # free-standing cases either side of the hall
    for y in (5.2, 8.4): bookcase(*sorted((s * 3.0, s * 6.4)), y, z0, 2.75, .42, 1.0); shell.box("wood", *sorted((s * 3.0, s * 6.4)), y, y + .06, z0, 2.8, "LRT", 10)
shell.box("wood", -1.7, 1.7, 9.2, 10.0, z0, 1.55, "FLRT", 16); trim.box("lamp", -1.6, 1.6, 9.19, 9.2, 1.42, 1.46, "F")
for i in range(5):
    x = -5.4 + i * 3.3
    for y in (1.9, 4.4, 7.4, 10.6):
        LAMPS.append((x, y, z1 - .1, .5, .5, 64, WARM))
        if y < 8:                                                     # drum pendants
            trim.box("metal", x - .01, x + .01, y - .01, y + .01, 3.75, z1, "FLR")
            rg = [(x + .3 * math.cos(q * math.pi / 8), y + .3 * math.sin(q * math.pi / 8)) for q in range(16)]
            for (ax, ay), (bx, by) in zip(rg, rg[1:] + rg[:1]): trim.quad([(ax, ay, 3.45), (bx, by, 3.45), (bx, by, 3.75), (ax, ay, 3.75)], "lamp")
        else: trim.box("lamp", x - .5, x + .5, y - .05, y + .05, z1 - .06, z1 - .01, "FLRD")

# --- terrace, steps, sign wall, planters, path
TX0, TX1 = LEG, 11.6
for i, (y, z) in enumerate(((-5.0, .45), (-5.36, .30), (-5.72, .15))):
    y1 = .1 if i == 0 else y + .36
    shell.quad([(TX0, y, z), (TX1, y, z), (TX1, y1, z), (TX0, y1, z)], "terrace"); shell.quad([(TX0, y, z - .15), (TX1, y, z - .15), (TX1, y, z), (TX0, y, z)], "terrace")
    trim.box("metal", TX0 + .1, TX1 - .1, y + .03, y + .07, z, z + .004, "T")                     # nosing strip
    shell.quad([(TX1, y, z - .15), (TX1, .1, z - .15), (TX1, .1, z), (TX1, y, z)], "terrace")
shell.box("brick", 6.6, 11.6, -4.55, -4.2, .45, 1.95, "FLRTK"); shell.box("stone", 6.55, 11.65, -4.6, -4.15, 1.95, 2.03, "FLRTDK")
shell.box("brick", TX0 - .02, TX0 + .32, -5.9, BY, 0, .95, "FLRT"); shell.box("stone", TX0 - .06, TX0 + .36, -5.94, BY, .95, 1.03, "FLRTD")
for s in (-1, 1):                                                    # stainless handrails beside the steps
    x = s * 3.4
    for y, z in ((-5.9, 0), (-4.7, .45)): trim.box("steel", x - .02, x + .02, y - .02, y + .02, z, z + .95, "FLRK")
    for a, b in (((-5.9, .93), (-4.7, 1.38)),): trim.quad([(x - .022, a[0], a[1]), (x + .022, a[0], a[1]), (x + .022, b[0], b[1]), (x - .022, b[0], b[1])], "steel"); trim.quad([(x - .022, a[0], a[1] - .04), (x - .022, a[0], a[1]), (x - .022, b[0], b[1]), (x - .022, b[0], b[1] - .04)][::-1], "steel"); trim.quad([(x + .022, a[0], a[1] - .04), (x + .022, b[0], b[1] - .04), (x + .022, b[0], b[1]), (x + .022, a[0], a[1])][::-1], "steel")
PLANT = []
for x0, x1 in ((L0 + .2, BX0 - .4), (12.2, R0 - .2)):                # planting beds along the wings
    shell.box("frame", x0, x1, -2.5, -.62, 0, .42, "FLR"); shell.quad([(x0, -2.42, .36), (x1, -2.42, .36), (x1, -.62, .36), (x0, -.62, .36)], "soil"); PLANT.append((x0, x1, -2.3, -.8))
BOLLARDS = [(s * 3.15, y) for s in (-1, 1) for y in (-10.5, -16, -21.5, -27)]
for x, y in BOLLARDS:
    trim.box("metal", x - .07, x + .07, y - .07, y + .07, 0, .72, "FLRK"); trim.box("lamp", x - .06, x + .06, y - .06, y + .06, .72, .84, "FLRK"); trim.box("metal", x - .08, x + .08, y - .08, y + .08, .84, .88, "FLRTDK")
    LAMPS.append((x, y, .70, .05, .05, 0, WARM))
for s in (-1, 1):                                                    # benches facing the path
    for y in (-13.2, -24.2):
        x = s * 4.3; trim.box("wood", x - .22, x + .22, y - .95, y + .95, .42, .48, "FLRTDK")
        for q in (-.7, .7): trim.box("metal", x - .18, x + .18, y + q - .03, y + q + .03, 0, .42, "FLRK")

# ground pieces: planar, so the grass on the page can look its light up by position
GX, GY = (-46.0, 46.0), (-44.0, 6.0)
ground = Part("Lawn"); paving = Part("Paving")
ground.quad([(GX[0], GY[0], 0), (GX[1], GY[0], 0), (GX[1], GY[1], 0), (GX[0], GY[1], 0)], "grass")
PW = 2.6
paving.quad([(-PW, GY[0], .015), (PW, GY[0], .015), (PW, -9.4, .015), (-PW, -9.4, .015)], "paving")
paving.quad([(GX[0], -9.4, .015), (GX[1], -9.4, .015), (GX[1], -5.72, .015), (GX[0], -5.72, .015)], "paving")

# ------------------------------------------------------------------ to meshes
def build(part, mapped):
    qs = [q for q in part.q if (q[2] > 0) == mapped] if part is shell else part.q
    v, uv, mats, cols = [], [], [], []
    for p, mat, d, col in qs:
        p = [Vector(k) for k in p]; n = (p[1] - p[0]).cross(p[2] - p[0]); ax = max(range(3), key=lambda k: abs(n[k])); t = MATS[mat][2] if mat != "glass" else 1
        v += [tuple(k - part.o) for k in p]
        uv += [((k.y if ax == 0 else k.x) / t, (k.y if ax == 2 else k.z) / t) for k in p]; mats.append(mat); cols += [col or (1, 1, 1)] * 4
    me = bpy.data.meshes.new(part.name); me.from_pydata(v, [], [tuple(range(i, i + 4)) for i in range(0, len(v), 4)])
    names = sorted(set(mats)); [me.materials.append(M[k]) for k in names]
    me.polygons.foreach_set("material_index", [names.index(k) for k in mats])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for p in uv for c in p])
    if part is books: me.color_attributes.new("Albedo", "FLOAT_COLOR", "CORNER").data.foreach_set("color", [c for p in cols for c in (*p, 1)])
    o = bpy.data.objects.new(part.name, me); COL.objects.link(o); o.location = part.o
    return o, qs

def pack(o, qs, size):
    """a patch per quad, shelf-packed; returns the texel scale that fitted"""
    dim = []
    for p, mat, d, _ in qs: p = [Vector(k) for k in p]; dim.append(((p[1] - p[0]).length * d, (p[3] - p[0]).length * d))
    def attempt(k):
        ps = [(max(3, w * k), max(3, h * k)) for w, h in dim]; rot = [h > w for w, h in ps]; ps = [(h, w) if r else (w, h) for (w, h), r in zip(ps, rot)]
        x = y = row = 0; pos = [None] * len(ps)
        for i in sorted(range(len(ps)), key=lambda i: -ps[i][1]):
            w, h = math.ceil(ps[i][0]) + 4, math.ceil(ps[i][1]) + 4
            if w > size: return None
            if x + w > size: x, y, row = 0, y + row, 0
            if y + h > size: return None
            pos[i] = (x + 2, y + 2, w - 4, h - 4, rot[i]); x += w; row = max(row, h)
        return pos
    lo, hi = .02, 6
    for _ in range(22):
        k = (lo + hi) / 2
        if attempt(k): lo = k
        else: hi = k
    co = []
    for x, y, w, h, r in attempt(lo):
        a, b, c, d = x + .5, y + .5, x + w - .5, y + h - .5
        q = [(a, b), (c, b), (c, d), (a, d)]
        if r: q = [(a, b), (a, d), (c, d), (c, b)]
        co += [k / size for p in q for k in p]
    o.data.uv_layers.new(name="Light").data.foreach_set("uv", co)
    return lo

BSIZE = int(OPT[0]) if JOB == "bake" else 2048
bld, bq = build(shell, True)
print("light map texel scale", round(pack(bld, bq, BSIZE), 3), "patches", len(bq))
O = {"Building": bld}
for p in (trim, books, glass, doorL, doorR, gdoorL, gdoorR): O[p.name] = build(p, False)[0]
for p in (ground, paving):
    o, q = build(p, False); O[p.name] = o; u = o.data.uv_layers.new(name="Light")
    u.data.foreach_set("uv", [c for l in o.data.loops for k in [o.data.vertices[l.vertex_index].co] for c in ((k.x - GX[0]) / (GX[1] - GX[0]), (k.y - GY[0]) / (GY[1] - GY[0]))])
t = bpy.data.curves.new("SignText", "FONT"); t.body = "SMRITI  LIBRARY"; t.size = .52; t.extrude = .025; t.align_x = "CENTER"; t.align_y = "CENTER"; t.space_character = 1.18
so = bpy.data.objects.new("SignText", t); COL.objects.link(so); so.location = (9.1, -4.59, 1.2); so.rotation_euler = (math.pi / 2, 0, 0); t.materials.append(M["sign"])
bpy.context.view_layer.objects.active = so; so.select_set(True); bpy.ops.object.convert(target="MESH"); so = bpy.context.object; so.name = "Sign"; O["Sign"] = so
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.select_all(action="DESELECT")
print("triangles", {k: sum(len(p.vertices) - 2 for p in o.data.polygons) for k, o in O.items()})

# ------------------------------------------------------------------ light
SUN_AZ, SUN_EL = math.radians(float(os.environ.get("SUN_AZ", 121))), math.radians(float(os.environ.get("SUN_EL", 14)))   # from the view direction, clockwise
to_sun = Vector((math.sin(SUN_AZ) * math.cos(SUN_EL), math.cos(SUN_AZ) * math.cos(SUN_EL), math.sin(SUN_EL)))
su = bpy.data.lights.new("sun", "SUN"); su.energy = float(os.environ.get("SUN_E", 10)); su.color = (1, .60, .30); su.angle = math.radians(1.4)
o = bpy.data.objects.new("sun", su); COL.objects.link(o); o.rotation_euler = to_sun.to_track_quat("Z", "Y").to_euler()
SKY_ROT = float(os.environ.get("SKY_ROT", -119))
w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links
e = N.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(f"{A}/sky_4k.hdr"); mp = N.new("ShaderNodeMapping"); tc = N.new("ShaderNodeTexCoord")
mp.inputs["Rotation"].default_value[2] = math.radians(SKY_ROT); L.new(tc.outputs["Generated"], mp.inputs[0]); L.new(mp.outputs[0], e.inputs[0]); L.new(e.outputs[0], N["Background"].inputs[0])
N["Background"].inputs[1].default_value = float(os.environ.get("SKY_E", .42))
if JOB != "trees":
    for x, y, z, lw, ld, watts, c in LAMPS:
        if not watts: continue
        l = bpy.data.lights.new("l", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = lw, ld; l.energy = watts * float(os.environ.get("LAMP_E", 1.5)); l.color = c
        o = bpy.data.objects.new("l", l); COL.objects.link(o); o.location = (x, y, z)
    for x, y in BOLLARDS:
        l = bpy.data.lights.new("b", "POINT"); l.energy = 26; l.color = WARM; l.shadow_soft_size = .06; o = bpy.data.objects.new("b", l); COL.objects.link(o); o.location = (x, y, .95)

# ------------------------------------------------------------------ trees
# (kind, x, y, height, turn)
TREES = [("jacaranda_tree", -14.6, -17.5, 8.8, .4), ("tree_small_02", -27.5, -8.5, 8.4, 1.0), ("jacaranda_tree", -36, 9, 10.5, 2.1), ("tree_small_02", -31.5, -1, 9.0, 4.0),
         ("jacaranda_tree", 16.5, -17, 8.6, 3.3), ("tree_small_02", 25.5, -9.5, 8.4, 2.6), ("jacaranda_tree", 37, 6, 10.5, .9), ("tree_small_02", 32, -3, 9.2, 5.2), ("jacaranda_tree", 10.2, -27.2, 9.6, 1.7)]
# taller trees out of view on the sunny side: only their shadows reach the picture
SHADE = [("jacaranda_tree", 33, -19, 17, .8), ("jacaranda_tree", 45, -20, 21, 2.9), ("tree_small_02", 24, -27, 13, 1.7)]
KINDS = {}
def leafy(m):
    """glTF leaves are opaque cards; real ones let evening sun through"""
    if not m or not m.use_nodes: return
    N, L = m.node_tree.nodes, m.node_tree.links; b = next((k for k in N if k.type == "BSDF_PRINCIPLED"), None); out = next((k for k in N if k.type == "OUTPUT_MATERIAL"), None)
    if not b or not out or not b.inputs["Alpha"].is_linked or not b.inputs["Base Color"].is_linked: return
    alpha, col = b.inputs["Alpha"].links[0].from_socket, b.inputs["Base Color"].links[0].from_socket
    L.remove(b.inputs["Alpha"].links[0]); b.inputs["Alpha"].default_value = 1; b.inputs["Roughness"].default_value = .55 if not b.inputs["Roughness"].is_linked else b.inputs["Roughness"].default_value
    if "jacaranda" in m.name:                                           # photographed darker than the others
        lift = N.new("ShaderNodeHueSaturation"); lift.inputs["Value"].default_value = 1.55; L.new(col, lift.inputs["Color"]); L.new(lift.outputs[0], b.inputs["Base Color"]); col = lift.outputs[0]
    hue = N.new("ShaderNodeHueSaturation"); hue.inputs["Saturation"].default_value = 1.15; hue.inputs["Value"].default_value = 1.9; L.new(col, hue.inputs["Color"])
    tl, a_, b_, tp = N.new("ShaderNodeBsdfTranslucent"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeMixShader"), N.new("ShaderNodeBsdfTransparent")
    L.new(hue.outputs[0], tl.inputs[0]); a_.inputs[0].default_value = .5; L.new(b.outputs[0], a_.inputs[1]); L.new(tl.outputs[0], a_.inputs[2])
    L.new(alpha, b_.inputs[0]); L.new(tp.outputs[0], b_.inputs[1]); L.new(a_.outputs[0], b_.inputs[2]); L.new(b_.outputs[0], out.inputs[0]); print("leaf", m.name)
def kind(name):
    if name in KINDS: return KINDS[name]
    before = set(bpy.data.objects); [k.select_set(False) for k in bpy.data.objects]; bpy.ops.import_scene.gltf(filepath=f"{A}/{name}/{name}.gltf")
    new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == "MESH"]; names = [o.name for o in new]
    bpy.ops.object.select_all(action="DESELECT")
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    co = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", co); co = co.reshape(-1, 3); lo, hi = co.min(0), co.max(0)
    base = co[co[:, 2] < lo[2] + .08 * (hi[2] - lo[2])].mean(0)
    co -= [base[0], base[1], lo[2]]; co /= hi[2] - lo[2]; o.data.vertices.foreach_set("co", co.ravel()); o.data.update()
    COL.objects.unlink(o) if o.name in COL.objects else None; KINDS[name] = o.data; o.data.use_fake_user = True; [leafy(m) for m in o.data.materials]
    for k in names:
        if k in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[k])
    return KINDS[name]
def tree(name, x, y, h, r):
    o = bpy.data.objects.new("tree", kind(name)); COL.objects.link(o); o.location = (x, y, 0); o.scale = (h, h, h); o.rotation_euler = (0, 0, r); return o

# ------------------------------------------------------------------ jobs
S.render.engine = "CYCLES"; C = S.cycles; C.device = "CPU"; C.use_denoising = True; C.max_bounces = 6; C.diffuse_bounces = 4; C.transparent_max_bounces = 24; C.sample_clamp_indirect = 6; C.caustics_reflective = C.caustics_refractive = False
S.render.threads_mode = "FIXED"; S.render.threads = int(os.environ.get("THREADS", 10))
S.view_settings.view_transform = "AgX" if "AgX" in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items else "Standard"

if JOB == "preview":
    for t in [] if os.environ.get("BARE") else TREES: tree(*t)              # BARE=1: a quick look at the building alone
    cam = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", cam); COL.objects.link(o); S.camera = o
    EY = float(os.environ.get("CAM_Y", -34)); o.location = (float(os.environ.get("CAM_X", 0)), EY, 1.65); o.rotation_euler = (math.pi / 2, 0, 0)
    cam.sensor_fit = "HORIZONTAL"; cam.lens_unit = "FOV"; cam.angle = 2 * math.atan(float(os.environ.get("HALF", 33)) / abs(EY)); cam.shift_y = float(os.environ.get("SHIFT_Y", .19)); cam.shift_x = float(os.environ.get("SHIFT_X", .05)); cam.clip_end = 500
    if os.environ.get("AIM"): a = [float(k) for k in os.environ["AIM"].split(",")]; o.location = a[:3]; o.rotation_euler = (Vector(a[3:6]) - Vector(a[:3])).to_track_quat("-Z", "Y").to_euler(); cam.shift_x = cam.shift_y = 0; cam.angle = math.radians(a[6])
    S.render.resolution_x, S.render.resolution_y = 1600, 900; S.render.resolution_percentage = int(OPT[0]); C.samples = int(OPT[1]); C.adaptive_threshold = .05
    S.render.filepath = os.path.abspath(f"{WORK}/{os.environ.get('NAME', 'preview')}.png"); bpy.ops.render.render(write_still=True)

EYE = Vector((0, -34, 1.65))

if JOB == "bake":
    LM_MAX, V_MAX = 7.0, 9.0                                         # brightest light kept, matched in the page
    for t in TREES + SHADE: tree(*t)
    for k in ("Glass", "DoorLeftGlass", "DoorRightGlass"): O[k].hide_render = True
    C.samples = int(OPT[2]); C.use_adaptive_sampling = True; C.adaptive_threshold = .02
    BK = S.render.bake; BK.use_pass_direct = BK.use_pass_indirect = True; BK.use_pass_color = False; BK.margin = 3; BK.margin_type = "EXTEND"
    def pick(o):
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
    def bake_map(names, img):
        for n in names:
            o = O[n]; pick(o); o.data.uv_layers.active = o.data.uv_layers["Light"]
            for m in o.data.materials:
                nd = m.node_tree.nodes.get("LM") or m.node_tree.nodes.new("ShaderNodeTexImage"); nd.name = "LM"; nd.image = img; m.node_tree.nodes.active = nd; nd.select = True
            bpy.ops.object.bake(type="DIFFUSE", target="IMAGE_TEXTURES", use_clear=False, margin=3)
        px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px); return px.reshape(img.size[1], img.size[0], 4)
    def clean(name):
        """Intel's denoiser over a baked map, run through the compositor"""
        a = np.load(f"{WORK}/{name}.npy"); h, w_ = a.shape[:2]; img = bpy.data.images.new("dn", w_, h, float_buffer=True); img.pixels.foreach_set(np.dstack([a, np.ones((h, w_), a.dtype)]).astype(np.float32).ravel()); img.update()
        g_ = bpy.data.node_groups.new("dn", "CompositorNodeTree"); g_.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); n_, l_ = g_.nodes, g_.links
        i_, d_, o_ = n_.new("CompositorNodeImage"), n_.new("CompositorNodeDenoise"), n_.new("NodeGroupOutput"); i_.image = img; l_.new(i_.outputs[0], d_.inputs[0]); l_.new(d_.outputs[0], o_.inputs[0])
        s2 = bpy.data.scenes.new("dn"); s2.compositing_node_group = g_; s2.render.engine = "BLENDER_WORKBENCH"; s2.camera = bpy.data.objects.new("dnc", bpy.data.cameras.new("dnc")); s2.collection.objects.link(s2.camera)
        s2.render.resolution_x, s2.render.resolution_y, s2.render.resolution_percentage = w_, h, 100; s2.render.image_settings.file_format = "OPEN_EXR"; s2.render.image_settings.color_depth = "32"; s2.view_settings.view_transform = "Raw"
        s2.render.filepath = os.path.abspath(f"{WORK}/{name}_dn.exr"); bpy.ops.render.render(write_still=True, scene="dn"); r_ = bpy.data.images.load(s2.render.filepath)
        px = np.empty(w_ * h * 4, np.float32); r_.pixels.foreach_get(px); px = px.reshape(h, w_, 4)[..., :3]; assert px.max() > 0, "denoiser returned black"; np.save(f"{WORK}/{name}.npy", px); print("denoised", name, a.mean(), px.mean())
        bpy.data.scenes.remove(s2)
    todo = OPT[3].split(",") if len(OPT) > 3 else ["ground", "building", "verts"]
    gs = int(OPT[1]); gh = round(gs * (GY[1] - GY[0]) / (GX[1] - GX[0]) / 4) * 4
    if "ground" in todo:                                             # one map each: lawn and paving share a position
        for n in ("Lawn", "Paving"):
            O["Paving"].hide_render = n == "Lawn"
            a = bake_map([n], bpy.data.images.new(n, gs, gh, float_buffer=True)); np.save(f"{WORK}/{n}.npy", a[..., :3]); clean(n)
        O["Paving"].hide_render = False
    if "building" in todo:
        a = bake_map(["Building"], bpy.data.images.new("Building", BSIZE, BSIZE, float_buffer=True)); np.save(f"{WORK}/Building.npy", a[..., :3]); clean("Building"); print("baked building")
    if "verts" in todo:
        for n in ("Trim", "Books", "DoorLeft", "DoorRight", "Sign"):
            o = O[n]; pick(o); at = o.data.color_attributes.new("Light", "FLOAT_COLOR", "CORNER"); o.data.color_attributes.active_color = at; o.data.color_attributes.render_color_index = o.data.color_attributes.find("Light")
            BK.use_pass_color = n == "Books"; bpy.ops.object.bake(type="DIFFUSE", target="VERTEX_COLORS")
            at = o.data.color_attributes["Light"]; c = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get("color", c); c = c.reshape(-1, 4)
            if n != "Sign": q = c.reshape(-1, 4, 4); q[..., :3] = np.maximum(q[..., :3], .4 * q[..., :3].max(1, keepdims=True))   # corners tucked into a neighbour bake black
            c[:, :3] = np.sqrt(np.clip(c[:, :3] / V_MAX, 0, 1)); c[:, 3] = 1; at.data.foreach_set("color", c.ravel()); print("baked", n, c[:, :3].mean())
            if "Albedo" in o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes["Albedo"])
        for m in M.values():
            for nd in [k for k in m.node_tree.nodes if k.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL")]: m.node_tree.nodes.remove(nd)
        for n in ("Trim", "DoorLeft", "DoorRight", "Sign", "Books"):
            for u in list(O[n].data.uv_layers): O[n].data.uv_layers.remove(u)
        bpy.ops.object.select_all(action="DESELECT")
        for o in O.values(): o.hide_render = False; o.select_set(True)
        for p, c in (("DoorLeftGlass", "DoorLeft"), ("DoorRightGlass", "DoorRight")): O[p].parent = O[c]; O[p].location = (0, 0, 0)
        bpy.ops.export_scene.gltf(filepath=os.path.abspath(f"{WORK}/model.glb"), use_selection=True, export_yup=True, export_vertex_color="ACTIVE", export_animations=False, export_materials="EXPORT", export_image_format="NONE", export_normals=True)
        json.dump({"materials": {k: v for k, v in MATS.items()}, "lmMax": LM_MAX, "vMax": V_MAX, "ground": [*GX, *GY], "plants": PLANT}, open(f"{WORK}/scene.json", "w"))

if JOB == "trees":
    CUT = 2.0                                                          # brightest value kept, matched in the page
    for o in O.values(): o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, -.02)); gp = bpy.context.object; gp.data.materials.append(M["soil"]); gp.visible_camera = False
    S.render.film_transparent = True; C.samples = int(OPT[0]); S.view_settings.view_transform = "Standard"; S.view_settings.exposure = -math.log2(CUT)
    S.render.image_settings.file_format = "PNG"; S.render.image_settings.color_mode = "RGBA"; S.render.resolution_percentage = 100
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); COL.objects.link(co); S.camera = co; cam.sensor_fit = "HORIZONTAL"; cam.lens_unit = "FOV"; cam.clip_end = 400
    META = []
    def cut(name, objs, cx, cy, pxm, haze=0, flat=False):
        """photograph objs from the reader's eye onto an upright card through (cx, cy)"""
        d = Vector((cx, cy, 0)) - Vector((EYE.x, EYE.y, 0)); D_ = d.length; f = Vector((0, 1, 0)) if flat else d.normalized(); r_ = Vector((f.y, -f.x, 0)); us, vs = [], []
        D_ = d.dot(f)
        for o in objs:
            v = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get("co", v); v = v.reshape(-1, 3)[::7] @ np.array(o.matrix_world.to_3x3()).T + np.array(o.location) - np.array(EYE)
            k = v @ np.array(f); ok = k > 1; us.append((v @ np.array(r_) / k * D_)[ok]); vs.append((v[:, 2] / k * D_)[ok])
        u, v = np.concatenate(us), np.concatenate(vs); u0, u1, v0, v1 = u.min() - .1, u.max() + .1, v.min() - .05, v.max() + .1; W_, H_ = u1 - u0, v1 - v0
        co.location = EYE; co.rotation_euler = f.to_track_quat("-Z", "Y").to_euler(); cam.angle = 2 * math.atan(W_ / 2 / D_); cam.shift_x = (u0 + u1) / 2 / W_; cam.shift_y = (v0 + v1) / 2 / W_
        S.render.resolution_x, S.render.resolution_y = max(8, round(W_ * pxm / 4) * 4), max(8, round(H_ * pxm / 4) * 4)
        c = EYE + f * D_ + r_ * (u0 + u1) / 2; c.z = EYE.z + (v0 + v1) / 2
        S.render.filepath = os.path.abspath(f"{WORK}/cut_{name}.png"); bpy.ops.render.render(write_still=True)
        META.append({"name": name, "p": [round(k, 3) for k in c], "w": round(W_, 3), "h": round(H_, 3), "yaw": round(math.atan2(f.x, f.y), 4), "haze": haze}); print("cut", name, S.render.resolution_x, S.render.resolution_y)
    ONLY = OPT[1].split(",") if len(OPT) > 1 else None; want = lambda k: not ONLY or k in ONLY
    P = float(os.environ.get("CUT_PX", 1)); ts = [tree(*t) if want(f"tree{i}") else None for i, t in enumerate(TREES)]; bpy.context.view_layer.update()
    rnd = random.Random(5); far = []
    for i in range(64 if want("far") else 0):
        x = rnd.uniform(-95, 95)
        if abs(x) > 24: far.append(tree(rnd.choice(["jacaranda_tree", "tree_small_02"]), x, rnd.uniform(38, 66), rnd.uniform(8, 13), rnd.uniform(0, 6)))
    beds = []
    for bi, (x0, x1, y0, y1) in enumerate(PLANT):
        if not want(f"bed{bi}"): beds.append([]); continue
        b = []; x = x0 + .3
        while x < x1 - .2:
            o = tree(rnd.choice(["shrub_04", "searsia_lucida", "shrub_04"]), x, rnd.uniform(y0 + .2, y1), rnd.uniform(.55, 1.05), rnd.uniform(0, 6)); o.location.z = .34; b.append(o); x += rnd.uniform(.22, .4)
        beds.append(b)
    bpy.context.view_layer.update(); groups = {f"tree{i}": [t] for i, t in enumerate(ts) if t}
    groups["far"] = far
    for i, b in enumerate(beds): groups[f"bed{i}"] = b
    def only(objs):
        for g_ in groups.values():
            for o in g_: o.hide_render = o not in objs
    for i, (t, T) in enumerate(zip(ts, TREES)):
        if want(f"tree{i}"): only([t]); cut(f"tree{i}", [t], T[1], T[2], P * min(150, 1300 / (33 / 34 * 2 * (Vector((T[1], T[2])) - EYE.xy).length) * 1.15))
    if want("far"): only(far); cut("far", far, 0, 50, 11 * P, .35, True)
    for i, b in enumerate(beds):
        if want(f"bed{i}"): only(b); cut(f"bed{i}", b, (PLANT[i][0] + PLANT[i][1]) / 2, -1.6, 46 * P, 0, True)
    json.dump({"cutMax": CUT, "cuts": META}, open(f"{WORK}/cuts{'_' + ONLY[0] if ONLY else ''}.json", "w"))
