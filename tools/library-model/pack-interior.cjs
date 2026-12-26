// Turns interior.py's output into the files the hall loads. Run pack.cjs first: the sky here takes its front from there.
// node pack-interior.cjs <assets dir> <work dir>
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const web = path.resolve(__dirname, "../../web"), sharp = require(path.join(web, "node_modules/sharp"));
const [, , A, W] = process.argv, OUT = path.join(web, "public/library/interior");
const room = JSON.parse(fs.readFileSync(path.join(web, "features/library3d/data/interior.json")));
fs.mkdirSync(OUT, { recursive: true });

/** float32 .npy from numpy (bottom row first) to an sRGB webp, brightest = max */
async function light(name, max, quality) {
  const b = fs.readFileSync(`${W}/${name}.npy`), head = b.readUInt16LE(8), [h, w] = b.toString("latin1", 10, 10 + head).match(/\((\d+), (\d+), 3\)/).slice(1).map(Number);
  const f = new Float32Array(b.buffer.slice(b.byteOffset + 10 + head)), o = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w * 3; x++) {
    const v = Math.min(1, Math.max(0, f[(h - 1 - y) * w * 3 + x] / max));
    o[y * w * 3 + x] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  await sharp(o, { raw: { width: w, height: h, channels: 3 } }).webp({ quality, smartSubsample: true }).toFile(`${OUT}/${name}.webp`);
}
const tile = (src, out, quality) => sharp(`${A}/${src}`).resize(1024).webp({ quality, smartSubsample: true }).toFile(`${OUT}/${out}.webp`);

(async () => {
  await Promise.all([
    light("light", room.lightMax, 90), light("around", room.roomViewMax, 84),
    tile("laminate_floor_02/Diffuse.jpg", "floor", 80), tile("laminate_floor_02/nor_gl.jpg", "floor-n", 76),
    tile("walnut_veneer/Diffuse.jpg", "walnut", 78),
  ]);
  // The whole evening sky, rolled the way pack.cjs rolls it, with scene 1's graded slice laid in at the front so the two meet.
  // Below the horizon there is only lawn, so that half stays plain.
  const w = 4096, h = 2048, cut = Math.round((119 / 360) * w), top = h / 2 + 24;
  const all = await sharp(`${A}/sky_tm.jpg`, { limitInputPixels: false }).resize(w, h).modulate({ saturation: 1.15 }).linear([1.22, 1.12, 1.02], [-30, -28, -24]).png().toBuffer();
  const part = (left, width) => sharp(all).extract({ left, top: 0, width, height: top }).toBuffer();
  const sw = Math.round((150 / 360) * w), sh = Math.round((1451 / 8192) * w), sy = Math.round((28 / 180) * h), sx = Math.round(w / 4 - sw / 2);
  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}"><defs><linearGradient id="x"><stop offset="0" stop-color="#000"/><stop offset=".12" stop-color="#fff"/><stop offset=".88" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <linearGradient id="y" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".2" stop-color="#000" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#x)"/><rect width="100%" height="100%" fill="url(#y)"/></svg>`);
  const front = await sharp(path.join(OUT, "../exterior/sky.webp")).resize(sw, sh, { fit: "fill" }).removeAlpha().joinChannel(await sharp(fade).flatten().extractChannel(0).toBuffer()).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: "#4a3f34" } }).composite([
    { input: await part(cut, w - cut), left: 0, top: 0 }, { input: await part(0, cut), left: w - cut, top: 0 }, { input: front, left: sx, top: sy },
  ]).webp({ quality: 80 }).toFile(`${OUT}/sky.webp`);
  execFileSync("npx", ["--yes", "@gltf-transform/cli@4", "meshopt", `${W}/interior.glb`, `${OUT}/interior.glb`, "--level", "medium"], { stdio: "inherit", shell: true });
  fs.copyFileSync(`${W}/spines.json`, path.join(web, "features/library3d/data/spines.json"));
  let n = 0; for (const f of fs.readdirSync(OUT)) { const k = fs.statSync(path.join(OUT, f)).size; n += k; console.log(String(Math.round(k / 1024)).padStart(6), "KB", f); }
  console.log("total", Math.round(n / 1024), "KB");
})();
