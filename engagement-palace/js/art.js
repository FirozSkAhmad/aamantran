// The engagement template's illustration: a Rajasthani palace drawn as SVG in
// code, rasterised once into canvases for the 3D stage. Nothing is downloaded.
// One library of shaded flowers and carved ornaments is reused by every texture.

const NS = 'http://www.w3.org/2000/svg';
const n1 = (v) => Math.round(v * 10) / 10;

export async function rasterize(svg, w, h) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const doc = (w, h, body, defs = '') => `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn((i * 360) / n, i)).join('');
const use = (id, x, y, s = 1, rot = 0) => `<use href="#${id}" transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(rot)}) scale(${+s.toFixed(4)})"/>`;

// ---------- the cusped (Mughal) arch ----------

// Points on a two-centred pointed arch, left springing to apex (SVG y-down).
function pointedArc(cx, spring, hw, point, steps) {
  const e = hw * point * 2;
  const R = hw + e;
  const ta = Math.acos(-e / R);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = Math.PI - ((Math.PI - ta) * i) / steps;
    pts.push([cx + e + R * Math.cos(t), spring - R * Math.sin(t)]);
  }
  return pts;
}

export const archRise = (hw, point = 0.18) => {
  const e = hw * point * 2;
  const R = hw + e;
  return R * Math.sin(Math.acos(-e / R));
};

// Arch outline whose inner edge is scalloped into lobes. half: 0 whole, -1 left leaf, 1 right leaf.
export function archD({ cx, base, hw, spring, lobes = 4, point = 0.18, bulge = 0.62, half = 0 }) {
  const left = pointedArc(cx, spring, hw, point, lobes);
  const right = left.map(([x, y]) => [2 * cx - x, y]).reverse();
  const lobe = ([x0, y0], [x1, y1]) => {
    const r = Math.hypot(x1 - x0, y1 - y0) * bulge;
    return `A${n1(r)} ${n1(r)} 0 0 0 ${n1(x1)} ${n1(y1)}`;
  };
  const apex = left[left.length - 1];
  let d = '';
  if (half <= 0) {
    d += `M${n1(cx - hw)} ${n1(base)}L${n1(cx - hw)} ${n1(spring)}`;
    for (let i = 1; i < left.length; i++) d += lobe(left[i - 1], left[i]);
  } else d += `M${n1(cx)} ${n1(base)}L${n1(apex[0])} ${n1(apex[1])}`;
  if (half >= 0) {
    for (let i = 1; i < right.length; i++) d += lobe(right[i - 1], right[i]);
    d += `L${n1(cx + hw)} ${n1(base)}Z`;
  } else d += `L${n1(cx)} ${n1(base)}Z`;
  return d;
}

// Evenly spaced points along a smooth pointed arch, left springing → apex → right springing.
function archPoints(cx, spring, hw, gap, point = 0.18) {
  const left = pointedArc(cx, spring, hw, point, 160);
  const pts = [left[0]];
  let acc = 0;
  for (let i = 1; i < left.length; i++) {
    acc += Math.hypot(left[i][0] - left[i - 1][0], left[i][1] - left[i - 1][1]);
    if (acc >= gap) {
      acc = 0;
      pts.push(left[i]);
    }
  }
  return pts.concat(pts.slice(0, -1).map(([x, y]) => [2 * cx - x, y]).reverse());
}

const vline = (x, y0, y1, gap) => {
  const pts = [];
  for (let y = y0; y <= y1; y += gap) pts.push([x, y]);
  return pts;
};

// ---------- the flower library ----------

const GRADIENTS = `
<radialGradient id="gRose" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="105"><stop offset="0" stop-color="#4f0410"/><stop offset=".32" stop-color="#9c1029"/><stop offset=".7" stop-color="#d33450"/><stop offset="1" stop-color="#f07a8e"/></radialGradient>
<linearGradient id="gBud" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-30"><stop offset="0" stop-color="#8a0d25"/><stop offset="1" stop-color="#e2465f"/></linearGradient>
<radialGradient id="gPeony" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="105"><stop offset="0" stop-color="#d06683"/><stop offset=".35" stop-color="#efacbd"/><stop offset=".75" stop-color="#fcdde5"/><stop offset="1" stop-color="#fff6f8"/></radialGradient>
<radialGradient id="gDaisy" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="110"><stop offset="0" stop-color="#c3b8a5"/><stop offset=".33" stop-color="#ebe5da"/><stop offset=".6" stop-color="#fbf9f5"/><stop offset="1" stop-color="#ffffff"/></radialGradient>
<radialGradient id="gDisc" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#ffe680"/><stop offset=".55" stop-color="#eaa525"/><stop offset="1" stop-color="#b86a0c"/></radialGradient>
<radialGradient id="gCosmos" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="105"><stop offset="0" stop-color="#6d0b3a"/><stop offset=".22" stop-color="#b91d68"/><stop offset=".5" stop-color="#e2579b"/><stop offset="1" stop-color="#fbc6de"/></radialGradient>
<linearGradient id="gBract" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-62"><stop offset="0" stop-color="#7d0848"/><stop offset=".45" stop-color="#d42c80"/><stop offset="1" stop-color="#f765b2"/></linearGradient>
<linearGradient id="gLeaf" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-72"><stop offset="0" stop-color="#2f5a29"/><stop offset=".6" stop-color="#5a8848"/><stop offset="1" stop-color="#8fb875"/></linearGradient>
<linearGradient id="gSage" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-62"><stop offset="0" stop-color="#5d7d56"/><stop offset="1" stop-color="#bdd0b5"/></linearGradient>
<radialGradient id="gMari" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="34"><stop offset="0" stop-color="#a84203"/><stop offset=".5" stop-color="#ec8110"/><stop offset="1" stop-color="#ffc63f"/></radialGradient>
<linearGradient id="gJas" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-20"><stop offset="0" stop-color="#e6d8c0"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
<radialGradient id="gPearl" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f3ebe5"/><stop offset="1" stop-color="#c6bab1"/></radialGradient>
<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8e19a"/><stop offset=".4" stop-color="#d7a945"/><stop offset=".7" stop-color="#a6741d"/><stop offset="1" stop-color="#f2d27c"/></linearGradient>
<linearGradient id="gGoldV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e19a"/><stop offset=".5" stop-color="#cf9d3c"/><stop offset="1" stop-color="#9e6d1c"/></linearGradient>`;

function roseG() {
  const petal = (a, d, rx, ry) =>
    `<g transform="rotate(${a})"><ellipse cx="3" cy="${-d + 5}" rx="${rx}" ry="${ry}" fill="#3d030c" opacity=".38"/><ellipse cy="${-d}" rx="${rx}" ry="${ry}" fill="url(#gRose)"/><path d="M${n1(-rx * 0.82)} ${n1(-d - ry * 0.25)}Q0 ${n1(-d - ry * 1.18)} ${n1(rx * 0.82)} ${n1(-d - ry * 0.25)}" stroke="#f9a3b1" stroke-width="2.4" fill="none" opacity=".75"/></g>`;
  let s = '<circle r="96" fill="#56050f"/>';
  s += ring(6, (a) => petal(a, 58, 52, 44));
  s += ring(5, (a) => petal(a + 36, 40, 40, 33));
  s += ring(5, (a) => petal(a + 14, 25, 28, 23));
  s += ring(3, (a) => petal(a + 52, 12, 18, 15));
  s += '<path d="M-9 3C-11 -12 9 -17 12 -3C15 11 -5 17 -11 7C-16 -3 -6 -14 6 -12" fill="none" stroke="#42030d" stroke-width="3.2" stroke-linecap="round"/>';
  return `<g id="f-rose">${s}</g>`;
}

function peonyG() {
  const ruffle = (rx, ry, y0) => {
    const Y = (v) => n1(v + y0);
    return `M${-rx} ${Y(0)}C${-rx} ${Y(-ry * 0.9)} ${n1(-rx * 0.62)} ${Y(-ry * 1.25)} ${n1(-rx * 0.3)} ${Y(-ry * 1.08)}Q0 ${Y(-ry * 1.42)} ${n1(rx * 0.3)} ${Y(-ry * 1.08)}C${n1(rx * 0.62)} ${Y(-ry * 1.25)} ${rx} ${Y(-ry * 0.9)} ${rx} ${Y(0)}Z`;
  };
  const petal = (a, d, rx, ry) => {
    const p = ruffle(rx, ry, -d + ry * 0.55);
    return `<g transform="rotate(${a})"><path d="${p}" fill="#9e4560" opacity=".25" transform="translate(2 4)"/><path d="${p}" fill="url(#gPeony)" stroke="#ffffff" stroke-width="1.5" stroke-opacity=".6"/></g>`;
  };
  let s = '<circle r="90" fill="#e7a0b2"/>';
  s += ring(7, (a) => petal(a, 66, 40, 38)) + ring(7, (a) => petal(a + 25, 48, 34, 32)) + ring(6, (a) => petal(a + 10, 32, 27, 26)) + ring(5, (a) => petal(a + 40, 17, 19, 18));
  s += ring(12, (a) => `<circle cx="0" cy="-7" r="2.6" fill="#e8b445" transform="rotate(${a})"/>`);
  return `<g id="f-peony">${s}</g>`;
}

function daisyG(r) {
  const petal = (a, L, W) =>
    `<path transform="rotate(${n1(a)})" d="M${n1(-W)} -26C${n1(-W * 1.35)} ${n1(-L * 0.6)} ${n1(-W * 1.2)} ${n1(-L * 0.92)} ${n1(-W * 0.45)} ${n1(-L)}L0 ${n1(-L * 0.955)}L${n1(W * 0.45)} ${n1(-L)}C${n1(W * 1.2)} ${n1(-L * 0.92)} ${n1(W * 1.35)} ${n1(-L * 0.6)} ${n1(W)} -26Z" fill="url(#gDaisy)" stroke="#d3cabb" stroke-width="1.3"/>`;
  let s = '';
  for (let i = 0; i < 21; i++) s += petal((i * 360) / 21 + (r() - 0.5) * 6, 100 + (r() - 0.5) * 10, 11 + r() * 2);
  for (let i = 0; i < 17; i++) s += petal((i * 360) / 17 + 9 + (r() - 0.5) * 6, 86 + (r() - 0.5) * 8, 10 + r() * 2);
  s += '<circle r="35" fill="#c47510"/>';
  s += ring(28, (a) => `<circle cx="0" cy="-29" r="4.6" fill="#e59c20" stroke="#b0680b" stroke-width=".8" transform="rotate(${a})"/>`);
  s += '<circle r="25" fill="url(#gDisc)"/>';
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 21;
    s += `<circle cx="${n1(Math.cos(a) * d)}" cy="${n1(Math.sin(a) * d)}" r="1.5" fill="#a65c09" opacity=".55"/>`;
  }
  s += '<ellipse cx="-8" cy="-9" rx="10" ry="6" fill="#fff6c8" opacity=".5"/>';
  return `<g id="f-daisy">${s}</g>`;
}

function cosmosG() {
  const P = 'M-13 -14C-30 -40 -36 -80 -24 -100L-12 -93L0 -103L12 -93L24 -100C36 -80 30 -40 13 -14Z';
  let s = ring(8, (a) => `<g transform="rotate(${a + 4})"><path d="${P}" transform="translate(3 4)" fill="#5e0a33" opacity=".22"/><path d="${P}" fill="url(#gCosmos)" stroke="#c23a7d" stroke-width="1"/><path d="M0 -18V-96M-5 -24L-14 -90M5 -24L14 -90" stroke="#fde3ee" stroke-width="1.3" opacity=".5"/></g>`);
  s += '<circle r="20" fill="#6a0b38"/>' + ring(16, (a) => `<circle cx="0" cy="-15" r="3.4" fill="#f4c63a" transform="rotate(${a})"/>`) + '<circle r="10" fill="#e9b02c"/><circle cx="-3" cy="-3" r="3.5" fill="#fff0a8" opacity=".6"/>';
  return `<g id="f-cosmos">${s}</g>`;
}

