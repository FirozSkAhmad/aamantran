// Studio: the customer types their details and watches their own invitation change
// in a phone-sized preview, opens it on their real phone with a QR code, and
// publishes it at a link of their own.
import { $, $$, el, debounce, loadCatalog } from './dom.js';
import { drawQR, onPhone, phoneOrigin } from './qr.js';
import { config, currentUser, signInInto, signOut } from './auth.js';
import { NAME_FONTS, nameFont, loadAllNameFonts } from '/shared/name-fonts.js';

const params = new URLSearchParams(location.search);
const IST = '+05:30'; // every date is entered and shown in India time
const narrow = matchMedia('(max-width: 860px)');
const onThisComputer = ['localhost', '127.0.0.1'].includes(location.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname);
const store = {
  get: (k) => {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // private browsing: the studio still works, it just won't remember
    }
  },
  drop: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // nothing to forget
    }
  },
};

// --- the form for each design ---------------------------------------------------
// `page` is the part of the invitation a group appears in, so the preview can go
// there while it's being edited.
const field = (key, label, opts = {}) => ({ key, label, ...opts });
const FORMS = {
  'engagement-palace': [
    {
      legend: 'Your names',
      page: 'welcome', // the names are on the welcome too, so it stays up while they're typed
      items: [
        field('intro', 'Line above your names', { max: 50, hint: 'Optional. For example: Together with their families' }),
        { row: [field('couple.0', 'First name', { max: 24, required: true }), field('couple.1', 'Second name', { max: 24, required: true })], amp: true },
        { kind: 'font', key: 'nameFont', label: 'How your names are written' },
        field('headline', 'Line under your names', { max: 40 }),
      ],
    },
    { legend: 'When', items: [{ kind: 'when', key: 'date', required: true, optionalTime: true }] },
    {
      legend: 'Where',
      items: [
        field('venue.name', 'Venue', { max: 60 }),
        field('venue.city', 'City', { max: 40 }),
        field('venue.map', 'Google Maps link or address', { max: 600, hint: 'For the Directions button. In Google Maps, open the venue and tap Share, then Copy link. Or type the full address.' }),
      ],
    },
    { legend: 'Closing', items: [field('closing', 'A line for your guests', { kind: 'textarea', max: 90, hint: 'Optional. Leave it empty to hide it.' })] },
  ],
  'wedding-gatefold': [
    { legend: 'Colour', page: 'names', items: [{ kind: 'theme', key: 'theme.preset' }] },
    { legend: 'Your names', page: 'names', items: [{ row: [field('couple.0.name', 'First name', { max: 24, required: true }), field('couple.1.name', 'Second name', { max: 24, required: true })], amp: true }] },
    {
      legend: 'Families',
      page: 'names',
      items: [
        { row: [field('couple.0.relation', 'First family', { max: 24, placeholder: 'Daughter of' }), field('couple.0.parents', 'Parents', { max: 70 })], cols: '2fr 3fr' },
        { row: [field('couple.1.relation', 'Second family', { max: 24, placeholder: 'Son of' }), field('couple.1.parents', 'Parents', { max: 70 })], cols: '2fr 3fr' },
      ],
    },
    { legend: 'Opening words', page: 'names', items: [field('invocation', 'Blessing at the top', { max: 40, hint: 'Optional, in any language. For example ॥ शुभ विवाह ॥' }), field('message', 'Invitation message', { kind: 'textarea', max: 220 })] },
    { legend: 'Wedding day', page: 'date', items: [{ kind: 'when', key: 'main.date', required: true }, field('main.label', 'Muhurtham line', { max: 60, placeholder: 'Muhurtham at 7:30 in the evening' })] },
    { legend: 'Celebrations', page: 'events', items: [{ kind: 'events', key: 'events' }] },
    { legend: 'Venue', page: 'venue', items: [field('venue.name', 'Venue', { max: 60 }), field('venue.address', 'Address', { kind: 'textarea', max: 140 })] },
    { legend: 'Countdown', page: 'countdown', items: [field('quote', 'A line under the countdown', { max: 90 })] },
    { legend: 'Replies', page: 'rsvp', items: [{ kind: 'toggle', key: 'rsvp.enabled', label: 'Let guests reply inside the invitation' }, field('rsvp.by', 'Reply by', { kind: 'date' })] },
    { legend: 'Closing', page: 'finale', items: [field('closing', 'Closing line', { max: 90 }), field('families', 'Signed by', { max: 80 })] },
  ],
};
const PAGES = [['names', 'Names'], ['date', 'Date'], ['events', 'Celebrations'], ['venue', 'Venue'], ['countdown', 'Countdown'], ['rsvp', 'Replies'], ['finale', 'Closing']];

