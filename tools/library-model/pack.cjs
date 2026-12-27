// Turns exterior.py's output into the files the page loads.
// node pack.cjs <assets dir> <work dir>      (run from web/, which has sharp)
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const web = path.resolve(__dirname, "../../web");
const sharp = require(path.join(web, "node_modules/sharp"));
const [, , A, W] = process.argv, OUT = path.join(web, "public/library/exterior"), DATA = path.join(web, "features/library3d/data");
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DATA, { recursive: true });
const scene = JSON.parse(fs.readFileSync(`${W}/scene.json`)), cuts = JSON.parse(fs.readFileSync(`${W}/cuts.json`));

/** float32 .npy from numpy (bottom row first) to an sRGB webp, brightest = max */
async function light(name, max, quality) {
  const b = fs.readFileSync(`${W}/${name}.npy`), head = b.readUInt16LE(8), [h, w] = b.toString("latin1", 10, 10 + head).match(/\((\d+), (\d+), 3\)/).slice(1).map(Number);
  const f = new Float32Array(b.buffer.slice(b.byteOffset + 10 + head)), o = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) {
    const v = Math.min(1, Math.max(0, f[(h - 1 - y) * w * 3 + x] / max));
    o[y * w * 3 + x] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  await sharp(o, { raw: { width: w, height: h, channels: 3 } }).webp({ quality, smartSubsample: true }).toFile(`${OUT}/light-${name.toLowerCase()}.webp`);
}
const tile = async (src, out, px, quality) => sharp(`${A}/${src}`).resize(px).webp({ quality, smartSubsample: true }).toFile(`${OUT}/${out}.webp`);

/** exterior.py needs its rough lobby for the light it throws outside, but the page shows interior.py's room there instead.
    Drops the lobby's triangles from the model Blender wrote; the next step packs what is left. */
function withoutLobby(from, to) {
  const b = fs.readFileSync(from), jsonLength = b.readUInt32LE(12), g = JSON.parse(b.toString("utf8", 20, 20 + jsonLength)), bin = 20 + jsonLength + 8;
  const start = (a) => bin + (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  const LOBBY = [[-7.02, 9.43], [0.44, 4.58], [-13.2, -0.09]], FRONT = -0.4; // 9.43: the end of the next room's bookcase comes through this wall. The window bars and doors, all nearer than FRONT, stay
  for (const node of g.nodes) {
    if (!["Building", "Trim", "Books"].includes(node.name)) continue; // these stand at the origin, unturned
    const mesh = g.meshes[node.mesh];
    mesh.primitives = mesh.primitives.filter((p) => {
      const index = g.accessors[p.indices], at = start(index), wide = index.componentType === 5125, size = wide ? 4 : 2;
      const pos = g.accessors[p.attributes.POSITION], stride = g.bufferViews[pos.bufferView].byteStride ?? 12, kept = [];
      for (let i = 0; i < index.count; i += 3) {
        const tri = [0, 1, 2].map((k) => (wide ? b.readUInt32LE(at + (i + k) * size) : b.readUInt16LE(at + (i + k) * size)));
        const xyz = tri.map((v) => [0, 4, 8].map((o) => b.readFloatLE(start(pos) + v * stride + o)));
        if (!xyz.every((c) => c.every((v, k) => v >= LOBBY[k][0] && v <= LOBBY[k][1])) || xyz.every((c) => c[2] > FRONT)) kept.push(...tri);
      }
      kept.forEach((v, i) => (wide ? b.writeUInt32LE(v, at + i * size) : b.writeUInt16LE(v, at + i * size)));
      if (!kept.length) return false; // a surface only the lobby had; an empty one isn't valid glTF
      index.count = kept.length;
      return true;
    });
  }
  const json = Buffer.from(JSON.stringify(g)), padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, " ")]), head = Buffer.from(b.subarray(0, 20));
  head.writeUInt32LE(padded.length, 12);
  const out = Buffer.concat([head, padded, b.subarray(20 + jsonLength)]);
  out.writeUInt32LE(out.length, 8);
  fs.writeFileSync(to, out);
}