function bougainG() {
  const B = 'M0 0C18 -6 30 -26 27 -44C24 -60 8 -64 0 -57C-8 -64 -24 -60 -27 -44C-30 -26 -18 -6 0 0Z';
  const bract = (a) => `<g transform="rotate(${a})"><path d="${B}" fill="url(#gBract)" stroke="#6d063f" stroke-width=".9"/><path d="M0 -4V-52M0 -16Q-11 -28 -17 -42M0 -16Q11 -28 17 -42M0 -32Q-7 -42 -9 -50M0 -32Q7 -42 9 -50" stroke="#ffa4d2" stroke-width="1.1" fill="none" opacity=".55"/></g>`;
  const floret = (a) => `<g transform="rotate(${a})"><ellipse cy="-7" rx="3" ry="7.5" fill="#fff4ea"/><path d="M0 -19l2.2 3 3.6.4-2.6 2.4.7 3.6L0 -11.8l-3.9 1.7.7-3.6-2.6-2.4 3.6-.4z" fill="#fffdf8"/><circle cy="-14.5" r="1.5" fill="#efc443"/></g>`;
  const group = (x, y, sc, rot) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})">${bract(0)}${bract(120)}${bract(240)}${floret(60)}${floret(180)}${floret(300)}</g>`;
  let s = '';
  for (const [x, y, a, sc] of [[-62, 48, -125, 1.05], [70, 40, 120, 1], [-18, -78, -10, 0.95], [58, -62, 40, 0.85], [-75, -30, -70, 0.9]]) s += use('f-leaf', x, y, sc, a);
  for (const g of [[-40, -18, 1.05, 10], [42, -26, 1, 70], [4, 36, 1.1, 200], [-62, 44, 0.85, 150], [68, 40, 0.8, 250], [-12, -66, 0.9, 30], [34, 82, 0.75, 300]]) s += group(...g);
  return `<g id="f-bougain">${s}</g>`;
}

function smallParts() {
  const leaf = '<g id="f-leaf"><path d="M0 0C14 -10 21 -40 0 -72C-21 -40 -14 -10 0 0Z" fill="url(#gLeaf)" stroke="#2c5226" stroke-width=".9"/><path d="M0 -4Q2 -36 0 -66" stroke="#bcd8a6" stroke-width="1.6" fill="none"/><path d="M0 -18L9 -26M0 -30L11 -38M0 -42L9 -50M0 -18L-9 -26M0 -30L-11 -38M0 -42L-9 -50" stroke="#a6c891" stroke-width=".9" opacity=".8"/></g>';
  const sage = '<g id="f-sage"><path d="M0 0C10 -12 13 -38 0 -62C-13 -38 -10 -12 0 0Z" fill="url(#gSage)" stroke="#52704c" stroke-width=".8"/><path d="M0 -4V-56" stroke="#dce7d6" stroke-width="1.4"/></g>';
  let mari = '<circle r="34" fill="#9a3c03"/>';
  for (const [rad, n, rx, ry] of [[27, 20, 7, 9], [20, 16, 6.5, 8.5], [13, 12, 6, 8], [6, 7, 5, 6.5]]) mari += ring(n, (a) => `<ellipse cy="${-rad}" rx="${rx}" ry="${ry}" transform="rotate(${n1(a + rad)})" fill="url(#gMari)" stroke="#c15c08" stroke-width=".7"/>`);
  const jbud = '<g id="f-jbud"><path d="M0 0C3 -3 4.5 -12 0 -20C-4.5 -12 -3 -3 0 0Z" fill="url(#gJas)" stroke="#ded1bb" stroke-width=".6"/><path d="M-2.6 1.5L0 -3L2.6 1.5Z" fill="#78a15c"/></g>';
  const jflower = `<g id="f-jflower">${ring(5, (a) => `<ellipse cy="-8" rx="4.4" ry="8.5" transform="rotate(${a})" fill="#fffdf8" stroke="#e5dbcb" stroke-width=".6"/>`)}<circle r="2.4" fill="#f0d99f"/></g>`;
  const rosebud = '<g id="f-rosebud"><path d="M0 0C9 -6 11 -20 0 -30C-11 -20 -9 -6 0 0Z" fill="url(#gBud)"/><path d="M-1 -4C-6 -14 4 -22 3 -28" stroke="#5a0612" stroke-width="1.2" fill="none"/><path d="M0 2L-9 -9L-2 -6ZM0 2L9 -9L2 -6Z" fill="#5c8744"/></g>';
  const pearl = '<g id="f-pearl"><circle r="6" fill="url(#gPearl)"/><circle cx="-2" cy="-2.2" r="1.6" fill="#fff" opacity=".9"/></g>';
  const bell = '<g id="f-bell"><path d="M0 -14C5 -14 7 -8 7.5 -2C8 3 10 5 10 7H-10C-10 5 -8 3 -7.5 -2C-7 -8 -5 -14 0 -14Z" fill="url(#gGold)" stroke="#94661a" stroke-width=".8"/><circle cy="9" r="2.4" fill="#b8862f"/><circle cy="-16" r="2" fill="#d6a744"/></g>';
  const gyp = `<g id="f-gyp">${ring(5, (a) => `<circle cx="0" cy="-3.2" r="3.3" fill="#ffffff" stroke="#e6e0d5" stroke-width=".6" transform="rotate(${a})"/>`)}<circle r="1.6" fill="#efe5d0"/></g>`;
  const urn = '<g id="f-urn"><ellipse cy="2" rx="17" ry="14" fill="url(#gGold)" stroke="#8d6119" stroke-width="1"/><rect x="-7" y="-16" width="14" height="6" fill="url(#gGoldV)"/><ellipse cy="-17" rx="11" ry="3.5" fill="#e8c46a" stroke="#8d6119" stroke-width=".8"/><ellipse cx="-6" cy="-3" rx="4" ry="7" fill="#fff3c4" opacity=".5"/><rect x="-9" y="15" width="18" height="4" rx="1" fill="#b98a2f"/></g>';
  // carved stone and wood rosettes: highlight up-left, shadow down-right, then the face
  const carved = (id, hi, lo, face, centre) =>
    `<g id="${id}">${ring(8, (a) => `<g transform="rotate(${a})"><ellipse cx=".9" cy="-10" rx="4.6" ry="9" fill="${lo}"/><ellipse cx="-.7" cy="-12" rx="4.6" ry="9" fill="${hi}"/><ellipse cy="-11" rx="4.4" ry="8.6" fill="${face}"/></g>`)}<circle r="5" fill="${lo}"/><circle r="4.2" fill="${centre}"/><circle cx="-1" cy="-1" r="1.6" fill="#f6dc8d"/></g>`;
  return [leaf, sage, `<g id="f-mari">${mari}</g>`, jbud, jflower, rosebud, pearl, bell, gyp, urn, carved('f-srose', '#fdebd3', '#a5714a', '#dcab7f', '#c3895c'), carved('f-wrose', '#8d5d3e', '#160a04', '#4b2c1b', '#b88a3a')].join('');
}

let floraCache = null;
function flora() {
  if (!floraCache) floraCache = GRADIENTS + roseG() + peonyG() + daisyG(rng(41)) + cosmosG() + bougainG() + smallParts();
  return floraCache;
}

// ---------- ornament helpers (all sizes in px) ----------

const pathAngle = (pts, i) => {
  const [ax, ay] = pts[Math.max(0, i - 1)];
  const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
  return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
};

// A rope of blossoms along a path: leaves tucked underneath, jasmine clusters, and a
// rose or marigold every few steps. size = the radius of a rose in px.
function floralRope(pts, size, r) {
  let leaves = '';
  let blooms = '';
  pts.forEach(([x, y], i) => {
    const a = pathAngle(pts, i);
    if (i % 2 === 0) leaves += use('f-leaf', x, y, size / 52, a + 35) + use('f-leaf', x, y, size / 58, a + 145);
    const kind = i % 6;
    if (kind === 0) blooms += use('f-rose', x, y, size / 96, r() * 360);
    else if (kind === 3) blooms += use('f-mari', x, y, size / 35, r() * 360);
    else {
      blooms += use('f-jbud', x, y, size / 21, a - 70 + (r() - 0.5) * 30) + use('f-jbud', x, y, size / 23, a + 70 + (r() - 0.5) * 30);
      if (kind !== 2) blooms += use('f-jflower', x, y, size / 24, r() * 72);
    }
  });
  return leaves + blooms;
}

// A strung line of jasmine buds, alternating sides, with a rosebud now and then.
function jasmineLine(pts, size, r) {
  return pts
    .map(([x, y], i) => {
      const a = pathAngle(pts, i);
      if (i % 7 === 3) return use('f-rosebud', x, y, size / 26, a + (i % 2 ? 80 : -80));
      return use('f-jbud', x, y, size / 20, a + (i % 2 ? 70 : -70) + (r() - 0.5) * 20);
    })
    .join('');
}

// A hanging strand: pearls and jasmine, a rosebud every few, finished with a little bell.
function strandOf(x, y0, y1, size) {
  let s = '';
  let i = 0;
  for (let y = y0; y < y1; y += size * 2.1, i++) {
    if (i % 4 === 2) s += use('f-rosebud', x, y + size, size / 22, 180);
    else if (i % 2) s += use('f-pearl', x, y, size / 6);
    else s += use('f-jbud', x, y + size * 0.9, size / 18, 180);
  }
  return s + use('f-bell', x, y1 + size * 1.6, size / 9);
}

// A carved line in relief: a dark edge below-right, a light edge above-left, then the face.
function relief(d, w, face, hi = '#fbe6cc', lo = '#a06d46') {
  return `<path d="${d}" fill="none" stroke="${lo}" stroke-width="${n1(w)}" stroke-linecap="round" transform="translate(${n1(w * 0.3)} ${n1(w * 0.4)})"/><path d="${d}" fill="none" stroke="${hi}" stroke-width="${n1(w)}" stroke-linecap="round" transform="translate(${n1(-w * 0.25)} ${n1(-w * 0.35)})"/><path d="${d}" fill="none" stroke="${face}" stroke-width="${n1(w)}" stroke-linecap="round"/>`;
}

// A filled shape with a bevel: shadow offset down-right, light offset up-left, then the fill.
function bevel(d, fill, depth, hi = '#fff1dc', lo = '#93633f') {
  return `<path d="${d}" fill="${lo}" transform="translate(${n1(depth * 0.6)} ${n1(depth * 0.9)})"/><path d="${d}" fill="${hi}" opacity=".7" transform="translate(${n1(-depth * 0.5)} ${n1(-depth * 0.7)})"/><path d="${d}" fill="${fill}"/>`;
}

// A carved vine climbing a panel: a wavy stem with leaves in relief.
function carvedVine(x, y0, y1, amp, w) {
  let d = `M${n1(x)} ${n1(y1)}`;
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const y = y1 + ((y0 - y1) * i) / steps;
    d += `L${n1(x + Math.sin(i * 0.9) * amp)} ${n1(y)}`;
  }
  let s = relief(d, w, '#d6a374');
  for (let i = 2; i < steps; i += 3) {
    const y = y1 + ((y0 - y1) * i) / steps;
    const sx = x + Math.sin(i * 0.9) * amp;
    const side = i % 2 ? 1 : -1;
    s += relief(`M${n1(sx)} ${n1(y)}q${n1(side * amp * 1.4)} ${n1(-amp * 0.4)} ${n1(side * amp * 1.6)} ${n1(-amp * 1.4)}`, w * 0.8, '#d6a374');
  }
  return s;
}