const getPath = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
function setPath(o, path, v) {
  const keys = path.split('.');
  let at = o;
  keys.slice(0, -1).forEach((k, i) => {
    if (at[k] == null) at[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    at = at[k];
  });
  at[keys.at(-1)] = v;
}
const splitWhen = (iso) => /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso || '')?.slice(1) || ['', ''];
const joinWhen = (date, time) => (date ? `${date}T${time || '19:00'}:00${IST}` : '');
const slug = (s) =>
  String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
const coupleNames = (d) => (d.couple || []).map((c) => (typeof c === 'string' ? c : c?.name || '')).filter(Boolean);
const fmtDate = (date) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date);

const ICON = {
  replay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/></svg>',
  card: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V10a6 6 0 0 1 12 0v11z"/><path d="M9.5 15h5"/></svg>',
  remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

// First Light asks for the same details as Palace Courtyard: the same card, on another scene.
FORMS['engagement-dawn'] = FORMS['engagement-palace'];
// Royal Courtyard too: Palace Courtyard's card, in photographs.
FORMS['engagement-royal'] = FORMS['engagement-palace'];

async function boot() {
  const cat = await loadCatalog();
  const ready = cat.templates.filter((t) => t.ready && FORMS[t.id]);
  // ?edit=name: changing an invitation already bought, signed in with the Google account that paid
  const editName = params.get('edit');
  let owned = null;
  if (editName) {
    const res = await fetch(`/api/my/${encodeURIComponent(editName)}`);
    if (res.status === 401) return askToSignIn();
    if (!res.ok) return showProblem((await res.json().catch(() => ({}))).error || 'We couldn’t open that invitation.');
    owned = await res.json();
  }
  const tpl = ready.find((t) => t.id === (owned ? owned.template : params.get('t'))) || ready[0];
  document.title = `${tpl.name} · Studio · ${cat.brand.name}`;
  $('#suffix').textContent = `.${cat.brand.domain}`;

  // --- the design picker: a button that opens a short gallery, grouped by occasion,
  // with each design's picture; designs still being made are shown but can't be picked
  const occasion = Object.fromEntries(cat.occasions.map((o) => [o.id, o.label]));
  const pickBtn = $('#pick-btn');
  const pop = $('#pick-pop');
  const list = $('#pick-list');
  $('#pick-thumb').src = tpl.poster || tpl.still || '';
  $('#pick-name').textContent = tpl.name;
  $('#pick-occ').textContent = occasion[tpl.occasion];
  const choices = [];
  for (const o of cat.occasions) {
    const items = cat.templates.filter((t) => t.occasion === o.id);
    if (!items.length) continue;
    list.append(el('li', { class: 'pick-group', role: 'presentation', text: o.label }));
    for (const t of items) {
      const usable = ready.includes(t);
      const li = el('li', { class: 'pick-opt', role: 'option', id: `design-${t.id}`, 'aria-selected': String(t === tpl), 'aria-disabled': usable ? null : 'true', 'data-id': t.id },
        t.poster ? el('img', { src: t.poster, alt: '', loading: 'lazy' }) : el('span', { class: 'pick-art', 'aria-hidden': 'true' }),
        el('span', { class: 'pick-o' }, el('b', { text: t.name }), el('span', { text: usable ? t.line : 'Arriving soon' })),
        el('i', { class: 'pick-tick', 'aria-hidden': 'true' }));
      list.append(li);
      if (usable) choices.push(li);
    }
  }
  let at = 0;
  const mark = () => {
    choices.forEach((li, i) => li.classList.toggle('active', i === at));
    list.setAttribute('aria-activedescendant', choices[at]?.id || '');
    choices[at]?.scrollIntoView({ block: 'nearest' });
  };
  const openPick = (open) => {
    pop.hidden = !open;
    pickBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('picking', open);
    if (!open) return;
    at = Math.max(0, choices.findIndex((li) => li.dataset.id === tpl.id));
    mark();
    list.focus();
  };
  const choose = (li) => {
    if (!li || li.getAttribute('aria-disabled')) return;
    if (li.dataset.id === tpl.id) {
      openPick(false);
      pickBtn.focus();
    } else location.href = `/studio/?t=${li.dataset.id}`;
  };
  pickBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPick(pop.hidden);
  });
  pickBtn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openPick(true);
    }
  });
  list.addEventListener('click', (e) => choose(e.target.closest('.pick-opt')));
  list.addEventListener('mousemove', (e) => {
    const i = choices.indexOf(e.target.closest('.pick-opt'));
    if (i >= 0 && i !== at) {
      at = i;
      mark();
    }
  });
  list.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') at = Math.min(choices.length - 1, at + 1);
    else if (e.key === 'ArrowUp') at = Math.max(0, at - 1);
    else if (e.key === 'Home') at = 0;
    else if (e.key === 'End') at = choices.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') choose(choices[at]);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      openPick(false);
      if (e.key === 'Escape') pickBtn.focus();
      return;
    } else return;
    e.preventDefault();
    mark();
  });
  // a click anywhere else closes it (on a phone that includes the veil, which is
  // drawn by the picker itself)
  document.addEventListener('click', (e) => {
    if (!pop.hidden && (!e.target.closest('#pick') || e.target.id === 'pick')) openPick(false);
  });

  // --- the details: what this browser remembers, or the design's sample
  const dataKey = `studio:data:${tpl.id}`;
  let data = owned ? owned.data : store.get(dataKey);
  if (!data) data = await fetch(`/${tpl.id}/invite.json`).then((r) => r.json());
  const theme = params.get('theme');
  if (theme && tpl.themes?.some((t) => t.id === theme)) {
    data.theme = { ...data.theme, preset: theme };
    // applied once; after this the colour they pick in the form is the one that sticks
    const url = new URL(location.href);
    url.searchParams.delete('theme');
    history.replaceState(null, '', url);
  }

  const frame = $('#preview');
  const send = (msg) => frame.contentWindow?.postMessage(msg, location.origin);
  let shown = 'names';

  // Tell the preview. A live design takes every keystroke; the others rebuild their
  // pages, so they get a breath between updates.
  const pushData = debounce(() => send({ type: 'invite:data', data, show: tpl.live ? undefined : shown }), tpl.live ? 40 : 320);
  const remember = debounce(() => {
    if (!owned) store.set(dataKey, data); // changes to a bought invitation never overwrite a new one in progress
    syncDraft();
  }, 900);
  function changed() {
    if (data.venue) data.venue.mapQuery = [data.venue.name, data.venue.city || data.venue.address].filter(Boolean).join(', ');
    for (const sample of fontSamples) sample.textContent = sampleText();
    pushData();
    remember();
  }
  function show(page) {
    if (tpl.live) {
      // the other details live on the card, so the welcome lifts to show them
      if (page !== 'welcome') send({ type: 'invite:goto', to: 'end' });
    } else if (page && page !== shown) send({ type: 'invite:show', page });
    if (page) shown = page;
    $$('.page-chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.page === shown)));
  }

  // --- build the form
  const form = $('#details');
  let uid = 0;
  const inputFor = (f) => {
    const id = `f${++uid}`;
    const value = getPath(data, f.key) ?? '';
    const input =
      f.kind === 'textarea'
        ? el('textarea', { id, class: 'input', rows: 3, maxlength: f.max, placeholder: f.placeholder })
        : el('input', { id, class: 'input', type: f.kind === 'date' ? 'date' : 'text', maxlength: f.max, placeholder: f.placeholder, required: f.required, autocomplete: 'off' });
    input.value = value;
    input.dataset.key = f.key;
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      setPath(data, f.key, input.value);
      changed();
    });
    const label = el('label', { class: 'field', for: id }, el('span', { class: 'lbl', text: f.label }), input);
    if (f.hint) label.append(el('small', { text: f.hint }));
    return label;
  };
  const whenFor = (f) => {
    const [d, t] = splitWhen(getPath(data, f.key));
    const date = el('input', { class: 'input', type: 'date', required: f.required, 'aria-label': 'Date' });
    const time = el('input', { class: 'input', type: 'time', step: 300, 'aria-label': 'Time' });
    date.value = d;
    time.value = t;
    date.dataset.key = f.key;
    const update = () => {
      date.removeAttribute('aria-invalid');
      setPath(data, f.key, joinWhen(date.value, time.value));
      changed();
    };
    date.addEventListener('input', update);
    time.addEventListener('input', update);
    const dateField = el('label', { class: 'field' }, el('span', { class: 'lbl', text: 'Date' }), date);
    const timeField = el('label', { class: 'field' }, el('span', { class: 'lbl', text: 'Time' }), time);
    const row = el('div', { class: 'row' }, dateField, timeField);
    if (!f.optionalTime) return row; // wedding details stay unchanged

    // Time is on for existing and new invitations unless a customer turns it off.
    // Keep the chosen time even while hidden, so it returns if they switch back on.
    const showTime = el('input', { type: 'checkbox', role: 'switch', checked: data.showTime !== false, 'aria-label': 'Show time on invitation' });
    const month = el('output', { class: 'month-readout', 'aria-live': 'polite' });
    const monthField = el('div', { class: 'field' }, el('span', { class: 'lbl', text: 'Month' }), month);
    const help = el('small', { class: 'time-choice-help' });
    row.append(monthField);
    const renderTimeChoice = () => {
      timeField.hidden = !showTime.checked;
      monthField.hidden = showTime.checked;
      month.textContent = date.value
        ? new Intl.DateTimeFormat(data.locale || 'en-IN', { month: 'long', timeZone: 'UTC' }).format(new Date(`${date.value}T00:00:00Z`))
        : 'Choose a date';
      help.textContent = showTime.checked ? 'Show the selected time to guests' : 'Show the month instead of the time';
    };
    date.addEventListener('input', renderTimeChoice);
    showTime.addEventListener('change', () => {
      data.showTime = showTime.checked;
      renderTimeChoice();
      changed();
    });
    renderTimeChoice();
    const option = el('label', { class: 'time-choice' },
      el('span', { class: 'time-choice-copy' },
        el('span', { class: 'time-choice-title', text: 'Show time on invitation' }), help),
      el('span', { class: 'time-choice-switch' }, showTime,
        el('span', { class: 'time-choice-track', 'aria-hidden': 'true' }, el('span', { class: 'time-choice-thumb' }))));
    return el('div', { class: 'when-with-choice' }, row, option);
  };
  const themeFor = (f) => {
    const box = el('div', { class: 'themes', role: 'radiogroup', 'aria-label': 'Colour' });
    for (const th of tpl.themes || []) {
      const radio = el('input', { type: 'radio', name: 'theme', value: th.id, checked: getPath(data, f.key) === th.id });
      radio.addEventListener('change', () => {
        setPath(data, f.key, th.id);
        changed();
      });
      box.append(el('label', { class: 'theme' }, radio, el('i', { style: `--a:${th.swatch[0]};--b:${th.swatch[1]}` }), document.createTextNode(th.label)));
    }
    return box;
  };
  // The hand the names are written in: each choice shows the couple's own names in it,
  // since a script that suits one name can make another hard to read (owner's idea).
  const fontSamples = [];
  // (one above the other, as on the card, so each fits its tile on a phone)
  const sampleText = () => {
    const [a, b] = coupleNames(data);
    return a || b ? [a, b].filter(Boolean).join('\n') : 'Your names';
  };
  const fontFor = (f) => {
    loadAllNameFonts();
    const box = el('div', { class: 'hands', role: 'radiogroup', 'aria-label': f.label });
    const chosen = nameFont(getPath(data, f.key)).id;
    for (const hand of NAME_FONTS) {
      const radio = el('input', { type: 'radio', name: 'name-font', value: hand.id, checked: hand.id === chosen });
      radio.addEventListener('change', () => {
        setPath(data, f.key, hand.id);
        changed();
      });
      // On a phone, where the preview waits behind a button, each choice shows their names
      // in it. On a computer the preview is beside the form and changes as they choose, so
      // there each is just its name, and the form stays short (owner's report).
      const sample = el('span', { class: 'hand-sample', 'aria-hidden': 'true', style: `font-family:"${hand.family}",cursive;--k:${hand.scale}`, text: sampleText() });
      fontSamples.push(sample);
      box.append(el('label', { class: 'hand' }, radio, sample, el('span', { class: 'hand-name', text: hand.family })));
    }
    return el('div', { class: 'field' }, el('span', { class: 'lbl', text: f.label }), box);
  };
  const toggleFor = (f) => {
    const box = el('input', { type: 'checkbox', checked: !!getPath(data, f.key) });
    box.addEventListener('change', () => {
      setPath(data, f.key, box.checked);
      changed();
    });
    return el('label', { class: 'toggle' }, box, document.createTextNode(f.label));
  };
  const eventsFor = (f) => {
    const list = el('div', { class: 'events' });
    const add = el('button', { type: 'button', class: 'btn btn-sm add', text: 'Add a celebration' });
    const items = () => getPath(data, f.key) || [];
    function draw() {
      list.replaceChildren(
        ...items().map((ev, i) => {
          const name = el('input', { class: 'input', maxlength: 30, 'aria-label': 'Celebration', placeholder: 'Haldi, Mehendi, Sangeet…' });
          name.value = ev.name || '';
          name.addEventListener('input', () => {
            ev.name = name.value;
            changed();
          });
          const remove = el('button', { type: 'button', class: 'remove', 'aria-label': `Remove ${ev.name || 'this celebration'}` });
          remove.innerHTML = ICON.remove;
          remove.addEventListener('click', () => {
            items().splice(i, 1);
            draw();
            changed();
          });
          const [d, t] = splitWhen(ev.date);
          const date = el('input', { class: 'input', type: 'date', 'aria-label': 'Date' });
          const time = el('input', { class: 'input', type: 'time', step: 300, 'aria-label': 'Time' });
          date.value = d;
          time.value = t;
          const when = () => {
            ev.date = joinWhen(date.value, time.value);
            changed();
          };
          date.addEventListener('input', when);
          time.addEventListener('input', when);
          const venue = el('input', { class: 'input', maxlength: 70, 'aria-label': 'Where', placeholder: 'Where' });
          venue.value = ev.venue || '';
          venue.addEventListener('input', () => {
            ev.venue = venue.value;
            changed();
          });
          return el('div', { class: 'event' }, el('div', { class: 'event-head' }, name, remove), el('div', { class: 'row' }, date, time), venue);
        }),
      );
      add.hidden = items().length >= 8;
    }
    add.addEventListener('click', () => {
      if (!getPath(data, f.key)) setPath(data, f.key, []);
      const last = items().at(-1);
      items().push({ name: '', date: last?.date || getPath(data, 'main.date') || '', venue: last?.venue || '' });
      draw();
      changed();
      list.lastElementChild?.querySelector('input')?.focus();
    });
    draw();
    return el('div', { class: 'events-wrap', style: 'display:grid;gap:12px' }, list, add);
  };
  const build = (item) => {
    if (item.row) {
      const kids = item.row.map(inputFor);
      if (item.amp) kids.splice(1, 0, el('i', { 'aria-hidden': 'true', text: '&' }));
      return el('div', { class: item.amp ? 'row amp' : 'row', style: item.cols ? `grid-template-columns:${item.cols}` : null }, ...kids);
    }
    return { when: whenFor, theme: themeFor, font: fontFor, toggle: toggleFor, events: eventsFor }[item.kind]?.(item) || inputFor(item);
  };
  for (const g of FORMS[tpl.id]) {
    const set = el('fieldset', { class: 'group' }, el('legend', { text: g.legend }), ...g.items.map(build));
    if (g.page) set.dataset.page = g.page;
    form.append(set);
  }
  form.addEventListener('focusin', (e) => show(e.target.closest('[data-page]')?.dataset.page));
  form.addEventListener('submit', (e) => e.preventDefault());

  // start again: a second tap within a few seconds clears everything
  const restart = $('#restart');
  let armed = 0;
  restart.addEventListener('click', () => {
    if (!armed) {
      restart.textContent = 'Tap again to clear everything';
      armed = setTimeout(() => {
        armed = 0;
        restart.textContent = 'Clear my details and start again';
      }, 3500);
      return;
    }
    store.drop(dataKey);
    store.drop(`studio:draft:${tpl.id}`);
    location.reload();
  });

  // --- the preview
  const acts = $('#stage-acts');
  // each control has a full label for computers and a short one for phones, where the
  // preview's bar has the width of a phone
  const chip = (label, icon, onClick, extra = {}, short = label) => {
    const b = el('button', { type: 'button', class: 'chip', 'aria-label': label, ...extra });
    if (icon) b.insertAdjacentHTML('beforeend', icon);
    b.append(el('span', { class: 'chip-long', text: label }), el('span', { class: 'chip-short', text: short }));
    b.addEventListener('click', onClick);
    acts.append(b);
    return b;
  };
  // Replaying starts over from the loading rings and the welcome, as a guest meets them
  chip('Replay the opening', ICON.replay, () => frame.contentWindow?.location.reload(), {}, 'Replay');
  if (tpl.live) chip('Show the card', ICON.card, () => send({ type: 'invite:goto', to: 'end' }), {}, 'Card');
  else for (const [page, label] of PAGES) chip(label, null, () => show(page), { class: 'chip page-chip', 'data-page': page, 'aria-pressed': String(page === shown) });

  addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
    if (e.data?.type === 'invite:hello') send({ type: 'invite:data', data });
    if (e.data?.type === 'invite:ready') {
      // a live design opens on its own welcome now, and waits there for the tap
      if (!tpl.live && shown !== 'names') setTimeout(() => send({ type: 'invite:show', page: shown }), 400);
    }
  });
  const loadPreview = () => {
    if (!frame.getAttribute('src')) frame.src = `/${tpl.id}/?studio=1`;
  };

  // fit the phone-sized page into the device frame
  const stage = $('#stage');
  // The whole phone and its controls always fit the stage, however short the window:
  // the room is what's left after the stage's padding, the gap, the controls and the
  // phone's own rim.
  const fit = () => {
    if (narrow.matches) return;
    const cs = getComputedStyle(stage);
    const room = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (parseFloat(cs.rowGap) || 0) - acts.offsetHeight - 18 - 6;
    const across = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 18;
    const w = Math.max(140, Math.min(360, across, (room * 390) / 844));
    const device = $('#device');
    device.style.setProperty('--w', `${w}px`);
    device.style.setProperty('--k', w / 390);
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  // on phones the preview opens over the form, and only loads when first asked for
  const openPreview = () => {
    loadPreview();
    stage.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
    $('#close-preview').focus();
  };
  const closePreview = () => {
    stage.classList.remove('open');
    document.documentElement.style.overflow = '';
    $('#open-preview').focus();
  };
  $('#open-preview').addEventListener('click', openPreview);
  $('#close-preview').addEventListener('click', closePreview);
  addEventListener('keydown', (e) => e.key === 'Escape' && stage.classList.contains('open') && closePreview());
  if (!narrow.matches) loadPreview();
  narrow.addEventListener('change', () => !narrow.matches && loadPreview());

  // --- on your phone: a short link to a draft of these details
  const draftKey = `studio:draft:${tpl.id}`;
  let draft = store.get(draftKey);
  const origin = await phoneOrigin();
  const lan = origin !== location.origin ? origin : null;
  const note = $('#check-note');
  const qrBox = $('#qr');
  async function syncDraft() {
    if (onPhone()) return; // already in their hand
    try {
      const body = (extra) => JSON.stringify({ template: tpl.id, data, ...extra });
      let res = draft ? await fetch(`/api/drafts/${draft.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: body({ key: draft.key }) }) : null;
      if (!res || res.status === 404) {
        res = await fetch('/api/drafts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body() });
        const made = await res.json();
        draft = { id: made.id, key: made.key };
        store.set(draftKey, draft);
      }
      if (!res.ok) throw new Error(`draft ${res.status}`);
      const link = `${lan || location.origin}/${tpl.id}/?draft=${draft.id}`;
      drawQR(qrBox, link);
      note.replaceChildren();
      if (!lan && onThisComputer) note.textContent = 'Your phone can’t open this computer’s address. Restart the server with --lan and use the same Wi-Fi.';
      else note.append(el('a', { class: 'link', href: link, target: '_blank', rel: 'noopener', text: 'Open this preview in a new tab' }));
    } catch (err) {
      console.warn(err);
      qrBox.replaceChildren();
      qrBox.classList.add('empty');
      note.textContent = 'The phone code needs a connection to the studio. Check your internet, then change any detail to try again.';
    }
  }
  syncDraft();

  // --- get your link
  if (owned) setupEdit({ name: owned.name, cat, getData: () => data });
  else setupClaim({ cat, tpl, getData: () => data, lan });
}

function showProblem(text) {
  $('#details').replaceChildren(el('p', { class: 'err', text }), el('p', {}, el('a', { class: 'link', href: '/account/', text: 'Go to your invitations' })));
}

function askToSignIn() {
  const box = el('div', { class: 'auth-box' });
  $('#details').replaceChildren(el('p', { class: 'auth-lead', text: 'Sign in with the Google account you used when you bought this invitation.' }), box);
  signInInto(box, () => location.reload());
}

const toast = (text, href) => {
  const t = $('#toast');
  t.replaceChildren(text, ...(href ? [el('a', { class: 'link', href, target: '_blank', rel: 'noopener', text: 'Open it' })] : []));
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.hidden = true), 9000);
};

// Saving changes to an invitation that is already live: same link, same end date.
function setupEdit({ name, cat, getData }) {
  $('#panel-title').textContent = 'Change your invitation';
  document.title = `Change ${name}.${cat.brand.domain} · ${cat.brand.name}`;
  $('#pick-btn').disabled = true; // an invitation keeps the design it was bought with
  for (const b of $$('[data-claim]')) {
    b.textContent = 'Save changes';
    b.addEventListener('click', async () => {
      const first = $$('#details [required]').filter((i) => !i.value.trim())[0];
      if (first) return first.focus();
      b.disabled = true;
      try {
        const res = await fetch(`/api/my/${encodeURIComponent(name)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: getData() }) });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || 'Saving didn’t work. Try again in a moment.');
        toast('Saved. Your link now shows the changes. ', `/i/${name}/`);
      } catch (x) {
        toast(x.message);
      } finally {
        b.disabled = false;
      }
    });
  }
}

