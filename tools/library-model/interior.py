"""Smriti library, scene 3: the hall behind the entrance doors, with one cabinet per genre.

It is the lobby of exterior.py, not another room: the same walls, desk, lamps and light, with its four
free-standing cases and its back wall of books made into the genre cabinets. The page shows this model
through the doors in scenes 1 and 2 as well, in place of exterior.py's coarser lobby.

blender -b --factory-startup -P interior.py -- <assets dir> <work dir> <job> [options]
jobs:  preview <pct> <samples>       Cycles picture (AIM="x,y,z,tx,ty,tz,fov" to move the camera)
       map <samples>                 light map for the big surfaces
       model <samples>               interior.glb, with light on the corners of everything small, and spines.json, where titles go
       around <samples>              the hall seen from its middle, for reflections
The last three don't depend on each other.

Units, axes and origin are exterior.py's: metres, x right, y into the building, z up; the page's z is -y. The room, the
cabinets and their books come from web/features/library3d/data/interior.json, which the
page reads too: change a genre there, bake again, and both agree. Light is baked without
surface colour, the way exterior.py does it."""
import json, math, os, random, sys
import bpy
import numpy as np
from mathutils import Vector

A, WORK, JOB, *OPT = sys.argv[sys.argv.index("--") + 1:]
A, WORK = os.path.abspath(A), os.path.abspath(WORK)
os.makedirs(WORK, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, "../../web/features/library3d/data/interior.json")))
env = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
COL = S.collection

# ------------------------------------------------------------------ materials
# name: (texture folder or None, colour multiplier, metres per tile, roughness, metal)
MATS = {
    "floor":   ("stone_tiles", (1.5, 1.5, 1.5), 2.4, .32, 0),      # made by floor.cjs
    "ceiling": (None, (.22, .22, .22), 1, .95, 0),
    "white":   (None, (.78, .78, .77), 1, .32, 0),                 # satin laminate
    "black":   (None, (.020, .020, .021), 1, .5, 0),               # matte laminate
    "brick":   ("red_brick", (.68, .64, .62), 1.4, .85, 0),
    "plaster": (None, (.76, .76, .75), 1, .9, 0),
    "dark":    (None, (.022, .022, .023), 1, .8, 0),
    "stone":   (None, (.36, .33, .30), 1, .6, 0),
    "accent":  (None, (1, 1, 1), 1, .8, 0),
    "metal":   (None, (.030, .030, .031), 1, .42, .6),
    "rug":     ("rug", (1, 1, 1), 6.5, .95, 0),                    # made by floor.cjs
    "hem":     (None, (.352, .332, .301), 1, .95, 0),              # its plain ground, round the edge
    "fabric":  (None, (.075, .076, .080), 1, .95, 0),
    "lamp":    (None, (1.0, .96, .90), 1, .5, 0),
    "books":   (None, (1, 1, 1), 1, .7, 0),
    "lawn":    ("leafy_grass", (.42, .52, .27), 2.0, 1, 0),
}
GRAIN = {"floor": 1, "brick": 0}                        # which way the grain runs in the photograph: 0 up, 1 across
M = {}
for name, (tex, tint, tile, rough, metal) in MATS.items():
    m = bpy.data.materials.new(name); m.use_nodes = True; M[name] = m
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]; b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal if JOB == "preview" else 0
    b.inputs["Base Color"].default_value = (*tint, 1)
    if tex:
        t = N.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{A}/{tex}/Diffuse.jpg")
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1; mx.clamp_result = False
        uv = N.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"; L.new(uv.outputs[0], t.inputs[0])
        L.new(t.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1); L.new(mx.outputs[2], b.inputs["Base Color"])
    if name in ("books", "accent"):
        v = N.new("ShaderNodeVertexColor"); v.layer_name = "Albedo"; L.new(v.outputs[0], b.inputs["Base Color"])
    if name == "lamp":
        b.inputs["Emission Color"].default_value = (*tint, 1); b.inputs["Emission Strength"].default_value = 5