// Stone grain: a small tile of soft specks.
const GRAIN = (id, dark) => `<pattern id="${id}" width="64" height="64" patternUnits="userSpaceOnUse">${(() => {
  const r = rng(id.length * 31);
  let s = '';
  for (let i = 0; i < 26; i++) s += `<circle cx="${n1(r() * 64)}" cy="${n1(r() * 64)}" r="${n1(0.6 + r() * 1.3)}" fill="${r() < 0.5 ? dark : '#fff6e8'}" opacity="${n1(0.12 + r() * 0.18)}"/>`;
  return s;
})()}</pattern>`;

// ---------- the front of the palace ----------

const WALL_DEFS = `
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ebc59e"/><stop offset="1" stop-color="#d6a175"/></linearGradient>
<linearGradient id="recess" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9b623d"/><stop offset=".6" stop-color="#b97f53"/><stop offset="1" stop-color="#c99263"/></linearGradient>
<radialGradient id="sun" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#fff4dd" stop-opacity=".38"/><stop offset="1" stop-color="#fff4dd" stop-opacity="0"/></radialGradient>
${GRAIN('grain', '#a77249')}`;

// Stone courses: one path with all the joints.
function courses(w, h, k, seed) {
  const r = rng(seed);
  let d = '';
  const ch = 0.32 * k;
  for (let y = ch, row = 0; y < h; y += ch, row++) {
    d += `M0 ${n1(y)}H${n1(w)}`;
    for (let x = (row % 2) * 0.35 * k + r() * 0.1 * k; x < w; x += 0.7 * k) d += `M${n1(x)} ${n1(y - ch)}V${n1(y)}`;
  }
  return `<path d="${d}" stroke="#bf885b" stroke-width="${n1(0.008 * k)}" opacity=".32" fill="none"/>`;
}

// A blind niche: a small cusped arch recessed into the wall, with a brass urn of flowers.
function niche(cx, base, hw, spring, k, r, vase = true) {
  const outer = archD({ cx, base, hw: hw + 0.06 * k, spring, lobes: 3 });
  const inner = archD({ cx, base, hw, spring, lobes: 3 });
  let s = bevel(outer, '#c99161', 0.012 * k) + `<path d="${inner}" fill="url(#recess)"/><path d="${inner}" fill="none" stroke="#f3d5b4" stroke-width="${n1(0.01 * k)}" opacity=".7"/>`;
  if (vase) {
    // sizes are fractions of the niche's half-width
    const uS = hw * 0.0147;
    const urnY = base - 0.05 * k - 19 * uS;
    s += use('f-leaf', cx - hw * 0.12, urnY - 17 * uS, hw * 0.0042, -40) + use('f-leaf', cx + hw * 0.12, urnY - 17 * uS, hw * 0.0042, 40);
    s += use('f-peony', cx - hw * 0.14, urnY - 26 * uS, hw * 0.00105) + use('f-rose', cx + hw * 0.05, urnY - 30 * uS, hw * 0.00125, r() * 360) + use('f-jflower', cx + hw * 0.2, urnY - 22 * uS, hw * 0.0045);
    s += use('f-urn', cx, urnY, uS);
  }
  return s;
}

// Centre of the facade: plane spans x in [-PW/2, PW/2], y in [floor, top] (world units).
export function facadeSVG({ PW, floor, top, k, door }) {
  const W = Math.round(PW * k);
  const H = Math.round((top - floor) * k);
  const X = (x) => (x + PW / 2) * k;
  const Y = (y) => (top - y) * k;
  const r = rng(3);
  const cx = X(0);
  const base = Y(floor);
  const hw = door.hw * k;
  const spring = Y(door.spring);
  const fw = 1.62 * k;
  const ftop = Y(2.55);
  let body = `<rect width="${W}" height="${H}" fill="url(#wall)"/><rect width="${W}" height="${H}" fill="url(#grain)"/>${courses(W, H, k, 3)}`;

  for (const s of [-1, 1]) {
    for (let x = 2.6; x < PW / 2 + 0.7; x += 1.3) body += niche(X(s * x), Y(-1.25), 0.42 * k, Y(0.95), k, r) + strandOf(X(s * x), Y(1.95), Y(1.2), 0.022 * k);
    // pilasters hugging the main frame, carved with a climbing vine
    const px = X(s * 1.77);
    body += bevel(`M${n1(px - 0.12 * k)} ${n1(Y(2.9))}H${n1(px + 0.12 * k)}V${n1(base)}H${n1(px - 0.12 * k)}Z`, '#e5bb90', 0.01 * k);
    body += carvedVine(px, Y(2.75), Y(-1.15), 0.035 * k, 0.012 * k);
    for (let y = -0.9; y < 2.6; y += 1.1) body += use('f-srose', px, Y(y), 0.0042 * k);
  }

  // upper screen of small niches under a dentilled cornice
  for (let x = -PW / 2 + 0.35; x < PW / 2; x += 0.5) body += niche(X(x), Y(3.05), 0.15 * k, Y(3.45), k, r, false);
  body += bevel(`M0 ${n1(Y(3.0))}H${W}V${n1(Y(2.93))}H0Z`, '#c58c5d', 0.008 * k);
  let dent = '';
  for (let x = 0; x < W; x += 0.06 * k) dent += `<rect x="${n1(x)}" y="${n1(Y(2.93))}" width="${n1(0.032 * k)}" height="${n1(0.035 * k)}" fill="#b98055"/>`;
  body += dent;

  // the frame around the doorway, edged with carved rosettes
  body += bevel(`M${n1(cx - fw)} ${n1(ftop)}H${n1(cx + fw)}V${n1(base)}H${n1(cx - fw)}Z`, '#efcaa2', 0.016 * k);
  body += `<rect x="${n1(cx - fw + 0.12 * k)}" y="${n1(ftop + 0.12 * k)}" width="${n1(fw * 2 - 0.24 * k)}" height="${n1(base - ftop - 0.12 * k)}" fill="none" stroke="#cf9a6b" stroke-width="${n1(0.02 * k)}"/>`;
  for (let x = cx - fw + 0.08 * k; x < cx + fw - 0.04 * k; x += 0.16 * k) body += use('f-srose', x, ftop + 0.065 * k, 0.0026 * k);
  for (const s of [-1, 1]) for (let y = ftop + 0.22 * k; y < base - 0.1 * k; y += 0.16 * k) body += use('f-srose', cx + s * (fw - 0.065 * k), y, 0.0026 * k);
  // spandrels: a rosette with carved vines curling out of it
  for (const s of [-1, 1]) {
    const sx = cx + s * (fw - 0.45 * k);
    const sy = ftop + 0.42 * k;
    body += relief(`M${n1(sx)} ${n1(sy)}c${n1(-s * 0.22 * k)} ${n1(0.06 * k)} ${n1(-s * 0.32 * k)} ${n1(0.22 * k)} ${n1(-s * 0.26 * k)} ${n1(0.36 * k)}`, 0.016 * k, '#d9a777');
    body += relief(`M${n1(sx)} ${n1(sy)}c${n1(s * 0.1 * k)} ${n1(-0.14 * k)} ${n1(s * 0.24 * k)} ${n1(-0.18 * k)} ${n1(s * 0.3 * k)} ${n1(-0.12 * k)}`, 0.014 * k, '#d9a777');
    body += use('f-srose', sx, sy, 0.0095 * k);
  }

  // stepped arch mouldings with bevels, outermost first, and a gilded edge
  for (const [m, fill] of [[0.34, '#c88e5e'], [0.24, '#edc699'], [0.13, '#d6a172'], [0.055, '#a86e45']]) body += bevel(archD({ cx, base, hw: hw + m * k, spring, lobes: 4 }), fill, 0.008 * k);
  body += `<path d="${archD({ cx, base, hw: hw + 0.02 * k, spring, lobes: 4 })}" fill="none" stroke="url(#gGold)" stroke-width="${n1(0.016 * k)}"/>`;
  body += floralRope(archPoints(cx, spring, hw + 0.46 * k, 0.07 * k), 0.058 * k, r);
  for (const s of [-1, 1]) body += strandOf(cx + s * (hw + 0.46 * k), spring + 0.08 * k, base - 0.65 * k, 0.026 * k);

  // plinth
  body += bevel(`M0 ${n1(Y(-1.38))}H${W}V${n1(base)}H0Z`, '#bb855a', 0.01 * k);
  body += `<rect width="${W}" height="${H}" fill="url(#sun)"/>`;

  // cut the doorway out so the doors and the courtyard show through
  const defs = `${WALL_DEFS}${flora()}<mask id="hole"><rect width="${W}" height="${H}" fill="#fff"/><path d="${archD({ cx, base: base + 2, hw, spring, lobes: 4 })}" fill="#000"/></mask>`;
  return { svg: doc(W, H, `<g mask="url(#hole)">${body}</g>`, defs), w: W, h: H };
}

// One repeating bay of side wall (tiles horizontally): a niche with an urn and a strand.
export function bayTileSVG({ floor, top, k }) {
  const BW = 1.3;
  const W = Math.round(BW * k);
  const H = Math.round((top - floor) * k);
  const Y = (y) => (top - y) * k;
  const r = rng(9);
  let body = `<rect width="${W}" height="${H}" fill="url(#wall)"/><rect width="${W}" height="${H}" fill="url(#grain)"/>${courses(W, H, k, 9)}`;
  body += niche(W / 2, Y(-1.25), 0.42 * k, Y(0.95), k, r) + strandOf(W / 2, Y(1.95), Y(1.2), 0.022 * k);
  body += niche(W / 4, Y(3.05), 0.15 * k, Y(3.45), k, r, false) + niche((W * 3) / 4, Y(3.05), 0.15 * k, Y(3.45), k, r, false);
  body += bevel(`M0 ${n1(Y(3.0))}H${W}V${n1(Y(2.93))}H0Z`, '#c58c5d', 0.008 * k) + bevel(`M0 ${n1(Y(-1.38))}H${W}V${n1(H)}H0Z`, '#bb855a', 0.01 * k);
  return { svg: doc(W, H, body, WALL_DEFS + flora()), w: W, h: H };
}

// ---------- the carved wooden doors ----------

