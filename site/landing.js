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
function renderCollection(cat) {
  const label = Object.fromEntries(cat.occasions.map((o) => [o.id, o.label]));
  const items = cat.templates.map((t) => {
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
            el('a', { class: 'btn btn-go', href: `/studio/?t=${t.id}` }, 'Personalise this design ', el('span', { class: 'reach', 'aria-hidden': 'true' })),
            el('a', { class: 'link', href: `/${t.id}/`, target: '_blank', rel: 'noopener', text: 'Watch the film' }))
        : el('p', { class: 'coll-soon', text: 'Arriving soon. Begin with another design in the meantime.' }),
    );
    // On a computer: a code that opens this design on the visitor's own phone, to scroll it by hand.
    if (t.ready && !onPhone()) {
      parts.push(el('div', { class: 'coll-scan' },
        el('div', { class: 'qr-mini', 'data-qr': `/${t.id}/`, role: 'img', 'aria-label': `QR code that opens ${t.name} on your phone` }),
        el('p', {}, el('b', { class: 'serif', text: 'Hold it in your hand' }), el('span', { text: 'Scan with your phone’s camera, then scroll through it yourself.' }))));
    }
    return el('article', { class: 'coll-item' }, name, ...parts);
  });
  $('#coll-items').replaceChildren(...items);
  $('#coll-of').textContent = items.length;
  return items;
}

