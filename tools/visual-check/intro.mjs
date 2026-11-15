// Watches the landing page's opening, frame by frame, for anything that would make the
// phone jerk as it lands:
//   - the page width changing (a scrollbar appearing when the page unlocks) or a
//     resize firing, which re-fits the phone and snaps it to its target
//   - the phone being snapped (scene.jump) while it is arriving
//   - the phone's on-screen position jumping between frames, beyond what its motion
//     explains
//   - a long frame where the film starts (first upload of a video frame, or a shader
//     switch from the poster picture to the film)
// Scrollbars are shown (as on Windows), unlike the usual headless browser.
//
//   node intro.mjs                 desktop, 1440 × 900
//   node intro.mjs --w 1341 --h 594
//   node intro.mjs --w 390 --h 844     a phone
import { args, playwright, exposeHooks, BASE } from './lib.mjs';

const o = args({ w: 1440, h: 900 });
const { chromium } = playwright();
const opts = {
  ignoreDefaultArgs: ['--hide-scrollbars'],
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
};
// (where Playwright's own browser isn't installed, Edge, as lib.mjs does)
const browser = await chromium.launch(opts).catch(() => chromium.launch({ ...opts, channel: 'msedge' }));
const mobile = o.w < 700;
const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const { routeAssets } = await import('./lib.mjs');
await routeAssets(page);
await exposeHooks(page);
await page.addInitScript(() => {
  const log = (window.__intro = { frames: [], events: [] });
  const t0 = performance.now();
  const ev = (what) => log.events.push({ t: Math.round(performance.now() - t0), what });
  addEventListener('resize', () => ev(`resize to ${innerWidth}×${innerHeight}`));
  const watch = () => {
    const s = window.__scene;
    if (s && !s.__watched) {
      s.__watched = true;
      const jump = s.jump;
      s.jump = (...a) => (ev('scene.jump'), jump.apply(s, a));
      const play = s.playFilms;
      s.playFilms = (on) => (ev(`playFilms(${on})`), play.call(s, on));
    }
    if (s) {
      const w = s.where();
      const c = document.querySelector('#stage canvas') || document.querySelector('canvas');
      const title = document.querySelector('#hero-title');
      log.frames.push({ t: performance.now() - t0, x: w.x, y: w.y, h: w.h, page: title ? Math.round(title.getBoundingClientRect().left * 10) / 10 : 0, canvas: c?.clientWidth, unseen: !performance.getEntriesByName('open:phone').length });
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  // the films aren't in the page, so listen on each one as it is first played
  const play = HTMLMediaElement.prototype.play;
  const pause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    if (!this.paused) ev(`a film paused at ${this.currentTime.toFixed(2)} s`);
    return pause.call(this);
  };
  HTMLMediaElement.prototype.play = function (...a) {
    ev(`play() on ${(this.currentSrc || this.src).split('/').pop()}`);
    if (!this.__watched) {
      this.__watched = true;
      this.addEventListener('playing', () => ev('a film started playing'));
    }
    return play.apply(this, a);
  };
});
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.documentElement.classList.contains('opened'), null, { timeout: 180000 });
await page.waitForTimeout(3000); // the arrival takes 1.7 s; watch well past it
const log = await page.evaluate(() => window.__intro);
await browser.close();
if (o.dump) for (const f of log.frames) if (f.t > o.dump - 400 && f.t < +o.dump + 400) console.log(Math.round(f.t), f.x.toFixed(4), f.y.toFixed(4), f.h.toFixed(4), f.page, f.canvas, f.unseen);

const fr = log.frames.filter((f, i) => i > 0);
const problems = [];
const notes = [];
const widths = new Set(fr.map((f) => f.page));
const canv = new Set(fr.map((f) => f.canvas));
if (widths.size > 1) problems.push(`the page's layout shifted during the opening (the title's left edge: ${[...widths].join(' → ')} px)`);
if (canv.size > 1) problems.push(`the 3D canvas changed width during the opening: ${[...canv].join(' → ')} px`);
const flying = (t) => {
  const f = fr.find((x) => x.t >= t);
  return f && !f.unseen;
};
for (const e of log.events) {
  if (e.what.startsWith('resize') && flying(e.t)) problems.push(`${e.what} at ${e.t} ms, while the phone was flying in`);
  if (e.what === 'scene.jump' && flying(e.t)) problems.push(`the phone was snapped to its target at ${e.t} ms, mid-flight`);
}
// jumps: compare each frame's step with the steps either side. The flight moves at most
// a frame's worth each frame (a stall pauses it), so a smooth flight changes its step
// gradually, and a snap is a step far larger than its neighbours. (A software renderer's
// frames vary a lot in length, so steps are compared per frame, not per millisecond.)
const pos = fr.map((f) => ({ t: f.t, x: f.x * o.w / 2, y: f.y * o.h / 2 }));
const step = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
for (let i = 2; i < pos.length - 1; i++) {
  const here = step(pos[i - 1], pos[i]);
  const around = Math.max(step(pos[i - 2], pos[i - 1]), step(pos[i], pos[i + 1]), 1);
  if (here > 6 && here / around > 2.5) {
    problems.push(`the phone jumped ${Math.round(here)} px at ${Math.round(pos[i].t)} ms${fr[i].unseen ? ' (before it arrived)' : ''}`);
    if (o.why) for (let k = Math.max(0, i - 3); k <= Math.min(fr.length - 1, i + 2); k++) console.log(`  ${Math.round(fr[k].t)} ms  x ${fr[k].x.toFixed(3)} y ${fr[k].y.toFixed(3)} h ${fr[k].h.toFixed(3)} unseen ${fr[k].unseen}`);
  }
}
// long frames around the film's start
const gaps = fr.slice(1).map((f, i) => f.t - fr[i].t).sort((a, b) => a - b);
const median = gaps[Math.floor(gaps.length / 2)];
const startAt = log.events.find((e) => e.what === 'a film started playing')?.t;
if (startAt != null) {
  const near = fr.filter((f, i) => i && Math.abs(f.t - startAt) < 400).map((f) => f.t - fr[fr.indexOf(f) - 1].t);
  const longest = Math.max(0, ...near);
  // (only a note: a software renderer's frame times are noisy, so judge this on a real machine)
  notes.push(`longest frame within 0.4 s of the film starting: ${Math.round(longest)} ms (frames here usually take ${Math.round(median)} ms)`);
}
console.log(JSON.stringify({ size: `${o.w}×${o.h}`, frames: fr.length, medianFrame: Math.round(median), events: log.events }, null, 1));
if (o.dump == null) console.log(notes.map((n) => `note: ${n}`).join('\n'));
console.log(problems.length ? `\n${problems.length} problem(s):\n  ${problems.join('\n  ')}` : '\nthe opening is smooth: no layout shift, no resize, no snap and no jump while the phone arrives');
if (errors.length) console.log('page errors:', errors.join(' | '));
process.exit(problems.length ? 1 : 0);
