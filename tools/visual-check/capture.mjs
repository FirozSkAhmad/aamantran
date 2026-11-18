// Records the templates as the landing page's preview films and stills. This is the
// same recording as tools/capture.py, for machines without Python Playwright (cloud
// sandboxes): the page runs on a virtual clock that only moves when we step it, one
// display frame at a time, so every frame is captured however slowly it renders.
// Needs ffmpeg and python3 with Pillow.
//
//   node capture.mjs engagement      (or wedding; default both)
import path from 'node:path';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch, BASE, HERE, PY } from './lib.mjs';
import { routeAssets } from './lib.mjs';

const OUT = path.resolve(HERE, '..', '..', 'site', 'media');
const FPS = 30;
const STEP = 1000 / 60; // the page sees a 60 Hz display; every second frame is kept
const WIDTH = 640;

const VIRTUAL_TIME = `
(() => {
  let now = 0, queue = [], id = 0;
  const base = Date.now();
  performance.now = () => now;
  Date.now = () => base + now;
  window.requestAnimationFrame = (cb) => (queue.push([++id, cb]), id);
  window.cancelAnimationFrame = (n) => { queue = queue.filter(([k]) => k !== n); };
  window.__step = (ms) => {
    now += ms;
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = (a.currentTime || 0) + ms; }
    const q = queue; queue = []; for (const [, cb] of q) cb(now);
  };
})();`;

async function openPage(browser, url) {
  // the pixel ratio that makes each screenshot exactly the film's width
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: WIDTH / 390, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await routeAssets(page);
  await page.addInitScript(VIRTUAL_TIME);
  await page.goto(url);
  // loading waits on network and timers in real time; keep the virtual clock ticking
  for (let i = 0; i < 2000; i++) {
    if (await page.evaluate(() => document.body.classList.contains('ready'))) return page;
    await page.evaluate((s) => window.__step(s), STEP);
    await page.waitForTimeout(15);
  }
  throw new Error(`${url} never became ready`);
}

