// Proves the engagement template's rose petals belong to the card: scrolls the whole
// story at phone and computer sizes (and as an older phone, which has no front layer)
// and counts the petals in sight at every stop, several times over:
//   - no petal falls before the card appears, and none is left in the air when the
//     guest scrolls back out
//   - no petal of the scene is ever behind the arch's front face
//   - at the end card the shower is falling over the arch, not across the open sky
//     beside it; with the front layer, petals fall in front of the card only beside the
//     words, never across a letter, and behind the words over them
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
const STOPS = [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.76, 0.85, 0.9, 1];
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
    await page.evaluate((p) => window.__seek(p), at);
    if (at === 1) await page.waitForFunction(() => document.body.classList.contains('shine'), null, { timeout: 120000 }).catch(() => {});
    // sample a few times while the petals fall
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(500);
      const c = await page.evaluate(() => window.__stage.petalCount());
      worst = Math.max(worst, c.behind);
      if (c.behind) problems.push(`${c.behind} petal(s) behind the arch at ${Math.round(at * 100)}%`);
      if (c.card < 0.01 && c.scene + c.front) problems.push(`${c.scene + c.front} petal(s) in sight before the card, at ${Math.round(at * 100)}%`);
      if (c.outside) problems.push(`${c.outside} petal(s) out over the sky beside the arch at ${Math.round(at * 100)}%`);
      if (c.overWords) problems.push(`${c.overWords} petal(s) in front of the words at ${Math.round(at * 100)}%`);
      if (at === 1) end = c;
    }
  }
  // scroll back out from the card: the petals go with it
  if (end) {
    await page.evaluate(() => window.__seek(0.6));
    await page.waitForFunction(() => window.__stage.petalCount().card < 0.01, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const back = await page.evaluate(() => window.__stage.petalCount());
    if (back.scene + back.front) problems.push(`${back.scene + back.front} petal(s) still in the air after scrolling back out`);
  }
  const low = query.includes('low');
  if (!end || end.card < 0.99) problems.push(`the card never finished (${end?.card})`);
  else if (end.scene + end.front < 10) problems.push(`no shower at the end (${JSON.stringify(end)})`);
  else if (!low && !end.front) problems.push(`no petals in front of the card, beside the words (${JSON.stringify(end)})`);
  await page.screenshot({ path: path.join(dir, `${label.replace(' ', '-')}.png`), timeout: 300000 });
  if (page.errors.length) problems.push(`page errors: ${page.errors.join(' | ')}`);
  failures += problems.length ? 1 : 0;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${label.padEnd(12)} end: ${end ? `${end.front} in front beside the words, ${end.scene} behind them` : '?'}; most behind the arch at once: ${worst}${problems.length ? '\n     ' + [...new Set(problems)].join('\n     ') : ''}`);
  await page.context().close();
}
await browser.close();
console.log(failures ? `\n${failures} runs failed` : '\npetals fall only with the card, over the arch, never behind it');
process.exit(failures ? 1 : 0);
