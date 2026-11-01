// Proves the engagement template's rose petals never fall behind the arch: scrolls the
// whole story at phone and computer sizes (and as an older phone, which has no front
// layer) and counts the petals in sight at every stop, several times over:
//   - no petal of the scene is ever behind the arch's front face
//   - at the end card the shower is falling, and with the front layer every petal in
//     sight is on it (so in front of the words as well as the frame)
// It saves the end frame of each run to out/petals/.
//
//   node template-petals.mjs
import path from 'node:path';
import { launch, newPage, outDir, BASE } from './lib.mjs';

const RUNS = [
  // the tier is set, because this machine (few cores) would count as an older phone
  ['phone', { w: 390, h: 844, mobile: true }, '?tier=high'],
  ['computer', { w: 1440, h: 900 }, '?tier=high'],
  ['older phone', { w: 390, h: 844, mobile: true }, '?tier=low'],
];
const STOPS = [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1];
const dir = outDir('petals');
let failures = 0;
const browser = await launch();
for (const [label, size, query] of RUNS) {
  const page = await newPage(browser, size);
  await page.addInitScript(() => (window.__checks = true));
  await page.goto(`${BASE}/engagement-palace/${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.classList.contains('ready') && window.__stage, null, { timeout: 120000 });
  const problems = [];
  let worst = 0;
  let end = null;
  for (const at of STOPS) {
    await page.evaluate((p) => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), at);
    if (at === 1) await page.waitForFunction(() => document.body.classList.contains('shine'), null, { timeout: 120000 }).catch(() => {});
    // sample a few times while the petals fall
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(500);
      const c = await page.evaluate(() => window.__stage.petalCount());
      worst = Math.max(worst, c.behind);
      if (c.behind) problems.push(`${c.behind} petal(s) behind the arch at ${Math.round(at * 100)}%`);
      if (at === 1) end = c;
    }
  }
  const low = query.includes('low');
  if (!end || end.card < 0.99) problems.push(`the card never finished (${end?.card})`);
  else if (low ? end.scene < 10 : end.front < 10) problems.push(`no shower at the end (${JSON.stringify(end)})`);
  else if (!low && end.scene) problems.push(`${end.scene} scene petal(s) still in sight at the end, under the words`);
  await page.screenshot({ path: path.join(dir, `${label.replace(' ', '-')}.png`), timeout: 300000 });
  if (page.errors.length) problems.push(`page errors: ${page.errors.join(' | ')}`);
  failures += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${label.padEnd(12)} end: ${end ? `${end.front} in front of the words, ${end.scene} in the scene` : '?'}; most behind the arch at once: ${worst}${problems.length ? '\n     ' + [...new Set(problems)].join('\n     ') : ''}`);
  await page.context().close();
}
await browser.close();
console.log(failures ? `\n${failures} runs failed` : '\nno petal ever fell behind the arch');
process.exit(failures ? 1 : 0);
