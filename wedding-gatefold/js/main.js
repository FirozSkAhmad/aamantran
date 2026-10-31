// Boots the invitation: loads the couple's details, builds the 3D world (or a
// flat card if 3D is unavailable), keeps the pages inside the arch and wires input.
import { gsap } from 'gsap';
import { THEMES } from './themes.js';
import { buildPages, createNav, firstGrapheme, LABELS, ICON } from './sections.js';
import { windowFrame, archSvgPath } from './arch.js';
import { loadInvite, listenToStudio, tellStudio, inStudio } from '/shared/invite-source.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function deviceTier() {
  if (params.get('tier')) return params.get('tier');
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  return cores <= 4 || memory <= 3 ? 'low' : 'high';
}

function applyTheme(t) {
  const vars = { paper: '--paper', lace: '--lace', ink: '--ink', inkSoft: '--ink-soft', accent: '--accent', plaque: '--plaque', shine: '--shine', hi: '--hi', lo: '--lo' };
  const s = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) if (t[k]) s.setProperty(v, t[k]);
  $('meta[name="theme-color"]').content = t.paper;
}

function themeOf(data) {
  const forced = THEMES[params.get('theme')] ? params.get('theme') : null;
  return { ...(THEMES[forced || data.theme?.preset] || THEMES.blush), ...(forced ? {} : data.theme?.colors) };
}