export function doorSVG({ hw, rise, spring, k, side }) {
  // leaf spans x in [0, W]; the doorway centre is at the leaf's inner edge
  const W = Math.round(hw * k);
  const H = Math.round((spring + rise) * k);
  const cx = side < 0 ? W : 0;
  const shape = archD({ cx, base: H, hw: W, spring: H - spring * k, lobes: 4, half: side });
  const p = 0.05 * k;
  const cols = 3;
  const cw = (W - p * 2) / cols;
  let grain = '';
  const r = rng(side < 0 ? 5 : 6);
  for (let x = 0; x < W; x += 0.018 * k) grain += `<path d="M${n1(x)} 0V${H}" stroke="${r() < 0.5 ? '#21110a' : '#5a3622'}" stroke-width="${n1(0.003 * k)}" opacity="${n1(0.25 + r() * 0.3)}"/>`;
  let panels = '';
  for (let y = H - p; y > 0; ) {
    const ph = cw * 1.12;
    y -= ph;
    for (let c = 0; c < cols; c++) {
      const x = p + c * cw;
      const inset = cw * 0.12;
      panels += `<rect x="${n1(x + inset * 0.4)}" y="${n1(y + inset * 0.4)}" width="${n1(cw - inset * 0.8)}" height="${n1(ph - inset * 0.8)}" fill="#1f1009"/>`;
      panels += `<rect x="${n1(x + inset)}" y="${n1(y + inset)}" width="${n1(cw - inset * 2)}" height="${n1(ph - inset * 2)}" fill="url(#panel)"/>`;
      panels += `<path d="M${n1(x + inset)} ${n1(y + ph - inset)}V${n1(y + inset)}H${n1(x + cw - inset)}" stroke="#86593b" stroke-width="${n1(0.007 * k)}" fill="none"/><path d="M${n1(x + inset)} ${n1(y + ph - inset)}H${n1(x + cw - inset)}V${n1(y + inset)}" stroke="#140904" stroke-width="${n1(0.007 * k)}" fill="none"/>`;
      panels += use('f-wrose', x + cw / 2, y + ph / 2, (cw * 0.28) / 20);
      panels += `<circle cx="${n1(x + inset * 0.4)}" cy="${n1(y + inset * 0.4)}" r="${n1(0.017 * k)}" fill="url(#gGold)" stroke="#6b4a17" stroke-width="${n1(0.003 * k)}"/>`;
    }
  }
  const inner = side < 0 ? W - 0.1 * k : 0.1 * k;
  const ringY = H - 1.55 * k;
  const hardware =
    `<rect x="${n1(side < 0 ? W - 0.05 * k : 0)}" y="0" width="${n1(0.05 * k)}" height="${H}" fill="#24130b"/>` +
    `<rect x="${n1(side < 0 ? W * 0.35 : 0)}" y="${n1(H - 1.78 * k)}" width="${n1(W * 0.65)}" height="${n1(0.045 * k)}" rx="${n1(0.01 * k)}" fill="url(#gGoldV)" stroke="#6b4a17" stroke-width="${n1(0.004 * k)}"/>` +
    `<circle cx="${n1(inner)}" cy="${n1(ringY - 0.1 * k)}" r="${n1(0.05 * k)}" fill="url(#gGold)" stroke="#6b4a17" stroke-width="${n1(0.004 * k)}"/><circle cx="${n1(inner)}" cy="${n1(ringY - 0.1 * k)}" r="${n1(0.018 * k)}" fill="#8d6119"/>` +
    `<circle cx="${n1(inner)}" cy="${n1(ringY)}" r="${n1(0.09 * k)}" fill="none" stroke="url(#gGold)" stroke-width="${n1(0.03 * k)}"/><circle cx="${n1(inner)}" cy="${n1(ringY)}" r="${n1(0.09 * k)}" fill="none" stroke="#fff3c0" stroke-width="${n1(0.006 * k)}" stroke-dasharray="${n1(0.08 * k)} ${n1(0.5 * k)}" opacity=".7"/>`;
  const defs = `<linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${side < 0 ? '#2a170e' : '#4d2e1d'}"/><stop offset="1" stop-color="${side < 0 ? '#4d2e1d' : '#2a170e'}"/></linearGradient>
<linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a3622"/><stop offset="1" stop-color="#3a2216"/></linearGradient>
<clipPath id="leaf"><path d="${shape}"/></clipPath>${flora()}`;
  const body = `<g clip-path="url(#leaf)"><rect width="${W}" height="${H}" fill="url(#wood)"/>${grain}${panels}${hardware}</g><path d="${shape}" fill="none" stroke="#1a0c06" stroke-width="${n1(0.05 * k)}"/><path d="${shape}" fill="none" stroke="url(#gGold)" stroke-width="${n1(0.008 * k)}" opacity=".8"/>`;
  return { svg: doc(W, H, body, defs), w: W, h: H };
}

// ---------- the freestanding arch in the courtyard ----------

// Adds the points of one scallop between p0 and p1, bulging to the right of travel
// (into the opening when the outline runs clockwise). World units, y up.
function lobe(p0, p1, bulge, steps, out) {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const c = Math.hypot(dx, dy);
  const rad = c * bulge;
  const h = Math.sqrt(Math.max(0, rad * rad - (c * c) / 4));
  const nx = dy / c;
  const ny = -dx / c;
  const cx = (p0[0] + p1[0]) / 2 - nx * h;
  const cy = (p0[1] + p1[1]) / 2 - ny * h;
  const a0 = Math.atan2(p0[1] - cy, p0[0] - cx);
  let da = Math.atan2(p1[1] - cy, p1[0] - cx) - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  for (let i = 1; i <= steps; i++) out.push([cx + rad * Math.cos(a0 + (da * i) / steps), cy + rad * Math.sin(a0 + (da * i) / steps)]);
}

const pointedUp = (hw, spring, point, n) => {
  const e = hw * point * 2;
  const R = hw + e;
  const ta = Math.acos(-e / R);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.PI - ((Math.PI - ta) * i) / n;
    return [e + R * Math.cos(t), spring + R * Math.sin(t)];
  });
};

// The arch frame's silhouette as one solid inverted U: plinths, pillars, a pointed
// outer arch with a finial, and a cusped opening down to the floor. World units, y up.
export function frameGeometry({ hw, floor, spring, band, lobes = 5 }) {
  const left = pointedUp(hw, spring, 0.18, lobes);
  const ridge = left.concat(left.map(([x, y]) => [-x, y]).reverse().slice(1));
  const opening = [[-hw, floor], ridge[0]];
  for (let i = 1; i < ridge.length; i++) lobe(ridge[i - 1], ridge[i], 0.62, 6, opening);
  opening.push([hw, floor]);
  const ow = hw + band;
  const arcAll = pointedUp(ow, spring, 0.22, 24);
  const arc = arcAll.slice(0, -1);
  const apexOuter = arcAll[24][1];
  const finial = apexOuter + band * 0.9;
  const plinth = band * 0.25;
  const outer = [
    [-ow - plinth, floor], [-ow - plinth, floor + 0.28], [-ow, floor + 0.32],
    ...arc,
    [-band * 0.25, apexOuter], [0, finial], [band * 0.25, apexOuter],
    ...arc.map(([x, y]) => [-x, y]).reverse(),
    [ow, floor + 0.32], [ow + plinth, floor + 0.28], [ow + plinth, floor],
  ];
  return { outline: outer.concat([...opening].reverse()), opening, apexOuter, finial, ow, plinth };
}

// Paint for the front of the arch frame. The texture spans x in [-HW, HW], y in [floor, top].
export function frameSVG({ hw, floor, spring, apex, band, k, HW, top, geo }) {
  const W = Math.round(HW * 2 * k);
  const H = Math.round((top - floor) * k);
  const X = (x) => (x + HW) * k;
  const Y = (y) => (top - y) * k;
  const r = rng(13);
  const cx = X(0);
  const base = Y(floor);
  const s = Y(spring);
  const B = band * k;
  const toPath = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n1(X(x))} ${n1(Y(y))}`).join('');
  let body = `<rect width="${W}" height="${H}" fill="url(#fStone)"/><rect width="${W}" height="${H}" fill="url(#fgrain)"/>`;

  // stepped, bevelled mouldings around the opening
  // sunlit carving: soft warm shadows rather than dark brown
  for (const [m, fill] of [[0.9, '#dfae80'], [0.7, '#f4d8b5'], [0.5, '#e8bc92'], [0.3, '#f7dfc1'], [0.12, '#d29e70']]) {
    body += bevel(archD({ cx, base, hw: hw * k + B * m, spring: s, lobes: 5 }), fill, Math.max(1.2, B * 0.026), '#fff4e3', '#b9875c');
  }
  // pillars: a recessed panel with a carved vine and a lotus at its foot
  for (const side of [-1, 1]) {
    const px = X(side * (hw + band * 0.5));
    const pw = B * 0.62;
    const top0 = s + B * 0.38;
    const bot = base - 0.42 * k;
    body += bevel(`M${n1(px - pw / 2)} ${n1(top0)}H${n1(px + pw / 2)}V${n1(bot)}H${n1(px - pw / 2)}Z`, '#d9a679', Math.max(1.5, B * 0.03), '#fbe7cf', '#9a6842');
    body += carvedVine(px, top0 + B * 0.25, bot - B * 0.3, pw * 0.16, Math.max(1.6, B * 0.045));
    body += use('f-srose', px, top0 + B * 0.18, (pw * 0.34) / 20) + use('f-srose', px, bot - B * 0.2, (pw * 0.34) / 20);
    // capital where the arch springs, with a gold band
    const cap = `M${n1(X(side < 0 ? -geo.ow - geo.plinth * 0.6 : hw))} ${n1(s - B * 0.16)}H${n1(X(side < 0 ? -hw : geo.ow + geo.plinth * 0.6))}V${n1(s + B * 0.16)}H${n1(X(side < 0 ? -geo.ow - geo.plinth * 0.6 : hw))}Z`;
    body += bevel(cap, '#c99062', Math.max(1.5, B * 0.03));
    body += `<rect x="${n1(Math.min(X(side * hw), X(side * (geo.ow + geo.plinth * 0.6))))}" y="${n1(s - B * 0.035)}" width="${n1((band + geo.plinth * 0.6) * k)}" height="${n1(B * 0.07)}" fill="url(#gGoldV)"/>`;
    // plinth: a band of carved lotus petals
    for (let i = 0; i < 4; i++) body += use('f-srose', X(side * (hw + band * (0.18 + i * 0.22))), base - 0.16 * k, (B * 0.17) / 20);
  }
  // a gilded edge right at the opening
  body += `<path d="${toPath(geo.opening)}" fill="none" stroke="url(#gGold)" stroke-width="${n1(Math.max(2, B * 0.07))}"/>`;
  // jasmine lining just outside the opening, and a full floral rope along the arch band
  body += jasmineLine(archPoints(cx, s, hw * k + B * 0.22, B * 0.11), B * 0.28, r);
  body += floralRope(archPoints(cx, s, hw * k + B * 0.62, B * 0.2), B * 0.27, r);
  for (const side of [-1, 1]) body += strandOf(X(side * (hw + band * 0.62)), s + B * 0.25, s + B * 2.6, B * 0.09);
  // keystone: a carved lotus medallion with a gold heart
  body += use('f-srose', cx, Y(apex) - B * 0.5, (B * 0.55) / 20);
  // gilded finial and a fine border where stone meets sky
  body += `<path d="M${n1(cx)} ${n1(Y(geo.finial))}C${n1(cx + B * 0.3)} ${n1(Y(geo.apexOuter + band * 0.4))} ${n1(cx + B * 0.22)} ${n1(Y(geo.apexOuter))} ${n1(cx)} ${n1(Y(geo.apexOuter - band * 0.1))}C${n1(cx - B * 0.22)} ${n1(Y(geo.apexOuter))} ${n1(cx - B * 0.3)} ${n1(Y(geo.apexOuter + band * 0.4))} ${n1(cx)} ${n1(Y(geo.finial))}Z" fill="url(#gGold)" stroke="#8d6119" stroke-width="${n1(Math.max(1, B * 0.02))}"/>`;
  const outline = `${toPath(geo.outline)}Z`;
  body += `<path d="${outline}" fill="none" stroke="#a87048" stroke-width="${n1(Math.max(2, B * 0.08))}"/><path d="${outline}" fill="none" stroke="#f6dcbc" stroke-width="${n1(Math.max(1, B * 0.025))}" transform="translate(${n1(-B * 0.02)} ${n1(-B * 0.03)})" opacity=".8"/>`;
  const defs = `<linearGradient id="fStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5d8b4"/><stop offset="1" stop-color="#dcab7e"/></linearGradient>${GRAIN('fgrain', '#a77249')}${flora()}`;
  return { svg: doc(W, H, body, defs), w: W, h: H };
}

export function jaliSVG({ hw, rise, spring, k, side }) {
  const W = Math.round(hw * k);
  const H = Math.round((spring + rise) * k);
  const cx = side < 0 ? W : 0;
  const shape = archD({ cx, base: H, hw: W, spring: H - spring * k, lobes: 5, half: side });
  const t = Math.max(10, 0.1 * k);
  const sw = n1(Math.max(1.4, 0.012 * k));
  const star = (x, y) => `<path d="M${n1(x)} ${n1(y - t * 0.22)}L${n1(x + t * 0.07)} ${n1(y - t * 0.07)}L${n1(x + t * 0.22)} ${n1(y)}L${n1(x + t * 0.07)} ${n1(y + t * 0.07)}L${n1(x)} ${n1(y + t * 0.22)}L${n1(x - t * 0.07)} ${n1(y + t * 0.07)}L${n1(x - t * 0.22)} ${n1(y)}L${n1(x - t * 0.07)} ${n1(y - t * 0.07)}Z" fill="url(#gGold)"/>`;
  const defs = `<pattern id="lat" width="${n1(t)}" height="${n1(t)}" patternUnits="userSpaceOnUse">
