// node tools/art/render_svg.js in.svg out.png width height   -- renders an SVG file to a transparent PNG at exact pixel size
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
(async () => {
  const [svgPath, out, w, h] = process.argv.slice(2);
  const svg = fs.readFileSync(svgPath, 'utf8');
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const html = `<!doctype html><html><head><style>
    @font-face{font-family:Barlow900;src:url(data:font/woff;base64,${fs.readFileSync(path.join(__dirname,'barlow900.woff')).toString('base64')}) format('woff');}
    @font-face{font-family:Barlow800;src:url(data:font/woff;base64,${fs.readFileSync(path.join(__dirname,'barlow800.woff')).toString('base64')}) format('woff');}
    html,body{margin:0;background:transparent}svg{display:block}</style></head><body>${svg}</body></html>`;
  await pg.setContent(html); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300);
  await pg.screenshot({ path: out, omitBackground: true, fullPage: false });
  await b.close();
})();
