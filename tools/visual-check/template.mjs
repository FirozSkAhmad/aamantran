// Films a template's scroll story frame by frame: scrolls the template page to each
// point of its timeline, waits for the scrubbed animation to catch up, and saves a
// frame plus a contact sheet. The last frame is the end card, the moment guests
// keep on screen.
//
//   node template.mjs --id engagement-palace                 phone size, 12 points
//   node template.mjs --id engagement-palace --w 1440 --h 900
//   node template.mjs --id engagement-palace --at 0.85,0.95,1 --name end
//   node template.mjs --id engagement-palace --data sample-2.json   other details (file next to the template)
//   node template.mjs --id engagement-palace --tier low --reduced    an older phone, with reduced motion
import path from 'node:path';
import { args, launch, newPage, outDir, contactSheet, BASE } from './lib.mjs';

const o = args({ id: 'engagement-palace', w: 390, h: 844, points: 12, wait: 3000, name: '' });
const mobile = o.mobile ?? o.w < 700;
const name = o.name || `${o.id}-${mobile ? 'phone' : 'desktop'}`;
const dir = outDir(name);

const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile });
const query = `?${new URLSearchParams({ ...(o.data ? { data: o.data } : {}), ...(o.tier ? { tier: o.tier } : {}) })}`;
if (o.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
await page.goto(`${BASE}/${o.id}/${query}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 120000 });
await page.waitForTimeout(3000);

const stops = o.at ? String(o.at).split(',').map(Number) : Array.from({ length: o.points }, (_, i) => i / (o.points - 1));
for (const [i, p] of stops.entries()) {
  await page.evaluate((p) => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), p);
  await page.waitForTimeout(o.wait);
  await page.screenshot({ path: path.join(dir, `${String(i).padStart(2, '0')}-${Math.round(p * 100)}.png`) });
}
await browser.close();
const sheet = contactSheet(dir, { cols: mobile ? 6 : 4, scale: mobile ? 0.42 : 0.3 });
console.log(JSON.stringify({ frames: dir, sheet, errors: page.errors }));
