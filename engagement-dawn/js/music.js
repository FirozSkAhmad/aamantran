// The invitation's music: one track that plays as the story opens and keeps playing on
// the finished card, with a sound button in the corner (owner's brief, 8 Nov 2026: an
// immersive experience, and easy for every guest).
//
// - A browser lets a page make sound only once the guest touches, clicks or presses a
//   key; a scroll is not enough. On a phone the first swipe up is a touch, so the music
//   starts with the story itself. On a computer it starts with the first click or key,
//   or with the button, which reads "Music" until the music has played.
// - (This file is the palace design's, with one number changed, MUFFLED: where it says
//   doors, read the sunrise.) Before sunrise it is heard softly, as if from across the
//   water. It opens out as the sun comes up, and is fullest with the card.
// - It respects the guest. The button turns it off, and that is remembered. It pauses
//   while the page is hidden (another app, a locked phone). With "data saver" on it
//   waits for the button. On an iPhone in silent mode it stays silent, and it never
//   stops the guest's own music or podcast.
// - It streams through an <audio> element and is shaped in the Web Audio graph. A whole
//   decoded track would take some 50 MB of a phone's memory, and an iPhone ignores an
//   <audio> element's own volume.
// - Over it, the story's own sounds, each at its moment (`cue()`): the flowers brushing
//   aside, the wooden doors swinging open, the golden gates, a shimmer as the card comes.
//   They are small, fetched early and decoded once, and they play on the guest's side
//   of the doors, so they are never muffled. The sound button silences them too.

const LEVEL = 0.5; // the music's level at its fullest: background, under the guest's thoughts
// Hz: the music before sunrise, softened as if from across the water. (The palace's
// closed doors hold it to 1500; here that would be the first thing a guest hears, on a
// phone's small speaker, and it would only sound dull.)
const MUFFLED = 2600;
const OPEN = 20000; // Hz: nothing held back
const KEY = 'invite-music'; // the guest's own choice, 'on' or 'off'

const stored = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const remember = (v) => {
  try {
    localStorage.setItem(KEY, v);
  } catch {}
};

