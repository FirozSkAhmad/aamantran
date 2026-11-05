// Scrolls the real landing page and saves a frame at each stop, plus a contact sheet,
// so every moment of the scroll can be reviewed at a glance.
//
//   node film.mjs                                   phone size, a frame every 0.4 screens
//   node film.mjs --w 1440 --h 900 --name desk      desktop
//   node film.mjs --at 0,2700,15000                 only these scroll positions
//   node film.mjs --intro                           the opening animation, frame by frame
import path from 'node:path';
import { args, launch, newPage, openLanding, outDir, contactSheet, BASE } from './lib.mjs';

const o = args({ w: 390, h: 844, step: 0.4, from: 0, to: 1, wait: 2300, name: '' });
const mobile = o.mobile ?? o.w < 700;
const name = o.name || (mobile ? 'phone' : 'desktop');
const dir = outDir(name);

const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile });

if (o.intro) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  // from the moment the words begin to rise
  await page.waitForFunction(() => performance.getEntriesByName('open:reveal').length, null, { timeout: 120000 });
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(dir, `intro-${i}.png`) });
  }
} else {
  await openLanding(page);
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  const stops = o.at ? String(o.at).split(',').map(Number) : [];
  if (!o.at) for (let y = o.from * total; y <= Math.min(total - o.h, o.to * total) + 1; y += o.step * o.h) stops.push(Math.round(y));
  for (const [i, y] of stops.entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(o.wait);
    await page.screenshot({ path: path.join(dir, `${String(i).padStart(3, '0')}-${y}.png`) });
  }
}
await browser.close();
const sheet = contactSheet(dir, { cols: mobile ? 6 : 4, scale: mobile ? 0.42 : 0.3 });
console.log(JSON.stringify({ frames: dir, sheet, errors: page.errors }));
