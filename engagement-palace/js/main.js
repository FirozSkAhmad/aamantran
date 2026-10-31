// Boots the engagement invitation: loads the details, builds the 3D stage and
// ties one master timeline to the page's scroll.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { createStage, Z_END } from './stage.js';
import { loadInvite, listenToStudio, tellStudio } from '/shared/invite-source.js';

gsap.registerPlugin(ScrollTrigger);
// phones resize the viewport as the address bar slides; don't re-layout for that
ScrollTrigger.config({ ignoreMobileResize: true });

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const LABELS = {
  hint: 'Scroll to open',
  daysToGo: 'days to go',
  dayToGo: 'day to go',
  today: 'Today is the day',
  directions: 'Directions',
  saveDate: 'Save the date',
  madeBy: 'Crafted with love by',
};
// Lines the couple can change or clear in the studio; an empty line is hidden.
const DEFAULTS = {
  intro: 'Together with their families',
  headline: 'are getting engaged',
  closing: 'We would be honoured by your presence and blessings',
};
const or = (v, d) => (v === undefined || v === null ? d : v);

function deviceTier() {
  if (params.get('tier')) return params.get('tier');
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  return cores <= 4 || memory <= 3 ? 'low' : 'high';
}

function when(d) {
  const date = new Date(d.date);
  const f = (o) => new Intl.DateTimeFormat(d.locale || 'en-IN', { timeZone: d.timezone || 'Asia/Kolkata', ...o }).format(date);
  return { date, weekday: f({ weekday: 'long' }), day: f({ day: 'numeric' }), month: f({ month: 'long' }), year: f({ year: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit' }) };
}

function calendarFile(d, title) {
  const start = new Date(d.date);
  const end = new Date(start.getTime() + (d.hours || 4) * 3600e3);
  const stamp = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s) => String(s || '').replace(/[\\,;]/g, (m) => `\\${m}`);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Engagement Invitation//EN', 'BEGIN:VEVENT', `UID:${stamp(start)}-${Math.random().toString(36).slice(2)}@invitation`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(title)}`, `LOCATION:${esc([d.venue?.name, d.venue?.city].filter(Boolean).join(', '))}`, `DESCRIPTION:${esc(location.href)}`, 'END:VEVENT', 'END:VCALENDAR'];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}

// Fills the card. Customer text only ever goes in through textContent. Runs again
// whenever the studio sends new details, so it replaces rather than appends.
function fillCard(d, L) {
  const [a, b] = d.couple;
  const names = document.querySelectorAll('.t-names .nm');
  names[0].textContent = a;
  names[1].textContent = b;
  const headline = or(d.headline, DEFAULTS.headline);
  document.title = `${a} & ${b} · ${headline || 'Engagement'}`;
  $('.t-intro').textContent = or(d.intro, DEFAULTS.intro);
  $('.t-head').textContent = headline;
  $('.t-closing').textContent = or(d.closing, DEFAULTS.closing);
  const w = when(d);
  $('.t-date .mo').textContent = w.month;
  $('.t-date .wd').textContent = w.weekday;
  $('.t-date .dn').textContent = w.day;
  $('.t-date .tm').textContent = w.time;
  $('.t-date .yr').textContent = w.year;
  $('.t-venue .vn').textContent = d.venue?.name || '';
  $('.t-venue .vc').textContent = d.venue?.city || '';
  $('#hint span').textContent = L.hint;
  const query = d.venue?.mapQuery || [d.venue?.name, d.venue?.city].filter(Boolean).join(', ');
  const dir = $('#dir');
  dir.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
  dir.querySelector('span').textContent = L.directions;
  $('#cal span').textContent = L.saveDate;
  const brand = $('#brand');
  brand.textContent = d.brand?.name ? `${L.madeBy} ${d.brand.name}` : '';
  if (d.brand?.url) brand.href = d.brand.url;

  // the seal: whole days left, today, or gone once the day has passed
  const days = Math.floor((w.date - Date.now()) / 864e5);
  const label = $('#days-label');
  $('.t-seal').hidden = Date.now() > w.date.getTime() + 864e5;
  $('#days').hidden = days <= 0;
  label.textContent = days > 0 ? (days === 1 ? L.dayToGo : L.daysToGo) : L.today;
  return Math.max(0, days);
}

// Names always sit inside the card's gold border. A name that fits stays on one line;
// one that would have to shrink a lot is set over two balanced lines instead, the way
// stationers set long names; and the card's contents never grow taller than the card.
const measureCtx = document.createElement('canvas').getContext('2d');
function wordWidth(el, word) {
  const cs = getComputedStyle(el);
  measureCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return measureCtx.measureText(word).width + parseFloat(cs.paddingLeft) * 2;
}
function fitNames() {
  const inner = $('.card-in');
  const card = $('#card');
  // (a little less than the full width: script capitals swash past their letters)
  const room = (inner.clientWidth - parseFloat(getComputedStyle(inner).paddingLeft) * 2) * 0.9;
  const names = [...document.querySelectorAll('.t-names .nm')];
  for (const nm of names) {
    nm.classList.remove('wrap');
    nm.style.setProperty('--fit', 1);
    const oneLine = room / nm.scrollWidth;
    if (oneLine >= 1) continue;
    let fit = oneLine;
    const words = nm.textContent.trim().split(/\s+/);
    if (words.length > 1 && oneLine < 0.62) {
      nm.classList.add('wrap');
      fit = Math.min(0.8, room / Math.max(...words.map((w) => wordWidth(nm, w))));
    }
    nm.style.setProperty('--fit', Math.max(0.3, fit).toFixed(3));
  }
  // the two names are set at one size, as a pair
  const pair = Math.min(...names.map((nm) => parseFloat(nm.style.getPropertyValue('--fit'))));
  for (const nm of names) nm.style.setProperty('--fit', pair.toFixed(3));
  for (let i = 0; i < 8 && inner.offsetHeight > card.clientHeight; i++) {
    for (const nm of names) nm.style.setProperty('--fit', (parseFloat(nm.style.getPropertyValue('--fit')) * 0.92).toFixed(3));
  }
}

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  let data = await loadInvite();
  let L = { ...LABELS, ...data.labels };
  let days = fillCard(data, L);
  document.documentElement.classList.toggle('low', deviceTier() === 'low');
  $('#cal').addEventListener('click', () => {
    const [a, b] = data.couple;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(calendarFile(data, `${a} & ${b} · Engagement`));
    link.download = 'engagement.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);

  const tier = deviceTier();
  const viewH = () => $('#probe').offsetHeight || innerHeight;
  const stage = await createStage($('#gl'), { tier, reducedMotion, size: { w: innerWidth, h: viewH() } });
  const S = stage.state;

  // The words sit on the ivory that fills the arch: between its pillars, from inside
  // the pointed head down to just above the buttons, centred, so the names fall near the
  // middle of the screen.
  function placeCard() {
    const o = stage.openingBox();
    const w = innerWidth;
    const h = viewH();
    const s = document.documentElement.style;
    // (on wide screens the arch's head is broad enough for the words to start higher)
    const top = (o.apex + (o.spring - o.apex) * (w > h ? 0.2 : 0.38)) * h;
    const bottom = h * 0.865;
    const bw = Math.min((o.right - o.left) * w * 0.88, 600);
    const bh = bottom - top;
    s.setProperty('--bx', `${(w - bw) / 2}px`);
    s.setProperty('--by', `${top}px`);
    s.setProperty('--bw', `${bw}px`);
    s.setProperty('--bh', `${bh}px`);
    s.setProperty('--u', `${clamp(Math.min(bw / 60, bh / 112), 2.4, 7.4)}px`);
    fitNames();
  }
  placeCard();

  const count = { n: 0 }; // 0 → 1 as the number counts up
  const daysEl = $('#days');

  const soft = tier !== 'low' && !reducedMotion;
  const rise = (sel, at, dur = 5) =>
    tl.fromTo(sel, { opacity: 0, y: 18, ...(soft && { filter: 'blur(8px)' }) }, { opacity: 1, y: 0, ...(soft && { filter: 'blur(0px)' }), duration: dur, ease: 'power2.out' }, at);

  // One master timeline, 100 units long, scrubbed by the scroll.
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '#track', start: 'top top', end: 'bottom bottom', scrub: reducedMotion ? true : 1.1 },
  });
  tl.to('#hint', { opacity: 0, y: 12, duration: 4 }, 0)
    .to(S, { camZ: 6.0, duration: 30, ease: 'power1.inOut' }, 0) // the flowers part
    .to(S, { camZ: 5.1, duration: 20, ease: 'sine.inOut' }, 30)
    .to(S, { doors: 1, duration: 22, ease: 'power2.inOut' }, 30) // the doors open
    .to(S, { glow: 0.6, duration: 10, ease: 'power2.out' }, 32) // sunlight through the gap
    .to(S, { glow: 0.22, duration: 14 }, 42)
    .to(S, { glow: 0, duration: 10 }, 58)
    .to(S, { camZ: Z_END, duration: 32, ease: 'power2.inOut' }, 50) // walk into the courtyard
    .to(S, { jali: 1, duration: 22, ease: 'power2.inOut' }, 62)
    .to(S, { shower: 1, duration: 12 }, 80);
  // the card arrives, then the names, then the details, then the seal
  tl.to(S, { card: 1, duration: 5, ease: 'power2.inOut' }, 79.5); // the ivory fills the arch
  rise('.t-rings', 82.5);
  rise('.t-intro', 83.5);
  // the peak: each name is written in gold, left to right, then the ampersand joins them
  const nms = document.querySelectorAll('.t-names .nm');
  if (reducedMotion) tl.fromTo(nms, { opacity: 0 }, { opacity: 1, duration: 4, stagger: 1.5 }, 85);
  else {
    tl.fromTo(nms[0], { opacity: 0, '--write': 0 }, { opacity: 1, '--write': 1, duration: 3.6, ease: 'power1.inOut', immediateRender: true }, 85);
    tl.fromTo(nms[1], { opacity: 0, '--write': 0 }, { opacity: 1, '--write': 1, duration: 3.6, ease: 'power1.inOut', immediateRender: true }, 87.6);
  }
  rise('.t-names .amp', 86.8, 2.6);
  rise('.t-head', 89.5);
  tl.fromTo('.t-orn', { opacity: 0, scaleX: 0.2 }, { opacity: 1, scaleX: 1, duration: 4, ease: 'power2.out' }, 90);
  rise('.t-date', 91);
  rise('.t-venue', 92);
  rise('.t-closing', 92.8);
  tl.fromTo('.t-seal', { opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1, duration: 3, ease: 'back.out(1.6)' }, 93.5);
  const showCount = () => (daysEl.textContent = Math.round(count.n * days));
  tl.fromTo(count, { n: 0 }, { n: 1, duration: 4, ease: 'power1.out', onUpdate: showCount }, 93.5);
  rise('#actions', 95.5);
  rise('#brand', 96.5);
  // at rest on the finished card, a slow band of light crosses the gold names
  tl.call(() => document.body.classList.remove('shine'), null, 97.9);
  tl.call(() => document.body.classList.add('shine'), null, 98);
  tl.to({}, { duration: 2 }, 98);

  let lastW = innerWidth;
  let raf = 0;
  addEventListener('resize', () => {
    // ignore the address bar sliding on phones; react to real size changes
    if (Math.abs(innerWidth - lastW) < 2 && matchMedia('(pointer: coarse)').matches) return;
    lastW = innerWidth;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(async () => {
      await stage.layout(innerWidth, viewH());
      placeCard();
      ScrollTrigger.refresh();
    });
  });

  // The studio can replay the opening or jump to the card. A guest's own scroll or
  // touch always takes over from the autoplay.
  let auto = null;
  const scrollMax = () => document.documentElement.scrollHeight - viewH();
  function glide(from, to, duration) {
    auto?.kill();
    const pos = { p: from };
    scrollTo(0, from * scrollMax());
    auto = gsap.to(pos, { p: to, duration, delay: from === to ? 0 : 0.3, ease: 'none', onUpdate: () => scrollTo(0, pos.p * scrollMax()) });
  }
  for (const ev of ['wheel', 'touchstart', 'keydown']) addEventListener(ev, () => auto?.kill(), { passive: true });
  listenToStudio((msg) => {
    if (msg.type === 'invite:data' && msg.data?.couple) {
      data = msg.data;
      L = { ...LABELS, ...data.labels };
      days = fillCard(data, L);
      showCount();
      placeCard();
    } else if (msg.type === 'invite:play') glide(0, 1, reducedMotion ? 0.01 : 9);
    else if (msg.type === 'invite:goto') {
      const p = msg.to === 'start' ? 0 : 1;
      glide(p, p, 0);
    }
  });

  $('#loader').classList.add('done');
  document.body.classList.add('ready');
  gsap.to(S, { lift: 0, intro: 1, duration: reducedMotion ? 0.01 : 2.4, ease: 'power3.out' });
  tellStudio({ type: 'invite:ready' });
}

boot().catch((err) => {
  console.error(err);
  const loader = $('#loader');
  loader.classList.add('failed');
  loader.textContent = 'Sorry, this invitation could not be loaded. Please try again.';
});