// src: the track; sounds: { name: { src, level } }; button: the sound button;
// story: () => ({ doors, card }), 0 to 1 each
export function createMusic({ src, sounds = {}, button, story }) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !src) {
    button.hidden = true;
    return { wake() {}, nudge() {}, cue() {} };
  }
  const saveData = navigator.connection?.saveData === true;
  // the story's sounds are small: fetched now, so the first one is ready for the first
  // swipe (decoding waits for the guest's first touch, which makes the audio context)
  const raw = {};
  if (!saveData) for (const [name, s] of Object.entries(sounds)) raw[name] = fetch(s.src).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  // (an iPhone: play as "ambient" sound, which keeps to the silent switch and plays
  // alongside the guest's own audio)
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  } catch {}

  let ctx = null;
  let el = null;
  let gain = null; // on and off, with fades
  let shape = null; // the story's level and the loop's breath
  let filter = null; // the closed doors
  let fx = null; // the story's sounds, on and off
  const buffers = {}; // name: a promise of the decoded sound
  let pending = []; // sounds cued in the moment before the music could start
  const heard = []; // the sounds played (for the checks)
  let on = false; // the guest wants it playing
  let played = false; // it has made a sound at least once
  let raf = 0;
  let stopTimer = 0;

  function build() {
    el = new Audio();
    el.src = src;
    el.loop = true;
    el.preload = 'auto';
    el.addEventListener('error', () => {
      // no track (offline, or missing): no button that does nothing
      on = false;
      button.hidden = true;
    });
    ctx = new AC();
    const source = ctx.createMediaElementSource(el);
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    filter.frequency.value = MUFFLED;
    shape = ctx.createGain();
    gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(shape).connect(gain).connect(ctx.destination);
    fx = ctx.createGain();
    fx.gain.value = 0;
    fx.connect(ctx.destination);
    for (const [name, s] of Object.entries(sounds)) {
      buffers[name] = (raw[name] || fetch(s.src).then((r) => (r.ok ? r.arrayBuffer() : null)))
        .then((ab) => (ab ? new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)) : null))
        .catch(() => null);
    }
  }

  function play(name) {
    // (a sound still arriving over a slow connection is let go if it would come more
    // than a moment late: out of step with its moment, silence is better)
    const cued = ctx.currentTime;
    buffers[name]?.then((buf) => {
      if (!buf || !on || ctx.currentTime - cued > 1.2) return;
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = sounds[name].level ?? 0.6;
      s.connect(g).connect(fx);
      s.start();
      heard.push(name);
    });
  }

  // Each frame while it plays: how open the doors are sets how clearly it is heard, and
  // at the end of the track it breathes out and back in. (The track is cut where the
  // music itself rests, so the breath is short: just enough that the loop never clicks.)
  function tick() {
    raf = requestAnimationFrame(tick);
    const { doors = 1, card = 0 } = story?.() || {};
    const open = Math.min(1, Math.max(doors, card));
    const t = el.currentTime;
    const d = el.duration;
    const breath = Number.isFinite(d) && d > 8 ? Math.min(1, t / 0.25, (d - t) / 0.5) : 1;
    const now = ctx.currentTime;
    shape.gain.setTargetAtTime((0.72 + 0.28 * open) * Math.max(0, breath), now, 0.08);
    filter.frequency.setTargetAtTime(MUFFLED * (OPEN / MUFFLED) ** open, now, 0.15);
  }

  function render() {
    button.classList.toggle('on', on);
    button.classList.toggle('played', played);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Music on. Turn it off' : 'Music off. Turn it on');
  }

  function start(fade) {
    if (!ctx) build();
    clearTimeout(stopTimer);
    on = true;
    button.classList.remove('nudge');
    // both inside the guest's own touch, click or key, or the browser refuses
    ctx.resume();
    const playing = el.play();
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(LEVEL, now + fade);
    fx.gain.cancelScheduledValues(now);
    fx.gain.setValueAtTime(fx.gain.value, now);
    fx.gain.linearRampToValueAtTime(1, now + 0.12);
    // a sound cued a moment ago, before the guest lifted their finger (a swipe plays its
    // step while the finger is still moving; sound is allowed only once it lifts)
    const t = performance.now();
    for (const p of pending) if (t - p.at < 900) play(p.name);
    pending = [];
    cancelAnimationFrame(raf);
    tick();
    playing
      ?.then(() => {
        played = true;
        render();
      })
      .catch(() => {
        on = false;
        cancelAnimationFrame(raf);
        render();
      });
    render();
  }

  function stop(fade = 0.6) {
    on = false;
    render();
    if (!ctx) return;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fade);
    fx.gain.cancelScheduledValues(now);
    fx.gain.setValueAtTime(fx.gain.value, now);
    fx.gain.linearRampToValueAtTime(0, now + Math.min(fade, 0.25));
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      if (on) return;
      el.pause();
      cancelAnimationFrame(raf);
    }, fade * 1000 + 80);
  }

  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (on) {
      stop();
      remember('off');
    } else {
      start(1);
      remember('on');
    }
  });

  // Away from the page, it rests; back, it carries on where it was.
  let resting = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && on) {
      resting = true;
      stop(0.25);
    } else if (!document.hidden && resting) {
      resting = false;
      start(1.2);
    }
  });

  render();
  return {
    // One of the story's moments: its sound, if the guest has sound on.
    cue(name) {
      if (!sounds[name]) return;
      if (on && ctx) play(name);
      else pending = [...pending.slice(-3), { name, at: performance.now() }];
    },
    // The guest's first touch, click or key: the music begins, softly, unless they have
    // turned it off before, or are saving data.
    wake(e) {
      if (played || on || e?.target?.closest?.('#music') || stored() === 'off' || saveData) return;
      start(2.5);
    },
    // Not heard yet (a computer's guest who only scrolls): the button glows softly twice.
    nudge() {
      if (played || on || stored() === 'off' || button.classList.contains('nudge')) return;
      button.classList.add('nudge');
    },
    get on() {
      return on;
    },
    // for the checks: what is playing, how loud, how open
    probe() {
      return { on, played, ctx: ctx?.state || null, time: el ? +el.currentTime.toFixed(2) : 0, length: el && Number.isFinite(el.duration) ? +el.duration.toFixed(1) : 0, paused: el ? el.paused : true, gain: gain ? +gain.gain.value.toFixed(3) : 0, cutoff: filter ? Math.round(filter.frequency.value) : 0, nudge: button.classList.contains('nudge'), heard: [...heard] };
    },
  };
}