# ------------------------------------------------------------------ geometry
class Part:
    """Quads with a material, a texel weight and a colour. `lit` parts get a patch each in the
    light map, the others keep their light on the corners. `at` and `turn` place the part."""
    def __init__(s, name, lit, at=(0, 0, 0), turn=0.0): s.name, s.lit, s.at, s.turn, s.q = name, lit, at, turn, []
    def quad(s, p, mat, dens=1.0, col=(1, 1, 1)): s.q.append((p, mat, dens, col))
    def box(s, mat, x0, x1, y0, y1, z0, z1, faces="FLRTD", dens=1.0, col=(1, 1, 1)):
        """faces: F front (-y), K back, L left, R right, T top, D underside"""
        a = {"F": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], "K": [(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)],
             "L": [(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], "R": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
             "T": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], "D": [(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)]}
        for f in faces: s.quad(a[f], mat, dens, col)

LAMPS = []                                                         # (x, y, z, width, depth, watts, turn)
NEUTRAL, LAMP_E = (1, .93, .84), 1.5
DIM = env("DIM", .55)                                              # white light and white walls: the lamps need less than exterior.py's
R = D["room"]; (X0, X1), (Y0, Y1), FZ, CZ = R["x"], (-R["z"][1], -R["z"][0]), R["floor"], R["ceiling"]
room, trim, stacks = Part("Room", True), Part("RoomTrim", False), Part("RoomBooks", False)

def rgb(h): return tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5))
PAPER = (.62, .54, .40)

def fill(part, r, x0, x1, y, z, height, tones, fine=True, named=0):
    """a row of books standing on z between x0 and x1; y is the back of the shelf. The spines of `named` of
    them stay plain, for the page to print a title on, and are returned as (x, z, width, height, y, dark ink?)"""
    x = x0 + .015; row = []
    while x < x1 - .05:
        k = r.random()
        if k < .05: x += r.uniform(.05, .22); continue
        c = [v * r.uniform(.78, 1.15) for v in r.choice(tones)]
        if fine and k < .09 and x < x1 - .34:                       # a small pile lying down
            w, zz = r.uniform(.22, .29), z
            for _ in range(r.randint(2, 4)):
                t = r.uniform(.025, .045); c = [v * r.uniform(.8, 1.1) for v in r.choice(tones)]; o = r.uniform(0, .02)
                part.box("books", x + o, x + w + o, y - .25 + o, y - .06, zz, zz + t, "FLRT", col=c); zz += t + .001
            x += w + .04; continue
        if fine and k < .115 and x < x1 - .26:                      # one shown face out
            w, h = r.uniform(.17, .21), min(height * .82, r.uniform(.25, .31))
            part.box("books", x + .01, x + .01 + w, y - .2, y - .17, z, z + h, "FLRT", col=c)
            part.quad([(x + .03, y - .2015, z + h * .6), (x + w - .01, y - .2015, z + h * .6), (x + w - .01, y - .2015, z + h * .82), (x + .03, y - .2015, z + h * .82)], "books", col=PAPER)
            x += w + .03; continue
        w = r.uniform(.04, .062) if fine and r.random() < .42 else r.uniform(.022, .046) * (1 if fine else 2.4)
        row.append((x, min(x + w, x1 - .012), y - r.uniform(.20, .25), z + r.uniform(.62, .9) * height, c)); x += w + .0015
    wide = [i for i, k in enumerate(row) if k[1] - k[0] > .038]; titled = set(r.sample(wide, min(named, len(wide)))); spines = []
    for i, (a, b, front, top, c) in enumerate(row):
        part.box("books", a, b, front, y - .03, z, top, "F", col=c)
        part.box("books", a, b, front, y - .03, z, top, "T", col=PAPER if fine else c)
        for j, f, gap in ((i - 1, "L", lambda n: a - n[1]), (i + 1, "R", lambda n: n[0] - b)):   # a side shows only past a shorter or shallower neighbour
            n = row[j] if 0 <= j < len(row) else None
            if not n or gap(n) > .01 or n[3] < top - .008 or n[2] > front + .006: part.box("books", a, b, front, y - .03, z, top, f, col=c)
        if i in titled: spines.append((round((a + b) / 2, 4), round(z, 4), round(b - a, 4), round(top - z, 4), round(-front, 4), int(.21 * c[0] + .72 * c[1] + .07 * c[2] > .1))); continue
        if fine and b - a > .026 and r.random() < .7:               # bands and a title block on the spine
            h, pale = top - z, sum(c) > .9; ink = [v * .35 for v in c] if pale else r.choice([(.55, .40, .16), (.66, .60, .48), (.50, .47, .42)])
            for lo, hi in r.choice([((.12, .135), (.84, .855)), ((.1, .12), (.62, .82)), ((.55, .8),), ((.86, .88), (.8, .81))]):
                m_ = .003; part.quad([(a + m_, front - .0012, z + lo * h), (b - m_, front - .0012, z + lo * h), (b - m_, front - .0012, z + hi * h), (a + m_, front - .0012, z + hi * h)], "books", col=ink)
    return spines

