// Proves the engagement end card holds together for any couple on any screen: opens
// the finished card at many screen sizes with many kinds of names (long, the studio's
// maximum length, Indian scripts, long venues, empty optional lines) and measures:
//   - each name stays inside the card's box (so inside the arch's pillars)
//   - the card's words end above the buttons, and start inside the card's box
//   - the buttons and the brand line stay on screen
// It saves every frame (out/fit/<size>/) with a contact sheet per size to review.
//
//   node template-fit.mjs                 everything (about 50 cards)
//   node template-fit.mjs --quick         phone sizes with the hardest names only
//   node template-fit.mjs --id engagement-dawn   the same card on the sunrise design
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { args, launch, newPage, outDir, contactSheet, BASE, HERE } from './lib.mjs';

const o = args({ id: 'engagement-palace' }); // --id engagement-dawn checks the sunrise design's card
const base = JSON.parse(readFileSync(path.resolve(HERE, '..', '..', o.id, 'invite.json'), 'utf8'));
const CASES = {
  default: {},
  'long-two-words': { couple: ['Venkata Lakshmi', 'Siddharth Ramakrishnan'] },
  'max-24-one-word': { couple: ['Venkatasubramanianrajesh', 'Bhagyalakshmiramaswamyy'] },
  'max-24-three-words': { couple: ['Lakshmi Narasimha Swamy', 'Sri Venkata Sai Krishna'] },
  hindi: { couple: ['इशिता', 'कबीर'], intro: 'परिवारों के आशीर्वाद से', headline: 'की सगाई में आपका स्वागत है' },
  telugu: { couple: ['శ్రీలక్ష్మి', 'వెంకటేశ్వర్లు'], headline: 'నిశ్చితార్థం' },
  tamil: { couple: ['மீனாட்சி', 'கார்த்திகேயன்'] },
  'long-venue-empty-lines': { intro: '', closing: '', venue: { name: 'Sri Venkateswara Kalyana Mandapam', city: 'Ameerpet, Hyderabad, Telangana' } },
  // the script's tallest capital swashes and deepest descenders, next to the ampersand
  'descenders-swashes': { couple: ['Pooja', 'Kabir'] },
  'swash-capitals': { couple: ['Jahnavi', 'Lakshmi'] },
  // the longest weekday, and a time with two digits of hours, in the date row's boxes
  wednesday: { date: '2026-12-16T11:30:00+05:30' },
};
const PHONES = [[320, 568], [360, 740], [390, 844], [430, 932]];
const OTHERS = [[375, 667], [412, 915], [768, 1024], [1024, 768], [1291, 588], [1440, 900], [1920, 1080]];
const HARD = ['default', 'max-24-one-word', 'max-24-three-words', 'telugu', 'descenders-swashes', 'wednesday'];
// --sizes 390x844,1440x900 and --cases default,tamil narrow the run
const only = (list, arg) => (arg ? list.filter((x) => String(arg).split(',').includes(x)) : list);
let plan = [
  ...PHONES.flatMap((s) => (o.quick ? HARD : Object.keys(CASES)).map((c) => [s, c])),
  ...(o.quick ? [] : OTHERS.flatMap((s) => ['default', 'max-24-three-words', 'long-venue-empty-lines'].map((c) => [s, c]))),
];

plan = plan.filter(([[w, h], c]) => only([`${w}x${h}`], o.sizes).length && only([c], o.cases).length);
if (o.sizes || o.cases) {
  // a narrowed run tries every size and case asked for, not just the default plan
  const sizes = [...PHONES, ...OTHERS].filter(([w, h]) => only([`${w}x${h}`], o.sizes).length);
  plan = sizes.flatMap((s) => only(Object.keys(CASES), o.cases).map((c) => [s, c]));
}
// Photographs the first name, the ampersand and the second name one at a time, each
// alone on a plain background (the scene, the haze behind the words and every other
// word hidden for the moment), and returns the clear space between their ink.
async function inkGaps(page) {
  const { createRequire } = await import('node:module');
  const { PNG } = createRequire(path.join(HERE, '/'))('pngjs');
  const parts = ['.t-names .nm:first-child', '.t-names .amp', '.t-names .nm:last-child'];
  const box = await page.evaluate((parts) => {
    for (const el of document.querySelectorAll('#gl, #fx, #veil, #still, .card-in > *:not(.t-names), #actions, #brand')) el.style.visibility = 'hidden';
    const r = document.querySelector('.t-names').getBoundingClientRect();
    return { x: 0, y: Math.max(0, r.top - 30), width: innerWidth, height: Math.min(innerHeight - Math.max(0, r.top - 30), r.height + 60) };
  }, parts);
  const spans = [];
  for (const sel of parts) {
    await page.evaluate(([sel, all]) => all.forEach((s) => (document.querySelector(s).style.visibility = s === sel ? 'visible' : 'hidden')), [sel, parts]);
    const png = PNG.sync.read(await page.screenshot({ clip: box, timeout: 300000 }));
    const bg = [png.data[0], png.data[1], png.data[2]]; // the plain page colour, top-left
    let top = Infinity;
    let bottom = -Infinity;
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const i = (y * png.width + x) * 4;
        if (Math.abs(png.data[i] - bg[0]) + Math.abs(png.data[i + 1] - bg[1]) + Math.abs(png.data[i + 2] - bg[2]) > 60) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    spans.push({ top, bottom });
  }
  await page.evaluate((all) => {
    all.forEach((s) => (document.querySelector(s).style.visibility = ''));
    for (const el of document.querySelectorAll('#gl, #fx, #veil, #still, .card-in > *, #actions, #brand')) el.style.visibility = '';
  }, parts);
  return { above: spans[1].top - spans[0].bottom - 1, below: spans[2].top - spans[1].bottom - 1 };
}