async function boot() {
  let data = await loadInvite();
  const theme = themeOf(data);
  applyTheme(theme);

  let L = { ...LABELS, ...data.labels };
  const initials = data.couple.map((c) => firstGrapheme(c.name));
  const titles = () => {
    const [a, b] = data.couple.map((c) => c.name);
    document.title = `${a} ${L.and} ${b} · ${L.title}`;
    $('.cover-names').textContent = `${a} ${L.and} ${b}`;
    $('.cover-hint').textContent = L.tapToOpen;
  };
  titles();
  $('.loader-mono').textContent = `${initials[0]} & ${initials[1]}`;

  // The seal's initials are drawn with these fonts, so wait for them (but not forever).
  await Promise.race([Promise.all([document.fonts.load('500 64px "Cormorant Garamond"'), document.fonts.load('italic 400 64px "Cormorant Garamond"')]), wait(2500)]).catch(() => {});

  const tier = deviceTier();
  let world = null;
  const hooks = { celebrate: () => world?.celebrate() };
  let pages = buildPages($('#sections'), data, L, initials, hooks);
  const layer = $('#layer');
  const nextBtn = $('#next');
  const setNext = (last) => {
    nextBtn.replaceChildren();
    const label = document.createElement('span');
    label.textContent = last ? L.again : L.scroll;
    nextBtn.append(label);
    nextBtn.insertAdjacentHTML('beforeend', last ? ICON.up : ICON.down);
  };
  setNext(false);

  if (params.get('flat') !== '1') {
    try {
      const { createWorld } = await import('./world.js');
      world = await createWorld($('#gl'), {
        theme,
        tier,
        initials,
        reducedMotion,
        pages: pages.length,
        size: { w: innerWidth, h: innerHeight },
        // keep the pages glued to their arch while the camera drifts
        onDrift: (x, y) => (layer.style.transform = `translate3d(${(-x * innerHeight).toFixed(2)}px, ${(y * innerHeight).toFixed(2)}px, 0)`),
      });
    } catch (err) {
      console.warn('3D unavailable, showing the flat card instead.', err);
      world = null;
    }
  }
  if (!world) document.body.classList.add('flat');

  const navOptions = {
    reduced: reducedMotion,
    lite: tier === 'low',
    travel: (i, dir) => (world ? world.goTo(i + 1, dir) : 0),
    onChange: (i) => setNext(i === pages.length - 1),
  };
  let nav = createNav(pages, navOptions);

  function layout() {
    const vw = innerWidth;
    const vh = innerHeight;
    const f = world ? world.layout(vw, vh) : windowFrame(vw / vh);
    const c = f.content;
    const w = (c.x1 - c.x0) * vh;
    const h = (c.y1 - c.y0) * vh;
    const s = document.documentElement.style;
    s.setProperty('--sx', `${vw / 2 + c.x0 * vh}px`);
    s.setProperty('--sy', `${vh / 2 - c.y1 * vh}px`);
    s.setProperty('--sw', `${w}px`);
    s.setProperty('--sh', `${h}px`);
    s.setProperty('--py', `${vh / 2 - f.pillY * vh}px`);
    s.setProperty('--u', `${Math.max(2.6, Math.min(w / 74, h / 122))}px`);
    if (!world) {
      const svg = $('#arch-flat');
      svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
      svg.querySelector('path').setAttribute('d', archSvgPath(f, vw, vh));
    }
  }
  layout();
  let raf = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(layout);
  });

  addEventListener('pointermove', (e) => world?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
  addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    world?.setPointer(clamp(e.gamma / 25, -1, 1), clamp((e.beta - 45) / 25, -1, 1));
  });

  const musicBtn = $('#music');
  musicBtn.innerHTML = ICON.music;
  let audio = null;
  if (data.music?.src) {
    audio = new Audio(data.music.src);
    audio.loop = true;
    audio.volume = 0.6;
    audio.addEventListener('play', () => musicBtn.classList.add('on'));
    audio.addEventListener('pause', () => musicBtn.classList.remove('on'));
    musicBtn.addEventListener('click', () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
  }

  let opened = false;
  let opening = null;
  function open() {
    opening ||= (async () => {
      opened = true;
      document.body.classList.add('opened');
      audio?.play().catch(() => {});
      gsap.to('#cover', { opacity: 0, duration: 0.5, ease: 'power1.out' });
      if (world) await world.open();
      nav.go(0);
      nextBtn.hidden = false;
      gsap.fromTo(nextBtn, { opacity: 0 }, { opacity: 1, duration: 0.8, delay: 0.8 });
      if (audio) {
        musicBtn.hidden = false;
        gsap.fromTo(musicBtn, { opacity: 0 }, { opacity: 1, duration: 0.8, delay: 1 });
      }
    })();
    return opening;
  }

  nextBtn.addEventListener('click', () => (nav.index === pages.length - 1 ? nav.go(0) : nav.next()));
  addEventListener('pointerup', (e) => {
    if (!opened && e.button === 0) open();
  });
  // A little shimmer wherever a guest touches the paper.
  addEventListener('pointerdown', (e) => {
    if (opened && !e.target.closest('button, a, input, textarea, label, .map')) world?.sparkle(e.clientX, e.clientY);
  });

  // A page taller than its arch scrolls first; only at its edge do we turn the page.
  const scrollable = (dir) => {
    const pg = $('.sec.on');
    if (!pg || pg.scrollHeight <= pg.clientHeight + 2) return false;
    return dir > 0 ? pg.scrollTop + pg.clientHeight < pg.scrollHeight - 2 : pg.scrollTop > 2;
  };

  let wheelSum = 0;
  let wheelHeld = false;
  let wheelQuiet = 0;
  addEventListener(
    'wheel',
    (e) => {
      if (!opened) return;
      const dir = Math.sign(e.deltaY);
      if (!dir || scrollable(dir)) return;
      clearTimeout(wheelQuiet);
      wheelQuiet = setTimeout(() => {
        wheelHeld = false;
        wheelSum = 0;
      }, 220);
      if (wheelHeld) return;
      wheelSum += e.deltaY;
      if (Math.abs(wheelSum) > 50) {
        wheelHeld = true;
        wheelSum = 0;
        if (dir > 0) nav.next();
        else nav.prev();
      }
    },
    { passive: true },
  );

  let touch = null;
  addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      touch = { x: t.clientX, y: t.clientY, target: e.target, down: scrollable(1), up: scrollable(-1) };
    },
    { passive: true },
  );
  addEventListener(
    'touchend',
    (e) => {
      const start = touch;
      touch = null;
      if (!opened || !start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = start.y - t.clientY;
      if (Math.abs(dy) < 45 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
      if (start.target.closest?.('input, textarea')) return;
      if (dy > 0 ? start.down : start.up) return;
      if (dy > 0) nav.next();
      else nav.prev();
    },
    { passive: true },
  );

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea')) return;
    if (!opened) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
      return;
    }
    const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    if (scrollable(dir)) {
      const pg = $('.sec.on');
      pg.scrollBy({ top: dir * pg.clientHeight * 0.6, behavior: reducedMotion ? 'auto' : 'smooth' });
    } else if (dir > 0) nav.next();
    else nav.prev();
  });

  // In the studio the details change while the customer types. Words are rebuilt in
  // place; a new theme, new initials on the seal or a different number of pages
  // need a fresh 3D world, so the page reloads and asks the studio again.
  const pageIndex = (kind) => Math.max(0, pages.findIndex((p) => p.kind === kind));
  // a page turn is refused while the previous one is still settling, so try again shortly
  function goWhenFree(i, tries = 40) {
    if (nav.index === i || nav.go(i) || tries <= 0) return;
    setTimeout(() => goWhenFree(i, tries - 1), 100);
  }
  async function show(kind) {
    await open();
    goWhenFree(pageIndex(kind));
  }
  listenToStudio((msg) => {
    if (msg.type === 'invite:data' && msg.data?.couple) {
      const next = msg.data;
      const nextInitials = next.couple.map((c) => firstGrapheme(c.name));
      const sameWorld = JSON.stringify(themeOf(next)) === JSON.stringify(theme) && nextInitials.join() === initials.join();
      const nextPages = buildPages(document.createElement('div'), next, { ...LABELS, ...next.labels }, nextInitials, hooks);
      if (!sameWorld || nextPages.length !== pages.length) {
        location.reload();
        return;
      }
      data = next;
      L = { ...LABELS, ...data.labels };
      titles();
      const at = Math.max(0, nav.index);
      pages.forEach((p) => p.onHide?.());
      $('#sections').replaceChildren();
      pages = buildPages($('#sections'), data, L, initials, hooks);
      nav = createNav(pages, navOptions);
      if (opened) {
        nav.go(at); // the camera is already at this page's arch
        goWhenFree(msg.show ? pageIndex(msg.show) : at);
      }
    } else if (msg.type === 'invite:show') show(msg.page);
  });

  $('#loader').classList.add('done');
  document.body.classList.add('ready');
  tellStudio({ type: 'invite:ready' });
  if (inStudio) setTimeout(open, 700);
}

boot().catch((err) => {
  console.error(err);
  const loader = $('#loader');
  loader.classList.add('failed');
  loader.textContent = 'Sorry, this invitation could not be loaded. Please try again.';
});
