// Checks behaviours the owner asked for, on the real page:
//  1. the hero film starts only after the phone has landed (not while it flies in)
//  2. the page settles on the closing scene, then on the raised footer, and back
//  3. (--turn) one collection turn, filmed with the page clock slowed down
//
//   node behave.mjs                     phone size
//   node behave.mjs --w 1440 --h 900    desktop
//   node behave.mjs --turn              also film a collection turn into out/turn/
import path from 'node:path';
import { args, launch, newPage, openLanding, exposeHooks, measure, outDir, BASE } from './lib.mjs';

const o = args({ w: 390, h: 844 });
const mobile = o.mobile ?? o.w < 700;
const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile });
await page.addInitScript(() => {
  // When a film really plays: it starts, and is still playing a moment later. (Under the
  // curtain the landing plays the film for a single frame and holds it, so its first
  // frame is on the GPU before the phone lands: that warm-up doesn't count.)
  window.__plays = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const t = performance.now();
    const v = this;
    setTimeout(() => {
      if (!v.paused) window.__plays.push({ t, src: v.src.split('/').pop() });
    }, 400);
    return play.call(this);
  };
  new MutationObserver(() => {
    const c = document.getElementById('curtain');
    if (c && c.style.transform && !window.__lift) window.__lift = performance.now();
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
});
await exposeHooks(page);
await openLanding(page, `${BASE}/`);
// The landing's clock moves at most a frame's worth per frame, so on a slow software
// renderer it takes longer than the 2.8 s it takes on a real screen: wait for the film.
await page.waitForFunction(() => window.__plays.length > 0, null, { timeout: 60000 }).catch(() => {});
await page.waitForTimeout(1000);
let ok = true;

// 1. the film waits for the landing (the opening takes about 2.5 s after the curtain lifts)
const film = await page.evaluate(() => ({ lift: window.__lift, plays: window.__plays }));
const after = film.plays[0] ? (film.plays[0].t - film.lift) / 1000 : null;
console.log(`1. film: plays for real ${after === null ? 'never' : after.toFixed(2) + ' s'} after the curtain began to lift (${film.plays.length} lasting plays)`);
if (after === null || after < 1.8) ok = false;

const M = await measure(page);

// 3. a collection turn, slowed down so a slow renderer can film it
if (o.turn) {
  const dir = outDir('turn');
  await page.evaluate((y) => scrollTo(0, y), Math.round(M.collection + M.collectionHold * 0.2));
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.gsap.globalTimeline.timeScale(0.07));
  await page.evaluate((y) => scrollTo(0, y), Math.round(M.collection + M.collectionHold * 0.34));
  for (let i = 0; i < 10; i++) {
    await page.screenshot({ path: path.join(dir, `turn-${i}.png`) });
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => window.gsap.globalTimeline.timeScale(1));
  console.log('3. turn: frames in', dir);
}

// 2. settling at the closing scene and the footer
const settle = async (from, to) => {
  await page.evaluate(async ([a, b]) => {
    scrollTo(0, a);
    await new Promise((r) => setTimeout(r, 400));
    for (let i = 1; i <= 8; i++) {
      scrollTo(0, a + ((b - a) * i) / 8);
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, [from, to]);
  // wait until the page has come to rest. A software renderer can freeze for seconds
  // on one frame (uploading a playing film), so only a long stillness counts.
  return page.evaluate(async () => {
    let last = scrollY;
    let still = 0;
    for (let t = 0; t < 30000 && still < 4000; t += 250) {
      await new Promise((r) => setTimeout(r, 250));
      still = Math.abs(scrollY - last) < 0.5 ? still + 250 : 0;
      last = scrollY;
    }
    return Math.round(scrollY);
  });
};
const near = (a, b) => Math.abs(a - b) < 4;
const A = Math.round(M.closing);
const B = Math.round(M.max);
const r1 = await settle(A - M.H * 0.7, A - M.H * 0.3);
const r2 = await settle(A, A + (B - A) * 0.3);
const r3 = await settle(B, B - (B - A) * 0.3);
console.log(`2a. down, stopped short of the closing → ${r1} (closing ${A}) ${near(r1, A) ? 'ok' : 'FAIL'}`);
console.log(`2b. small scroll down from the closing → ${r2} (footer ${B}) ${near(r2, B) ? 'ok' : 'FAIL'}`);
console.log(`2c. small scroll up from the footer → ${r3} (closing ${A}) ${near(r3, A) ? 'ok' : 'FAIL'}`);
if (!near(r1, A) || !near(r2, B) || !near(r3, A)) ok = false;

console.log(JSON.stringify({ ok, errors: page.errors }));
await browser.close();
process.exit(ok ? 0 : 1);
