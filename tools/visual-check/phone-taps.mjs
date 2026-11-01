// Taps everything on the landing page the way a guest does on a phone (a real touch
// screen, at the height a phone browser actually shows) and checks each one:
//   - every link and button is at least 40 px tall, so a thumb can hit it
//   - in-page links scroll to their section
//   - "Personalise" and the plans open the studio, "Watch the film" opens the design
//   - every question opens and closes, and its answer can be read
//   - nothing on the page is wider than the screen (no sideways wobble)
//
//   node phone-taps.mjs                  390 × 664 (an iPhone 14 in Safari)
//   node phone-taps.mjs --w 360 --h 640  a small Android in Chrome
import { args, launch, newPage, openLanding, BASE } from './lib.mjs';

const o = args({ w: 390, h: 664 });
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures++;
};

const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile: true });
await openLanding(page);
await page.waitForTimeout(2500);

// thumb-sized targets, and nothing wider than the screen
const small = await page.evaluate(() =>
  [...document.querySelectorAll('main a, main button, .nav a, .foot a, .foot button')]
    .filter((e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden')
    .map((e) => ({ text: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 40), h: Math.round(e.getBoundingClientRect().height) }))
    .filter((t) => t.h < 40));
check(!small.length, `every link and button is at least 40 px tall${small.length ? ': ' + small.map((t) => `"${t.text}" ${t.h}px`).join(', ') : ''}`);
const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check(wide <= 0, `nothing is wider than the screen (${wide > 0 ? wide + ' px too wide' : 'fits'})`);

// in-page links
async function tapTo(selector, section) {
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(600);
  const el = page.locator(selector).first();
  await el.scrollIntoViewIfNeeded();
  await el.tap();
  await page.waitForTimeout(2600); // the smooth scroll
  const top = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, section);
  return Math.abs(top) < 40;
}
check(await tapTo('.hero-acts .link', '#collection'), '"View the collection" scrolls to the collection');
for (const [href, label] of await page.$$eval('.foot-links a[href^="#"]', (as) => as.map((a) => [a.getAttribute('href'), a.textContent.trim()]))) {
  check(await tapTo(`.foot-links a[href="${href}"]`, href), `footer "${label}" scrolls to its section`);
}

// links that leave the page
async function opens(selector, expect, label) {
  const href = await page.locator(selector).first().getAttribute('href');
  check(href && new URL(href, BASE).pathname + new URL(href, BASE).search === expect, `${label} opens ${expect} (${href})`);
}
await opens('.nav-cta', '/studio/?t=engagement-palace', 'the bar\'s "Personalise"');
await opens('.hero-acts .btn', '/studio/?t=engagement-palace', '"Personalise a design"');
const collection = await page.$$eval('.coll-item', (items) => items.map((it) => ({ name: it.querySelector('.coll-name')?.textContent.trim(), go: it.querySelector('.coll-acts .btn')?.getAttribute('href'), film: it.querySelector('.coll-acts .link')?.getAttribute('href') })));
for (const c of collection) {
  if (c.go) check(c.go.startsWith('/studio/?t='), `${c.name}: "Personalise" opens the studio (${c.go})`);
  if (c.film) check(/^\/[\w-]+\/$/.test(c.film), `${c.name}: "Watch the film" opens the design (${c.film})`);
}
for (const href of await page.$$eval('.plan .btn', (as) => as.map((a) => a.getAttribute('href')))) check(/\/studio\/\?t=[\w-]+&plan=\w+/.test(href), `a plan opens the studio with that plan (${href})`);

// questions
const qs = await page.locator('.q-btn').count();
for (let i = 0; i < qs; i++) {
  const q = page.locator('.q-btn').nth(i);
  await q.scrollIntoViewIfNeeded();
  await q.tap();
  await page.waitForTimeout(700);
  const open = await page.evaluate((i) => {
    const b = document.querySelectorAll('.q-btn')[i];
    const body = b.nextElementSibling.getBoundingClientRect();
    return b.getAttribute('aria-expanded') === 'true' && body.height > 20;
  }, i);
  await q.tap();
  await page.waitForTimeout(700);
  const shut = await page.evaluate((i) => document.querySelectorAll('.q-btn')[i].getAttribute('aria-expanded') === 'false', i);
  check(open && shut, `question ${i + 1} opens, shows its answer, and closes`);
}
check(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);
await browser.close();
console.log(failures ? `\n${failures} checks failed` : '\nevery tap works');
process.exit(failures ? 1 : 0);