# --- one cabinet per genre, in its own coordinates: front at -y, standing on the floor
DP, SIGN = D["cabinet"]["depth"], D["cabinet"]["sign"]
NAMES = json.load(open(os.path.join(HERE, "../../web/features/library3d/data/books.json"), encoding="utf8"))
SPINES = {}
def cabinet(gn, seed):
    W, H, at, turn = gn["width"], gn["height"], (gn["at"][0], -gn["at"][1]), math.radians(gn["facing"])
    case, inner, books = (Part(f"{gn['id']}-{k}", k == "case", (*at, FZ), turn) for k in ("case", "trim", "books"))
    r, h2, f, k, t = random.Random(seed), W / 2, -DP / 2, DP / 2, D["cabinet"]["post"]
    top = H - SIGN; base = .13
    for s in (-1, 1): case.box("white", *sorted((s * h2, s * (h2 - t))), f - .012, k, 0, H, "FLRTK", 2)
    case.quad([(h2, k, 0), (-h2, k, 0), (-h2, k, H), (h2, k, H)], "white", 1)                                                  # laminated back
    case.quad([(-h2 + t, k - .03, base), (h2 - t, k - .03, base), (h2 - t, k - .03, top), (-h2 + t, k - .03, top)], "accent", 1.5, rgb(gn["back"]))
    case.box("dark", -h2 + t, h2 - t, f + .05, k, 0, base - .03, "F", 2); case.box("white", -h2 + t, h2 - t, f, k, base - .03, base, "FT", 2)
    case.box("metal", -h2 + t, h2 - t, f - .03, k, top, H - .02, "FTD", 2); case.box("white", -h2 + t, h2 - t, f - .012, k, H - .02, H, "FT", 2)   # the sign's panel
    n, bays = gn["shelves"], gn["bays"]; step = (top - base) / n; bw = (W - 2 * t) / bays
    # most of the readable spines stand where the eye rests, the rest are spread over the other shelves
    near = [math.exp(-((base + (i + .5) * step - 1.5) / .9) ** 2) for i in range(n)]; todo, SPINES[gn["id"]] = len(NAMES[gn["id"]]), []
    for i in range(n):
        z = base + i * step
        if i: inner.box("white", -h2 + t, h2 - t, f + .012, k - .03, z - .028, z, "FTD")
        up = z + step - (.028 if i < n - 1 else 0)
        inner.box("lamp", -h2 + t + .02, h2 - t - .02, f + .03, f + .042, up - .008, up - .001, "FKD")                         # light strip under the shelf above
        LAMPS.append((at, turn, (0, f + .036, FZ + up - .012), W - .2, .012, env("LED", 2.6)))
        for j in range(bays):
            left = todo - len(SPINES[gn["id"]]); share = near[i] / (sum(near[i:]) * bays - near[i] * j)
            SPINES[gn["id"]] += fill(books, r, -h2 + t + j * bw + (.016 if j else 0), -h2 + t + (j + 1) * bw - (.016 if j < bays - 1 else 0), k - .035, z, up - z, [rgb(c) for c in gn["books"]], named=math.ceil(left * share))
    for j in range(1, bays):
        x = -h2 + t + j * bw; inner.box("white", x - .014, x + .014, f + .006, k - .03, base, top, "FLR")
    return case, inner, books
CABS = {gn["id"]: cabinet(gn, 40 + i) for i, gn in enumerate(D["genres"])}

