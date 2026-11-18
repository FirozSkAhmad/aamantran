// Boots the engagement invitation: loads the details, builds the 3D stage and plays
// one master timeline in steps, one step for each scroll.
import { gsap } from 'gsap';
import { createStage, Z_END } from './stage.js';
import { createMusic } from './music.js';

// The template's music and the story's sounds, all from Pixabay under its Content
// License (free for commercial use, no credit needed; not to be sold on their own).
// The music is "Love BGM" by KamaleshSiddu (flute and piano, pixabay.com/music/13350),
// the owner's pick: its first 54 seconds (owner's choice), cut where the music rests
// before its next part, and looped. It is in D minor.
// The story's sounds were picked by the owner, by ear, from a listening page of choices
// played over the music (a real wooden door had sounded "like a door opened at
// midnight", and harps and shimmers weren't liked either). They are one family of soft
// air, the flowers' swoosh the owner liked first, and each is set to one loudness.
//   swoosh: "Copyright Free Swoosh", DRAGON-STUDIO (487669): the flowers part
//   swoosh, deep: the same swoosh five semitones lower and slower: the doors open
//   swoosh, light: "Thin Swoosh", Universfield (352756): the golden gates open
//   twinkles: "Magic Twinkle", Universfield (244951), the owner's pick for the card (a
//     soft spell there went unnoticed): four of it in a rising cascade, each higher
//     than the last, so the card sparkles from its first words to its last. (Its ring
//     is all above 5 kHz, where the ear hears sparkle and not notes, so it sits over
//     any chord; an earlier note here called the four F, A, C and F, which a second
//     measurement did not bear out.) (owner's ask: one twinkle, cued with the names, was heard only
//     between "Kabir" and the line below; the file's first 0.4 s were near silent)
const here = (f) => new URL(`../music/${f}`, import.meta.url).href;
const TRACK = here('love-bgm.mp3');
const SOUNDS = {
  swoosh: { src: here('sound-swoosh.mp3'), level: 0.6 },
  deep: { src: here('sound-swoosh-deep.mp3'), level: 0.6 },
  light: { src: here('sound-swoosh-light.mp3'), level: 0.45 },
  twinkles: { src: here('sound-twinkles.mp3'), level: 0.55 },
};
// Where in the story (timeline units, 0 to 100) each sound plays: [going forward, going
// back, its sound forward, its sound back]. Forward, as the flowers start to part, the
// doors and then the gates start to open, and the card's first words appear. Back
// (owner's request), as each starts to undo: the gates close, the doors close, the
// flowers close in; the names fade without a sound of their own, so going back is never
// busier than going forward.
const CUES = [[1, 29, 'swoosh', 'swoosh'], [30.6, 51, 'deep', 'deep'], [70, 83, 'light', 'light'], [82.5, 92, 'twinkles', null]];
import { loadInvite, listenToStudio, tellStudio } from '/shared/invite-source.js';
import { useNameFont } from '/shared/name-fonts.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const LABELS = {
  hint: 'Scroll to open',
  hintTouch: 'Swipe up to open',
  daysToGo: 'days to go',
  dayToGo: 'day to go',
  today: 'Today is the day',
  directions: 'Directions',
  saveDate: 'Save the date',
  madeBy: 'Crafted with love by',
  appleCalendar: 'Apple Calendar',
  googleCalendar: 'Google Calendar',
  notNow: 'Not now',
  open: 'Open the invitation',
  soundOn: 'Best with sound on',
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