(async () => {
  await Promise.all([
    light("Building", scene.lmMax, 88), light("Lawn", scene.lmMax, 80), light("Paving", scene.lmMax, 84),
    tile("red_brick/Diffuse.jpg", "brick", 1024, 78), tile("red_brick/nor_gl.jpg", "brick-n", 1024, 78),
    tile("granular_concrete/Diffuse.jpg", "stone", 1024, 72), tile("concrete_wall_008/Diffuse.jpg", "frame", 512, 74),
    tile("concrete_tiles_02/Diffuse.jpg", "paving", 1024, 78), tile("concrete_tiles_02/nor_gl.jpg", "paving-n", 1024, 76),
    tile("floor_pavement/Diffuse.jpg", "terrace", 1024, 74), tile("leafy_grass/Diffuse.jpg", "grass", 1024, 70),
    // the far tree line is one wide strip, so it keeps its full width
    ...cuts.cuts.map((c) => sharp(`${W}/cut_${c.name}.png`).resize({ width: c.name === "far" ? 4096 : 1500, height: 1500, fit: "inside", withoutEnlargement: true }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${c.name}.webp`)),
  ]);
  // The sky the reader sees: view direction -75°..75°, horizon to 62° up. exterior.py turns the panorama by SKY_ROT.
  const S = 8192, TURN = 119, u = (az) => ((0.25 + (az + TURN) / 360) % 1) * S, left = Math.round(u(-75)), width = Math.round((150 / 360) * S), top = Math.round(((90 - 62) / 180) * S / 2);
  // The real gold sits low behind the building. Lift it over the roofline, brightest right of the door, short of the login card:
  // first take the blue out of the clouds near the sun, then add the glow.
  const height = S / 4 - top + 40, sunX = ((75 + 15) / 150) * width;
  const glow = (stops, rx, ry, blank) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><radialGradient id="g" cx=".5" cy=".5" r=".5">
    ${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join("")}</radialGradient></defs><rect width="100%" height="100%" fill="${blank}"/>
    <ellipse cx="${sunX}" cy="${height - 170}" rx="${rx}" ry="${ry}" fill="url(#g)"/></svg>`)).png().toBuffer();
  const plain = await sharp(`${A}/sky_tm.jpg`, { limitInputPixels: false }).extract({ left, top, width, height }).modulate({ saturation: 1.15 }).linear([1.22, 1.12, 1.02], [-48, -44, -38]).png().toBuffer();
  const warm = await glow([[0, "#ffc878"], [0.4, "#ffbf80"], [0.7, "#f4c4a4"], [1, "#ffffff"]], 1750, 1250, "#fff");
  const gold = await glow([[0, "#ffb648"], [0.3, "#c8702a"], [0.6, "#6b3018"], [0.82, "#26120f"], [1, "#000000"]], 1500, 1050, "#000");
  await sharp(plain).composite([{ input: warm, blend: "multiply" }, { input: gold, blend: "screen" }]).webp({ quality: 84 }).toFile(`${OUT}/sky.webp`);
  // the whole panorama for reflections, rolled so the page needs no turn of its own
  const all = await sharp(`${A}/sky_tm.jpg`, { limitInputPixels: false }).resize(1024, 512).png().toBuffer(), cut = Math.round((TURN / 360) * 1024);
  await sharp({ create: { width: 1024, height: 512, channels: 3, background: "#000" } }).composite([
    { input: await sharp(all).extract({ left: cut, top: 0, width: 1024 - cut, height: 512 }).toBuffer(), left: 0, top: 0 },
    { input: await sharp(all).extract({ left: 0, top: 0, width: cut, height: 512 }).toBuffer(), left: 1024 - cut, top: 0 },
  ]).webp({ quality: 80 }).toFile(`${OUT}/sky-all.webp`);
  withoutLobby(`${W}/model.glb`, `${W}/model-page.glb`);
  execFileSync("npx", ["--yes", "@gltf-transform/cli@4", "meshopt", `${W}/model-page.glb`, `${OUT}/model.glb`, "--level", "medium"], { stdio: "inherit", shell: true });
  fs.writeFileSync(`${DATA}/exterior.json`, JSON.stringify({ lightMax: scene.lmMax, vertexMax: scene.vMax, cutMax: cuts.cutMax, ground: scene.ground, cuts: cuts.cuts }, null, 1) + "\n");
  let n = 0; for (const f of fs.readdirSync(OUT)) { const k = fs.statSync(path.join(OUT, f)).size; n += k; console.log(String(Math.round(k / 1024)).padStart(6), "KB", f); }
  console.log("total", Math.round(n / 1024), "KB");
})();
