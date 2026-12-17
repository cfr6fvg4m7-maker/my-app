// 日ごとのレジュメを PDF にする(kagaku/pdf/<日付>.pdf)。data.js などを変えたら作り直す。
//   npm i --prefix /tmp/fnt @fontsource/noto-sans-jp@5
//   node kagaku/tools/make-pdf.js /tmp/fnt/node_modules/@fontsource/noto-sans-jp
// 引数のフォント(Noto Sans JP)がないと、PCに入っている日本語フォントで作る。
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const FONT = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff' };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('http://kagaku.local/**', (route) => {
    const u = new URL(route.request().url());
    const file = u.pathname.startsWith('/__font/') && FONT ? path.join(FONT, u.pathname.slice(8)) : path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  await page.goto('http://kagaku.local/');
  if (FONT) {
    await page.addStyleTag({ url: '/__font/400.css' });
    await page.addStyleTag({ url: '/__font/700.css' });
    await page.addStyleTag({ content: 'body, .resume { font-family: "Noto Sans JP", sans-serif !important; }' });
  }
  const days = await page.evaluate(() => window.KAGAKU.PLAN.map((p) => p.d));
  await page.emulateMedia({ media: 'print' });
  for (const d of days) {
    await page.evaluate((d) => window.__kagaku.go('print', d), d);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.pdf({ path: path.join(ROOT, 'pdf', `${d}.pdf`), format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' } });
    console.log(d);
  }
  await browser.close();
})();
