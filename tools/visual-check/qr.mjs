// Draws QR codes with site/qr.js (the styled round-dot codes) and decodes them, so a
// design change never ships a code that phones can't read. Covers small to large
// sizes and short to long links (longer links make denser codes with more alignment
// squares). Lessons: the quiet margin must scale with the code, and the alignment
// squares must be drawn whole, or large codes stop decoding.
//
//   node qr.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { launch, routeAssets, BASE, HERE } from './lib.mjs';

const require = createRequire(path.join(HERE, '/'));
const jsQR = require('jsqr');
const { PNG } = require('pngjs');

const SIZES = [90, 120, 150, 200, 300];
const LINKS = [
  'https://yourdomain.in/wedding-gatefold/',
  'http://192.168.1.20:5180/engagement-palace/',
  'http://192.168.1.20:5180/wedding-gatefold/?draft=Ab3dE9xY',
  'https://riya-and-dev-wedding-celebrations.yourdomain.in/',
];

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1 });
await routeAssets(page);
await page.route(`${BASE}/__qr.html`, (r) =>
  r.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><link rel="stylesheet" href="/site/base.css"><link rel="stylesheet" href="/site/landing.css">
<style>.qr-mini::after{display:none}</style>
<body style="background:#f3eee6;padding:20px;display:flex;gap:20px;align-items:flex-start">${SIZES.map((s, i) => `<div class="qr-mini" id="q${i}" style="width:${s}px"></div>`).join('')}
<script type="module">import { drawQR } from '/site/qr.js'; window.draw = (t) => document.querySelectorAll('.qr-mini').forEach((d) => drawQR(d, t)); window.done = 1;</script>`,
  }),
);
await page.goto(`${BASE}/__qr.html`);
await page.waitForFunction(() => window.done);
let failed = 0;
for (const link of LINKS) {
  await page.evaluate((t) => window.draw(t), link);
  const results = [];
  for (const [i, s] of SIZES.entries()) {
    const png = PNG.sync.read(await page.locator('#q' + i).screenshot());
    const res = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    const ok = res?.data === link;
    if (!ok) failed++;
    results.push(`${s}px ${ok ? 'ok' : 'FAILED'}`);
  }
  console.log(`${link}\n  ${results.join(', ')}`);
}
await browser.close();
console.log(failed ? `${failed} codes failed to decode` : 'every code decoded');
process.exit(failed ? 1 : 0);