class Recorder {
  constructor(page, name) {
    this.page = page;
    this.dir = path.join(HERE, 'out', `_capture-${name}`);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.n = 0;
  }
  async tick(seconds, { keep = true, each } = {}) {
    const frames = Math.round(seconds * FPS);
    for (let i = 0; i < frames; i++) {
      if (each) await each(i / Math.max(1, frames - 1));
      await this.page.evaluate((s) => (window.__step(s), window.__step(s)), STEP);
      if (keep) {
        // a software renderer can take many seconds per full-size frame
        await this.page.screenshot({ path: path.join(this.dir, `${String(this.n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 93, timeout: 180000 });
        if (this.n % 30 === 0) process.stdout.write(`  ${this.n} frames\n`);
      }
    }
  }
  // a still for the landing (poster or card), from the page now or from the last frame
  async still(name, fromLastFrame = false) {
    const src = fromLastFrame ? path.join(this.dir, `${String(this.n - 1).padStart(4, '0')}.jpg`) : path.join(this.dir, '_still.jpg');
    if (!fromLastFrame) await this.page.screenshot({ path: src, type: 'jpeg', quality: 93, timeout: 180000 });
    execFileSync(PY, ['-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
im = im.resize((${WIDTH}, round(${WIDTH} * im.height / im.width)), Image.LANCZOS)
im.save(sys.argv[2], quality=84, optimize=True, progressive=True)`, src, path.join(OUT, `${name}.jpg`)]);
  }
  // fade the end into the first frame so the loop has no seam, then encode
  save(name, loopBlend = 0.6) {
    execFileSync(PY, ['-c', `
import sys, glob
from PIL import Image
fs = sorted(glob.glob(sys.argv[1] + '/[0-9]*.jpg'))
k = round(${loopBlend} * ${FPS}); first = Image.open(fs[0]).convert('RGB')
for i in range(k):
    t = (i + 1) / k
    f = fs[-k + i]
    Image.blend(Image.open(f).convert('RGB'), first, t * t * (3 - 2 * t)).save(f, quality=95)`, this.dir]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(this.dir, '%04d.jpg'),
      // (setparams tags the frames themselves: newer ffmpeg lets untagged frames override
      // the output's primaries and transfer, leaving them "unknown"; tags only)
      '-vf', `scale=${WIDTH}:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv`,
      '-c:v', 'libx264', '-profile:v', 'high', '-level', '3.1', '-pix_fmt', 'yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-crf', '22', '-preset', 'slower', '-movflags', '+faststart', '-an', path.join(OUT, `${name}.mp4`)]);
    rmSync(this.dir, { recursive: true, force: true });
  }
}

async function engagement(browser) {
  const page = await openPage(browser, `${BASE}/engagement-palace/?tier=high`);
  // the film is a preview, not the page: the sound button is left out of it (guests still have it)
  await page.addStyleTag({ content: '#music { display: none !important; }' });
  const rec = new Recorder(page, 'engagement');
  await rec.tick(2.6, { keep: false }); // the flowers settle in
  await rec.still('engagement-palace-start');
  // The film plays the story at the pace a guest gets: the same legs as STOPS and LEGS in
  // engagement-palace/js/main.js (units of the story, seconds), at an even pace with a
  // rest at the first door. An eased sweep through the whole story made the doors, the
  // walk and the gate rush by.
  const seek = (units) => page.evaluate((e) => window.__seek(e), units / 100);
  const leg = (from, to, seconds) => rec.tick(seconds, { each: (p) => seek(from + (to - from) * p) });
  await rec.tick(0.8);
  await leg(0, 30, 2.4); // the flowers part, to the first door
  await rec.tick(1.2); // the guest's pause at the door
  await leg(30, 53, 2.024); // the doors open
  await leg(53, 84, 4); // through the doors, and the gate opens
  await leg(84, 100, 3.52); // the invitation
  await rec.tick(2.6); // the petals settle on the finished card
  // the card still is the card alone: a falling petal caught mid-air can sit right over
  // the names or the venue, so the petal layer is hidden for this one picture
  await page.evaluate(() => (document.querySelector('#fx').style.visibility = 'hidden'));
  await rec.still('engagement-palace-card');
  await page.evaluate(() => (document.querySelector('#fx').style.visibility = ''));
  await rec.tick(1.8);
  rec.save('engagement-palace');
  await page.context().close();
}

async function wedding(browser) {
  let page = await openPage(browser, `${BASE}/wedding-gatefold/?tier=high`);
  const rec = new Recorder(page, 'wedding');
  await rec.tick(1.0, { keep: false });
  await rec.still('wedding-gatefold-start');
  await rec.tick(0.9);
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { button: 0 })));
  await rec.tick(4.4); // the seal breaks, the gates open and the names write themselves
  await rec.still('wedding-gatefold-card', true);
  await page.evaluate(() => document.querySelector('#next').click());
  await rec.tick(2.6);
  await page.evaluate(() => document.querySelector('#next').click());
  await rec.tick(2.6);
  rec.save('wedding-gatefold');
  await page.context().close();
  for (const theme of ['blush', 'ivory', 'sage', 'royal']) {
    page = await openPage(browser, `${BASE}/wedding-gatefold/?tier=high&theme=${theme}`);
    const r = new Recorder(page, `wedding-${theme}`);
    await r.tick(0.3, { keep: false });
    await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { button: 0 })));
    await r.tick(4.6, { keep: false });
    await r.still(`wedding-gatefold-${theme}`);
    await page.context().close();
  }
}

const jobs = { engagement, wedding };
const pick = process.argv.slice(2).filter((a) => jobs[a]);
const browser = await launch();
for (const name of pick.length ? pick : Object.keys(jobs)) {
  console.log('recording', name);
  await jobs[name](browser);
}
await browser.close();
console.log('done');
