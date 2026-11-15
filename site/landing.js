// Landing page. Scroll is the only control: it poses the 3D phone for each
// section, drives the scenes that hold still (statement, collection, details,
// process, address) and reveals the words as they arrive.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import Lenis from 'lenis';
import { $, $$, el, debounce, loadCatalog } from './dom.js';
import { drawQR, onPhone, phoneOrigin } from './qr.js';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3;
// the same rule as the stylesheet: phones and narrow portrait windows
const NARROW = '(max-width: 760px) and (max-aspect-ratio: 4/5), (max-width: 560px)';
const small = () => matchMedia(NARROW).matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (v, a, b) => clamp((v - a) / (b - a)); // where v sits between a and b, 0…1
const pad2 = (n) => String(n).padStart(2, '0');
const EASE = 'expo.out';

// --- words ----------------------------------------------------------------------
// Headings are cut into lines so each line can rise from behind its own mask.
function splitLines(node) {
  const text = (node.dataset.text ??= node.textContent.trim());
  node.textContent = '';
  const words = text.split(/\s+/).map((w) => el('span', { style: 'display:inline-block', text: w }));
  words.forEach((w, i) => node.append(w, i < words.length - 1 ? ' ' : ''));
  const lines = [];
  let top = null;
  for (const w of words) {
    if (w.offsetTop !== top) {
      lines.push([]);
      top = w.offsetTop;
    }
    lines.at(-1).push(w.textContent);
  }
  node.replaceChildren(...lines.map((l) => el('span', { class: 'line' }, el('span', { class: 'line-in', text: l.join(' ') }))));
  return $$('.line-in', node);
}

const revealed = new WeakSet();
function prepare(node) {
  const lines = splitLines(node);
  if (!revealed.has(node) && !reducedMotion) gsap.set(lines, { yPercent: 112 });
}
function reveal(node, delay = 0) {
  if (revealed.has(node)) return;
  revealed.add(node);
  if (reducedMotion) return;
  gsap.fromTo($$('.line-in', node), { yPercent: 112 }, { yPercent: 0, duration: 1.4, ease: EASE, stagger: 0.09, delay });
}
function rise(nodes, delay = 0) {
  if (reducedMotion) return gsap.set(nodes, { opacity: 1, y: 0 });
  gsap.to(nodes, { opacity: 1, y: 0, duration: 1.3, ease: EASE, stagger: 0.1, delay });
}

// --- content from the catalogue -----------------------------------------------------
// The designs this page shows. A design can be in the studio before it is here
// ("landing": false in the catalogue): the phone plays one film for each occasion, and a
// new design joins the collection once its own film is recorded.
const onLanding = (cat) => cat.templates.filter((t) => t.landing !== false);

function renderCollection(cat) {
  const label = Object.fromEntries(cat.occasions.map((o) => [o.id, o.label]));
  const items = onLanding(cat).map((t) => {
    const name = el('h3', { class: 'serif coll-name', text: t.name });
    const parts = [el('p', { class: 'coll-occasion', text: t.ready ? label[t.occasion] : `${label[t.occasion]}, in preparation` }), el('p', { class: 'coll-line', text: t.line })];
    if (t.themes) {
      const ways = el('p', { class: 'coll-ways' });
      for (const th of t.themes) ways.append(el('i', { title: th.label, style: `background:linear-gradient(135deg, ${th.swatch[0]} 50%, ${th.swatch[1]} 50%)` }));
      ways.append(`In ${t.themes.map((th) => th.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}`);
      parts.push(ways);
    }
    parts.push(
      t.ready
        ? el('div', { class: 'coll-acts' },
            el('a', { class: 'btn btn-go', href: `/studio/?t=${t.id}`, 'aria-label': `Personalise ${t.name}` }, 'Personalise', el('span', { class: 'wide-only', text: ' this design' }), ' ', el('span', { class: 'reach', 'aria-hidden': 'true' })),
            el('a', { class: 'link', href: `/${t.id}/`, target: '_blank', rel: 'noopener', text: 'Watch the film' }))
        : el('p', { class: 'coll-soon', text: 'Arriving soon. Begin with another design in the meantime.' }),
    );
    // On a computer: a code that opens this design on the visitor's own phone, to scroll it by hand.
    if (t.ready && !onPhone()) {
      parts.push(el('div', { class: 'coll-scan' },
        el('div', { class: 'qr-mini', 'data-qr': `/${t.id}/`, role: 'img', 'aria-label': `QR code that opens ${t.name} on your phone` }),
        el('p', {}, el('b', { class: 'serif', text: 'Hold it in your hand' }), el('span', { text: 'Point your phone’s camera here and play it yourself.' }))));
    }
    return el('article', { class: 'coll-item' }, name, ...parts);
  });
  $('#coll-items').replaceChildren(...items);
  $('#coll-of').textContent = pad2(items.length);
  // the collection holds the page for as long as it has designs to show (landing.css)
  $('#collection').style.setProperty('--coll-n', items.length);
  return items;
}