# --- the lobby, as exterior.py has it; its flat brown walls become white laminate, in panels
Y0 = .16                                                           # behind the glass; the room in the data ends at the portal
room.quad([(X0, Y0, FZ), (X1, Y0, FZ), (X1, Y1, FZ), (X0, Y1, FZ)], "floor"); room.quad([(X0, Y1, CZ), (X1, Y1, CZ), (X1, .1, CZ), (X0, .1, CZ)], "ceiling", .8)
n = 10
for i in range(n):
    a, b = .1 + i * (Y1 - .1) / n, .1 + (i + 1) * (Y1 - .1) / n
    room.quad([(X0, a, FZ), (X0, b, FZ), (X0, b, CZ), (X0, a, CZ)], "white", .8); room.quad([(X1, b, FZ), (X1, a, FZ), (X1, a, CZ), (X1, b, CZ)], "white", .8)
    if i:
        # in the light map: with light only at its ends, a joint the sun touches would glow from floor to ceiling
        for x0, x1, face in ((X0, X0 + .003, "R"), (X1 - .003, X1, "L")): room.box("dark", x0, x1, a - .004, a + .004, FZ, CZ, face)
for x0, x1 in ((X0, X0 + .015), (X1 - .015, X1)): trim.box("metal", x0, x1, Y0, Y1, FZ, FZ + .09, "LRT")

# --- black slats under the ceiling, front to back
SLAT, GAP = .09, .41
for i in range(int((X1 - X0) / GAP)):
    x = X0 + GAP * (i + .5); room.box("black", x - .022, x + .022, Y0, Y1, CZ - SLAT, CZ, "LRD", .35)

# --- rugs: the design, and a plain hem round it in two strips
def rug(x0, x1, y0, y1):
    top, edge = FZ + .012, ((0, "hem"), (.13, "hem"), (.165, "rug"))
    for (d, mat), n_ in zip(edge, (.13, .165, None)):
        a, b, c, e = x0 + d, x1 - d, y0 + d, y1 - d
        if n_ is None: room.quad([(a, c, top), (b, c, top), (b, e, top), (a, e, top)], mat); continue
        w = n_ - d
        for q in ((a, b, c, c + w), (a, b, e - w, e), (a, a + w, c + w, e - w), (b - w, b, c + w, e - w)):
            room.quad([(q[0], q[2], top), (q[1], q[2], top), (q[1], q[3], top), (q[0], q[3], top)], mat)
    trim.box("hem", x0, x1, y0, y1, FZ, top, "FLRK")
# the design is laid out for the long one, 3 x 6.5 m inside its hem; the tables' show a corner of it
rug(-1.665, 1.665, 1.6, 8.43)
for t_ in D["tables"]: y = -sum(t_["z"]) / 2; rug(X1 - .12 - 2.33, X1 - .12, y - 1.415, y + 1.415)

# --- the far wall: white panel and desk in the middle, cabinets to both sides, and plain shelves where the room runs on
def stackwall(x0, x1, y, z0, z1, seed):
    room.quad([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], "white", .6); r = random.Random(seed); n = round((x1 - x0) / 1.15); step = .44; z = z0 + .1
    tones = [rgb(c) for gn in D["genres"] for c in gn["books"]]
    trim.box("white", x0, x1, y - .34, y, z0, z, "FT")
    while z + step < z1 + .02:
        trim.box("white", x0, x1, y - .34, y, z + step - .03, z + step, "FTD")
        for j in range(n): fill(stacks, r, x0 + j * (x1 - x0) / n + .02, x0 + (j + 1) * (x1 - x0) / n - .02, y, z, step - .03, tones, False)
        z += step
    for j in range(n + 1): x = x0 + j * (x1 - x0) / n; trim.box("white", x - .025, x + .025, y - .36, y, z0, z, "FLR")
room.quad([(X0, Y1, FZ), (X1, Y1, FZ), (X1, Y1, CZ), (X0, Y1, CZ)], "plaster", 1)
stackwall(max(g["at"][0] + g["width"] / 2 for g in D["genres"]) + .02, X1 - .1, Y1 - .02, FZ, CZ - .15, 6)
DX, (DB, DF) = D["desk"]["x"][1], [-z for z in D["desk"]["z"]]
room.box("black", -DX, DX, DF, DB, FZ, 1.55, "FLRKT", 1.6); trim.box("lamp", -DX + .1, DX - .1, DF - .01, DF, 1.42, 1.46, "F")