function renderPlans(cat) {
  const longest = Math.max(...cat.plans.map((p) => p.days));
  $('#plans').replaceChildren(
    ...cat.plans.map((p) => {
      const price = el('p', { class: 'price', 'data-price': p.price, text: `${cat.currency}${p.price.toLocaleString('en-IN')}` });
      return el('li', { class: 'plan' },
        el('i', { class: 'rule', 'aria-hidden': 'true' }),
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
// Poses in screen terms (see scene.js). Each section has its own for wide and narrow screens.
const POSES = {
  wide: {
    load: { x: 0.42, y: -1.9, h: 0.66, rx: 0.3, ry: -1.2, rz: 0.1, turns: 0, dark: 0, shadow: 1 },
    hero: { x: 0.42, y: 0.02, h: 0.66, rx: 0.04, ry: -0.42, rz: 0.035, turns: 0, dark: 0, shadow: 1 },
    statement: { x: 0.64, y: 0.04, h: 0.54, rx: 0.02, ry: -1.42, rz: 0, turns: 0, dark: 0, shadow: 1 },
    collection: { x: 0.4, y: 0, h: 0.72, rx: 0, ry: -0.08, rz: 0, dark: 0, shadow: 1 },
    detailsA: { x: 0.34, y: 0.1, h: 1.28, rx: 0.1, ry: -0.62, rz: 0.03, turns: 3, dark: 0, shadow: 0 },
    detailsB: { x: 0.34, y: 0.03, h: 1.28, rx: 0.08, ry: -0.24, rz: 0.02, turns: 3, dark: 0, shadow: 0 },
    detailsC: { x: 0.34, y: -0.03, h: 1.28, rx: 0.05, ry: 0.22, rz: 0, turns: 3, dark: 0, shadow: 0 },
    away: { x: 0.3, y: -2.3, h: 0.6, rx: 0.3, ry: 0.6, rz: 0, turns: 3, dark: 0, shadow: 0 },
    closing: { x: 0.42, y: 0, h: 0.62, rx: 0.02, ry: -0.3, rz: 0.03, turns: 3, dark: 1, shadow: 0 },
  },
  narrow: {
    load: { x: 0, y: -1.9, h: 0.32, rx: 0.3, ry: -1.2, rz: 0.1, turns: 0, dark: 0, shadow: 1 },
    hero: { x: 0, y: -0.26, h: 0.32, rx: 0.03, ry: -0.3, rz: 0.02, turns: 0, dark: 0, shadow: 1 },
    statement: { x: 0.22, y: 0.42, h: 0.4, rx: 0.04, ry: -1.05, rz: 0.03, turns: 0, dark: 0, shadow: 0 },
    collection: { x: 0, y: 0.42, h: 0.4, rx: 0, ry: -0.06, rz: 0, dark: 0, shadow: 0 },
    detailsA: { x: 0.08, y: 0.45, h: 0.72, rx: 0.1, ry: -0.62, rz: 0.03, turns: 3, dark: 0, shadow: 0 },
    detailsB: { x: 0.08, y: 0.42, h: 0.72, rx: 0.08, ry: -0.24, rz: 0.02, turns: 3, dark: 0, shadow: 0 },
    detailsC: { x: 0.08, y: 0.4, h: 0.72, rx: 0.05, ry: 0.22, rz: 0, turns: 3, dark: 0, shadow: 0 },
    away: { x: 0, y: -2.3, h: 0.4, rx: 0.3, ry: 0.6, rz: 0, turns: 3, dark: 0, shadow: 0 },
    closing: { x: 0, y: -0.28, h: 0.3, rx: 0.02, ry: -0.25, rz: 0.02, turns: 3, dark: 1, shadow: 0 },
  },
};

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function poseAt(frames, y) {
  if (y <= frames[0][0]) return frames[0][1];
  for (let i = 1; i < frames.length; i++) {
    const [y1, b] = frames[i];
    if (y <= y1) {
      const [y0, a] = frames[i - 1];
      const t = easeInOut(span(y, y0, y1));
      const out = {};
      for (const k in b) out[k] = a[k] + (b[k] - a[k]) * t;
      return out;
    }
  }
  return frames.at(-1)[1];
}

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  document.body.classList.add('locked');
  $('#year').textContent = new Date().getFullYear();

  // the opening: letters settle, the gold line fills as things load
  const mark = $('#curtain-mark');
  mark.replaceChildren(...[...mark.textContent].map((c) => el('span', { text: c })));
  const letters = $$('span', mark);
  gsap.to(letters, { opacity: 1, y: 0, duration: 1.2, ease: EASE, stagger: 0.05 });
  const fill = $('#curtain-fill');
  let done = 0;
  const step = () => gsap.to(fill, { scaleX: ++done / 3, duration: 0.9, ease: 'power2.out' });
  const started = performance.now();

  const fonts = Promise.race([Promise.all([document.fonts.load('400 80px "Bodoni Moda"'), document.fonts.load('300 17px "Jost"'), document.fonts.ready]), new Promise((r) => setTimeout(r, 3000))]).then(step);
  const cat = await loadCatalog();
  step();
  await fonts;

  const items = renderCollection(cat);
  renderPlans(cat);
  phoneOrigin().then((origin) => $$('[data-qr]').forEach((box) => drawQR(box, origin + box.dataset.qr)));
  const mail = $('#mail');
  mail.href = `mailto:${cat.brand.email}`;
  mail.textContent = cat.brand.email;
  $('#typed-domain').textContent = `.${cat.brand.domain}`;

  // words that get line masks
  const headings = $$('[data-split]');
  const names = items.map((it) => $('.coll-name', it));
  const factHeads = $$('.fact h3');
  [...headings, ...names, ...factHeads].forEach(prepare);
  const statement = $('#statement-text');
  const words = statement.textContent.trim().split(/\s+/);
  statement.replaceChildren(...words.flatMap((w, i) => [el('span', { class: 'w', text: w }), i < words.length - 1 ? ' ' : '']));
  const wordEls = $$('.w', statement);

  // the 3D phone
  let scene = null;
  const films = Object.fromEntries(cat.templates.filter((t) => t.video).map((t) => [t.occasion === 'wedding' ? 'wedding' : 'engagement', t.video]));
  const stills = Object.fromEntries(cat.templates.filter((t) => t.still).map((t) => [t.occasion === 'wedding' ? 'wedding' : 'engagement', t.still]));
  try {
    const { createScene } = await import('./scene.js');
    scene = await createScene($('#stage'), { films, stills, reducedMotion, low: lowEnd });
  } catch (err) {
    console.warn('The 3D scene is unavailable; the page works without it.', err);
    document.documentElement.classList.add('no-3d');
  }
  step();
  await new Promise((r) => setTimeout(r, Math.max(0, 1500 - (performance.now() - started))));

  // --- measure the page: where each section begins and how long it holds
  const viewH = () => $('#probe').offsetHeight || innerHeight;
  let M = {};
  let frames = [];
  let travel = 0;
  function measure() {
    const H = innerHeight;
    const top = (sel) => $(sel).getBoundingClientRect().top + scrollY;
    const hold = (sel) => $(sel).offsetHeight - H;
    M = {
      H,
      st: top('#statement'), stLen: hold('#statement'),
      co: top('#collection'), coLen: hold('#collection'),
      de: top('#details'), deLen: hold('#details'),
      pr: top('#process'), prLen: hold('#process'),
      ad: top('#address'), adLen: hold('#address'),
      cl: top('#closing'),
    };
    const P = { ...POSES[small() ? 'narrow' : 'wide'] };
    // on squarer windows the words take more of the width, so the phone steps right
    const aspect = innerWidth / H;
    if (!small() && aspect < 1.4) {
      const k = clamp((1.4 - aspect) / 0.4);
      for (const [name, p] of Object.entries(P)) P[name] = { ...p, x: p.x > 0.2 ? Math.min(0.66, p.x + 0.12 * k) : p.x, h: p.h * (1 - 0.1 * k) };
    }
    const coll = (n) => ({ ...P.collection, turns: n });
    frames = [
      [0, P.hero],
      [H * 0.08, P.hero],
      [M.st, P.statement],
      [M.st + M.stLen * 0.85, P.statement],
      [M.co, coll(0)],
      [M.co + M.coLen * 0.2, coll(0)],
      [M.co + M.coLen * 0.38, coll(1)],
      [M.co + M.coLen * 0.54, coll(1)],
      [M.co + M.coLen * 0.72, coll(2)],
      [M.co + M.coLen * 0.9, coll(2)],
      [M.de, P.detailsA],
      [M.de + M.deLen * 0.3, P.detailsA],
      [M.de + M.deLen * 0.5, P.detailsB],
      [M.de + M.deLen * 0.64, P.detailsB],
      [M.de + M.deLen * 0.84, P.detailsC],
      [M.de + M.deLen, P.detailsC],
      [M.pr, P.away],
      [M.cl - H, P.away],
      [M.cl - H * 0.1, P.closing],
    ];
    travel = Math.max(0, $('#steps').scrollWidth - innerWidth);
    scene?.layout(innerWidth, viewH());
  }

  // --- every frame: pose the phone and run the scenes that hold still
  let introDone = false;
  let collAt = -1;
  let factAt = -1;
  let lastY = 0;
  const steps = $('#steps');
  const facts = $$('.fact');
  const typed = $('#typed');
  const domain = $('#typed-domain');
  const spanFill = $('#span-fill');
  const spanLabel = $('#span-label');
  let shown = { typed: null, days: null };
  const typedFull = 'riya-and-dev';
  const nav = $('#nav');
  const meta = $('meta[name="theme-color"]');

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

    if (scene && introDone) scene.setPose(poseAt(frames, y));

    // statement: the sentence fills in word by word
    const sp = span(y, M.st + H * 0.05, M.st + M.stLen * 0.8);
    const lit = Math.round(sp * wordEls.length);
    wordEls.forEach((w, i) => w.classList.toggle('on', i < lit));

    // collection: the caption changes as the phone turns its back to us
    const turns = poseAt(frames, y).turns ?? 0;
    const at = y < M.de ? clamp(Math.round(turns), 0, items.length - 1) : items.length - 1;
    if (at !== collAt) {
      swap(items, collAt, at, (it) => $$('.line-in', it));
      collAt = at;
      $('#coll-at').textContent = at + 1;
      $('#coll-bar').style.transform = `scaleX(${(at + 1) / items.length})`;
    }

    // details: one fact per third
    const fp = span(y, M.de, M.de + M.deLen);
    const f = Math.min(2, Math.floor(fp * 3));
    if (f !== factAt) {
      swap(facts, factAt, f, (it) => $$('.line-in', it));
      factAt = f;
      $$('.fact-ticks i').forEach((t, i) => t.classList.toggle('on', i === f));
    }

    // process: the steps travel sideways
    const pp = easeInOut(span(y, M.pr + H * 0.1, M.pr + M.prLen * 0.92));
    steps.style.transform = `translate3d(${-pp * travel}px,0,0)`;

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

    // night falls for the closing scene
    const night = y > M.cl - H * 0.5;
    if (document.documentElement.classList.contains('night') !== night) {
      document.documentElement.classList.toggle('night', night);
      meta.content = night ? '#1c1714' : '#f3eee6';
    }

    // the bar steps aside while you read, and returns when you scroll back up
    if (y > H * 0.9 && y > lastY + 4) nav.classList.add('away');
    else if (y < lastY - 4 || y < H * 0.9) nav.classList.remove('away');
    lastY = y;
  }

  measure();
  update();
  addEventListener('resize', debounce(() => {
    [...headings, ...names, ...factHeads].forEach(prepare);
    measure();
    ScrollTrigger.refresh();
    update();
    scene?.jump();
  }, 200));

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
  for (const r of $$('[data-rise]:not([data-rise="hero"])')) ScrollTrigger.create({ trigger: r, start: 'top 90%', once: true, onEnter: () => rise(r) });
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

  // --- the curtain lifts
  scene?.setPose(POSES[small() ? 'narrow' : 'wide'].load);
  scene?.jump();
  scene?.start();
  const open = gsap.timeline({
    onComplete: () => {
      document.body.classList.remove('locked');
      lenis?.start();
      $('#curtain').remove();
    },
  });
  open
    .to(letters, { opacity: 0, y: -16, duration: 0.6, ease: 'power2.in', stagger: 0.025 })
    .to('.curtain-line', { opacity: 0, duration: 0.4 }, '<')
    .to('#curtain', { yPercent: -100, duration: reducedMotion ? 0.01 : 1.4, ease: 'expo.inOut' }, '-=0.1')
    .add(() => {
      introDone = true;
      reveal($('#hero-title'));
      rise($$('[data-rise="hero"]'), 0.35);
    }, '-=0.75');
}

boot().catch((err) => {
  console.error(err);
  // never leave a visitor behind a closed curtain
  document.body.classList.remove('locked');
  $('#curtain')?.remove();
  document.documentElement.classList.add('ready-static');
});