${[[0, 0], [t, 0], [0, t], [t, t]].map(([x, y]) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(t / 2)}" fill="none" stroke="#a87a2a" stroke-width="${sw}"/><circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(t / 2)}" fill="none" stroke="#f3d27e" stroke-width="${n1(sw * 0.45)}"/>`).join('')}
${star(t / 2, t / 2)}</pattern>
<clipPath id="leaf"><path d="${shape}"/></clipPath>${GRADIENTS}`;
  let rails = '';
  for (let y = H * 0.25; y < H; y += H * 0.25) rails += `<rect x="0" y="${n1(y)}" width="${W}" height="${n1(0.035 * k)}" fill="url(#gGoldV)"/>`;
  const edge = side < 0 ? W - 0.04 * k : 0;
  const body = `<g clip-path="url(#leaf)"><rect width="${W}" height="${H}" fill="url(#lat)"/>${rails}<rect x="${n1(edge)}" y="0" width="${n1(0.04 * k)}" height="${H}" fill="url(#gGold)"/></g><path d="${shape}" fill="none" stroke="#9c6f22" stroke-width="${n1(0.05 * k)}"/><path d="${shape}" fill="none" stroke="#f6dc8e" stroke-width="${n1(0.012 * k)}"/>`;
  return { svg: doc(W, H, body, defs), w: W, h: H };
}

// ---------- the courtyard ----------

// Golden hour: clear blue overhead warming to apricot at the horizon, a soft glow where
// the sun sits low behind the palace, and banks of cloud lit warm from below.
export function skySVG() {
  const W = 1024;
  const H = 1024;
  const r = rng(11);
  let clouds = '';
  // a few long banks low down (their undersides catch the sun), then thin high streaks
  for (let i = 0; i < 9; i++) {
    const x = r() * W;
    const y = 360 + r() * 300;
    const w = 120 + r() * 160;
    let bank = '';
    for (let j = 0; j < 5; j++) bank += `<ellipse cx="${n1(x + (j - 2) * w * 0.32 + (r() - 0.5) * 30)}" cy="${n1(y - Math.sin((j / 4) * Math.PI) * (14 + r() * 16))}" rx="${n1(w * (0.32 + r() * 0.14))}" ry="${n1(16 + r() * 14)}"/>`;
    clouds += `<g fill="url(#cloudLit)" opacity="${n1(0.55 + r() * 0.3)}">${bank}</g>`;
  }
  let streaks = '';
  for (let i = 0; i < 7; i++) streaks += `<ellipse cx="${n1(r() * W)}" cy="${n1(120 + r() * 230)}" rx="${n1(140 + r() * 200)}" ry="${n1(4 + r() * 6)}" fill="#fff" opacity="${n1(0.22 + r() * 0.25)}"/>`;
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fa8d6"/><stop offset=".3" stop-color="#9dcae6"/><stop offset=".52" stop-color="#d9e8ec"/><stop offset=".64" stop-color="#f7e6d2"/><stop offset=".74" stop-color="#f9d2a6"/><stop offset="1" stop-color="#f2bb87"/></linearGradient>
<radialGradient id="sunGlow" cx=".5" cy=".73" r=".38"><stop offset="0" stop-color="#fff3d2" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe1b0" stop-opacity=".5"/><stop offset="1" stop-color="#ffe1b0" stop-opacity="0"/></radialGradient>
<linearGradient id="cloudLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fdf1e6"/><stop offset="1" stop-color="#f6cfae"/></linearGradient>
<filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="softer" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="4"/></filter>`;
  return { svg: doc(W, H, `<rect width="${W}" height="${H}" fill="url(#sky)"/><g filter="url(#softer)">${streaks}</g><g filter="url(#soft)">${clouds}</g><rect width="${W}" height="${H}" fill="url(#sunGlow)"/>`, defs), w: W, h: H };
}