# --- lamps: lines of light set flush between the slats, one of them straight over the aisle; nothing hangs
for k in range(3, 39, 7):
    x = X0 + GAP * k
    for y in (.9, 4.6, 8.3):
        # only the underside shines, in a black housing: from anywhere below it is a plain rectangle with sharp corners
        trim.box("lamp", x - .05, x + .05, y, y + 3.3, CZ - SLAT, CZ, "D"); trim.box("black", x - .05, x + .05, y, y + 3.3, CZ - SLAT, CZ, "FLRK")
        LAMPS.append(((x, y + 1.65), 0, (0, 0, CZ - SLAT - .01), .1, 3.3, 71 * LAMP_E))

# --- reading tables along the right-hand wall, where the lobby stood empty
s = 1
for t_ in D["tables"]:
    for y in (-sum(t_["z"]) / 2,):
        cx = t_["x"][1] - .42; room.box("black", cx - .42, cx + .42, y - 1.1, y + 1.1, FZ + .71, FZ + .75, "FLRTK", 1.4)
        for dy in (-.95, .95): trim.box("metal", cx - .36, cx + .36, y + dy - .025, y + dy + .025, FZ, FZ + .71, "FLRK")
        trim.box("metal", cx - .012, cx + .012, y - .012, y + .012, FZ + .75, FZ + 1.12, "FLRK")
        trim.box("metal", cx - .07, cx + .07, y - .45, y + .45, FZ + 1.12, FZ + 1.17, "FLRTK"); trim.box("lamp", cx - .06, cx + .06, y - .44, y + .44, FZ + 1.11, FZ + 1.12, "FD"); LAMPS.append(((cx, y), 0, (0, 0, FZ + 1.1), .1, .85, 9))
        for dy in (-.55, .55):
            x, q, o = cx - s * .66, y + dy, -s; trim.box("fabric", x - .22, x + .22, q - .22, q + .22, FZ + .43, FZ + .48, "FLRTK"); trim.box("black", *sorted((x + o * .2, x + o * .23)), q - .21, q + .21, FZ + .56, FZ + .82, "FLRTKD")
            for ax in (-.19, .19):
                for ay in (-.19, .19): trim.box("metal", x + ax - .011, x + ax + .011, q + ay - .011, q + ay + .011, FZ, FZ + (.82 if ax * o > 0 else .43), "FLRK")

# --- the rest of the building, only for its shadow; the page has the real one
mass = Part("Mass", False)
mass.box("brick", -27, 27, .02, Y1 + 1, 4.95, 15.5, "FLRTDK"); mass.box("brick", -27, X0 - .1, .02, Y1 + 1, 0, 4.95, "FLRK"); mass.box("brick", X1 + .1, 27, .02, Y1 + 1, 0, 4.95, "FLRK")
mass.box("brick", -10.6, 9.4, -4.4, 0, 11.75, 19.4, "FLRTD"); mass.box("brick", -10.6, X0, -4.4, 0, 0, 11.75, "FLR"); mass.box("stone", X0, 11.6, -4.7, .1, 0, .44, "FLRT")
for x0, x1, k in ((X0, -2.15, 3), (2.15, X1, 4)):
    for i in range(k + 1): x = x0 + i * (x1 - x0) / k; mass.box("metal", x - .04, x + .04, -.02, .16, FZ, 4.62, "FLRK")
    for z in (.45, 3.62, 4.52): mass.box("metal", x0, x1, 0, .14, z, z + .09, "FTDK")
for s in (-1, 1): mass.box("metal", *sorted((s * 1.8, s * 2.15)), -.95, .3, FZ, 4.25, "FLRK"); mass.box("metal", *sorted((s * .01, s * .115)), .06, .14, FZ, 3.55, "FLRK")
mass.box("metal", -2.15, 2.15, -.95, .3, 4.25, 4.61, "FLRTDK"); mass.box("metal", -1.8, 1.8, .02, .2, 3.55, 3.65, "FTDK")

