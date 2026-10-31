// Builds the invitation pages from invite.json and moves between them.
// Customer text is only ever set with textContent, never as HTML.
import { gsap } from 'gsap';

export const LABELS = {
  title: 'Wedding Invitation',
  tapToOpen: 'Tap to open',
  scroll: 'Scroll',
  again: 'From the top',
  and: '&',
  together: 'Together with their families',
  saveTheDate: 'Save the date',
  celebrations: 'Celebrations',
  venue: 'The Venue',
  directions: 'Get directions',
  countdown: 'Counting down to forever',
  days: 'Days',
  hours: 'Hours',
  minutes: 'Minutes',
  seconds: 'Seconds',
  begun: 'The celebrations have begun',
  moments: 'Our Moments',
  rsvp: 'RSVP',
  rsvpTitle: 'Will you join us?',
  rsvpBy: 'Kindly respond by',
  yourName: 'Your name',
  namePlaceholder: 'Type your name',
  attending: 'Joyfully attending',
  declining: 'Regretfully declining',
  guests: 'Guests',
  wishes: 'A blessing for the couple',
  wishesPlaceholder: 'Optional',
  send: 'Send',
  needName: 'Please add your name',
  needChoice: 'Please choose an option',
  thanks: 'Thank you!',
  thanksYes: "We can't wait to celebrate with you.",
  thanksNo: 'You will be missed. Thank you for your blessings.',
  addToCalendar: 'Add to calendar',
  share: 'Share',
  shareText: 'You are invited to our wedding',
  madeWith: 'Made with love',
};

export const ICON = {
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/></svg>',
  music: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/></svg>',
};

const PLAQUE = ['0 0 240 64', 'M22 4H218Q222 21 236 32Q222 43 218 60H22Q18 43 4 32Q18 21 22 4Z', 'M27 10H213Q216.5 24 227 32Q216.5 40 213 54H27Q23.5 40 13 32Q23.5 24 27 10Z'];
const CARTOUCHE = ['0 0 200 250', 'M46 5H154Q158 27 195 33V217Q158 223 154 245H46Q42 223 5 217V33Q42 27 46 5Z', 'M52 15H148Q153 35 185 41V209Q153 215 148 235H52Q47 215 15 209V41Q47 35 52 15Z'];
const frameSvg = ([vb, d, dIn]) =>
  `<svg class="frame" viewBox="${vb}" preserveAspectRatio="none" aria-hidden="true"><path class="f-fill" d="${d}"/><path class="f-line" d="${d}"/><path class="f-line thin" d="${dIn}"/></svg>`;

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null && text !== '') n.textContent = text;
  return n;
};

export function firstGrapheme(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (window.Intl?.Segmenter) return new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)[Symbol.iterator]().next().value.segment;
  return Array.from(s)[0];
}

