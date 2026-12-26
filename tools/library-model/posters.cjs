// Photographs the live scene for the still picture shown while it loads.
// node posters.cjs <path to a playwright module> [page url]     (the app must be running)
const path = require("path");
const { chromium } = require(process.argv[2]);
const sharp = require(path.resolve(__dirname, "../../web/node_modules/sharp"));
const url = process.argv[3] ?? "http://localhost:3100/", OUT = path.resolve(__dirname, "../../web/public/library/exterior");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
  for (const [name, width, height, scale] of [["wide", 1600, 900, 1.2], ["tablet", 820, 1180, 1.4], ["tall", 390, 844, 2]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await page.goto(url);
    await page.waitForSelector('[data-drawn="true"]', { timeout: 60000 });
    await page.addStyleTag({ content: "[data-entrance-panel], nextjs-portal { visibility: hidden !important }" });
    await page.waitForTimeout(1500);
    await sharp(await page.screenshot()).webp({ quality: 74 }).toFile(`${OUT}/poster-${name}.webp`);
    console.log("saved", name);
  }
  await browser.close();
})();
