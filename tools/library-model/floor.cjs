// Lays the lobby's floor: large stone slabs with thin joints, cut from the granular_concrete photograph, and makes its rugs.
// node floor.cjs <assets dir>
// writes <assets>/stone_tiles/Diffuse.jpg and nor_gl.jpg, 2.4 m across, eight slabs of 1.2 x 0.6 m, and <assets>/rug/Diffuse.jpg, 6.5 m
const fs = require("fs"), path = require("path"), sharp = require(path.resolve(__dirname, "../../web/node_modules/sharp"));
const A = process.argv[2], FROM = `${A}/granular_concrete`, OUT = `${A}/stone_tiles`, N = 2048, [W, H] = [N / 2, N / 4], JOINT = 4;
const SHADES = [1, 0.9, 1.07, 0.95, 0.93, 1.05, 0.97, 1.1]; // no two slabs of a real floor are quite alike
/** Large blocks of colour, laid out in metres from the corner by the doors. No two yarns are quite alike. */
async function rug() {
  const R = 2048, m = R / 6.5, [CHARCOAL, TAUPE, LIGHT] = ["#3b3b3c", "#6f6d6a", "#cbc6bc"];
  const blocks = [[0, 1.25, 0, 1.7, CHARCOAL], [1.6, 3, 0, 0.55, TAUPE], [1.25, 3, 1.7, 3.1, LIGHT], [0, 0.8, 3.1, 4.9, TAUPE], [0.8, 1.9, 4.9, 5.6, LIGHT], [1.9, 3, 4.6, 6.5, CHARCOAL]];
  const art = blocks.map(([x0, x1, y0, y1, fill]) => `<rect x="${x0 * m}" y="${R - y1 * m}" width="${(x1 - x0) * m}" height="${(y1 - y0) * m}" fill="${fill}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${R}" height="${R}"><rect width="100%" height="100%" fill="#a09c95"/>${art}</svg>`;
  const { data } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < R * R; i++) {
    const k = i % R < 3 * m ? 0.9 + 0.2 * r() : 1; // the rest of the square is never seen
    for (let c = 0; c < 3; c++) data[i * 3 + c] = Math.min(255, data[i * 3 + c] * k);
  }
  fs.mkdirSync(`${A}/rug`, { recursive: true });
  await sharp(data, { raw: { width: R, height: R, channels: 3 } }).jpeg({ quality: 93 }).toFile(`${A}/rug/Diffuse.jpg`);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const colour = [], relief = [];
  for (let i = 0; i < 8; i++) {
    const row = i >> 1, left = (i % 2) * W, top = row * H, cut = { left: (i * 389) % (N - W), top: (i * 613) % (N - H), width: W, height: H };
    // grey: the photograph is brown
    const slab = (file) => sharp(`${FROM}/${file}`).resize(N, N).extract(cut);
    const face = await slab("Diffuse.jpg").greyscale().linear(1.05 * SHADES[i], 0).toColourspace("srgb").png().toBuffer();
    colour.push({ input: face, left, top });
    relief.push({ input: await slab("nor_gl.jpg").png().toBuffer(), left, top });
  }
  const lines = (stroke) => {
    let d = "";
    for (let r = 0; r <= 4; r++) d += `M0 ${r * H}H${N}`;
    for (const x of [0, W, N]) d += `M${x} 0V${N}`;
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${N}" height="${N}"><path d="${d}" stroke="${stroke}" stroke-width="${JOINT}"/></svg>`);
  };
  const blank = (background) => sharp({ create: { width: N, height: N, channels: 3, background } });
  await blank("#777").composite([...colour, { input: lines("#2a2a2a") }]).jpeg({ quality: 93 }).toFile(`${OUT}/Diffuse.jpg`);
  await blank("#8080ff").composite([...relief, { input: lines("#8080ff") }]).jpeg({ quality: 93 }).toFile(`${OUT}/nor_gl.jpg`);
  await rug();
  const { channels } = await sharp(`${OUT}/Diffuse.jpg`).stats();
  console.log("mean", channels.map((c) => c.mean.toFixed(0)).join(","));
})();