function when(iso, d) {
  const date = new Date(iso);
  const f = (o) => new Intl.DateTimeFormat(d.locale || 'en-IN', { timeZone: d.timezone || 'Asia/Kolkata', ...o }).format(date);
  return {
    date,
    day: f({ day: '2-digit' }),
    month: f({ month: 'long' }),
    year: f({ year: 'numeric' }),
    weekday: f({ weekday: 'long' }),
    time: f({ hour: 'numeric', minute: '2-digit' }),
    short: f({ day: 'numeric', month: 'short' }),
    dayMonth: f({ day: 'numeric', month: 'long' }),
    long: f({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

function page(kind) {
  const section = el('section', `sec sec-${kind}`);
  const stack = el('div', 'stack');
  section.append(stack);
  return { el: section, stack, kind };
}

function plaque(text, small) {
  const p = el('div', small ? 'plaque plaque-sm r' : 'plaque r');
  p.innerHTML = frameSvg(PLAQUE);
  p.append(el('span', null, text));
  return p;
}

function rule() {
  const r = el('div', 'rule r');
  r.append(el('i'));
  return r;
}

// Latin names are split into letters for the reveal; other scripts stay whole so
// their letters keep joining correctly.
const LATIN = /^[\p{Script=Latin}\p{Zs}.'’-]+$/u;

function nameSpan(name, letters) {
  const s = el('span', 'nm');
  if (letters && LATIN.test(name)) for (const ch of name) s.append(el('span', 'ch', ch === ' ' ? ' ' : ch));
  else {
    s.textContent = name;
    s.classList.add('foil');
  }
  return s;
}

function namesLine(d, L, cls, letters) {
  const n = el('h1', cls);
  n.append(nameSpan(d.couple[0].name, letters), el('span', 'amp', L.and), nameSpan(d.couple[1].name, letters));
  return n;
}

function namesPage(d, L) {
  const p = page('names');
  const k = p.stack;
  const line = namesLine(d, L, 'names r', true);
  if (d.invocation) k.append(el('p', 'invoke r', d.invocation));
  k.append(el('p', 'eyebrow r', L.together), line, rule());
  p.onShow = () => {
    const chars = line.querySelectorAll('.ch');
    if (!chars.length) return;
    gsap.fromTo(
      chars,
      { opacity: 0, yPercent: 55, rotateX: -75 },
      {
        opacity: 1,
        yPercent: 0,
        rotateX: 0,
        duration: 0.9,
        stagger: 0.05,
        delay: 0.3,
        ease: 'power3.out',
        onComplete: () =>
          line.querySelectorAll('.nm').forEach((nm) => {
            nm.textContent = nm.textContent;
            nm.classList.add('foil');
          }),
      },
    );
  };
  if (d.message) k.append(el('p', 'lead r', d.message));
  if (d.couple.some((c) => c.parents)) {
    const fam = el('div', 'families r');
    d.couple.forEach((c, i) => {
      if (i) fam.append(el('i', 'vr'));
      const col = el('div', 'fam');
      col.append(el('span', 'rel', c.relation), el('span', 'who', c.parents));
      fam.append(col);
    });
    k.append(fam);
  }
  return p;
}

function datePage(d, L) {
  const p = page('date');
  const w = when(d.main.date, d);
  const card = el('div', 'cartouche r');
  card.innerHTML = frameSvg(CARTOUCHE);
  const inner = el('div', 'cartouche-in');
  inner.append(el('span', 'c-day lp', w.day), el('span', 'c-month', w.month), el('i', 'c-dot'), el('span', 'c-year', w.year));
  card.append(inner);
  const tags = el('div', 'tags r');
  for (const t of [w.weekday, w.time]) {
    const tag = el('span', 'tag');
    tag.innerHTML = frameSvg(PLAQUE);
    tag.append(el('span', null, t));
    tags.append(tag);
  }
  p.stack.append(el('p', 'eyebrow r', L.saveTheDate), card, tags);
  if (d.main.label) p.stack.append(el('p', 'note r', d.main.label));
  return p;
}

function eventsPage(d, L) {
  const p = page('events');
  const list = el('ol', 'events');
  for (const ev of d.events) {
    const w = when(ev.date, d);
    const item = el('li', 'ev r');
    item.append(el('span', 'ev-when', `${w.short} · ${w.time}`), el('span', 'ev-name', ev.name));
    if (ev.venue) item.append(el('span', 'ev-where', ev.venue));
    if (ev.note) item.append(el('span', 'ev-note', ev.note));
    list.append(item);
  }
  p.stack.append(plaque(L.celebrations), list);
  return p;
}

function venuePage(d, L) {
  const v = d.venue;
  const p = page('venue');
  const query = v.mapQuery || [v.name, v.address].filter(Boolean).join(', ');
  const map = el('div', 'map r');
  map.innerHTML = ICON.pin;
  p.stack.append(plaque(L.venue), map, plaque(v.name, true));
  if (v.address) p.stack.append(el('p', 'addr r', v.address));
  const go = el('a', 'btn r');
  go.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
  go.target = '_blank';
  go.rel = 'noopener';
  go.innerHTML = ICON.pin;
  go.append(el('span', null, L.directions));
  p.stack.append(go);
  // The map is heavy, so it only loads once a guest reaches this page.
  p.onShow = () => {
    if (map.querySelector('iframe')) return;
    const f = document.createElement('iframe');
    f.title = v.name;
    f.loading = 'lazy';
    f.referrerPolicy = 'no-referrer-when-downgrade';
    f.src = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=15&output=embed`;
    map.append(f);
  };
  return p;
}

function countdownPage(d, L) {
  const p = page('countdown');
  const days = el('div', 'cd-days lp r');
  const daysLabel = el('p', 'cd-label r', L.days);
  const row = el('div', 'cd-row r');
  const cells = [L.hours, L.minutes, L.seconds].map((label) => {
    const c = el('div', 'cd-cell');
    const b = el('b');
    c.append(b, el('span', null, label));
    row.append(c);
    return b;
  });
  p.stack.append(el('p', 'eyebrow r', L.countdown), rule(), days, daysLabel, row);
  if (d.quote) p.stack.append(el('p', 'quote r', d.quote));
  const target = new Date(d.main.date).getTime();
  const pad = (n) => String(n).padStart(2, '0');
  // Each changed digit flips in.
  const put = (node, text, flip) => {
    if (node.textContent === String(text)) return;
    node.textContent = text;
    if (flip) gsap.fromTo(node, { yPercent: -40, opacity: 0.2 }, { yPercent: 0, opacity: 1, duration: 0.45, ease: 'power2.out' });
  };
  function tick(flip) {
    const ms = Math.max(0, target - Date.now());
    if (!ms) {
      days.textContent = '♥';
      daysLabel.textContent = L.begun;
      row.hidden = true;
      return;
    }
    const s = Math.floor(ms / 1000);
    put(days, Math.floor(s / 86400), flip);
    put(cells[0], pad(Math.floor(s / 3600) % 24), flip);
    put(cells[1], pad(Math.floor(s / 60) % 60), flip);
    put(cells[2], pad(s % 60), flip);
  }
  let timer = 0;
  tick();
  p.onShow = () => {
    tick();
    clearInterval(timer);
    timer = setInterval(() => tick(true), 1000);
  };
  p.onHide = () => clearInterval(timer);
  return p;
}

function galleryPage(d, L) {
  const photos = (d.photos || []).map((x) => (typeof x === 'string' ? { src: x } : x)).filter((x) => x?.src);
  if (!photos.length) return null;
  const p = page('gallery');
  const frame = el('div', 'photo r');
  const dots = el('div', 'dots r');
  const imgs = photos.map((ph, i) => {
    const im = el('img', i ? '' : 'on');
    im.alt = ph.alt || '';
    im.decoding = 'async';
    frame.append(im);
    dots.append(el('i', i ? '' : 'on'));
    return im;
  });
  p.stack.append(plaque(L.moments), frame);
  if (photos.length > 1) p.stack.append(dots);
  let at = 0;
  let timer = 0;
  const show = (n) => {
    imgs[at].classList.remove('on');
    dots.children[at].classList.remove('on');
    at = n;
    imgs[at].classList.add('on');
    dots.children[at].classList.add('on');
  };
  frame.addEventListener('click', () => show((at + 1) % imgs.length));
  p.onShow = () => {
    imgs.forEach((im, i) => {
      if (!im.src) im.src = photos[i].src;
    });
    clearInterval(timer);
    if (imgs.length > 1) timer = setInterval(() => show((at + 1) % imgs.length), 3800);
  };
  p.onHide = () => clearInterval(timer);
  return p;
}

async function saveRsvp(d, reply) {
  // Until the platform backend exists, a reply without an endpoint stays on this device.
  if (d.rsvp.endpoint) {
    try {
      const res = await fetch(d.rsvp.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(reply) });
      if (res.ok) return;
    } catch {
      // keep a local copy below
    }
  }
  try {
    localStorage.setItem('rsvp', JSON.stringify(reply));
  } catch {
    // storage can be unavailable in private modes
  }
}

function rsvpPage(d, L, hooks) {
  if (!d.rsvp?.enabled) return null;
  const p = page('rsvp');
  const k = p.stack;
  k.append(plaque(L.rsvp), el('h2', 'h2 lp r', L.rsvpTitle));
  if (d.rsvp.by) k.append(el('p', 'sub r', `${L.rsvpBy} ${when(`${d.rsvp.by}T12:00:00`, d).dayMonth}`));

  const form = el('form', 'form r');
  form.noValidate = true;
  const nameField = el('label', 'field');
  const name = el('input', 'input');
  name.name = 'name';
  name.autocomplete = 'name';
  name.placeholder = L.namePlaceholder;
  name.maxLength = 80;
  nameField.append(el('span', 'lbl', L.yourName), name);

  const choices = el('div', 'choices');
  for (const [value, text] of [['yes', L.attending], ['no', L.declining]]) {
    const lab = el('label', 'choice');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'attending';
    radio.value = value;
    lab.append(radio, el('span', null, text));
    choices.append(lab);
  }

  const guests = el('div', 'field guests');
  const stepper = el('div', 'stepper');
  const minus = el('button', null, '−');
  const plus = el('button', null, '+');
  const out = el('output', null, '1');
  minus.type = plus.type = 'button';
  minus.setAttribute('aria-label', 'Fewer guests');
  plus.setAttribute('aria-label', 'More guests');
  stepper.append(minus, out, plus);
  guests.append(el('span', 'lbl', L.guests), stepper);
  let count = 1;
  const max = d.rsvp.maxGuests || 10;
  minus.addEventListener('click', () => (out.textContent = count = Math.max(1, count - 1)));
  plus.addEventListener('click', () => (out.textContent = count = Math.min(max, count + 1)));

  const wishField = el('label', 'field');
  const wish = el('textarea', 'input');
  wish.rows = 2;
  wish.maxLength = 300;
  wish.placeholder = L.wishesPlaceholder;
  wishField.append(el('span', 'lbl', L.wishes), wish);

  const err = el('p', 'err');
  err.setAttribute('role', 'alert');
  const send = el('button', 'btn');
  send.type = 'submit';
  send.append(el('span', null, L.send));
  form.append(nameField, choices, guests, wishField, err, send);
  form.addEventListener('change', () => guests.classList.toggle('off', form.elements.attending.value === 'no'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const choice = form.elements.attending.value;
    if (!name.value.trim()) {
      err.textContent = L.needName;
      name.focus();
      return;
    }
    if (!choice) {
      err.textContent = L.needChoice;
      return;
    }
    err.textContent = '';
    send.disabled = true;
    const reply = { name: name.value.trim(), attending: choice === 'yes', guests: choice === 'yes' ? count : 0, wishes: wish.value.trim(), at: new Date().toISOString() };
    await saveRsvp(d, reply);
    if (reply.attending) hooks.celebrate?.();
    const done = el('div', 'thanks');
    done.append(el('p', 'h2 lp', L.thanks), el('p', 'sub', reply.attending ? L.thanksYes : L.thanksNo));
    gsap.to(form, {
      opacity: 0,
      duration: 0.3,
      onComplete: () => {
        form.replaceWith(done);
        gsap.from(done, { opacity: 0, y: 10, duration: 0.6 });
      },
    });
  });
  k.append(form);
  return p;
}

function calendarFile(d, L) {
  const start = new Date(d.main.date);
  const end = new Date(start.getTime() + (d.main.hours || 4) * 3600e3);
  const stamp = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s) => String(s || '').replace(/[\\,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
  const v = d.venue || {};
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wedding Invitation//EN',
    'BEGIN:VEVENT',
    `UID:${stamp(start)}-${Math.random().toString(36).slice(2)}@invitation`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(`${d.couple[0].name} ${L.and} ${d.couple[1].name}`)}`,
    `LOCATION:${esc([v.name, v.address].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${esc(location.href)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar' });
}

function finalePage(d, L, initials, hooks) {
  const p = page('finale');
  const k = p.stack;
  const mono = el('div', 'mono r');
  mono.append(el('span', null, initials[0]), el('i', null, '&'), el('span', null, initials[1]));
  k.append(mono, namesLine(d, L, 'names names-sm r', false), el('p', 'date-line r', when(d.main.date, d).long), rule());
  p.onShow = () => setTimeout(() => hooks.celebrate?.(), 500);
  if (d.closing) k.append(el('p', 'lead r', d.closing));
  if (d.families) k.append(el('p', 'sign r', d.families));

  const actions = el('div', 'actions r');
  const cal = el('button', 'btn');
  cal.type = 'button';
  cal.innerHTML = ICON.calendar;
  cal.append(el('span', null, L.addToCalendar));
  cal.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(calendarFile(d, L));
    a.download = 'wedding.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  const share = el('button', 'btn');
  share.type = 'button';
  share.innerHTML = ICON.share;
  share.append(el('span', null, L.share));
  share.addEventListener('click', async () => {
    const text = `${L.shareText} · ${d.couple[0].name} ${L.and} ${d.couple[1].name}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, text, url: location.href });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${location.href}`)}`, '_blank', 'noopener');
  });
  actions.append(cal, share);
  k.append(actions);
  if (d.brand?.name) k.append(el('p', 'brand r', `${L.madeWith} · ${d.brand.name}`));
  return p;
}

export function buildPages(root, d, L, initials, hooks = {}) {
  const pages = [
    namesPage(d, L),
    datePage(d, L),
    d.events?.length ? eventsPage(d, L) : null,
    d.venue ? venuePage(d, L) : null,
    countdownPage(d, L),
    galleryPage(d, L),
    rsvpPage(d, L, hooks),
    finalePage(d, L, initials, hooks),
  ].filter(Boolean);
  for (const p of pages) root.append(p.el);
  return pages;
}

// Turns pages in step with the camera: the old page rushes past as we fly through
// its arch, the new one settles in as we arrive. travel() starts the flight and
// returns its length in seconds.
export function createNav(pages, { travel, onChange, reduced, lite }) {
  let index = -1;
  let lockUntil = 0;
  const soft = !(reduced || lite);
  function go(n) {
    const now = performance.now();
    if (n < 0 || n >= pages.length || n === index || now < lockUntil) return false;
    const dir = n > index ? 1 : -1;
    const prev = pages[index];
    const next = pages[n];
    const flight = prev ? travel?.(n, dir) || 0 : 0;
    const showAt = prev ? Math.max(0.3, flight * 0.58) : 0;
    lockUntil = now + Math.max(showAt + 0.5, 0.8) * 1000;
    const tl = gsap.timeline();
    if (prev) {
      prev.onHide?.();
      const out = reduced ? { opacity: 0, duration: 0.25 } : { opacity: 0, scale: dir > 0 ? 1.18 : 0.86, duration: 0.45, ease: 'power2.in', ...(soft && { filter: 'blur(6px)' }) };
      tl.to(prev.el, { ...out, overwrite: true }, 0);
      tl.add(() => prev.el.classList.remove('on'), out.duration + 0.01);
    }
    tl.add(() => {
      gsap.set(next.el, { opacity: 1, scale: 1, clearProps: 'filter' });
      next.el.classList.add('on');
      next.el.scrollTop = 0;
      next.onShow?.();
    }, showAt);
    if (!reduced) tl.fromTo(next.el, { scale: dir > 0 ? 0.92 : 1.08 }, { scale: 1, duration: 1.3, ease: 'power3.out' }, showAt);
    tl.fromTo(
      next.el.querySelectorAll('.r'),
      { opacity: 0, y: reduced ? 0 : 14 * dir, ...(soft && { filter: 'blur(6px)' }) },
      { opacity: 1, y: 0, duration: reduced ? 0.3 : 0.9, stagger: 0.07, ease: 'power3.out', overwrite: true, ...(soft && { filter: 'blur(0px)', clearProps: 'filter' }) },
      showAt,
    );
    index = n;
    onChange?.(index, dir);
    return true;
  }
  return {
    go,
    next: () => go(index + 1),
    prev: () => go(index - 1),
    get index() {
      return index;
    },
  };
}