# ------------------------------------------------------------------ to meshes
def build(part):
    v, uv, mats, cols = [], [], [], []; r = random.Random(part.name)
    for p, mat, d, col in part.q:
        a, b = (Vector(p[1]) - Vector(p[0])).length, (Vector(p[3]) - Vector(p[0])).length; t = MATS[mat][2]
        along = (b >= a) != bool(GRAIN.get(mat, 0)); o = (0, 0) if mat in ("floor", "rug") else (r.random(), r.random())     # the grain follows the long side
        uv += [(x / t + o[0], y / t + o[1]) if along else (y / t + o[0], x / t + o[1]) for x, y in ((0, 0), (a, 0), (a, b), (0, b))]
        v += p; mats.append(mat); cols += [col] * 4
    me = bpy.data.meshes.new(part.name); me.from_pydata(v, [], [tuple(range(i, i + 4)) for i in range(0, len(v), 4)])
    names = sorted(set(mats)); [me.materials.append(M[k]) for k in names]
    me.polygons.foreach_set("material_index", [names.index(k) for k in mats])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", [c for p in uv for c in p])
    if {"books", "accent"} & set(names): me.color_attributes.new("Albedo", "FLOAT_COLOR", "CORNER").data.foreach_set("color", [c for p in cols for c in (*p, 1)])
    o = bpy.data.objects.new(part.name, me); COL.objects.link(o); o.location = part.at; o.rotation_euler = (0, 0, part.turn)
    return o

def pack(parts, size):
    """one light map for all lit parts: a patch per quad, shelf-packed; returns the texels per metre that fitted"""
    qs = [q for p in parts for q in p.q]; dim = [((Vector(p[1]) - Vector(p[0])).length * d, (Vector(p[3]) - Vector(p[0])).length * d) for p, _, d, _ in qs]
    def attempt(k):
        ps = [(max(2, w * k), max(2, h * k)) for w, h in dim]; rot = [h > w for w, h in ps]; ps = [(h, w) if r else (w, h) for (w, h), r in zip(ps, rot)]
        x = y = row = 0; pos = [None] * len(ps)
        for i in sorted(range(len(ps)), key=lambda i: -ps[i][1]):
            w, h = math.ceil(ps[i][0]) + 4, math.ceil(ps[i][1]) + 4
            if w > size: return None
            if x + w > size: x, y, row = 0, y + row, 0
            if y + h > size: return None
            pos[i] = (x + 2, y + 2, w - 4, h - 4, rot[i]); x += w; row = max(row, h)
        return pos
    lo, hi = 1, 200
    for _ in range(22):
        k = (lo + hi) / 2
        if attempt(k): lo = k
        else: hi = k
    co = []
    for x, y, w, h, r in attempt(lo):
        a, b, c, d = x + .5, y + .5, x + w - .5, y + h - .5
        co += [k / size for p in ([(a, b), (a, d), (c, d), (c, b)] if r else [(a, b), (c, b), (c, d), (a, d)]) for k in p]
    at = 0
    for p in parts: n = len(p.q) * 8; O[p.name].data.uv_layers.new(name="Light").data.foreach_set("uv", co[at:at + n]); at += n
    return lo

PARTS = [room, trim, stacks] + [p for c in CABS.values() for p in c]
O = {p.name: build(p) for p in PARTS}; build(mass)
LIT = [p for p in PARTS if p.lit]
SIZE = 2048      # one size for every job: the model stores where each patch lies in the map
print("texels per metre", round(pack(LIT, SIZE), 1), "patches", sum(len(p.q) for p in LIT))
print("quads", {p.name: len(p.q) for p in PARTS})