const browser = await launch();
const results = [];
const dirs = new Set();
for (const [[w, h], name] of plan) {
  const page = await newPage(browser, { w, h, mobile: w < 700 });
  const data = { ...base, ...CASES[name], venue: { ...base.venue, ...(CASES[name].venue || {}) } };
  await page.route(`${BASE}/${o.id}/__fit.json`, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
  await page.goto(`${BASE}/${o.id}/?data=__fit.json`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 120000 });
  await page.evaluate(() => window.__seek(1));
  // the card is finished when its sheen starts (a slow renderer takes a while to get there)
  await page.waitForFunction(() => document.body.classList.contains('shine'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const card = r(document.querySelector('#card'));
    const inner = r(document.querySelector('.card-in'));
    const actions = [...document.querySelectorAll('#actions .pill')].map(r);
    const brand = r(document.querySelector('#brand'));
    const names = [...document.querySelectorAll('.t-names .nm')].map((n) => {
      // the glyphs' own extent, which a swash may push past the element's box
      const range = document.createRange();
      range.selectNodeContents(n);
      const g = range.getBoundingClientRect();
      return { left: Math.min(r(n).left, g.left), right: Math.max(r(n).right, g.right), fit: n.style.getPropertyValue('--fit'), wrap: n.classList.contains('wrap') };
    });
    return { vw: innerWidth, vh: innerHeight, card: { left: card.left, right: card.right, top: card.top }, inner: { top: inner.top, bottom: inner.bottom }, actionsTop: Math.min(...actions.map((a) => a.top)), actions: actions.map((a) => ({ left: a.left, right: a.right })), brand: { bottom: brand.bottom }, names };
  });
  const problems = [];
  m.names.forEach((n, i) => {
    if (n.left < m.card.left - 1 || n.right > m.card.right + 1) problems.push(`name ${i + 1} outside the card (${Math.round(n.left)}–${Math.round(n.right)} vs ${Math.round(m.card.left)}–${Math.round(m.card.right)})`);
  });
  if (m.inner.bottom > m.actionsTop - 4) problems.push(`words run into the buttons (${Math.round(m.inner.bottom)} vs ${Math.round(m.actionsTop)})`);
  if (m.inner.top < m.card.top - 2) problems.push('words start above the card');
  if (m.actions.some((a) => a.left < 0 || a.right > m.vw)) problems.push('a button is off screen');
  if (m.brand.bottom > m.vh) problems.push('brand line off screen');
  // the ampersand must not touch either name: find each one's gold ink on its own
  const ink = await inkGaps(page);
  if (ink.above < 2) problems.push(`"&" touches the first name (${ink.above}px)`);
  if (ink.below < 2) problems.push(`"&" touches the second name (${ink.below}px)`);
  const size = `${w}x${h}`;
  const dir = outDir(path.join(o.id === 'engagement-palace' ? 'fit' : `fit-${o.id}`, size));
  dirs.add(dir);
  await page.screenshot({ path: path.join(dir, `${name}.png`), timeout: 300000 });
  results.push({ size, name, ok: !problems.length, fit: m.names.map((n) => n.fit + (n.wrap ? ' wrapped' : '')).join(' / '), problems, errors: page.errors });
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${size.padEnd(9)} ${name.padEnd(24)} names ${m.names.map((n) => n.fit || '1').join('/')} & gaps ${ink.above}/${ink.below}px${problems.length ? '  ' + problems.join('; ') : ''}${page.errors.length ? '  ERRORS ' + page.errors.join(' | ') : ''}`);
  await page.context().close();
}
await browser.close();
for (const d of dirs) contactSheet(d, { cols: 4, scale: d.includes('x') && +path.basename(d).split('x')[0] > 700 ? 0.35 : 0.6 });
const failed = results.filter((r) => !r.ok || r.errors.length);
console.log(`\n${results.length - failed.length} of ${results.length} cards fit${failed.length ? '; failures above' : ''}`);
process.exit(failed.length ? 1 : 0);
