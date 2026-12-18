// Renders public/favicon.svg to the PNG icons the PWA manifest and iOS need.
// Run: node scripts/make-icons.cjs  (needs Playwright with Chromium available)
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const pub = path.join(__dirname, '..', 'public');
  const svg = fs.readFileSync(path.join(pub, 'favicon.svg'), 'utf8');
  const browser = await chromium.launch();
  for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png']]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<html><body style="margin:0;background:#0d1117">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(pub, name) });
    await page.close();
  }
  await browser.close();
  console.log('icons written');
})();