function setupClaim({ cat, tpl, getData, lan }) {
  const dialog = $('#claim');
  const sub = $('#sub');
  const status = $('#sub-status');
  const err = $('#claim-err');
  const publish = $('#publish');
  let free = false;
  // Whether this site takes payments yet (Razorpay keys set): then an email is asked and
  // the button says what it costs. Until then publishing stays free, as in early access.
  let paying = false;
  const email = $('#email');
  const priceNow = () => cat.plans.find((p) => p.id === new FormData($('#claim-form')).get('plan'));
  const label = () => {
    const p = priceNow();
    publish.textContent = paying && p ? `Pay ${cat.currency}${p.price.toLocaleString('en-IN')} and publish` : 'Publish my invitation';
  };
  // With Google sign-in set up, the person signs in before paying, and that Google account owns
  // (and can later change) the invitation; the email box is then not needed.
  let signIn = false;
  let user = null;
  Promise.all([fetch('/api/orders').then((r) => r.json()), config()])
    .then(([o, a]) => {
      paying = !!o.payments;
      signIn = !!(a.googleClientId || a.devLogin);
      $('#email-field').hidden = !paying || signIn;
      $('#pay-note').textContent = paying ? 'Pay securely with UPI, a card or net banking. Your link goes live the moment the payment is confirmed.' : 'Early access: publishing is free while we set up payments.';
      label();
    })
    .catch(() => {});
  $('#claim-form').addEventListener('change', label);

  // plans, each with the date the link would close
  const box = $('#plan-options');
  const wanted = cat.plans.find((p) => p.id === new URLSearchParams(location.search).get('plan')) || cat.plans.find((p) => p.pick) || cat.plans[0];
  const drawPlans = () =>
    box.replaceChildren(
      ...cat.plans.map((p) => {
        const radio = el('input', { type: 'radio', name: 'plan', value: p.id, checked: p === wanted });
        return el('label', { class: 'plan-opt' }, radio, el('b', { text: p.label }), el('span', { class: 'amt', text: `${cat.currency}${p.price.toLocaleString('en-IN')}` }), el('span', { class: 'until', text: `Live until ${fmtDate(new Date(Date.now() + p.days * 864e5))}` }));
      }),
    );

  const check = debounce(async () => {
    const name = sub.value;
    if (!name) {
      status.textContent = '';
      return;
    }
    try {
      const res = await fetch(`/api/names/${encodeURIComponent(name)}`).then((r) => r.json());
      if (sub.value !== name) return;
      free = res.available;
      status.className = `status ${free ? 'ok' : 'bad'}`;
      status.textContent = free ? `${name}.${cat.brand.domain} is free.` : res.reason;
    } catch {
      status.className = 'status bad';
      status.textContent = 'Couldn’t check that name. Check your internet and try again.';
    }
  }, 280);
  sub.addEventListener('input', () => {
    // keep it to what a web address allows while they type
    const clean = sub.value.toLowerCase().replace(/[\s_.]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 40);
    if (clean !== sub.value) sub.value = clean;
    free = false;
    status.className = 'status';
    status.textContent = clean ? 'Checking…' : '';
    check();
  });

  function missing() {
    // names and the date have to be there before anything goes out
    const empty = $$('#details [required]').filter((i) => !i.value.trim());
    empty.forEach((i) => i.setAttribute('aria-invalid', 'true'));
    return empty[0];
  }

  for (const b of $$('[data-claim]')) {
    b.addEventListener('click', () => {
      const first = missing();
      if (first) {
        $('#stage').classList.remove('open');
        document.documentElement.style.overflow = '';
        first.scrollIntoView({ block: 'center', behavior: 'smooth' });
        first.focus({ preventScroll: true });
        return;
      }
      $('#claim-done').hidden = true;
      err.textContent = '';
      if (!sub.value) {
        const [a, b2] = coupleNames(getData()).map(slug);
        sub.value = a && b2 ? `${a}-and-${b2}`.slice(0, 40).replace(/-+$/, '') : '';
      }
      drawPlans();
      label();
      dialog.showModal();
      showStep();
    });
  }

  // Signed in first: that account is what lets them change the invitation later.
  async function showStep() {
    user = signIn ? await currentUser() : null;
    const needs = signIn && !user;
    $('#claim-auth').hidden = !needs;
    $('#claim-pick').hidden = needs;
    $('#who').hidden = !user;
    if (needs) return signInInto($('#auth-box'), showStep);
    if (user) $('#who-email').textContent = user.email;
    sub.dispatchEvent(new Event('input'));
    sub.focus();
  }
  $('#switch-user').addEventListener('click', async () => {
    await signOut();
    showStep();
  });

  $('#claim-form').addEventListener('submit', async (e) => {
    if (e.submitter?.value !== 'publish') return; // the close button
    e.preventDefault();
    err.textContent = '';
    if (!sub.value || !free) {
      err.textContent = sub.value ? 'Pick a link that’s free first.' : 'Choose your link first.';
      sub.focus();
      return;
    }
    if (paying && !signIn && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) {
      err.textContent = 'Enter your email, so we can send you your link.';
      email.focus();
      return;
    }
    publish.disabled = true;
    publish.textContent = paying ? 'Starting payment…' : 'Publishing…';
    const post = async (url, body) => {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Something didn’t work. Try again in a moment.');
      return out;
    };
    try {
      const plan = new FormData(e.target).get('plan');
      const body = { name: sub.value, plan, template: tpl.id, email: user?.email || email.value.trim(), data: getData() };
      const order = paying ? await post('/api/orders', body) : { free: true };
      if (order.free) published(await post('/api/invitations', body)); // early access: no payment yet
      else published(await pay(order));
    } catch (x) {
      err.textContent = x.message;
      if (/^Sign in/.test(x.message)) showStep(); // the session ended: sign in again
    } finally {
      // (back on screen after Razorpay's window, whatever happened there)
      if (!dialog.open) dialog.showModal();
      publish.disabled = false;
      label();
    }
  });

  // Razorpay's own payment window (UPI, cards, net banking). It runs on Razorpay's
  // page, so no card or bank detail ever passes through us. When it succeeds the server
  // checks Razorpay's signature before anything goes live.
  function loadCheckout() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = el('script', { src: 'https://checkout.razorpay.com/v1/checkout.js' });
      s.onload = ok;
      s.onerror = () => no(new Error('The payment window didn’t load. Check your internet and try again.'));
      document.head.append(s);
    });
  }
  async function pay(order) {
    await loadCheckout();
    // This panel is a modal dialog, which the browser draws above everything else,
    // Razorpay's window included: left open, it hid the payment window and the customer
    // saw "Starting payment…" and nothing more. So it steps aside while Razorpay is open.
    dialog.close();
    return new Promise((done, fail) => {
      let paid = false;
      const box = new window.Razorpay({
        key: order.key,
        order_id: order.razorpayOrderId,
        amount: order.amount,
        currency: order.currency,
        name: cat.brand.name,
        description: order.description,
        prefill: { email: order.email },
        theme: { color: '#5b1a22' },
        handler: async (r) => {
          paid = true;
          publish.textContent = 'Confirming your payment…';
          try {
            const res = await fetch('/api/payments/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: order.orderId, ...r }) });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(out.error || 'We couldn’t confirm your payment. If money left your account, write to us.');
            done(out);
          } catch (x) {
            fail(x);
          }
        },
        modal: { ondismiss: () => !paid && fail(new Error('The payment wasn’t completed, and nothing was charged. Your details are kept; try again when you’re ready.')) },
      });
      box.on('payment.failed', (r) => fail(new Error(r?.error?.description || 'The payment didn’t go through. Try another way to pay.')));
      box.open();
    });
  }

  function published(out) {
    const d = getData();
    // On this computer the real domain isn't set up yet, so "Open it" uses the local address.
    const open = onThisComputer ? (location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? out.local : `${location.origin}${out.path}`) : out.live;
    const phone = onThisComputer ? `${lan || location.origin}${out.path}` : out.live;
    $('#done-link').textContent = out.live.replace(/^https:\/\//, '').replace(/\/$/, '');
    $('#done-until').textContent = `Live until ${fmtDate(new Date(out.expiresAt))}. After that it closes by itself.`;
    const names = coupleNames(d).join(' & ');
    const text = `${names} ${d.headline || 'invite you to celebrate with them'}\n${out.live}`;
    $('#share').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    $('#open-live').href = open;
    const copy = $('#copy');
    copy.textContent = 'Copy link';
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(out.live);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Select and copy the link above';
      }
    };
    drawQR($('#done-qr'), phone);
    $('#edit-later').hidden = !signIn;
    $('#claim-pick').hidden = true;
    $('#claim-done').hidden = false;
    sub.value = '';
  }
}

boot().catch((err) => {
  console.error(err);
  $('#details').replaceChildren(el('p', { class: 'err', text: 'The studio couldn’t load. Check your internet and reload the page.' }));
});
