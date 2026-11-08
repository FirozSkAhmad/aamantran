// Shared by the visual checks. Opens the real landing page in headless Chromium with
// every CDN library and web font served from this folder's node_modules, so the
// checks run the same online, offline, behind a proxy or in a cloud sandbox.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = path.join(HERE, 'node_modules');
export const BASE = process.env.BASE || 'http://localhost:5180';
export const OUT = path.join(HERE, 'out');

// Playwright from this folder, else a global install (cloud sandboxes ship one with
// its own browser; installing another version there would not find that browser).
export function playwright() {
  const tries = [() => createRequire(path.join(HERE, '/'))('playwright')];
  try {
    const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    tries.push(() => createRequire(path.join(globalRoot, '/'))('playwright'));
  } catch {}
  for (const t of tries) {
    try {
      return t();
    } catch {}
  }
  throw new Error('Playwright not found. Run: npm i -D playwright && npx playwright install chromium');
}

// --name value pairs from the command line
export function args(defaults) {
  const out = { ...defaults };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const k = a[i].slice(2);
    const next = a[i + 1];
    if (next === undefined || next.startsWith('--')) out[k] = true;
    else {
      out[k] = isNaN(+next) ? next : +next;
      i++;
    }
  }
  return out;
}

export function outDir(name) {
  const dir = path.join(OUT, name);
  mkdirSync(dir, { recursive: true });
  return dir;
}

// WebGL without a GPU, and films that may start without a tap
export async function launch() {
  try {
    await fetch(`${BASE}/site/catalog.json`);
  } catch {
    throw new Error(`Nothing answers at ${BASE}. Start the dev server first: python serve.py 5180 (from the repo root)`);
  }
  const { chromium } = playwright();
  const flags = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
  try {
    return await chromium.launch({ args: flags });
  } catch (err) {
    // No Playwright Chromium downloaded (a Windows machine with the library alone): use
    // the Edge every Windows computer has, on its real graphics card.
    if (!/Executable doesn't exist/.test(err.message)) throw err;
    return chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  }
}

export async function newPage(browser, { w = 390, h = 844, mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push(m.text());
  });
  await routeAssets(page);
  return page;
}

// Google Fonts → the same families from local @fontsource copies. The house fonts use
// their variable builds; any other family (a template's own font) uses @fontsource/<name>
// with every weight it ships.
const VARIABLE = { 'Bodoni Moda': ['bodoni-moda', ['opsz.css', 'opsz-italic.css']], Jost: ['jost', ['wght.css', 'wght-italic.css']] };
function fontCss(url) {
  const families = new URL(url).searchParams.getAll('family').map((f) => f.split(':')[0].replace(/\+/g, ' '));
  return families
    .map((family) => {
      const [pkg, files] = VARIABLE[family]
        ? [`@fontsource-variable/${VARIABLE[family][0]}`, VARIABLE[family][1]]
        : [`@fontsource/${family.toLowerCase().replace(/ /g, '-')}`, null];
      const dir = path.join(NM, pkg);
      let list = files;
      if (!list) {
        try {
          list = readdirSync(dir).filter((f) => /^\d00(-italic)?\.css$/.test(f));
        } catch {
          return ''; // not installed: the page falls back to its next font
        }
      }
      return list
        .map((f) => readFileSync(path.join(dir, f), 'utf8'))
        .join('\n')
        .replace(/font-family: '[^']+'/g, `font-family: '${family}'`)
        .replace(/url\(\.\/files\//g, `url(https://fonts.gstatic.com/local/${pkg.replace('/', '~')}/`);
    })
    .join('\n');
}

export async function routeAssets(page) {
  // cdn.jsdelivr.net/npm/<pkg>@<version>/<file> → node_modules/<pkg>/<file>
  await page.route('https://cdn.jsdelivr.net/npm/**', (route) => {
    const m = new URL(route.request().url()).pathname.match(/^\/npm\/((?:@[^/]+\/)?[^@/]+)@[^/]+\/(.*)$/);
    const dir = path.join(NM, m[1]);
    let body;
    if (m[2] === '+esm') {
      // jsDelivr's ES-module wrapper around a CommonJS package
      const main = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).main || 'index.js';
      body = 'var module = { exports: {} }, exports = module.exports;\n' + readFileSync(path.join(dir, main), 'utf8') + '\nexport default module.exports;';
    } else body = readFileSync(path.join(dir, m[2]));
    route.fulfill({ body, contentType: 'text/javascript' });
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: fontCss(r.request().url()), contentType: 'text/css' }));
  await page.route('https://fonts.gstatic.com/local/**', (r) => {
    const [, pkg, file] = new URL(r.request().url()).pathname.match(/^\/local\/([^/]+)\/(.+)$/);
    r.fulfill({ body: readFileSync(path.join(NM, pkg.replace('~', '/'), 'files', file)), contentType: file.endsWith('.woff') ? 'font/woff' : 'font/woff2', headers: { 'access-control-allow-origin': '*' } });
  });
}

// Test-only hooks: expose the 3D scene and GSAP on window by rewriting landing.js as it
// is served to this browser. The real file is untouched.
export async function exposeHooks(page) {
  await page.route(`${BASE}/site/landing.js`, async (r) => {
    const res = await r.fetch();
    const src = (await res.text())
      .replace('scene = await sceneBuilt;', 'scene = window.__scene = await sceneBuilt;')
      .replace('gsap.registerPlugin(ScrollTrigger);', 'gsap.registerPlugin(ScrollTrigger); window.gsap = gsap;');
    r.fulfill({ response: res, body: src });
  });
}

// Open the landing page and wait for the opening to finish: the words have risen and
// the phone has arrived (the page marks <html> "opened").
export async function openLanding(page, url = `${BASE}/`) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.classList.contains('opened'), null, { timeout: 120000 });
  await page.waitForTimeout(1500);
}

// Where each section starts, in scroll pixels
export const measure = (page) =>
  page.evaluate(() => {
    const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
    const hold = (s) => document.querySelector(s).offsetHeight - innerHeight;
    return {
      H: innerHeight,
      max: document.documentElement.scrollHeight - innerHeight,
      statement: top('#statement'),
      collection: top('#collection'), collectionHold: hold('#collection'),
      details: top('#details'), detailsHold: hold('#details'),
      process: top('#process'),
      address: top('#address'),
      prices: top('#prices'),
      closing: top('.finale'),
    };
  });

// Python with Pillow: "python3" on Linux and macOS, "python" on Windows
export const PY = process.platform === 'win32' ? 'python' : 'python3';

// A contact sheet of every PNG in a folder (needs python3 with Pillow)
export function contactSheet(dir, { cols = 4, scale = 0.3 } = {}) {
  execFileSync(PY, ['-c', `
import sys, glob
from PIL import Image, ImageDraw
fs = sorted(f for f in glob.glob(sys.argv[1] + '/*.png') if not f.endswith('sheet.png'))
ims = [Image.open(f) for f in fs]
w, h = ims[0].size
cols = int(sys.argv[2]); s = float(sys.argv[3])
tw, th = int(w * s), int(h * s)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * (th + 16)), 'white'); d = ImageDraw.Draw(sheet)
for i, (im, f) in enumerate(zip(ims, fs)):
    x, y = (i % cols) * tw, (i // cols) * (th + 16)
    sheet.paste(im.resize((tw, th)), (x, y + 16)); d.text((x + 4, y + 2), f.split('/')[-1][:-4], fill='black')
sheet.save(sys.argv[1] + '/sheet.png')
`, dir, String(cols), String(scale)]);
  return path.join(dir, 'sheet.png');
}
