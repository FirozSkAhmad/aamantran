// What a template costs a phone to show: time until it is ready to scroll, how much
// texture memory it uploads, and how many draw calls each frame makes at points along
// its story. Run it before and after adding detail, to see the price of the detail.
// (A software renderer is far slower than a phone's GPU, so read the times as relative.)
//
//   node template-cost.mjs --id engagement-palace
//   BASE=http://localhost:5181 node template-cost.mjs      another copy of the site
import { args, launch, newPage, BASE } from './lib.mjs';

const o = args({ id: 'engagement-palace', w: 390, h: 844, tier: 'high' });
const STOPS = [0.2, 0.5, 0.75, 1];
const browser = await launch();
const page = await newPage(browser, { w: o.w, h: o.h, mobile: o.w < 700 });
// count draw calls per frame and the bytes of every texture uploaded, in both WebGL layers
await page.addInitScript(() => {
  const s = (window.__cost = { calls: 0, bytes: 0, frames: [] });
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const real = proto[fn];
      if (real) proto[fn] = function (...a) { s.calls++; return real.apply(this, a); };
    }
    // three.js allocates WebGL2 textures with texStorage2D (mipmaps add about a third)
    const store = proto.texStorage2D;
    if (store) proto.texStorage2D = function (target, levels, format, w, h) {
      s.bytes += w * h * 4 * (levels > 1 ? 1.33 : 1);
      return store.apply(this, arguments);
    };
    const tex = proto.texImage2D;
    proto.texImage2D = function (...a) {
      if (a[1] === 0) {
        const src = a[a.length - 1];
        if (src && src.width) s.bytes += src.width * src.height * 4;
        else if (typeof a[3] === 'number' && typeof a[4] === 'number') s.bytes += a[3] * a[4] * 4;
      }
      return tex.apply(this, a);
    };
  }
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb) => raf((t) => {
    s.frames.push(s.calls);
    s.calls = 0;
    cb(t);
  });
});
const t0 = Date.now();
await page.goto(`${BASE}/${o.id}/?tier=${o.tier}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 180000 });
const ready = (Date.now() - t0) / 1000;
const calls = [];
for (const at of STOPS) {
  await page.evaluate((p) => scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)), at);
  await page.waitForTimeout(3000);
  calls.push(await page.evaluate(() => {
    const f = window.__cost.frames.slice(-10);
    return Math.max(...f);
  }));
}
const bytes = await page.evaluate(() => window.__cost.bytes);
console.log(JSON.stringify({ base: BASE, ready: `${ready.toFixed(1)} s`, textures: `${Math.round(bytes / 1048576)} MB`, drawCalls: Object.fromEntries(STOPS.map((s, i) => [`${s * 100}%`, calls[i]])), errors: page.errors }));
await browser.close();
