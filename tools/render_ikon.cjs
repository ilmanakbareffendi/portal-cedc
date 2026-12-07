// Membuat ikon PNG dan gambar Open Graph dari tools/ikon.svg. Jalankan: NODE_PATH=$(npm root -g) node tools/render_ikon.cjs
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const svg = fs.readFileSync(path.join(__dirname, "ikon.svg"), "utf8");
const font = '<link href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@6..144,400..800&display=block" rel="stylesheet">';
const varian = (mode) => {
  if (mode === "maskable") return svg.replace('<g id="hal">', '<g transform="translate(256 256) scale(.74) translate(-256 -256)"><g id="hal">').replace('</svg>', '</g></svg>');
  if (mode === "rounded") return svg.replace('<rect width="512" height="512"', '<rect width="512" height="512" rx="112"');
  return svg;
};
const og = `<div id="og" style="width:1200px;height:630px;background:#fff;display:flex;align-items:center;gap:64px;padding:0 96px;box-sizing:border-box;font-family:'Google Sans Flex',sans-serif">
<div style="width:300px;height:300px;flex:none">${varian("rounded").replace('<svg ', '<svg width="300" height="300" ')}</div>
<div><div style="font-size:26px;color:#8A2F7C;font-weight:600;letter-spacing:.5px">CEDC UNPRI</div>
<div style="font-size:64px;font-weight:700;color:#3D107A;line-height:1.08;margin:12px 0 20px">Portal Program Kerja</div>
<div style="font-size:28px;color:#5A5270;line-height:1.4">Agenda bersama dan laporan bulanan enam unit CEDC dalam satu aplikasi.</div></div></div>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const jobs = [["icon-192.png", 192, "rounded"], ["icon-512.png", 512, "rounded"], ["maskable-512.png", 512, "maskable"], ["apple-touch-icon.png", 180, "full"], ["favicon-32.png", 32, "rounded"]];
  for (const [nama, s, mode] of jobs) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<html><head>${font}</head><body style="margin:0;background:transparent">${varian(mode).replace('<svg ', `<svg width="${s}" height="${s}" `)}</body></html>`);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(root, "assets/img", nama), omitBackground: true });
  }
  await p.setViewportSize({ width: 1200, height: 630 });
  await p.setContent(`<html><head>${font}</head><body style="margin:0">${og}</body></html>`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(root, "assets/img/og.png") });
  await b.close();
})();