// ---------- the palace across the pool ----------
// A two-storey Rajput palace wing seen across the water at golden hour: a lamplit
// arcade on stepped ghats, jharokha balconies with curved roofs between jali screens,
// marigold swags, chhajja eaves on brackets, a crenellated parapet, chhatris along the
// roof and a great domed pavilion at the centre. It is far away, so the shading is soft
// and a little hazy. Plane spans x in [-CW/2, CW/2], y in [floor, top] (world units).
export const PALACE_TOP = 3.45;
export function palaceSVG({ CW, floor, k }) {
  const top = PALACE_TOP;
  const W = Math.round(CW * k);
  const H = Math.round((top - floor) * k);
  const X = (x) => (x + CW / 2) * k;
  const Y = (y) => (top - y) * k;
  const u = (v) => n1(v * k); // a world length in px
  const half = CW / 2;
  const each = (step, fn, skip = () => false) => {
    let out = '';
    for (let i = -Math.ceil(half / step); i <= Math.ceil(half / step); i++) if (!skip(i * step)) out += fn(i * step, i);
    return out;
  };
  const PAV = 1.45; // half-width of the central pavilion's base

  // --- ghats: three wide steps down into the water
  let body = '';
  [[-1.68, -1.6, '#d9b291'], [-1.6, -1.52, '#e6c3a2'], [-1.52, -1.44, '#efd2b4']].forEach(([y0, y1, c]) => {
    body += `<rect x="0" y="${n1(Y(y1))}" width="${W}" height="${u(y1 - y0)}" fill="${c}"/><rect x="0" y="${n1(Y(y1))}" width="${W}" height="${u(0.012)}" fill="#fbe8d2"/>`;
  });

  // --- ground floor: the arcade, each arch lit by a hanging lantern
  const gBase = -1.44;
  const gTop = -0.22;
  body += `<rect x="0" y="${n1(Y(gTop))}" width="${W}" height="${u(gTop - gBase)}" fill="url(#pStone)"/>`;
  body += each(0.62, (x) => {
    const cx = X(x);
    const outer = archD({ cx, base: Y(gBase), hw: 0.24 * k, spring: Y(-0.82), lobes: 3 });
    const inner = archD({ cx, base: Y(gBase), hw: 0.2 * k, spring: Y(-0.8), lobes: 3 });
    // the lantern hangs from the crown of the arch on a fine chain
    const ly = Y(-0.86);
    return `<path d="${outer}" fill="#e3bb98"/><path d="${inner}" fill="url(#pArch)"/>
<path d="${inner}" fill="url(#pLamp)"/>
<path d="M${n1(cx)} ${n1(Y(-0.62))}V${n1(ly - 0.05 * k)}" stroke="#8a6526" stroke-width="${n1(Math.max(1, 0.006 * k))}"/>
<path d="M${n1(cx - 0.035 * k)} ${n1(ly - 0.04 * k)}H${n1(cx + 0.035 * k)}L${n1(cx + 0.045 * k)} ${n1(ly + 0.05 * k)}L${n1(cx)} ${n1(ly + 0.09 * k)}L${n1(cx - 0.045 * k)} ${n1(ly + 0.05 * k)}Z" fill="url(#gGold)"/>
<circle cx="${n1(cx)}" cy="${n1(ly + 0.02 * k)}" r="${n1(0.022 * k)}" fill="#fff3c4"/>
<rect x="${n1(X(x + 0.31) - 0.045 * k)}" y="${n1(Y(-0.84))}" width="${u(0.09)}" height="${u(-0.84 - gBase)}" fill="#f4d8bb"/>
<rect x="${n1(X(x + 0.31) - 0.045 * k)}" y="${n1(Y(-0.84))}" width="${u(0.02)}" height="${u(-0.84 - gBase)}" fill="#fbead6"/>
<rect x="${n1(X(x + 0.31) - 0.065 * k)}" y="${n1(Y(-0.8))}" width="${u(0.13)}" height="${u(0.04)}" fill="#e2b994"/>`;
  });
  // a band of carved rosettes above the arches
  body += `<rect x="0" y="${n1(Y(-0.36))}" width="${W}" height="${u(0.1)}" fill="#ecc9a7"/>`;
  body += each(0.155, (x) => `<circle cx="${n1(X(x))}" cy="${n1(Y(-0.31))}" r="${u(0.026)}" fill="#dcae86"/><circle cx="${n1(X(x))}" cy="${n1(Y(-0.31))}" r="${u(0.011)}" fill="#f7e2c9"/>`);

  // --- the first eave (chhajja) on little brackets, with its shadow
  const eave = (y, overhang = 0.07) => {
    let e = `<rect x="0" y="${n1(Y(y - 0.035))}" width="${W}" height="${u(0.07)}" fill="#c99872" opacity=".55"/>`;
    e += each(0.155, (x) => `<path d="M${n1(X(x) - 0.018 * k)} ${n1(Y(y))}h${u(0.036)}l${u(-0.01)} ${u(0.06)}h${u(-0.016)}z" fill="#d7a983"/>`);
    e += `<path d="M0 ${n1(Y(y + overhang * 0.25))}H${W}V${n1(Y(y - 0.005))}H0Z" fill="#f6dfc6"/><path d="M0 ${n1(Y(y + overhang * 0.25))}H${W}" stroke="#fff1df" stroke-width="${n1(Math.max(1, 0.008 * k))}"/>`;
    return e;
  };
  body += eave(gTop);

  // --- first floor: jali screens, and a jharokha every third bay
  const fBase = gTop + 0.02;
  const fTop = 0.92;
  body += `<rect x="0" y="${n1(Y(fTop))}" width="${W}" height="${u(fTop - fBase)}" fill="url(#pStone)"/>`;
  body += each(0.62, (x) => {
    const cx = X(x);
    return `<rect x="${n1(cx - 0.21 * k)}" y="${n1(Y(0.66))}" width="${u(0.42)}" height="${u(0.66 - 0.06)}" fill="#e7c09d"/>
<path d="${archD({ cx, base: Y(0.06), hw: 0.17 * k, spring: Y(0.42), lobes: 3 })}" fill="url(#pJali)"/>
<path d="${archD({ cx, base: Y(0.06), hw: 0.17 * k, spring: Y(0.42), lobes: 3 })}" fill="none" stroke="#f9e3c8" stroke-width="${n1(Math.max(1, 0.01 * k))}"/>`;
  });
  // marigold swags along the first floor, hung between the jharokhas
  const swag = (x0, x1, y, sag) => {
    let d = '';
    const n = Math.max(6, Math.round((x1 - x0) / 0.028));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const yy = y - sag * 4 * t * (1 - t);
      const c = i % 5 === 2 ? '#c8102e' : i % 2 ? '#f7b52c' : '#ee7c13';
      d += `<circle cx="${n1(X(x))}" cy="${n1(Y(yy))}" r="${u(0.017)}" fill="${c}"/>`;
    }
    return d + `<path d="M${n1(X((x0 + x1) / 2))} ${n1(Y(y - sag))}v${u(0.1)}" stroke="#ee7c13" stroke-width="${u(0.022)}" stroke-dasharray="${u(0.02)} ${u(0.008)}"/>`;
  };
  const jharokha = (x) => {
    const cx = X(x);
    const hw = 0.36;
    const b = 0.0; // the balcony floor
    let j = '';
    // a fan of corbels under the balcony
    for (let i = 0; i < 4; i++) {
      const w = hw * (0.9 - i * 0.2);
      j += `<rect x="${n1(cx - w * k)}" y="${n1(Y(b - i * 0.045))}" width="${u(w * 2)}" height="${u(0.045)}" fill="${i % 2 ? '#dfb48e' : '#efcfaf'}"/>`;
    }
    j += `<path d="M${n1(cx - 0.05 * k)} ${n1(Y(b - 0.18))}h${u(0.1)}l${u(-0.05)} ${u(0.08)}z" fill="#d6a67f"/>`;
    // balcony slab, the body with three openings, a low jali parapet
    j += `<rect x="${n1(cx - (hw + 0.04) * k)}" y="${n1(Y(b + 0.035))}" width="${u((hw + 0.04) * 2)}" height="${u(0.04)}" fill="#f8e3cb"/>`;
    j += `<rect x="${n1(cx - hw * k)}" y="${n1(Y(b + 0.62))}" width="${u(hw * 2)}" height="${u(0.6)}" fill="#f1d3b4"/>`;
    for (const o of [-0.24, 0, 0.24]) {
      const ox = X(x + o);
      j += `<path d="${archD({ cx: ox, base: Y(b + 0.18), hw: 0.085 * k, spring: Y(b + 0.44), lobes: 3 })}" fill="url(#pWin)"/>`;
    }
    for (const o of [-0.36, -0.12, 0.12, 0.36]) j += `<rect x="${n1(X(x + o) - 0.012 * k)}" y="${n1(Y(b + 0.56))}" width="${u(0.024)}" height="${u(0.52)}" fill="#fbe9d4"/>`;
    j += `<rect x="${n1(cx - hw * k)}" y="${n1(Y(b + 0.18))}" width="${u(hw * 2)}" height="${u(0.14)}" fill="url(#pJali)"/>`;
    j += `<rect x="${n1(cx - hw * k)}" y="${n1(Y(b + 0.185))}" width="${u(hw * 2)}" height="${u(0.012)}" fill="#fbe9d4"/>`;
    // the curved bangaldar roof with a little gilded finial
    const rb = Y(b + 0.62);
    const rw = (hw + 0.08) * k;
    j += `<path d="M${n1(cx - rw)} ${n1(rb + 0.02 * k)}Q${n1(cx - rw * 0.9)} ${n1(rb - 0.2 * k)} ${n1(cx)} ${n1(rb - 0.22 * k)}Q${n1(cx + rw * 0.9)} ${n1(rb - 0.2 * k)} ${n1(cx + rw)} ${n1(rb + 0.02 * k)}Z" fill="url(#pRoof)"/>`;
    j += `<path d="M${n1(cx - rw)} ${n1(rb + 0.02 * k)}Q${n1(cx - rw * 0.9)} ${n1(rb - 0.2 * k)} ${n1(cx)} ${n1(rb - 0.22 * k)}Q${n1(cx + rw * 0.9)} ${n1(rb - 0.2 * k)} ${n1(cx + rw)} ${n1(rb + 0.02 * k)}" fill="none" stroke="#fff4e6" stroke-width="${n1(Math.max(1, 0.01 * k))}"/>`;
    j += `<circle cx="${n1(cx)}" cy="${n1(rb - 0.25 * k)}" r="${u(0.022)}" fill="url(#gGold)"/><path d="M${n1(cx)} ${n1(rb - 0.27 * k)}v${u(-0.06)}" stroke="#c9952f" stroke-width="${n1(Math.max(1, 0.01 * k))}"/>`;
    return j;
  };
  const jx = [];
  for (let i = -Math.ceil(half / 1.86); i <= Math.ceil(half / 1.86); i++) if (Math.abs(i * 1.86) > PAV + 0.2) jx.push(i * 1.86);
  // swags between neighbouring jharokhas (and from the pavilion to the first ones)
  const stops = [...jx, -PAV, PAV].sort((a, b) => a - b);
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1] + (stops[i - 1] === PAV ? 0.04 : 0.42);
    const b = stops[i] - (stops[i] === -PAV ? 0.04 : 0.42);
    if (b - a > 0.3) body += swag(a, b, 0.78, 0.16) + swag(a, b, 0.78, 0.08);
  }
  body += jx.map(jharokha).join('');

  // --- the second eave and a crenellated parapet
  body += eave(fTop);
  body += `<rect x="0" y="${n1(Y(1.14))}" width="${W}" height="${u(0.2)}" fill="#efcfae"/>`;
  body += each(0.124, (x) => `<path d="M${n1(X(x) - 0.04 * k)} ${n1(Y(1.14))}v${u(-0.06)}q${u(0.04)} ${u(-0.06)} ${u(0.08)} 0v${u(0.06)}z" fill="#f4d9bc"/><rect x="${n1(X(x) - 0.012 * k)}" y="${n1(Y(1.08))}" width="${u(0.024)}" height="${u(0.06)}" rx="${u(0.012)}" fill="#d3a47d"/>`);

  // --- chhatris along the roof
  const dome = (cx, b, hw, h, fill = 'url(#pDome)') => {
    const d = `M${n1(cx - hw)} ${n1(b)}C${n1(cx - hw * 1.28)} ${n1(b - h * 0.4)} ${n1(cx - hw * 0.5)} ${n1(b - h * 0.78)} ${n1(cx)} ${n1(b - h)}C${n1(cx + hw * 0.5)} ${n1(b - h * 0.78)} ${n1(cx + hw * 1.28)} ${n1(b - h * 0.4)} ${n1(cx + hw)} ${n1(b)}Z`;
    // lotus petals round its foot, a gilded finial on top
    let petals = '';
    for (let i = -3; i <= 3; i++) petals += `<ellipse cx="${n1(cx + (i / 3.4) * hw)}" cy="${n1(b - h * 0.04)}" rx="${n1(hw * 0.16)}" ry="${n1(h * 0.08)}" fill="#f7ebdd" opacity=".9"/>`;
    const f = b - h;
    return `<path d="${d}" fill="${fill}"/><path d="${d}" fill="url(#pDomeLight)"/>${petals}
<path d="M${n1(cx)} ${n1(f + h * 0.02)}v${n1(-h * 0.3)}" stroke="#b9862a" stroke-width="${n1(Math.max(1.2, hw * 0.06))}"/>
<circle cx="${n1(cx)}" cy="${n1(f - h * 0.08)}" r="${n1(hw * 0.1)}" fill="url(#gGold)"/><circle cx="${n1(cx)}" cy="${n1(f - h * 0.18)}" r="${n1(hw * 0.07)}" fill="url(#gGold)"/>`;
  };
  const chhatri = (x, b, hw) => {
    const cx = X(x);
    const B = Y(b);
    const w = hw * k;
    let c = `<rect x="${n1(cx - w * 1.05)}" y="${n1(B - 0.04 * k)}" width="${n1(w * 2.1)}" height="${u(0.04)}" fill="#e9c4a0"/>`;
    for (const o of [-0.85, -0.3, 0.3, 0.85]) c += `<rect x="${n1(cx + o * w - 0.016 * k)}" y="${n1(B - 0.04 * k - w * 1.1)}" width="${u(0.032)}" height="${n1(w * 1.1)}" fill="#fbe7d2"/>`;
    c += `<rect x="${n1(cx - w * 0.85)}" y="${n1(B - 0.04 * k - w * 1.1)}" width="${n1(w * 1.7)}" height="${n1(w * 1.1)}" fill="#cf9f7a" opacity=".35"/>`;
    const eb = B - 0.04 * k - w * 1.1;
    c += `<path d="M${n1(cx - w * 1.3)} ${n1(eb)}L${n1(cx + w * 1.3)} ${n1(eb)}L${n1(cx + w * 1.05)} ${n1(eb - w * 0.18)}L${n1(cx - w * 1.05)} ${n1(eb - w * 0.18)}Z" fill="#f5dcc0"/>`;
    return c + dome(cx, eb - w * 0.18, w * 0.95, w * 1.55);
  };
  for (const x of jx) body += chhatri(x, 1.14, 0.2);
  for (let i = -Math.ceil(half / 1.86); i <= Math.ceil(half / 1.86); i++) {
    const x = (i + 0.5) * 1.86;
    if (Math.abs(x) > PAV + 0.5) body += chhatri(x, 1.14, 0.12);
  }

  // --- the central pavilion: a raised hall of three arches, its own eave, a great dome
  const pc = X(0);
  const pb = Y(-0.22);
  const pt = Y(1.62);
  body += `<rect x="${n1(pc - PAV * k)}" y="${n1(pt)}" width="${u(PAV * 2)}" height="${n1(pb - pt)}" fill="url(#pStone)"/>`;
  body += `<rect x="${n1(pc - PAV * k)}" y="${n1(pt)}" width="${u(0.05)}" height="${n1(pb - pt)}" fill="#fbe8d3"/><rect x="${n1(pc + PAV * k - 0.05 * k)}" y="${n1(pt)}" width="${u(0.05)}" height="${n1(pb - pt)}" fill="#d9ab85"/>`;
  for (const o of [-0.86, 0, 0.86]) {
    const ox = X(o);
    const hw = o ? 0.27 : 0.36;
    body += `<path d="${archD({ cx: ox, base: Y(0.02), hw: (hw + 0.05) * k, spring: Y(o ? 0.9 : 1.02), lobes: 4 })}" fill="#e6bf9b"/>`;
    body += `<path d="${archD({ cx: ox, base: Y(0.02), hw: hw * k, spring: Y(o ? 0.88 : 1.0), lobes: 4 })}" fill="url(#pArch)"/>`;
    body += `<path d="${archD({ cx: ox, base: Y(0.02), hw: hw * k, spring: Y(o ? 0.88 : 1.0), lobes: 4 })}" fill="url(#pLamp)"/>`;
    // a chandelier of light in each, and a jali balustrade
    body += `<circle cx="${n1(ox)}" cy="${n1(Y(o ? 0.62 : 0.72))}" r="${u(o ? 0.05 : 0.07)}" fill="url(#pGlow)"/><circle cx="${n1(ox)}" cy="${n1(Y(o ? 0.62 : 0.72))}" r="${u(0.018)}" fill="#fff6d6"/>`;
    body += `<rect x="${n1(ox - hw * k)}" y="${n1(Y(0.2))}" width="${u(hw * 2)}" height="${u(0.18)}" fill="url(#pJali)"/>`;
  }
  // the long marigold toran across the pavilion's front
  body += swag(-PAV + 0.04, PAV - 0.04, 1.42, 0.1);
  for (let x = -PAV + 0.12; x < PAV; x += 0.16) body += `<path d="M${n1(X(x))} ${n1(Y(1.46))}l${u(-0.02)} ${u(0.08)}l${u(0.02)} ${u(0.03)}l${u(0.02)} ${u(-0.03)}z" fill="#4f7d3a"/>`;
  // its eave and a pierced parapet, with small chhatris on the corners
  body += `<path d="M${n1(pc - (PAV + 0.12) * k)} ${n1(pt)}H${n1(pc + (PAV + 0.12) * k)}L${n1(pc + PAV * k)} ${n1(pt - 0.07 * k)}H${n1(pc - PAV * k)}Z" fill="#f6dfc6"/>`;
  body += `<rect x="${n1(pc - PAV * k)}" y="${n1(pt - 0.25 * k)}" width="${u(PAV * 2)}" height="${u(0.18)}" fill="url(#pJali)"/><rect x="${n1(pc - PAV * k)}" y="${n1(pt - 0.27 * k)}" width="${u(PAV * 2)}" height="${u(0.03)}" fill="#f7e1c8"/>`;
  for (const s of [-1, 1]) body += chhatri(s * (PAV - 0.18), 1.89, 0.16);
  // the drum and the great dome, the sun catching its left side
  const db = Y(1.89);
  body += `<rect x="${n1(pc - 0.62 * k)}" y="${n1(db - 0.22 * k)}" width="${u(1.24)}" height="${u(0.22)}" fill="#f1d6b9"/>`;
  for (let x = -0.5; x <= 0.5; x += 0.2) body += `<path d="${archD({ cx: X(x), base: db - 0.03 * k, hw: 0.045 * k, spring: db - 0.12 * k, lobes: 3 })}" fill="#c7946f"/>`;
  body += `<rect x="${n1(pc - 0.7 * k)}" y="${n1(db - 0.25 * k)}" width="${u(1.4)}" height="${u(0.04)}" fill="#fbe9d6"/>`;
  body += dome(pc, db - 0.25 * k, 0.62 * k, 1.2 * k);

  // a soft haze: the palace is far away across the water
  body += `<rect width="${W}" height="${H}" fill="url(#pHaze)"/>`;

  const defs = `${GRADIENTS}
<linearGradient id="pStone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dcc0"/><stop offset="1" stop-color="#e9c29f"/></linearGradient>
<linearGradient id="pArch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e5a3c"/><stop offset=".7" stop-color="#b47d58"/><stop offset="1" stop-color="#cf9e78"/></linearGradient>
<radialGradient id="pLamp" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#ffd27a" stop-opacity=".75"/><stop offset=".6" stop-color="#ffb653" stop-opacity=".22"/><stop offset="1" stop-color="#ffb653" stop-opacity="0"/></radialGradient>
<radialGradient id="pGlow"><stop offset="0" stop-color="#fff2c6"/><stop offset=".5" stop-color="#ffd27a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
<linearGradient id="pWin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6444"/><stop offset="1" stop-color="#c79068"/></linearGradient>
<linearGradient id="pRoof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbeedf"/><stop offset="1" stop-color="#e2c3a5"/></linearGradient>
<linearGradient id="pDome" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fffaf3"/><stop offset=".55" stop-color="#f1e3d4"/><stop offset="1" stop-color="#d5bca5"/></linearGradient>
<radialGradient id="pDomeLight" cx=".3" cy=".45" r=".5"><stop offset="0" stop-color="#fff2d9" stop-opacity=".7"/><stop offset="1" stop-color="#fff2d9" stop-opacity="0"/></radialGradient>
<linearGradient id="pHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e7dc" stop-opacity=".18"/><stop offset=".6" stop-color="#f3e7dc" stop-opacity=".08"/><stop offset="1" stop-color="#f3e7dc" stop-opacity="0"/></linearGradient>
<pattern id="pJali" width="${n1(Math.max(4, 0.04 * k))}" height="${n1(Math.max(4, 0.04 * k))}" patternUnits="userSpaceOnUse"><rect width="100%" height="100%" fill="#b9845f"/><circle cx="50%" cy="50%" r="${n1(Math.max(1.4, 0.016 * k))}" fill="none" stroke="#f3d8ba" stroke-width="${n1(Math.max(0.8, 0.006 * k))}"/></pattern>`;
  return { svg: doc(W, H, body, defs), w: W, h: H };
}