# ------------------------------------------------------------------ light
# exterior.py's sun and sky, so the evening is the same on both sides of the doors
AZ, EL = math.radians(121), math.radians(14)
to_sun = Vector((math.sin(AZ) * math.cos(EL), math.cos(AZ) * math.cos(EL), math.sin(EL)))
su = bpy.data.lights.new("sun", "SUN"); su.energy = 10; su.color = (1, .60, .30); su.angle = math.radians(1.4)
o = bpy.data.objects.new("sun", su); COL.objects.link(o); o.rotation_euler = to_sun.to_track_quat("Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links
e = N.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(f"{A}/sky_4k.hdr"); mp = N.new("ShaderNodeMapping"); tc = N.new("ShaderNodeTexCoord")
mp.inputs["Rotation"].default_value[2] = math.radians(-119); L.new(tc.outputs["Generated"], mp.inputs[0]); L.new(mp.outputs[0], e.inputs[0]); L.new(e.outputs[0], N["Background"].inputs[0]); N["Background"].inputs[1].default_value = env("SKY_E", .42)
for (ax, ay), turn, (x, y, z), lw, ld, watts in LAMPS:
    l = bpy.data.lights.new("l", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = lw, ld; l.energy = watts * DIM; l.color = NEUTRAL
    o = bpy.data.objects.new("l", l); COL.objects.link(o); c, s = math.cos(turn), math.sin(turn); o.location = (ax + x * c - y * s, ay + x * s + y * c, z); o.rotation_euler = (0, 0, turn); o.visible_camera = o.visible_glossy = False
lawn = Part("Lawn", False); lawn.quad([(-90, -70, -.05), (90, -70, -.05), (90, 110, -.05), (-90, 110, -.05)], "lawn"); build(lawn)

# ------------------------------------------------------------------ jobs
S.render.engine = "CYCLES"; C = S.cycles; C.device = "CPU"; C.use_denoising = True; C.max_bounces = 8; C.diffuse_bounces = 6; C.transparent_max_bounces = 24; C.sample_clamp_indirect = 5; C.caustics_reflective = C.caustics_refractive = False
C.use_light_tree = True; S.render.threads_mode = "FIXED"; S.render.threads = int(os.environ.get("THREADS", 8))
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); COL.objects.link(co); S.camera = co; cam.clip_end = 500

if JOB == "preview":
    a = [float(k) for k in os.environ.get("AIM", "0,2,2.1,0,20,2.4,82").split(",")]
    co.location = a[:3]; co.rotation_euler = (Vector(a[3:6]) - Vector(a[:3])).to_track_quat("-Z", "Y").to_euler(); cam.lens_unit = "FOV"; cam.angle = math.radians(a[6])
    S.view_settings.view_transform = "AgX"; S.view_settings.exposure = env("EXPOSURE", 0)
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1600, 900, int(OPT[0]); C.samples = int(OPT[1]); C.adaptive_threshold = .05
    S.render.filepath = f"{WORK}/{os.environ.get('NAME', 'preview')}.png"; bpy.ops.render.render(write_still=True)

def pick(o): bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o

if JOB in ("map", "model"):
    C.samples = int(OPT[-1]); C.use_adaptive_sampling = True; C.adaptive_threshold = .02
    BK = S.render.bake; BK.use_pass_direct = BK.use_pass_indirect = True; BK.use_pass_color = False; BK.margin_type = "EXTEND"

if JOB == "map":
    img = bpy.data.images.new("Light", SIZE, SIZE, float_buffer=True)
    for p in LIT:
        o = O[p.name]; pick(o); o.data.uv_layers.active = o.data.uv_layers["Light"]
        for m in o.data.materials:
            nd = m.node_tree.nodes.get("LM") or m.node_tree.nodes.new("ShaderNodeTexImage"); nd.name = "LM"; nd.image = img; m.node_tree.nodes.active = nd; nd.select = True
        bpy.ops.object.bake(type="DIFFUSE", target="IMAGE_TEXTURES", use_clear=False, margin=2); print("baked", p.name, flush=True)
    # Intel's denoiser over the baked map, run through the compositor
    g_ = bpy.data.node_groups.new("dn", "CompositorNodeTree"); g_.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); n_, l_ = g_.nodes, g_.links
    i_, d_, o_ = n_.new("CompositorNodeImage"), n_.new("CompositorNodeDenoise"), n_.new("NodeGroupOutput"); i_.image = img; l_.new(i_.outputs[0], d_.inputs[0]); l_.new(d_.outputs[0], o_.inputs[0])
    s2 = bpy.data.scenes.new("dn"); s2.compositing_node_group = g_; s2.render.engine = "BLENDER_WORKBENCH"; s2.camera = bpy.data.objects.new("dnc", bpy.data.cameras.new("dnc")); s2.collection.objects.link(s2.camera)
    s2.render.resolution_x = s2.render.resolution_y = SIZE; s2.render.resolution_percentage = 100; s2.render.image_settings.file_format = "OPEN_EXR"; s2.render.image_settings.color_depth = "32"; s2.view_settings.view_transform = "Raw"
    s2.render.filepath = f"{WORK}/light_dn.exr"; bpy.ops.render.render(write_still=True, scene="dn"); r_ = bpy.data.images.load(s2.render.filepath)
    px = np.empty(SIZE * SIZE * 4, np.float32); r_.pixels.foreach_get(px); px = px.reshape(SIZE, SIZE, 4)[..., :3]; assert px.max() > 0, "denoiser returned black"
    np.save(f"{WORK}/light.npy", px); print("light: mean", px[px > 0].mean(), "99.5%", np.percentile(px, 99.5))

