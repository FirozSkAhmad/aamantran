// Scrolls the page fast between two points and logs where the phone is on every frame.
// Flags a "jump": a visible phone moving against the page, or far faster than it.
// The owner saw this as the phone "going like a rocket" when scrolling up; keep it at 0.
//
//   node fling.mjs --from 1 --to 0 --step 70          phone size, bottom to top
//   node fling.mjs --w 1440 --h 900 --from 0 --to 1 --step 90
//
// Use --step (pixels per frame, like a real 60 fps device). A slow software renderer
// with --speed (pixels per second) takes huge steps per frame and reports false jumps.
import { args, launch, newPage, openLanding, exposeHooks } from './lib.mjs';

const o = args({ w: 390, h: 844, from: 1, to: 0, step: 70, speed: 0 });
const mobile = o.mobile ?? o.w < 700;
const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile });
await exposeHooks(page);
await openLanding(page);

const log = await page.evaluate(async ({ from, to, step, speed }) => {
  const max = document.documentElement.scrollHeight - innerHeight;
  const a = from * max;
  const b = to * max;
  scrollTo(0, a);
  await new Promise((r) => setTimeout(r, 1500));
  const out = [];
  const t0 = performance.now();
  const dur = speed ? (Math.abs(b - a) / speed) * 1000 : 0;
  await new Promise((done) => {
    const tick = () => {
      const t = speed ? Math.min(1, (performance.now() - t0) / dur) : Math.min(1, (out.length * step) / Math.abs(b - a));
      scrollTo(0, a + (b - a) * t);
      const w = window.__scene.where();
      out.push({ s: Math.round(scrollY), y: +w.y.toFixed(3), h: +w.h.toFixed(3) });
      if (t < 1) requestAnimationFrame(tick);
      else setTimeout(done, 1200);
    };
    requestAnimationFrame(tick);
  });
  return out;
}, o);
await browser.close();

// The page moves 2/H pose units per pixel scrolled (up when scrolling down).
let jumps = 0;
for (let i = 1; i < log.length; i++) {
  const p = log[i - 1];
  const q = log[i];
  const visible = Math.abs(q.y) < 1 + q.h * 0.6 || Math.abs(p.y) < 1 + p.h * 0.6;
  const pageMove = (2 * (q.s - p.s)) / o.h;
  const dy = q.y - p.y;
  const against = Math.sign(dy) !== Math.sign(pageMove) && Math.abs(dy) > 0.25;
  const faster = Math.abs(dy) > Math.abs(pageMove) + 0.5;
  if (visible && (against || faster)) {
    jumps++;
    console.log(`JUMP at scroll ${p.s}→${q.s}: phone y ${p.y} → ${q.y} (page moved ${pageMove.toFixed(2)})`);
  }
}
console.log(JSON.stringify({ frames: log.length, jumps, errors: page.errors }));
process.exit(jumps ? 1 : 0);