function renderPlans(cat) {
  const longest = Math.max(...cat.plans.map((p) => p.days));
  $('#plans').replaceChildren(
    ...cat.plans.map((p) => {
      const price = el('p', { class: 'price', 'data-price': p.price, text: `${cat.currency}${p.price.toLocaleString('en-IN')}` });
      return el('li', { class: p.pick ? 'plan pick' : 'plan' },
        el('i', { class: 'rule', 'aria-hidden': 'true' }),
        p.pick ? el('p', { class: 'pick-tag', text: 'Most chosen' }) : null,
        el('h3', { class: 'serif', text: p.label }),
        price,
        el('p', { class: 'fits', text: p.fits }),
        el('p', { class: 'term' }, `${p.days} days`, el('i', { style: `--w:${(p.days / longest) * 100}%`, 'aria-hidden': 'true' })),
        el('a', { class: p.pick ? 'btn btn-go' : 'btn', href: `/studio/?t=engagement-palace&plan=${p.id}` }, `Choose ${p.label.toLowerCase()} `, el('span', { class: 'reach', 'aria-hidden': 'true' })),
      );
    }),
  );
}

// --- the phone's journey ------------------------------------------------------------
// Poses in screen terms (see scene.js): x, y from -1 to 1, h a share of the window's
// height. These hold the angles; where the phone stands is fitted to the words around
// it when the page is measured, so the two never overlap.
const PI = Math.PI;
const ANGLES = {
  hero: { rx: 0.04, ry: -0.38, rz: 0.03, turns: 0, dark: 0 },
  statement: { rx: 0.06, ry: -0.7, rz: 0.02, turns: 0, dark: 0 },
  collection: { rx: 0, ry: -0.14, rz: 0, turns: 0, dark: 0 },
  // the three details: the screen always faces the reader, turned a little towards the words
  detailsA: { rx: 0.05, ry: -0.34, rz: 0.02, turns: 0, dark: 0 },
  detailsB: { rx: 0.03, ry: -0.2, rz: 0.01, turns: 0, dark: 0 },
  detailsC: { rx: 0.05, ry: -0.3, rz: 0.02, turns: 0, dark: 0 },
  closing: { rx: 0.02, ry: -0.3, rz: 0.03, turns: 0, dark: 1 },
};
// On a phone the 3D phone faces the reader square on, parallel to the glass in their
// hand. Even a slight turn (a tenth of a radian) read as tilted on a small display,
// and at a three-quarter angle its screen became a narrow sliver (owner's feedback,
// checked on a Motorola Edge 40 Neo). Only the collection's turns move it.
const FACING = { rx: 0, ry: 0, rz: 0, turns: 0, dark: 0 };
const ANGLES_NARROW = {
  hero: FACING,
  statement: FACING,
  collection: FACING,
  detailsA: FACING,
  detailsB: FACING,
  detailsC: FACING,
  closing: { ...FACING, dark: 1 },
};
// on a wide screen: the phone's height as a share of the window; it stands in the
// middle of the room the words leave on the right
const WIDE = { hero: 0.72, statement: 0.66, collection: 0.72, details: 0.72, closing: 0.68 };
const SCREENS_IN_DETAILS = ['chat', 'engagement', 'thanks'];
// Where in the collection's hold one design hands over to the next. Crossing one of
// these sets off a whole turn that plays out in its own time (TURN_TIME seconds), so a
// single scroll always ends on the next design's screen, never on the back.
const COLL_TURNS = [0.3, 0.62];
// a phone's collection is shorter, so the last design is handed over earlier to keep
// about the same room as the others
const COLL_TURNS_NARROW = [0.26, 0.56];
// (those are for three designs; with another number each gets an even share)
const collTurns = (n, narrow) => (n === 3 ? (narrow ? COLL_TURNS_NARROW : COLL_TURNS) : Array.from({ length: n - 1 }, (_, i) => (i + 1) / n));
const TURN_TIME = 1.9;
// Each half of a turn eases in and out, so the phone slows as it shows its back and
// carries on round without stopping there.
const quadInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const halves = (t) => (t < 0.5 ? quadInOut(t * 2) / 2 : 0.5 + quadInOut(t * 2 - 1) / 2);

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// frames: [scroll y, pose, how to get there from the frame before: eased, 'linear' or 'jump']
function poseAt(frames, y) {
  if (y <= frames[0][0]) return { ...frames[0][1], glue: 0 };
  for (let i = 1; i < frames.length; i++) {
    const [y1, b, how] = frames[i];
    if (y <= y1) {
      const [y0, a] = frames[i - 1];
      const s = span(y, y0, y1);
      const t = how === 'jump' ? (y < y1 ? 0 : 1) : how === 'linear' ? s : easeInOut(s);
      // a linear stretch is the phone travelling with the page: it follows exactly
      return { ...mix(a, b, t), glue: how === 'linear' || how === 'jump' ? 1 : 0 };
    }
  }
  return { ...frames.at(-1)[1], glue: 0 };
}
function mix(a, b, t) {
  const out = {};
  for (const k in b) if (k !== 'glue') out[k] = (a[k] ?? b[k]) + (b[k] - (a[k] ?? b[k])) * t;
  return out;
}

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  document.body.classList.add('locked');
  $('#year').textContent = new Date().getFullYear();

  // the loading curtain: the name settles, and the gold line fills as things load
  const mark = $('#curtain-mark');
  mark.replaceChildren(...[...mark.textContent].map((c) => el('span', { text: c })));
  const letters = $$('span', mark);
  // paced so the name has settled (about 1.2 s) just as a phone has built the 3D scene
  gsap.to(letters, { opacity: 1, y: 0, duration: 0.95, ease: EASE, stagger: 0.035 });
  const fill = $('#curtain-fill');
  let done = 0;
  const step = () => gsap.to(fill, { scaleX: ++done / 3, duration: 0.9, ease: 'power2.out' });
  const started = performance.now();
  // milestones of the opening, read on a real phone to see what it waits on (README)
  const milestone = (name) => performance.mark(`open:${name}`);
  milestone('boot');

  // The 3D code downloads while the fonts load: it's the largest wait on a phone.
  const sceneCode = import('./scene.js');
  sceneCode.catch(() => {}); // a failure is reported where the scene is built
  // (step() returns its GSAP tween, and a tween can be awaited: returning it here made
  // the page wait for the gold line to finish filling, almost a second, on every visit)
  const fonts = Promise.race([Promise.all([document.fonts.load('400 80px "Bodoni Moda"'), document.fonts.load('300 17px "Jost"'), document.fonts.ready]), new Promise((r) => setTimeout(r, 3000))]).then(() => {
    step();
  });
  const cat = await loadCatalog();
  milestone('catalog');
  step();

  // The 3D phone starts building now, loading its pictures while the fonts arrive; it
  // waits for the fonts itself, only where it sets words on its cards.
  const filmKey = (t) => (t.occasion === 'wedding' ? 'wedding' : 'engagement');
  const urls = (field) => Object.fromEntries(onLanding(cat).filter((t) => t[field]).map((t) => [filmKey(t), t[field]]));
  const sceneBuilt = sceneCode.then(({ createScene }) =>
    createScene($('#stage'), { films: urls('video'), posters: urls('poster'), stills: urls('still'), domain: cat.brand.domain, fontsReady: fonts, reducedMotion, low: lowEnd }),
  );
  sceneBuilt.catch(() => {}); // reported below, where the page waits for it

  await fonts;
  milestone('fonts');

  const items = renderCollection(cat);
  const itemScreens = onLanding(cat).map((t) => (!t.video ? 'soon' : t.occasion === 'wedding' ? 'wedding' : 'engagement'));
  renderPlans(cat);
  phoneOrigin().then((origin) => $$('[data-qr]').forEach((box) => drawQR(box, origin + box.dataset.qr)));
  const mail = $('#mail');
  mail.href = `mailto:${cat.brand.email}`;
  mail.textContent = cat.brand.email;
  $('#typed-domain').textContent = `.${cat.brand.domain}`;
  $('#from-price').textContent = `${cat.currency}${Math.min(...cat.plans.map((p) => p.price)).toLocaleString('en-IN')}`;

  // words that get line masks (the headline's rise is the opening, below)
  const heroTitle = $('#hero-title');
  revealed.add(heroTitle);
  const headings = $$('[data-split]');
  const names = items.map((it) => $('.coll-name', it));
  const factHeads = $$('.fact h3');
  [...headings, ...names, ...factHeads].forEach(prepare);
  const statement = $('#statement-text');
  const words = statement.textContent.trim().split(/\s+/);
  statement.replaceChildren(...words.flatMap((w, i) => [el('span', { class: 'w', text: w }), i < words.length - 1 ? ' ' : '']));
  const wordEls = $$('.w', statement);

  // the 3D phone, once it is built (see the opening, at the end of boot())
  let scene = null;

  // --- measure the page: where each section begins, how long it holds, and where
  // the phone can stand beside the words in each one
  const viewH = () => $('#probe').offsetHeight || innerHeight;
  const heroCopy = $('.hero-copy');
  const heroActs = $('.hero-acts');
  // Only the scenes the phone shares fade as they let go. By "how it works" the phone
  // has flown off, and fading those words just left a screen of empty page before the
  // next ones arrived (seen on a 412 px Android phone).
  const stickies = ['#statement', '#collection', '#details'].map((sel) => ({ sel, el: $(`${sel} .sticky`), end: 0 }));
  let M = {};
  let frames = [];
  let load = null;
  let narrow = false;
  let heroLeave = 1;

  // A phone that fills the space between two heights of the window (narrow screens).
  const between = (top, bottom, H, most = 0.5) => ({ x: 0, y: 1 - (top + bottom) / H, h: clamp(((bottom - top) / H) * 0.92, 0.22, most) });
  // On a wide screen the phone stands in the middle of the room the words leave on the
  // right, so the two halves of the page balance; it shrinks if that room is narrow.
  // The phone beside the words: centred in the room right of them, or, given a right
  // margin, standing that far from the right edge (as long as it keeps clear of the
  // words). Also returns the margin it leaves on its right.
  function beside(h, textRight, W, H, rightMargin) {
    const gutter = parseFloat(getComputedStyle(heroCopy).left) || 72;
    const left = textRight + 48;
    const right = W - gutter;
    const width = (hh) => hh * H * 0.54; // the phone's width as drawn, turned a little
    if (right - left < width(h) * 1.15) h = Math.max(0.36, (right - left) / (0.54 * H * 1.15));
    const w = width(h);
    const cx = rightMargin == null ? (left + right) / 2 : Math.max(left + w / 2, right - rightMargin - w / 2);
    return { x: (cx / W) * 2 - 1, y: -0.03, h, margin: right - cx - w / 2 };
  }

  // Two heights that never change while you scroll. On a phone the browser's address
  // bar slides away as you scroll, and the window's height (innerHeight) changes with it.
  // Measuring with that height put the phone in a slightly different place every time
  // the bar moved, and re-measuring on each change snapped it there mid-scroll. Instead:
  //   H, the height of the scenes that hold still (100svh), for everything about scroll;
  //   C, the height of the 3D canvas (100lvh), for where the phone is drawn in it.
  // On a computer both are simply the window's height.
  function measure() {
    const H = $('#statement .sticky').offsetHeight || innerHeight;
    const C = viewH();
    const W = innerWidth;
    narrow = small();
    // the collection's and the details' words change in place, so their box is as tall
    // as the tallest of them (measured, so it fits every screen and every design)
    // (phones only: on a computer the boxes keep their designed height)
    for (const box of [$('.coll-items'), $('#facts')]) {
      box.style.height = '';
      if (narrow) box.style.height = `${Math.max(...[...box.children].map((c) => c.scrollHeight))}px`;
    }
    const top = (sel) => $(sel).getBoundingClientRect().top + scrollY;
    const hold = (sel) => $(sel).offsetHeight - H;

    // On a phone each scene's words sit low, under the 3D phone, so a scene arriving
    // scrolled in its empty upper part first: half a screen of nothing at every
    // hand-over. Each scene now starts early enough that its words come up just as the
    // last scene's words have gone (or, where those don't fade, just below them).
    const bands = {
      '#statement': '#statement-text',
      '#collection': '.coll-copy',
      '#details': '#facts',
      '#process': '.process .sticky',
      '#address': '.address .sticky',
    };
    const order = ['#hero', '#statement', '#collection', '#details', '#process', '#address', '#prices'];
    for (const sel of order.slice(1)) $(sel).style.marginTop = '';
    if (narrow) {
      // where a scene's words sit within the window while it holds still
      const band = (sel) => {
        // the hero's words end with its buttons; the statement follows just below them
        if (sel === '#hero') return { bottom: heroActs.getBoundingClientRect().bottom - $('#hero').getBoundingClientRect().top };
        if (sel === '#prices') {
          const sec = $(sel);
          return { top: $('#prices-title').getBoundingClientRect().top - sec.getBoundingClientRect().top };
        }
        const sticky = $(`${sel} .sticky`);
        const box = $(bands[sel]);
        const kids = box.classList.contains('sticky') ? [...box.children].filter((k) => k.offsetHeight) : [box];
        const base = sticky.getBoundingClientRect().top;
        return {
          top: Math.min(...kids.map((k) => k.getBoundingClientRect().top)) - base,
          bottom: Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) - base,
        };
      };
      const fades = new Set(stickies.map((s) => s.sel));
      for (let i = 1; i < order.length; i++) {
        const a = band(order[i - 1]);
        const b = band(order[i]);
        const lead = fades.has(order[i - 1])
          ? b.top - H * 0.06 // the last words have faded by then
          : H - a.bottom + b.top - H * 0.1; // follow the last words up, a little apart
        $(order[i]).style.marginTop = `${-Math.max(0, Math.round(lead))}px`;
      }
    }
    M = {
      H,
      C,
      st: top('#statement'), stLen: hold('#statement'),
      co: top('#collection'), coLen: hold('#collection'),
      de: top('#details'), deLen: hold('#details'),
      pr: top('#process'), prLen: hold('#process'),
      ad: top('#address'), adLen: hold('#address'),
      cl: top('.finale'), // the closing scene holds still while the footer rises over it
      foot: $('.foot').offsetHeight,
      bar: $('#nav').offsetHeight,
    };
    const lastLine = $('.closing-copy p:not(.eyebrow)').getBoundingClientRect().bottom - $('#closing').getBoundingClientRect().top;
    M.copyCut = lastLine > H - M.foot - 12;
    closingCopy.style.translate = '';
    for (const s of stickies) s.end = top(s.sel) + hold(s.sel);

    // where the phone stands in each scene
    const at = {};
    if (narrow) {
      const navH = 74;
      const sub = $('.hero-sub');
      at.hero = between(heroCopy.offsetTop + sub.offsetTop + sub.offsetHeight + 14, heroCopy.offsetTop + heroActs.offsetTop - 12, C, 0.5);
      // facing the reader now, the phone can stand a little taller in the room it has
      at.statement = between(navH, statement.offsetTop - 30, C, 0.56);
      at.collection = between(navH, $('.coll-copy').offsetTop - 14, C, 0.56);
      at.details = between(navH, $('#facts').offsetTop - 14, C, 0.56);
      const cp = $('.closing-copy p:not(.eyebrow)');
      const cb = $('.closing .btn');
      at.closing = between(cp.getBoundingClientRect().bottom - $('#closing').getBoundingClientRect().top + 18, cb.offsetTop - 16, C, 0.42);
    } else {
      const right = (sel) => $(sel).getBoundingClientRect().right;
      at.hero = beside(WIDE.hero, right('.hero-copy'), W, C);
      at.statement = beside(WIDE.statement, statement.getBoundingClientRect().right, W, C);
      // The collection's words are a narrower column than the hero's, so centring the
      // phone in the room beside them left a wide empty strip on its right. It keeps the
      // hero's right margin instead: the same place on the page as the hero, with the
      // breathing room between the words and the phone.
      at.collection = beside(WIDE.collection, right('.coll-copy'), W, C, at.hero.margin);
      at.details = beside(WIDE.details, right('#facts'), W, C);
      at.closing = beside(WIDE.closing, right('.closing-copy'), W, C);
    }
    for (const k in at) delete at[k].margin; // a measurement, not part of a pose
    const shadow = narrow ? 0 : 1;
    // on a phone it holds still, square on; on a computer it turns a little to and fro
    const sway = narrow ? 0 : 1;
    const A = narrow ? ANGLES_NARROW : ANGLES;
    const P = {
      hero: { ...at.hero, ...A.hero, shadow, sway },
      statement: { ...at.statement, ...A.statement, shadow, sway },
      collection: { ...at.collection, ...A.collection, shadow, sway },
      detailsA: { ...at.details, ...A.detailsA, shadow, sway },
      detailsB: { ...at.details, ...A.detailsB, shadow, sway },
      detailsC: { ...at.details, ...A.detailsC, shadow, sway },
      closing: { ...at.closing, ...A.closing, shadow: 0, sway },
    };
    const shift = (p, d) => ({ ...p, y: p.y + d }); // d in pose units: 2 is one window height
    // the opening: the phone rises from below the fold, turning from its back to its
    // screen, and comes to rest in the hero's pose (square on, on a phone)
    load = { ...P.hero, y: P.hero.y - 1.9, rx: 0.45, ry: P.hero.ry - PI, rz: 0.12 };

    // On a narrow screen the phone first travels with the hero (so the words above and
    // the buttons below keep their distance), then waits for the statement.
    const rise = narrow ? Math.max(1, ((P.hero.y - P.statement.y) * -C) / 2) : H * 0.06;
    heroLeave = narrow ? rise * 0.85 : H * 0.6;
    frames = [
      [0, P.hero],
      ...(narrow ? [[rise, P.statement, 'linear']] : [[rise, P.hero], [M.st, P.statement]]),
      [M.st + M.stLen * 0.86, P.statement],
      [M.co, P.collection],
      [M.co + M.coLen * 0.92, P.collection],
      [M.de + M.deLen * 0.04, P.detailsA],
      [M.de + M.deLen * 0.28, P.detailsA],
      [M.de + M.deLen * 0.4, P.detailsB],
      [M.de + M.deLen * 0.6, P.detailsB],
      [M.de + M.deLen * 0.72, P.detailsC],
      [M.de + M.deLen, P.detailsC],
      // it leaves with the details, waits out of sight, and arrives with the closing scene
      [M.de + M.deLen + H, shift(P.detailsC, 2), 'linear'],
      [M.cl - H, shift({ ...P.closing, dark: 0 }, -2), 'jump'],
      [M.cl, P.closing, 'linear'],
    ];
    // scenes now overlap on phones: keep the stops in scroll order whatever the sizes
    for (let i = 1; i < frames.length; i++) frames[i][0] = Math.max(frames[i][0], frames[i - 1][0] + 1);
    scene?.layout(innerWidth, viewH());
  }

  // --- every frame: pose the phone and run the scenes that hold still
  // The opening flight after the curtain: the phone rises from below the fold, turning
  // from its back to its screen (the owner's choice, the page's original opening). It
  // has its own clock, which never moves more than a frame's worth at once: if the
  // browser stalls for a moment (a font, a film's first frame), the phone waits and
  // carries on, rather than leaping ahead to catch up with the time.
  const INTRO_TIME = 2.8;
  const intro = { t: reducedMotion ? 1 : 0, p: reducedMotion ? 1 : 0, flying: false, last: 0, filmed: false };
  function fly() {
    if (!intro.flying || intro.p >= 1) return;
    const t = performance.now();
    intro.p = Math.min(1, intro.p + Math.min((t - (intro.last || t)) / 1000, 1 / 30) / INTRO_TIME);
    intro.last = t;
    intro.t = 1 - (1 - intro.p) ** 3; // eases out, like power3.out
    // the film waits on its first frame until the phone has landed
    if (!intro.filmed && intro.t >= 0.97) {
      intro.filmed = true;
      scene.playFilms(true);
    }
    if (intro.p >= 1) document.documentElement.classList.add('opened');
  }
  let introDone = false;
  let collAt = -1;
  let factAt = -1;
  let lastY = 0;
  const steps = $$('#steps li');
  const stepsFill = $('#steps-fill');
  const facts = $$('.fact');
  const typed = $('#typed');
  const domain = $('#typed-domain');
  const spanFill = $('#span-fill');
  const spanLabel = $('#span-label');
  let shown = { typed: null, days: null, steps: -1 };
  const typedFull = 'riya-and-dev';
  const nav = $('#nav');
  const meta = $('meta[name="theme-color"]');
  const glow = $('#glow');
  const stage = $('#stage');
  const closingCopy = $('.closing-copy');

  // The collection's turn clock: whole turns made so far, played out in time. Crossing a
  // hand-over point starts one complete turn; a fast scroll past several drops the extra
  // whole turns unseen, so the phone never spins.
  const turnClock = { v: 0, to: 0 };
  function turnTo(n) {
    if (n === turnClock.to) return;
    turnClock.to = n;
    if (reducedMotion) return gsap.set(turnClock, { v: n, overwrite: true });
    const d = n - turnClock.v;
    turnClock.v += Math.sign(d) * Math.max(0, Math.floor(Math.abs(d)) - 1);
    const rest = n - turnClock.v;
    const whole = Math.abs(Math.abs(rest) - 1) < 1e-6 && Number.isInteger(turnClock.v);
    gsap.to(turnClock, { v: n, duration: TURN_TIME * clamp(Math.abs(rest), 0.45, 1.15), ease: whole ? halves : 'power2.inOut', overwrite: true });
  }

  function swap(list, from, to, linesOf) {
    const out = list[from];
    const inn = list[to];
    if (out) {
      gsap.killTweensOf(out.children);
      gsap.to(out.children, { opacity: 0, y: -18, duration: 0.45, ease: 'power2.in', stagger: 0.03, onComplete: () => out.classList.remove('on') });
    }
    inn.classList.add('on');
    if (reducedMotion) return gsap.set(inn.children, { opacity: 1, y: 0 });
    gsap.fromTo(inn.children, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 1.2, ease: EASE, stagger: 0.07, delay: out ? 0.3 : 0 });
    const lines = linesOf(inn);
    if (lines.length) gsap.fromTo(lines, { yPercent: 112 }, { yPercent: 0, duration: 1.3, ease: EASE, stagger: 0.08, delay: out ? 0.3 : 0 });
  }

  function update() {
    const y = scrollY;
    const H = M.H;
    fly();

    // which design the collection is on, and which fact the details are on
    const cp = span(y, M.co, M.co + M.coLen);
    const at = y < M.de ? collTurns(items.length, narrow).filter((t) => cp >= t).length : items.length - 1;
    const fp = span(y, M.de, M.de + M.deLen);
    const f = Math.min(2, Math.floor(fp * 3)) || 0; // (a window with no height yet, e.g. opened unseen, measures nothing)

    // the phone
    turnTo(at);
    let pose = poseAt(frames, y);
    // The opening flight is already eased by its own clock, so the phone follows it
    // exactly (glue). Left to the scene's smoothing, it would follow the flight exactly
    // while out of sight, then lose all its speed the moment it came into view and catch
    // up again: a visible hitch as it arrives.
    if (intro.t < 1) pose = { ...mix(load, pose, intro.t), glue: 1 };
    // mid-turn it shows its back at a slight angle, where the gold and the camera catch the light
    const half = Math.sin(PI * (turnClock.v - Math.floor(turnClock.v)));
    pose = { ...pose, turns: turnClock.v, ry: pose.ry - 0.42 * half };
    if (scene && introDone) {
      scene.setPose(pose);
      // On a phone the details arrive while the collection is letting go (the scenes
      // overlap), so its last design stays on the screen until its words have faded,
      // rather than half a window before the details begin.
      const collectionEnds = narrow ? M.co + M.coLen + H * 0.06 : M.de - H * 0.5;
      const inCollection = y >= M.co - H * 0.5 && y < collectionEnds;
      scene.setScreen(
        y < M.co - H * 0.5 ? 'engagement'
          : inCollection ? itemScreens[at]
          : y < Math.max(M.de + M.deLen + H * 0.5, collectionEnds) ? SCREENS_IN_DETAILS[f]
          : 'engagement',
        // while the phone is turning between designs, the screen changes only once its back is to us
        inCollection && turnClock.v !== turnClock.to,
      );
      // a soft warm light under the phone by day; at night the phone carries its own
      const w = scene.where();
      const off = Math.abs(w.y) > 1 + w.h || Math.abs(w.x) > 1 + w.h;
      glow.style.opacity = off ? 0 : 1 - clamp(w.dark);
      glow.style.transform = `translate3d(${((w.x + 1) / 2) * innerWidth}px, ${((1 - w.y) / 2) * M.C}px, 0) scale(${(w.h * M.C * 1.6) / 100})`;
    }

    // As the footer rises over the closing scene, the phone fades into the night. On a
    // phone it doesn't fade: the footer is a whole window tall there and simply covers
    // it (fading in the open, half-faded, it hung over the closing like a ghost).
    const covered = span(y, M.cl + H * 0.04, M.cl + Math.min(M.foot, H) * 0.5);
    // (never quite 0: a fully transparent canvas loses its drawing surface, and getting
    // it back costs a visible stall when the phone fades in again)
    stage.style.opacity = narrow ? 1 : Math.max(0.001, 1 - covered);
    // the closing words fade too, but only where the footer would cut through them
    closingCopy.style.opacity = !narrow && M.copyCut ? 1 - covered : '';
    if (!narrow) closingCopy.style.translate = `0 ${-covered * 36}px`;

    // the hero's words step back as you leave
    const hl = span(y, narrow ? 0 : H * 0.08, heroLeave);
    heroCopy.style.opacity = 1 - hl;
    heroCopy.style.transform = narrow ? '' : `translate3d(0, ${-hl * H * 0.08}px, 0)`;

    // each scene that holds still fades as it lets go, so its words never cross the phone
    for (const s of stickies) s.el.style.opacity = 1 - span(y, s.end - H * 0.1, s.end + H * 0.06);

    // statement: the sentence fills in word by word
    const sp = span(y, M.st + H * 0.05, M.st + M.stLen * 0.8);
    const lit = Math.round(sp * wordEls.length);
    wordEls.forEach((w, i) => w.classList.toggle('on', i < lit));

    // collection: the caption changes as the phone leans away and its screen changes
    if (at !== collAt) {
      swap(items, collAt, at, (it) => $$('.line-in', it));
      collAt = at;
      $('#coll-at').textContent = pad2(at + 1);
      $('#coll-bar').style.transform = `scaleX(${(at + 1) / items.length})`;
    }

    // details: one fact per third, and the phone shows each one
    if (f !== factAt) {
      swap(facts, factAt, f, (it) => $$('.line-in', it));
      factAt = f;
      $$('.fact-ticks i').forEach((t, i) => t.classList.toggle('on', i === f));
    }

    // process: a gold line runs along the steps and lights each one in turn
    const pp = span(y, M.pr + H * 0.05, M.pr + M.prLen * 0.85);
    stepsFill.style.transform = `scaleX(${pp})`;
    const lit4 = clamp(Math.floor(pp * steps.length) + 1, 1, steps.length);
    if (lit4 !== shown.steps) {
      steps.forEach((li, i) => li.classList.toggle('on', i < lit4));
      shown.steps = lit4;
    }

    // address: the link types itself, then its time runs down
    const ap = span(y, M.ad + H * 0.05, M.ad + M.adLen * 0.38);
    const chars = Math.round(ap * typedFull.length);
    if (chars !== shown.typed) {
      typed.textContent = typedFull.slice(0, chars);
      domain.classList.toggle('on', chars === typedFull.length);
      shown.typed = chars;
    }
    const q = span(y, M.ad + M.adLen * 0.5, M.ad + M.adLen * 0.92);
    spanFill.style.transform = `scaleX(${1 - q})`;
    const days = Math.round(60 * (1 - q));
    if (days !== shown.days) {
      if (days > 0) spanLabel.replaceChildren('Open for ', el('b', { class: 'serif', text: days }), days === 1 ? ' day' : ' days');
      else spanLabel.textContent = 'Closed. Guests now see a thank-you note.';
      shown.days = days;
    }

    // Night falls for the closing scene. On a phone the closing is its own dark block
    // (landing.css), and the page and the bar turn dark as that block's edge passes under
    // the bar.
    const night = y > M.cl - (narrow ? M.bar : H * 0.5);
    if (document.documentElement.classList.contains('night') !== night) {
      document.documentElement.classList.toggle('night', night);
      meta.content = night ? '#1c1714' : '#f3eee6';
    }

    // the bar gets a frosted ground past the hero, steps aside while you read and
    // returns when you scroll back up
    nav.classList.toggle('solid', y > H * 0.6);
    if (y > H * 0.9 && y > lastY + 4) nav.classList.add('away');
    else if (y < lastY - 4 || y < H * 0.9) nav.classList.remove('away');
    lastY = y;
  }

  measure();
  update();
  // A phone's address bar sliding in or out changes only the window's height. Nothing
  // here depends on that height (see measure()), so it is ignored, and the phone never
  // jumps while you scroll. A real change of size (turning the phone, resizing a
  // window) measures everything again.
  let sizedW = innerWidth;
  let sizedH = innerHeight;
  ScrollTrigger.config({ ignoreMobileResize: true });
  addEventListener('resize', debounce(() => {
    const barOnly = innerWidth === sizedW && matchMedia('(pointer: coarse)').matches && Math.abs(innerHeight - sizedH) < 200;
    if (barOnly) return;
    sizedW = innerWidth;
    sizedH = innerHeight;
    [...headings, ...names, ...factHeads].forEach(prepare);
    measure();
    ScrollTrigger.refresh();
    update();
    if (intro.t >= 1) scene?.jump(); // (never snap the phone while it is still flying in)
  }, 200));

  // (The phone no longer leans towards the pointer: owner's report, it shook as the
  // cursor moved across the window.)

  // --- smooth scrolling on desktop; phones keep their own natural scroll
  let lenis = null;
  if (!reducedMotion && matchMedia('(pointer: fine)').matches) {
    lenis = new Lenis({ duration: 1.3, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
  }
  gsap.ticker.add(update);

  // --- the closing scene is a place to land: when the page comes to rest near it, it
  // settles there; the next scroll down brings the whole footer up, and on the way back
  // up the page settles on the closing scene again
  let moved = performance.now();
  let dir = 0;
  let prevY = scrollY;
  let settling = false;
  let touching = false;
  let glide = null; // the settle's own scroll animation on phones
  addEventListener('touchstart', () => {
    touching = true;
    if (glide) {
      // a finger on the glass always wins over the settle
      glide.kill();
      glide = null;
      settling = false;
    }
  }, { passive: true });
  for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, () => { touching = false; moved = performance.now(); }, { passive: true });
  function settle(y) {
    const A = M.cl;
    const B = document.documentElement.scrollHeight - innerHeight;
    if (B - A < 8 || y < A - M.H * 0.55 || Math.abs(y - A) < 3 || y > B - 3) return;
    const to = dir > 0 ? (y < A ? A : B) : y > A ? A : null;
    if (to === null) return;
    settling = true;
    const done = () => {
      settling = false;
      moved = performance.now();
    };
    if (lenis) lenis.scrollTo(to, { duration: 1.2, onComplete: done });
    else if (reducedMotion) {
      scrollTo(0, to);
      done();
    } else {
      // our own glide rather than the browser's smooth scroll, whose length varies by
      // phone: this one always lands exactly, and we know when it has
      const at = { y };
      glide = gsap.to(at, {
        y: to, duration: 0.9, ease: 'power2.inOut',
        onUpdate: () => scrollTo(0, at.y),
        onComplete: () => {
          glide = null;
          done();
        },
      });
    }
  }
  gsap.ticker.add(() => {
    const y = scrollY;
    const t = performance.now();
    if (Math.abs(y - prevY) > 0.5) {
      if (!settling) dir = Math.sign(y - prevY);
      prevY = y;
      moved = t;
    } else if (!settling && !touching && t - moved > 180) {
      moved = t;
      settle(y);
    }
  });
  for (const a of $$('a[href^="#"]')) {
    a.addEventListener('click', (e) => {
      const target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { duration: 2 });
      else target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }

  // --- words arriving as you reach them
  for (const h of headings.filter((n) => n.dataset.split !== 'hero')) ScrollTrigger.create({ trigger: h, start: 'top 86%', once: true, onEnter: () => reveal(h) });
  // (the closing scene holds still, so its words rise as the scene arrives, not as each one moves)
  for (const r of $$('[data-rise]:not([data-rise="hero"])')) {
    const inClosing = r.closest('.closing');
    ScrollTrigger.create({ trigger: inClosing || r, start: inClosing ? 'top 55%' : 'top 90%', once: true, onEnter: () => rise(r) });
  }
  ScrollTrigger.create({
    trigger: '#plans',
    start: 'top 80%',
    once: true,
    onEnter: () => {
      $$('.plan').forEach((plan, i) => {
        gsap.to($('.rule', plan), { scaleX: 1, duration: 1.6, ease: 'expo.inOut', delay: i * 0.15 });
        gsap.from(plan.children, { opacity: 0, y: 30, duration: 1.2, ease: EASE, stagger: 0.06, delay: 0.2 + i * 0.15 });
        const price = $('.price', plan);
        const n = { v: 0 };
        gsap.to(n, { v: +price.dataset.price, duration: 1.8, ease: 'power3.out', delay: 0.3 + i * 0.15, onUpdate: () => (price.textContent = `${cat.currency}${Math.round(n.v).toLocaleString('en-IN')}`) });
      });
    },
  });

  // --- questions open and close smoothly
  for (const b of $$('.q-btn')) b.addEventListener('click', () => b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true')));

  // --- the opening. The curtain holds the name while the page and the 3D phone get
  // ready, its gold line filling as they do. Then it lifts: the headline rises line by
  // line and the rest follows, and the phone rises into the light, turning to show its
  // screen (fly()).
  // The words are animated by the browser itself (Web Animations), not GSAP: it runs
  // them off the main thread, so a busy moment can't make them stutter.
  const root = document.documentElement;
  try {
    scene = await sceneBuilt;
    milestone('scene');
  } catch (err) {
    console.warn('The 3D scene is unavailable; the page works without it.', err);
    root.classList.add('no-3d');
  }
  step();
  await new Promise((r) => setTimeout(r, Math.max(0, 1200 - (performance.now() - started))));
  if (scene) {
    scene.layout(innerWidth, viewH());
    introDone = true;
    update(); // posed below the fold, where it will rise from
    scene.jump();
    scene.start();
    scene.warmFilm('engagement'); // under the curtain, so the film's start costs nothing later
  }

  const animate = !reducedMotion && !root.classList.contains('ready-static'); // (the page's fallback may have shown the words already)
  const SETTLE = 'cubic-bezier(.19, 1, .22, 1)'; // expo.out, as everywhere on the page
  const arrive = (node, from, delay, duration = 1300) => {
    if (!node || !animate) return;
    node.animate([from, { opacity: 1, transform: 'none' }], { duration, delay: delay * 1000, easing: SETTLE, fill: 'backwards' });
  };
  function openWords() {
    root.classList.remove('opening');
    $$('.line-in', heroTitle).forEach((line, i) => arrive(line, { transform: 'translateY(112%)' }, i * 0.09, 1400));
    for (const [node, delay] of [[$('.hero .eyebrow'), 0.1], [$('.hero-sub'), 0.3], [heroActs, 0.42], [$('.hero-notes'), 0.54]]) {
      node.style.opacity = 1;
      node.style.transform = 'none';
      arrive(node, { opacity: 0, transform: 'translateY(24px)' }, delay);
    }
    arrive(nav, { opacity: 0 }, 0.5, 1200);
    arrive($('.cue'), { opacity: 0 }, 1, 1200);
    milestone('reveal');
  }
  function openPhone() {
    if (!scene || reducedMotion) {
      scene?.playFilms(true);
      root.classList.add('opened');
      return;
    }
    milestone('phone');
    intro.flying = true; // see fly()
  }
  const open = gsap.timeline({
    onComplete: () => {
      document.body.classList.remove('locked');
      lenis?.start();
      $('#curtain').remove();
    },
  });
  open
    .to(letters, { opacity: 0, y: -16, duration: 0.42, ease: 'power2.in', stagger: 0.018 })
    .to('.curtain-line', { opacity: 0, duration: 0.4 }, '<')
    // (an expo ease barely moved for its first half-second: on a real phone that read as
    // a blank pause after the name faded, so the curtain now moves from the start)
    .to('#curtain', { yPercent: -100, duration: reducedMotion ? 0.01 : 1.2, ease: 'power3.inOut', onStart: () => milestone('lift') }, '-=0.3')
    // as the curtain starts to rise, so what it uncovers is already arriving
    .add(openWords, '<0.12')
    .add(openPhone, '<');
}

boot().catch((err) => {
  console.error(err);
  // never leave a visitor behind a closed curtain, a locked page or hidden words
  document.body.classList.remove('locked');
  $('#curtain')?.remove();
  document.documentElement.classList.remove('opening');
  document.documentElement.classList.add('ready-static');
});