// The event as calendars want it: title, start and end, place, and a line with the
// invitation's own link.
function calendarEvent(d) {
  const [a, b] = d.couple;
  const start = new Date(d.date);
  return {
    title: `${a} & ${b} · Engagement`,
    start,
    end: new Date(start.getTime() + (d.hours || 4) * 3600e3),
    location: [d.venue?.name, d.venue?.city].filter(Boolean).join(', '),
    details: `${a} & ${b} invite you to their engagement.\n${location.href.split('#')[0]}`,
  };
}
const utc = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// Date-only calendar entries when the invitation doesn't show a specific time.
function calendarRange(d, ev) {
  if (d.showTime !== false) return { start: utc(ev.start), end: utc(ev.end), allDay: false };
  const localDate = d.date.slice(0, 10);
  const tomorrow = new Date(`${localDate}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  return {
    start: localDate.replace(/-/g, ''),
    end: tomorrow.toISOString().slice(0, 10).replace(/-/g, ''),
    allDay: true,
  };
}


// Apple Calendar and others: an .ics file, which an iPhone opens as "Add event".
function calendarFile(d) {
  const ev = calendarEvent(d);
  const esc = (s) => String(s || '').replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const range = calendarRange(d, ev);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Engagement Invitation//EN', 'BEGIN:VEVENT', `UID:${utc(ev.start)}-${Math.random().toString(36).slice(2)}@invitation`, `DTSTAMP:${utc(new Date())}`, ...(range.allDay ? [`DTSTART;VALUE=DATE:${range.start}`, `DTEND;VALUE=DATE:${range.end}`] : [`DTSTART:${range.start}`, `DTEND:${range.end}`]), `SUMMARY:${esc(ev.title)}`, `LOCATION:${esc(ev.location)}`, `DESCRIPTION:${esc(ev.details)}`, 'END:VEVENT', 'END:VCALENDAR'];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}

// Google Calendar: opens with the event filled in, ready to save (the app on Android,
// a tab on a computer).
function googleCalendarUrl(d) {
  const ev = calendarEvent(d);
  const range = calendarRange(d, ev);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${range.start}/${range.end}`, details: ev.details, location: ev.location, ctz: d.timezone || 'Asia/Kolkata' });
  return `https://calendar.google.com/calendar/render?${q}`;
}

// Directions open Google Maps: the couple's own Maps link when they gave one (only a
// real Google Maps address is trusted), otherwise directions to whatever they typed, or
// to the venue by name. Phones open the Maps app; computers open a tab.
function mapsLink(venue = {}) {
  const given = String(venue.map || '').trim();
  try {
    const u = new URL(given);
    const host = u.hostname.toLowerCase();
    const isMaps =
      u.protocol === 'https:' &&
      (host === 'maps.app.goo.gl' ||
        (host === 'goo.gl' && u.pathname.startsWith('/maps')) ||
        /^maps\.google\.[a-z.]+$/.test(host) ||
        (/^(www\.)?google\.[a-z.]+$/.test(host) && u.pathname.startsWith('/maps')));
    if (isMaps) return u.href;
  } catch {}
  const place = (given && !/^[a-z]+:/i.test(given) ? given : '') || venue.mapQuery || [venue.name, venue.city].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
}