// Polished stone floor: warm marble tiles with soft veins and a little inlaid star at each corner.
export function floorTileSVG() {
  const S = 512;
  const r = rng(21);
  let veins = '';
  for (let i = 0; i < 10; i++) {
    let d = `M${n1(r() * S)} ${n1(r() * S)}`;
    for (let j = 0; j < 4; j++) d += `q${n1((r() - 0.5) * 120)} ${n1((r() - 0.5) * 120)} ${n1((r() - 0.5) * 160)} ${n1((r() - 0.5) * 160)}`;
    veins += `<path d="${d}" stroke="#c9a17b" stroke-width="${n1(0.8 + r() * 1.6)}" fill="none" opacity="${n1(0.18 + r() * 0.2)}"/>`;
  }
  const star = (x, y) => `<path d="M${x} ${y - 22}L${x + 7} ${y - 7}L${x + 22} ${y}L${x + 7} ${y + 7}L${x} ${y + 22}L${x - 7} ${y + 7}L${x - 22} ${y}L${x - 7} ${y - 7}Z" fill="#b9714a"/><circle cx="${x}" cy="${y}" r="5" fill="#6f8d5d"/>`;
  const body = `<rect width="${S}" height="${S}" fill="#efdcc4"/><rect width="${S / 2}" height="${S / 2}" fill="#e7cfb2"/><rect x="${S / 2}" y="${S / 2}" width="${S / 2}" height="${S / 2}" fill="#e7cfb2"/>${veins}
<path d="M0 0H${S}M0 ${S / 2}H${S}M0 ${S}H${S}M0 0V${S}M${S / 2} 0V${S}M${S} 0V${S}" stroke="#c49a73" stroke-width="5"/>${[[0, 0], [S / 2, 0], [S, 0], [0, S / 2], [S / 2, S / 2], [S, S / 2], [0, S], [S / 2, S], [S, S]].map(([x, y]) => star(x, y)).join('')}`;
  return { svg: doc(S, S, body), w: S, h: S };
}

export function waterTileSVG() {
  const S = 512;
  const r = rng(33);
  let waves = '';
  for (let i = 0; i < 18; i++) {
    const y = (i + 0.5) * (S / 18);
    let d = `M0 ${n1(y)}`;
    for (let x = 0; x <= S; x += 32) d += `L${x} ${n1(y + Math.sin((x / S) * Math.PI * 4 + i) * 3)}`;
    waves += `<path d="${d}" stroke="${i % 2 ? '#dcf4f3' : '#76b9bf'}" stroke-width="${i % 2 ? 2 : 1.5}" opacity=".55" fill="none"/>`;
  }
  for (let i = 0; i < 40; i++) waves += `<ellipse cx="${n1(r() * S)}" cy="${n1(r() * S)}" rx="${n1(4 + r() * 10)}" ry="1.4" fill="#ffffff" opacity="${n1(0.25 + r() * 0.4)}"/>`;
  return { svg: doc(S, S, `<rect width="${S}" height="${S}" fill="#a5d7d8"/>${waves}`), w: S, h: S };
}

// ---------- the flower atlas ----------

export const FLOWER_CELLS = ['daisy', 'cosmos', 'rose', 'bougainvillea', 'sprig', 'babysbreath', 'peony'];

function sprigCell(r) {
  let s = '<path d="M-185 205C-90 95 15 -15 165 -195" stroke="#5f7a53" stroke-width="6" fill="none"/>';
  for (let i = 1; i <= 12; i++) {
    const t = i / 13;
    const x = -185 + 350 * t;
    const y = 205 - 400 * t + Math.sin(t * Math.PI) * 30;
    s += use('f-sage', x, y, 1.55 - t * 0.55, 40 + (i % 2 ? -75 : 75) + (r() - 0.5) * 16);
  }
  s += use('f-jflower', 160, -200, 2.2) + use('f-jflower', 128, -168, 1.8, 30) + use('f-jbud', 186, -168, 2.2, 60);
  return s;
}

function gypCell(r) {
  let s = '';
  for (let i = 0; i < 10; i++) {
    const a = -1.2 + (2.4 * i) / 9 + (r() - 0.5) * 0.2;
    const len = 150 + r() * 70;
    const ex = Math.sin(a) * len;
    const ey = 210 - Math.cos(a) * len - 60;
    s += `<path d="M0 220Q${n1(ex * 0.4)} 120 ${n1(ex)} ${n1(ey)}" stroke="#96ad8f" stroke-width="3" fill="none"/>`;
    for (let j = 0; j < 9; j++) s += use('f-gyp', ex + (r() - 0.5) * 80, ey + (r() - 0.5) * 70, 2.3 + r() * 0.8, r() * 72);
  }
  return s;
}

// A 4 x 2 atlas of square cells (each width/4 wide), drawn in a 2048-wide space.
export function flowerAtlasSVG(width = 2048) {
  const r = rng(5);
  const leafRing = (s, d, n, turn = 0) => ring(n, (a) => use('f-leaf', Math.sin(((a + turn) * Math.PI) / 180) * d, -Math.cos(((a + turn) * Math.PI) / 180) * d, s, a + turn));
  const cells = {
    daisy: () => use('f-leaf', -100, 130, 1.8, -140) + use('f-leaf', 140, 120, 1.8, 140) + use('f-daisy', 0, 0, 2.25),
    cosmos: () => use('f-cosmos', 0, 0, 2.3),
    rose: () => leafRing(1.9, 90, 5, 20) + use('f-rose', 0, 0, 1.85),
    bougainvillea: () => use('f-bougain', 0, 0, 1.6),
    sprig: () => sprigCell(r),
    babysbreath: () => gypCell(r),
    peony: () => leafRing(1.9, 85, 4, 30) + use('f-peony', 0, 0, 1.95),
  };
  // each cell is clipped to its own square so nothing bleeds into a neighbour
  const body = FLOWER_CELLS.map((name, i) => `<g transform="translate(${(i % 4) * 512 + 256} ${Math.floor(i / 4) * 512 + 256})"><g clip-path="url(#cell)">${cells[name]()}</g></g>`).join('');
  const defs = `${flora()}<clipPath id="cell"><rect x="-250" y="-250" width="500" height="500"/></clipPath>`;
  return { svg: doc(width, width / 2, `<g transform="scale(${width / 2048})">${body}</g>`, defs), w: width, h: width / 2 };
}

// ---------- lamps, lotuses and lily pads ----------
// A second sheet, laid out like the flower atlas (4 × 2 cells of 512 in a 2048 × 1024
// drawing; one cell spare). Things that float have their waterline at y = +84 in the cell (the cell's
// centre is 0); things that stand have their foot at y = +240. FLAMES lists where each
// cell's flames are, so the stage can set a flickering glow on every one.
export const POND_CELLS = ['diya', 'lotus', 'lotusW', 'pads', 'bud', 'samai', 'urli'];
export const WATERLINE = 84;
export const FOOT = 240;
export const FLAMES = {
  diya: [[38, -30]],
  samai: [[-104, -128], [-52, -136], [0, -140], [52, -136], [104, -128]],
  urli: [[-92, 52], [0, 44], [96, 54]],
};