if JOB == "model":
    json.dump(SPINES, open(f"{WORK}/spines.json", "w"))
    V_MAX = D["vertexMax"]
    for p in PARTS:
        if p.lit: continue
        o = O[p.name]; pick(o); at = o.data.color_attributes.new("Light", "FLOAT_COLOR", "CORNER"); o.data.color_attributes.active_color = at; o.data.color_attributes.render_color_index = o.data.color_attributes.find("Light")
        isbooks = p is stacks or p.name.endswith("-books"); BK.use_pass_color = isbooks; bpy.ops.object.bake(type="DIFFUSE", target="VERTEX_COLORS")
        at = o.data.color_attributes["Light"]; c = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get("color", c); c = c.reshape(-1, 4)
        q = c.reshape(-1, 4, 4); q[..., :3] = np.maximum(q[..., :3], .35 * q[..., :3].max(1, keepdims=True))          # corners tucked into a neighbour bake black
        print("baked", p.name, "mean", c[:, :3].mean(), "99.5%", np.percentile(c[:, :3], 99.5), flush=True)
        c[:, :3] = np.sqrt(np.clip(c[:, :3] / V_MAX, 0, 1)); c[:, 3] = 1; at.data.foreach_set("color", c.ravel())
        if isbooks:
            for u in list(o.data.uv_layers): o.data.uv_layers.remove(u)
        else: o.data.uv_layers.remove(o.data.uv_layers["Light"]) if "Light" in o.data.uv_layers else None
    for o in O.values():
        if "Albedo" in o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes["Albedo"])
    for m in M.values():
        for nd in [k for k in m.node_tree.nodes if k.type not in ("BSDF_PRINCIPLED", "OUTPUT_MATERIAL")]: m.node_tree.nodes.remove(nd)
    for i, c in CABS.items():                                       # one node per genre, its pieces in cabinet coordinates
        e = bpy.data.objects.new(i, None); COL.objects.link(e); O[i] = e
        for p in c: O[p.name].parent = e; O[p.name].location = (0, 0, 0); O[p.name].rotation_euler = (0, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    for o in O.values(): o.hide_render = False; o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f"{WORK}/interior.glb", use_selection=True, export_yup=True, export_vertex_color="ACTIVE", export_animations=False, export_materials="EXPORT", export_image_format="NONE", export_normals=True)

if JOB == "around":
    cam.type = "PANO"; cam.panorama_type = "EQUIRECTANGULAR"; co.location = (D["middle"]["x"], -D["middle"]["z"], FZ + 1.9); co.rotation_euler = (math.pi / 2, 0, -math.pi / 2)   # the page reads the middle of the picture as +x
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 1024, 512, 100; C.samples = int(OPT[0])
    S.render.image_settings.file_format = "OPEN_EXR"; S.render.image_settings.color_depth = "32"; S.view_settings.view_transform = "Raw"
    S.render.filepath = f"{WORK}/around.exr"; bpy.ops.render.render(write_still=True); r_ = bpy.data.images.load(S.render.filepath)
    px = np.empty(1024 * 512 * 4, np.float32); r_.pixels.foreach_get(px); np.save(f"{WORK}/around.npy", px.reshape(512, 1024, 4)[..., :3]); print("around: 99.5%", np.percentile(px, 99.5))