const onIPhone = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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
  const showTime = d.showTime !== false;
  $('.t-date .tm').textContent = showTime ? w.time : w.month;
  $('.t-date').classList.toggle('no-time', !showTime);
  $('.t-date .yr').textContent = w.year;
  $('.t-venue .vn').textContent = d.venue?.name || '';
  $('.t-venue .vc').textContent = d.venue?.city || '';
  // on a phone you swipe, not scroll (a couple's own wording for the hint wins, though)
  const touch = matchMedia('(pointer: coarse)').matches;
  $('#hint span').textContent = touch && !(d.labels?.hint && !d.labels?.hintTouch) ? L.hintTouch : L.hint;
  const dir = $('#dir');
  dir.href = mapsLink(d.venue);
  dir.querySelector('span').textContent = L.directions;
  $('#cal span').textContent = L.saveDate;
  $('#cal-sheet [data-cal="apple"]').textContent = L.appleCalendar;
  $('#cal-sheet [data-cal="google"]').textContent = L.googleCalendar;
  $('#cal-sheet [data-cal="close"]').textContent = L.notNow;
  // "Crafted with love by" and the site's name, underlined so it reads as a link. With
  // no address of its own (the sample invitation) it opens this site's home page; it
  // used to be "#", so a tap went nowhere.
  const brand = $('#brand');
  brand.replaceChildren();
  if (d.brand?.name) brand.append(`${L.madeBy} `, Object.assign(document.createElement('span'), { textContent: d.brand.name }));
  brand.href = d.brand?.url || new URL('/', location.href).href;

  // the welcome on the curtain: the names, the couple's own line, the button
  const gn = document.querySelectorAll('.g-nm');
  gn[0].textContent = a;
  gn[1].textContent = b;
  // (the longest word sets the size, so a long name still fits a phone's width)
  $('.greet-head span').textContent = headline;
  $('#open span').textContent = L.open;
  $('.greet-note').textContent = L.soundOn;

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
  // Too tall for the card (a short screen, where every line keeps a readable size): the
  // space between the lines closes up first, to half, and only then do the names shrink.
  const tight = (v) => card.style.setProperty('--tight', v);
  tight(1);
  for (let i = 1; i <= 5 && inner.offsetHeight > card.clientHeight; i++) tight(1 - i * 0.1);
  for (let i = 0; i < 8 && inner.offsetHeight > card.clientHeight; i++) {
    for (const nm of names) nm.style.setProperty('--fit', (parseFloat(nm.style.getPropertyValue('--fit')) * 0.92).toFixed(3));
  }
}

// The names on the welcome: side by side on a wide screen (owner's request), one above
// the other on a phone, as large as the screen allows; a long name shrinks to fit.
function fitGreet() {
  const box = document.querySelector('.greet-names');
  const room = Math.min(innerWidth - 64, 940);
  const wide = innerWidth >= 700 || innerWidth > innerHeight;
  const base = wide ? clamp(Math.min(innerWidth * 0.07, innerHeight * 0.11), 56, 104) : clamp(Math.min(innerWidth * 0.15, innerHeight * 0.075), 42, 84);
  box.style.setProperty('--size', `${base}px`);
  box.classList.toggle('one', wide);
  if (wide) {
    const w = box.scrollWidth;
    if (w <= room) return;
    // a little smaller still reads well on one line; much smaller, and two lines read better
    if ((base * room) / w >= base * 0.72) return box.style.setProperty('--size', `${(base * room) / w}px`);
    box.classList.remove('one');
  }
  const words = [...box.querySelectorAll('.g-nm')].flatMap((nm) => nm.textContent.trim().split(/\s+/).map((word) => wordWidth(nm, word)));
  const widest = Math.max(...words);
  if (widest > room) box.style.setProperty('--size', `${Math.max(28, (base * room) / widest)}px`);
}