function flame(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 26C-15 18 -16 0 -6 -14C-2 -20 0 -32 0 -40C4 -30 16 -16 15 2C14 16 9 24 0 26Z" fill="url(#gFlame)"/><path d="M0 22C-7 17 -7 6 -2 -4C0 -8 1 -14 1 -18C4 -10 8 -2 7 8C6 15 4 20 0 22Z" fill="#fff8de"/></g>`;
}
function clayDiya(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-92 36Q-60 92 0 94Q62 92 92 36Q104 30 112 18Q86 30 60 28Q0 24 -62 30Q-80 32 -92 36Z" fill="url(#gClay)" stroke="#5e2a10" stroke-width="2"/><path d="M-80 38Q0 26 96 30" stroke="#e39a63" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-60 60Q0 74 60 60" stroke="#f0c08c" stroke-width="3" fill="none" opacity=".6"/><path d="M38 28V12" stroke="#2c1508" stroke-width="5"/></g>`;
}
function lotusPetal(rot, len, wide, grad) {
  return `<path d="M0 0C${-wide} ${-len * 0.3} ${-wide * 0.55} ${-len * 0.8} 0 ${-len}C${wide * 0.55} ${-len * 0.8} ${wide} ${-len * 0.3} 0 0Z" fill="url(#${grad})" stroke="#b23a6c" stroke-width="1" stroke-opacity=".35" transform="rotate(${rot})"/>`;
}
function lotusFlower(grad, x = 0, y = 60, s = 1) {
  const back = [-62, -34, 0, 34, 62].map((a) => lotusPetal(a, 150, 48, grad)).join('');
  const front = [-46, -16, 16, 46].map((a) => lotusPetal(a, 132, 50, grad)).join('');
  return `<g transform="translate(${x} ${y}) scale(${s})">${back}<ellipse cy="-58" rx="30" ry="12" fill="#f3c33d"/>${front}${lotusPetal(0, 120, 44, grad)}</g>`;
}
function lilyPad(x, y, rx, ry, notch = 0.3) {
  return `<g transform="translate(${x} ${y})"><ellipse rx="${rx}" ry="${ry}" fill="url(#gPad)" stroke="#2f5d2c" stroke-width="2"/><path d="M0 0L${n1(rx * Math.cos(notch))} ${n1(ry * Math.sin(notch))}L${n1(rx * Math.cos(notch + 0.35))} ${n1(ry * Math.sin(notch + 0.35))}Z" fill="#7cc0c2"/><ellipse cx="${n1(-rx * 0.2)}" cy="${n1(-ry * 0.3)}" rx="${n1(rx * 0.45)}" ry="${n1(ry * 0.25)}" fill="#a9d184" opacity=".45"/></g>`;
}

export function pondAtlasSVG(width = 2048) {
  const cells = {
    // a clay diya floating on a ring of rose petals
    diya: () => `${[-100, -66, -30, 30, 66, 100].map((x, i) => `<ellipse cx="${x}" cy="${76 + (i % 2) * 6}" rx="40" ry="16" fill="${i % 2 ? '#e24a68' : '#c41d3e'}" transform="rotate(${x / 6} ${x} 78)"/>`).join('')}${clayDiya(0, 0)}${flame(38, -30, 1.15)}`,
    lotus: () => lilyPad(-30, 92, 190, 34, 0.5) + lotusFlower('gLotus'),
    lotusW: () => lilyPad(40, 92, 180, 30, 2.4) + lotusFlower('gLotusW'),
    pads: () => lilyPad(-90, 88, 150, 28, 0.4) + lilyPad(120, 100, 120, 22, 2.7) + lilyPad(30, 70, 96, 16, 1.4),
    bud: () => `${lilyPad(-60, 90, 160, 28, 0.6)}<path d="M40 86C46 30 30 -40 34 -96" stroke="#4f7d3a" stroke-width="9" fill="none"/><g transform="translate(34 -90)"><path d="M0 0C-34 -26 -30 -96 0 -150C30 -96 34 -26 0 0Z" fill="url(#gLotus)"/><path d="M0 0C-14 -30 -10 -90 0 -140" stroke="#fff" stroke-width="4" opacity=".35" fill="none"/></g>`,
    // a tall brass samai: stepped foot, ringed column, a dish of five flames, a lotus finial
    samai: () => {
      let c = `<ellipse cy="236" rx="118" ry="14" fill="#000" opacity=".18"/>`;
      c += `<path d="M-112 236H112L96 206H-96Z" fill="url(#gGoldV)" stroke="#7d5414" stroke-width="2"/><path d="M-80 206H80L62 178H-62Z" fill="url(#gGold)" stroke="#7d5414" stroke-width="2"/>`;
      c += `<rect x="-16" y="-84" width="32" height="264" fill="url(#gBrassCol)"/>`;
      for (const y of [150, 96, 40, -16, -66]) c += `<ellipse cy="${y}" rx="${y > 100 ? 34 : 26}" ry="12" fill="url(#gGold)" stroke="#7d5414" stroke-width="1.5"/>`;
      // marigolds wound round the column
      for (let i = 0; i < 9; i++) c += `<circle cx="${i % 2 ? 14 : -14}" cy="${120 - i * 22}" r="11" fill="${i % 3 === 1 ? '#f7b52c' : '#ee7c13'}" stroke="#b9560a" stroke-width="1"/>`;
      c += `<path d="M-130 -100Q0 -60 130 -100Q120 -78 0 -70Q-120 -78 -130 -100Z" fill="url(#gGoldV)" stroke="#7d5414" stroke-width="2"/><ellipse cy="-100" rx="130" ry="20" fill="#e9c46a" stroke="#7d5414" stroke-width="2"/>`;
      for (const [x, y] of FLAMES.samai) c += `<path d="M${x - 14} ${y + 22}Q${x} ${y + 8} ${x + 14} ${y + 22}L${x} ${y + 30}Z" fill="#c9952f"/>`;
      c += `<path d="M0 -104V-176" stroke="url(#gGoldV)" stroke-width="10"/><path d="M0 -170C-22 -186 -20 -222 0 -246C20 -222 22 -186 0 -170Z" fill="url(#gGold)" stroke="#7d5414" stroke-width="2"/>`;
      for (const [x, y] of FLAMES.samai) c += flame(x, y, 0.8);
      return c;
    },
    // a wide brass urli of water with floating flowers and three little diyas
    urli: () => {
      let c = `<ellipse cy="236" rx="200" ry="16" fill="#000" opacity=".16"/><path d="M-236 90Q-210 214 0 226Q210 214 236 90Z" fill="url(#gGoldV)" stroke="#7d5414" stroke-width="2"/><ellipse cy="90" rx="236" ry="40" fill="#e9c46a" stroke="#7d5414" stroke-width="2"/><ellipse cy="94" rx="214" ry="30" fill="#8cc9c6"/>`;
      c += use('f-mari', -150, 92, 0.9) + use('f-rose', 150, 96, 0.36, 40) + use('f-mari', 46, 100, 0.7) + use('f-rose', -40, 104, 0.3, 120);
      for (const [x, y] of [[-170, 108], [-110, 84], [190, 104], [110, 112]]) c += `<ellipse cx="${x}" cy="${y}" rx="16" ry="6" fill="#d8213f"/>`;
      for (const [x, y] of FLAMES.urli) c += clayDiya(x - 14, y + 18, 0.42) + flame(x, y, 0.55);
      return c;
    },
  };
  const body = POND_CELLS.map((name, i) => `<g transform="translate(${(i % 4) * 512 + 256} ${Math.floor(i / 4) * 512 + 256})"><g clip-path="url(#cell)">${cells[name]()}</g></g>`).join('');
  const defs = `${flora()}<clipPath id="cell"><rect x="-250" y="-250" width="500" height="500"/></clipPath>
<radialGradient id="gFlame" cx=".5" cy=".7" r=".7"><stop offset="0" stop-color="#ffe680"/><stop offset=".55" stop-color="#ffa21f"/><stop offset="1" stop-color="#e8541a"/></radialGradient>
<linearGradient id="gClay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8693a"/><stop offset="1" stop-color="#7a3415"/></linearGradient>
<linearGradient id="gLotus" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-150"><stop offset="0" stop-color="#fbe3ea"/><stop offset=".55" stop-color="#f29bbb"/><stop offset="1" stop-color="#d23f7c"/></linearGradient>
<linearGradient id="gLotusW" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-150"><stop offset="0" stop-color="#f4ecdf"/><stop offset=".6" stop-color="#fffdf9"/><stop offset="1" stop-color="#f7dbe5"/></linearGradient>
<linearGradient id="gPad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb25e"/><stop offset="1" stop-color="#3f7a3e"/></linearGradient>
<linearGradient id="gBrassCol" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d6119"/><stop offset=".35" stop-color="#f8e19a"/><stop offset=".6" stop-color="#cf9d3c"/><stop offset="1" stop-color="#7d5414"/></linearGradient>`;
  return { svg: doc(width, width / 2, `<g transform="scale(${width / 2048})">${body}</g>`, defs), w: width, h: width / 2 };
}

// ---------- the rangoli ----------
// A flower rangoli for the floor, seen from above: marigold and rose-petal rings, a band
// of jasmine, twelve lotus petals, and a marigold flower at the heart. Laid flat in 3D,
// so a guest sees it foreshortened, as on a real floor.
export function rangoliSVG(size = 1024) {
  const C = 512;
  const r = rng(77);
  const around = (n, rad, fn) => ring(n, (a, i) => `<g transform="rotate(${n1(a)} ${C} ${C}) translate(${C} ${n1(C - rad)})">${fn(i)}</g>`);
  let b = `<circle cx="${C}" cy="${C}" r="500" fill="#f3cf6b" opacity=".35"/>`;
  // marigold rim, then a band of rose petals
  b += around(80, 486, (i) => `<ellipse rx="13" ry="20" fill="${i % 2 ? '#f6a91f' : '#ec7a10'}"/>`);
  b += around(66, 452, (i) => `<ellipse rx="17" ry="13" fill="${i % 3 === 0 ? '#f07a92' : '#c8102e'}" transform="rotate(${n1((r() - 0.5) * 40)})"/>`);
  b += around(90, 420, () => `<circle r="7" fill="#fffdf6"/>`);
  b += `<circle cx="${C}" cy="${C}" r="404" fill="#2f6d3a"/>`;
  // twelve lotus petals with leaf points between them
  b += around(12, 255, () => `<path d="M0 -145C-62 -100 -66 30 0 135C66 30 62 -100 0 -145Z" fill="url(#rLotus)" stroke="#fff6f0" stroke-width="6"/>`);
  b += ring(12, (a) => `<g transform="rotate(${n1(a + 15)} ${C} ${C}) translate(${C} ${C - 330})"><path d="M0 -62C-26 -20 -20 30 0 52C20 30 26 -20 0 -62Z" fill="#7fb25e"/></g>`);
  b += `<circle cx="${C}" cy="${C}" r="172" fill="#f9e7b5"/>`;
  b += around(48, 158, (i) => `<circle r="9" fill="${i % 2 ? '#d7a945' : '#fff8e2'}"/>`);
  // the heart: a marigold flower with a rose-red centre
  b += around(16, 92, (i) => `<ellipse rx="26" ry="50" fill="${i % 2 ? '#f6a91f' : '#ee7c13'}"/>`);
  b += around(10, 46, () => `<ellipse rx="18" ry="30" fill="#c8102e"/>`);
  b += `<circle cx="${C}" cy="${C}" r="26" fill="#f6d15a"/><circle cx="${C}" cy="${C}" r="10" fill="#fff4d0"/>`;
  const defs = `<radialGradient id="rLotus" gradientUnits="userSpaceOnUse" cx="0" cy="-10" r="150"><stop offset="0" stop-color="#fbe0e8"/><stop offset=".6" stop-color="#f08fb2"/><stop offset="1" stop-color="#cf3b78"/></radialGradient>`;
  return { svg: doc(size, size, `<g transform="scale(${size / 1024})">${b}</g>`, defs), w: size, h: size };
}