async function boot() {
  history.scrollRestoration = 'manual';
  scrollTo(0, 0);
  const loaded = (p) => window.__load?.(p); // the rings on the curtain draw as each part is ready
  let data = await loadInvite();
  loaded(0.16);
  let L = { ...LABELS, ...data.labels };
  let days = fillCard(data, L);
  document.documentElement.classList.toggle('low', deviceTier() === 'low');
  // Save the date: straight to Google Calendar, or on an iPhone a choice of its own
  // calendar or Google's.
  const sheet = $('#cal-sheet');
  const toGoogle = () => window.open(googleCalendarUrl(data), '_blank', 'noopener');
  const toApple = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(calendarFile(data));
    link.download = 'engagement.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  };
  $('#cal').addEventListener('click', (e) => {
    e.stopPropagation();
    if (onIPhone()) sheet.hidden = !sheet.hidden;
    else toGoogle();
  });
  sheet.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-cal]')?.dataset.cal;
    e.stopPropagation();
    if (pick === 'apple') toApple();
    if (pick === 'google') toGoogle();
    if (pick) sheet.hidden = true;
  });
  addEventListener('click', () => (sheet.hidden = true));
  // the names' hand, the one the couple chose, before anything is measured
  await useNameFont(data.nameFont);
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
  loaded(0.3);

  const tier = deviceTier();
  const viewH = () => $('#probe').offsetHeight || innerHeight;
  const size = { w: innerWidth, h: viewH() };
  const stage = await createStage($('#gl'), { tier, reducedMotion, size, front: $('#fx'), progress: (p) => loaded(0.3 + 0.6 * p) });
  loaded(0.9);
  const S = stage.state;
  if (window.__checks) window.__stage = stage; // the visual checks read the petals

  // The music starts with the guest's first touch, click or key (a browser allows sound
  // no sooner); on a phone that is the first swipe, so it begins with the story.
  const music = createMusic({ src: TRACK, sounds: SOUNDS, button: $('#music'), story: () => S });
  let gated = false; // the welcome is up: the story waits for the guest's tap
  // (while the welcome is up, it alone starts the music: with its tap, which opens it)
  addEventListener('touchend', (e) => !gated && music.wake(e), { capture: true, passive: true });
  addEventListener('pointerdown', (e) => !gated && e.pointerType === 'mouse' && music.wake(e), { capture: true, passive: true });
  addEventListener('keydown', (e) => !gated && music.wake(e), { capture: true, passive: true });
  if (window.__checks) window.__music = music;

  // The words sit on the ivory that fills the arch: between its pillars, from inside
  // the pointed head down to just above the buttons, centred, so the names fall near the
  // middle of the screen.
  function placeCard() {
    const o = stage.openingBox();
    const w = innerWidth;
    const h = viewH();
    const s = document.documentElement.style;
    // On phones the rings sit a little higher in the curve to give the lettering
    // room inside the wider view of the stone frame.
    const phonePortrait = w <= 600 && w <= h;
    const shortLandscape = w > h && h <= 460 && matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('compact-landscape-card', shortLandscape);
    s.setProperty('--card-threshold', `${o.bottom * h}px`);
    s.setProperty('--door-threshold', `${stage.doorThreshold() * h}px`);
    const headInset = shortLandscape ? 0.12 : w > h ? 0.2 : phonePortrait ? 0.22 : h < 620 ? 0.27 : 0.33;
    const top = (o.apex + (o.spring - o.apex) * headInset) * h;
    // ends a clear gap above the buttons, wherever they sit on this screen
    const archBottom = o.bottom * h - (phonePortrait || shortLandscape ? 8 : 11);
    const bottom = shortLandscape ? archBottom : Math.min(archBottom, $('#actions').offsetTop - 14);
    const widthShare = shortLandscape ? 0.95 : phonePortrait ? 0.9 : 0.88;
    const bw = Math.min((o.right - o.left) * w * widthShare, 600);
    const bh = bottom - top;
    s.setProperty('--bx', `${(w - bw) / 2}px`);
    s.setProperty('--by', `${top}px`);
    s.setProperty('--bw', `${bw}px`);
    s.setProperty('--bh', `${bh}px`);
    s.setProperty('--u', `${clamp(Math.min(bw / 60, bh / 112), 2.4, 7.4)}px`);
    fitNames();
    // How far the words reach either side of the middle (every line of the card, the
    // buttons' labels and the "Crafted with love" line), so the petals in front of the
    // card fall only beside them, and never across a letter.
    const reach = [...document.querySelectorAll('.card-in > :not(.t-orn), #actions .pill span, #brand')].reduce((m, el) => {
      const r = el.getBoundingClientRect();
      return r.width ? Math.max(m, w / 2 - r.left, r.right - w / 2) : m;
    }, 0);
    stage.keepClear((reach + 6) / (w / 2));
  }
  placeCard();

  const count = { n: 0 }; // 0 → 1 as the number counts up
  const daysEl = $('#days');

  const soft = tier !== 'low' && !reducedMotion;
  const rise = (sel, at, dur = 5) =>
    tl.fromTo(sel, { opacity: 0, y: 18, ...(soft && { filter: 'blur(8px)' }) }, { opacity: 1, y: 0, ...(soft && { filter: 'blur(0px)' }), duration: dur, ease: 'power2.out' }, at);

  // One master timeline, 100 units long. The page doesn't scroll: the story plays in
  // steps (below), each scroll playing the next part through in its own time.
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  tl.to(S, { camZ: 6.0, duration: 30, ease: 'power1.inOut' }, 0) // the flowers part
    .to(S, { camZ: 5.1, duration: 20, ease: 'sine.inOut' }, 30)
    .to(S, { doors: 1, duration: 22, ease: 'power2.inOut' }, 30) // the doors open
    .to(S, { glow: 0.6, duration: 10, ease: 'power2.out' }, 32) // sunlight through the gap
    .to(S, { glow: 0.22, duration: 14 }, 42)
    .to(S, { glow: 0, duration: 10 }, 58)
    .to(S, { camZ: Z_END, duration: 20, ease: 'power2.inOut' }, 50) // stop on the courtyard path
    .to(S, { jali: 1, duration: 12, ease: 'power2.inOut' }, 70)
    .to(S, { shower: 1, duration: 10 }, 84);
  // the card arrives, then the names, then the details, then the seal
  tl.to(S, { card: 1, duration: 4.8, ease: 'power2.inOut' }, 83.1);
  rise('.t-rings', 84.5);
  rise('.t-intro', 85);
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
  // (both end exactly as the story does: they used to run past its end and stopped just
  // short, a shade see-through and half a pixel low)
  rise('#actions', 95.5, 4.5);
  rise('#brand', 96.5, 3.5);
  // at rest on the finished card, a slow band of light crosses the gold names
  tl.call(() => document.body.classList.remove('shine'), null, 97.9);
  tl.call(() => document.body.classList.add('shine'), null, 98);
  tl.to({}, { duration: 2 }, 98);

  let laidOut = size;
  let raf = 0;
  let layingOut = false;
  const sizeChanged = () => innerWidth !== laidOut.w || viewH() !== laidOut.h;
  function refit() {
    // Measure the stable viewport, including real changes in height. Finish
    // one layout before applying a new size, since rebuilding the scene takes time.
    if (layingOut || !sizeChanged()) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(async () => {
      layingOut = true;
      try {
        while (sizeChanged()) {
          laidOut = { w: innerWidth, h: viewH() };
          await stage.layout(laidOut.w, laidOut.h);
        }
        placeCard();
      } finally {
        layingOut = false;
      }
    });
  }
  addEventListener('resize', refit);
  refit();

  // --- The story in two steps (owner's brief). A long scroll to scrub through it left
  // guests unsure how far to go. Now each scroll plays one whole step: the flowers part
  // and the first door stands before you; then the doors open, the gate opens and the
  // card arrives. Back up, the same two steps. The hint to scroll shows only while the
  // story is at rest, so a guest always knows when to scroll and when to watch. Where it
  // rests, in timeline units, and how each step plays: legs of [to, seconds, ease], so
  // the walk and the card each take their time. (The playhead runs evenly: every part
  // of the story already eases itself in and out.)
  const STOPS = [0, 30, 100];
  const LEGS = [
    [[30, 2.4, 'none']], // the flowers part, to the first door
    [[53, 2.024, 'none'], [84, 4, 'none'], [100, 3.52, 'none']], // doors, crossing and gate, invitation
  ];
  const hint = $('#hint');
  let stop = 0; // where the story rests
  let playing = null; // the step playing now, if any
  function showHint(on, now = false) {
    if (on) hint.classList.toggle('at-door', stop === 1);
    gsap.to(hint, { opacity: on ? 1 : 0, y: on ? 0 : 12, duration: now ? 0 : on ? 0.7 : 0.25, delay: on && !now ? 0.35 : 0, ease: 'power2.out', overwrite: true });
  }
  // the opening's own settle counts as playing: a scroll waits for it, as for any step
  const settling = gsap.to(S, { lift: 0, intro: 1, duration: reducedMotion ? 0.01 : 2.4, ease: 'power3.out', paused: true });
  function go(dir, then) {
    const to = stop + dir;
    if (gated || playing || settling.isActive() || to < 0 || to >= STOPS.length) return false;
    showHint(false);
    // each moment's sound as the story passes it, either way (with reduced motion a step
    // jumps straight to its end, so only its last moment sounds)
    let was = tl.time();
    const run = gsap.timeline({
      onUpdate: () => {
        const now = tl.time();
        const passed = dir > 0 ? CUES.filter(([at]) => was < at && now >= at).map((c) => c[2]) : CUES.filter(([, at]) => was > at && now <= at).reverse().map((c) => c[3]);
        for (const name of (reducedMotion ? passed.slice(-1) : passed).filter(Boolean)) music.cue(name);
        was = now;
      },
      onComplete: () => {
        playing = null;
        stop = to;
        showHint(to < STOPS.length - 1);
        music.nudge(); // (a computer's guest who only scrolls hasn't heard it yet)
        then?.();
      },
    });
    if (reducedMotion) run.to(tl, { time: STOPS[to], duration: 0.01 });
    else if (dir > 0) for (const [t, d, ease] of LEGS[stop]) run.to(tl, { time: t, duration: d, ease });
    // Back a step: the same part in reverse, a little quicker, and at an even pace like
    // the way forward. (Easing the whole way back rushed the walk out of the courtyard at
    // twice its forward speed in the middle.)
    else run.to(tl, { time: STOPS[to], duration: Math.max(1.6, 0.6 * LEGS[to].reduce((s, leg) => s + leg[1], 0)), ease: 'none' });
    playing = run;
    return true;
  }
  // straight to a stop (the studio's buttons, and the visual checks)
  function jump(to) {
    playing?.kill();
    playing = null;
    stop = to;
    tl.time(STOPS[to]);
    showHint(to < STOPS.length - 1, true);
  }

  // A scroll is a gesture, not a distance: each one plays at most one step, and the
  // rest of it (a trackpad's long tail of momentum, or a scroll while a step plays) is
  // spent, so it never runs on into the next step.
  let lastWheel = 0;
  let spent = false;
  let sum = 0;
  addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheel > 240) {
        spent = false;
        sum = 0;
      }
      lastWheel = now;
      if (spent) return;
      sum += e.deltaY;
      if (Math.abs(sum) < 24) return;
      spent = true;
      guest();
      go(Math.sign(sum));
    },
    { passive: false },
  );
  // a swipe: one step each, up for the next, down to go back
  let touchY = null;
  addEventListener('touchstart', (e) => (touchY = e.touches.length === 1 ? e.touches[0].clientY : null), { passive: true });
  addEventListener(
    'touchmove',
    (e) => {
      if (e.cancelable) e.preventDefault(); // no page scroll, no pull to refresh
      if (touchY === null) return;
      const dy = touchY - e.touches[0].clientY;
      if (Math.abs(dy) < 36) return;
      touchY = null;
      guest();
      go(Math.sign(dy));
    },
    { passive: false },
  );
  addEventListener('touchend', () => (touchY = null), { passive: true });
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('a, button')) return; // their own keys
    const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    guest();
    go(dir);
  });

  // The studio can replay the opening or jump to the card. A guest's own scroll always
  // takes over from the replay.
  let auto = null;
  function guest() {
    auto?.kill();
    auto = null;
  }
  function replay() {
    guest();
    jump(0);
    const next = () => {
      auto = null;
      if (stop < STOPS.length - 1) go(1, () => (auto = gsap.delayedCall(1.2, next)));
    };
    auto = gsap.delayedCall(0.9, next);
  }
  let shownHand = data.nameFont;
  listenToStudio((msg) => {
    if (msg.type === 'invite:data' && msg.data?.couple) {
      data = msg.data;
      L = { ...LABELS, ...data.labels };
      days = fillCard(data, L);
      showCount();
      placeCard();
      // new names on the welcome may need a new size
      if (gated && loader.classList.contains('welcome')) fitGreet();
      // and a new hand, chosen in the studio, is measured again once it has arrived
      const hand = data.nameFont;
      const newHand = hand !== shownHand;
      shownHand = hand;
      useNameFont(hand).then(() => {
        if (hand !== data.nameFont) return; // (another was chosen meanwhile)
        placeCard();
        if (gated && loader.classList.contains('welcome')) fitGreet();
        // the names must be in view to judge a hand: past the welcome, that's the card
        else if (newHand) {
          guest();
          jump(STOPS.length - 1);
        }
      });
    } else if (msg.type === 'invite:play') {
      open(false);
      replay();
    } else if (msg.type === 'invite:goto') {
      open(false); // asking for a place in the story lifts the welcome off it
      guest();
      jump(msg.to === 'start' ? 0 : STOPS.length - 1);
    }
  });
  // For the visual checks and the film capture: any point of the story, 0 to 1.
  window.__seek = (p) => {
    guest();
    playing?.kill();
    playing = null;
    tl.time(p * 100);
    stop = Math.max(0, STOPS.findLastIndex((s) => s <= p * 100 + 1e-6));
    showHint(STOPS.slice(0, -1).some((s) => Math.abs(s - p * 100) < 0.01), true);
  };

  document.body.classList.add('ready');
  tellStudio({ type: 'invite:ready' });
  // A guest is welcomed and opens the invitation with a tap, which starts the music with
  // it (owner's brief). The studio's preview welcomes too (owner's report: it skipped the
  // rings and the welcome that the same page shows in its own tab), so what a customer
  // checks is what their guests see. Only the checks and film capture, which drive a
  // browser by script, open straight onto the story. ?gate=1 or 0 says which to do.
  const loader = $('#loader');
  const open = (byGuest) => {
    if (!gated && loader.classList.contains('done')) return;
    gated = false;
    if (byGuest) music.wake(); // inside the guest's own tap, click or key
    loader.classList.add('done');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#b3dbef');
    settling.play();
  };
  const welcome = params.get('gate') === '1' || (params.get('gate') !== '0' && !navigator.webdriver);
  loaded(1);
  if (!welcome) {
    loader.classList.add('drawn');
    return open(false);
  }
  gated = true;
  // the rings finish drawing (never faster than they can be seen to), the diamonds
  // settle on them, and the welcome is written in
  await Promise.race([window.__drawn, new Promise((r) => setTimeout(r, 4000))]);
  loader.classList.add('drawn');
  await new Promise((r) => setTimeout(r, reducedMotion ? 0 : 450));
  // the rings glide up to make room as the names are written beneath them
  const emblem = $('.emblem');
  const from = emblem.getBoundingClientRect().top;
  loader.classList.add('welcome');
  fitGreet();
  addEventListener('resize', fitGreet);
  const by = from - emblem.getBoundingClientRect().top;
  if (by && !reducedMotion) emblem.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 950, easing: 'cubic-bezier(.3, .7, .2, 1)' });
  loader.setAttribute('role', 'dialog');
  loader.setAttribute('aria-modal', 'true');
  loader.setAttribute('aria-label', document.title);
  // a tap anywhere on the welcome opens it, the button or not; so does Enter, Space or
  // an arrow down (a scroll can't: a browser won't start sound for one)
  loader.addEventListener('click', () => open(true));
  addEventListener('keydown', (e) => {
    if (gated && ['Enter', ' ', 'ArrowDown', 'PageDown'].includes(e.key)) {
      e.preventDefault();
      open(true);
    }
  });
}

boot().catch((err) => {
  console.error(err);
  const loader = $('#loader');
  loader.classList.add('failed');
  loader.textContent = 'Sorry, this invitation could not be loaded. Please try again.';
});
