// Procedural embossed paper. Motifs are painted as heights (brighter = more
// raised) on a 2D canvas, softened, then baked into a normal map and a data map.
// Nothing is downloaded: every flower is drawn in code. Runs on the main thread
// or inside a worker (OffscreenCanvas).

const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shade = (v) => {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c},${c},${c})`;
};

const makeCanvas = (w, h) => {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

function bez(p, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p[0] + b * p[2] + c * p[4] + d * p[6], a * p[1] + b * p[3] + c * p[5] + d * p[7]];
}

// Heading along the curve, measured like the motifs: 0 points up, clockwise positive.
function bezAngle(p, t) {
  const u = 1 - t;
  const x = 3 * u * u * (p[2] - p[0]) + 6 * u * t * (p[4] - p[2]) + 3 * t * t * (p[6] - p[4]);
  const y = 3 * u * u * (p[3] - p[1]) + 6 * u * t * (p[5] - p[3]) + 3 * t * t * (p[7] - p[5]);
  return Math.atan2(x, -y);
}

class Relief {
  constructor(w, h, seed) {
    this.w = w;
    this.h = h;
    this.canvas = makeCanvas(w, h);
    this.g = this.canvas.getContext('2d', { willReadFrequently: true });
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, w, h);
    this.g.lineCap = 'round';
    this.g.lineJoin = 'round';
    this.rnd = mulberry32(seed);
  }

  rand(a, b) {
    return a + (b - a) * this.rnd();
  }

  clip(x0, y0, x1, y1, paint) {
    const g = this.g;
    g.save();
    g.beginPath();
    g.rect(x0, y0, x1 - x0, y1 - y0);
    g.clip();
    paint();
    g.restore();
  }

  // Petal outline with its base at the origin, pointing up (-y).
  petalPath(len, wid, round) {
    const g = this.g;
    g.beginPath();
    g.moveTo(0, 0);
    if (round) {
      g.bezierCurveTo(wid * 1.15, -len * 0.2, wid * 1.05, -len * 1.02, 0, -len * 0.92);
      g.bezierCurveTo(-wid * 1.05, -len * 1.02, -wid * 1.15, -len * 0.2, 0, 0);
    } else {
      g.bezierCurveTo(wid, -len * 0.3, wid * 0.55, -len * 0.85, 0, -len);
      g.bezierCurveTo(-wid * 0.55, -len * 0.85, -wid, -len * 0.3, 0, 0);
    }
    g.closePath();
  }

  petal(x, y, ang, len, wid, h0, h1, groove, round) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    this.petalPath(len, wid, round);
    const grad = g.createLinearGradient(0, 0, 0, -len);
    grad.addColorStop(0, shade(h0));
    grad.addColorStop(1, shade(h1));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = shade(groove);
    g.lineWidth = Math.max(1, len * 0.045);
    g.stroke();
    g.restore();
  }

  dome(x, y, r, peak) {
    const g = this.g;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const rim = (peak * 0.5) | 0;
    grad.addColorStop(0, shade(peak));
    grad.addColorStop(0.65, shade(peak * 0.82));
    grad.addColorStop(1, `rgba(${rim},${rim},${rim},0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }

  rose(x, y, r, rot = this.rand(0, TAU)) {
    // [petals, length, width, base height, tip height, groove, offset]
    const layers = [
      [6, 1.0, 0.62, 95, 150, 68, 0],
      [5, 0.74, 0.5, 125, 182, 84, 0.5],
      [5, 0.5, 0.38, 150, 205, 104, 0.2],
      [3, 0.3, 0.27, 182, 228, 130, 0.7],
    ];
    for (const [n, len, wid, h0, h1, gr, off] of layers) {
      for (let i = 0; i < n; i++) {
        const a = rot + ((i + off) * TAU) / n + this.rand(-0.12, 0.12);
        this.petal(x, y, a, r * len * this.rand(0.92, 1.06), r * wid, h0, h1, gr, true);
      }
    }
    const g = this.g;
    g.strokeStyle = shade(150);
    g.lineWidth = Math.max(1, r * 0.045);
    g.beginPath();
    for (let t = 0; t < 2.4 * Math.PI; t += 0.2) {
      const rr = r * (0.03 + t * 0.018);
      const px = x + Math.cos(t + rot) * rr;
      const py = y + Math.sin(t + rot) * rr;
      if (t === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
    this.dome(x, y, r * 0.09, 235);
  }

  leaf(x, y, ang, len, wid, h = 130) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(wid, -len * 0.4, 0, -len);
    g.quadraticCurveTo(-wid, -len * 0.4, 0, 0);
    const grad = g.createLinearGradient(-wid / 2, 0, wid / 2, 0);
    grad.addColorStop(0, shade(h - 25));
    grad.addColorStop(0.5, shade(h + 15));
    grad.addColorStop(1, shade(h - 25));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = shade(h - 55);
    g.lineWidth = Math.max(1, len * 0.03);
    g.stroke();
    // midrib and veins are pressed in
    g.strokeStyle = shade(h - 45);
    g.lineWidth = Math.max(1, len * 0.028);
    g.beginPath();
    g.moveTo(0, -len * 0.05);
    g.quadraticCurveTo(wid * 0.08, -len * 0.5, 0, -len * 0.9);
    g.stroke();
    g.lineWidth = Math.max(0.8, len * 0.016);
    for (let k = 1; k <= 4; k++) {
      const yy = -len * (0.12 + k * 0.15);
      const sw = wid * 0.42 * (1 - k * 0.15);
      g.beginPath();
      g.moveTo(0, yy);
      g.lineTo(sw, yy - len * 0.1);
      g.moveTo(0, yy);
      g.lineTo(-sw, yy - len * 0.1);
      g.stroke();
    }
    g.restore();
  }

  blossom(x, y, r, rot = this.rand(0, TAU)) {
    for (let i = 0; i < 5; i++) this.petal(x, y, rot + (i * TAU) / 5, r, r * 0.55, 120, 175, 80, false);
    this.dome(x, y, r * 0.3, 225);
    for (let i = 0; i < 6; i++) {
      const a = rot + (i * TAU) / 6;
      this.dome(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38, r * 0.09, 210);
    }
  }

  bud(x, y, ang, r) {
    this.petal(x, y, ang - 0.45, r * 0.85, r * 0.25, 110, 140, 75, false);
    this.petal(x, y, ang + 0.45, r * 0.85, r * 0.25, 110, 140, 75, false);
    this.petal(x, y, ang, r * 1.3, r * 0.62, 130, 195, 85, true);
  }

  stem(p, width, h = 112) {
    const g = this.g;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]);
    g.strokeStyle = shade(h);
    g.lineWidth = width;
    g.stroke();
    g.strokeStyle = shade(h + 32);
    g.lineWidth = width * 0.35;
    g.stroke();
  }

  sprig(x, y, ang, len, n = 7) {
    const g = this.g;
    for (let i = 0; i < n; i++) {
      const a = ang + this.rand(-0.7, 0.7);
      const l = len * this.rand(0.5, 1);
      const ex = x + Math.sin(a) * l;
      const ey = y - Math.cos(a) * l;
      g.strokeStyle = shade(105);
      g.lineWidth = Math.max(1, len * 0.035);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.sin(a) * l * 0.5 + this.rand(-0.15, 0.15) * l, y - Math.cos(a) * l * 0.5, ex, ey);
      g.stroke();
      this.dome(ex, ey, len * this.rand(0.07, 0.11), 225);
    }
  }

  curl(x, y, r, dir, h = 112) {
    const g = this.g;
    g.strokeStyle = shade(h);
    g.lineWidth = Math.max(1, r * 0.14);
    g.beginPath();
    for (let t = 0; t <= Math.PI * 2.2; t += 0.15) {
      const rr = r * (1 - t / (Math.PI * 2.6));
      const px = x + Math.cos(t * dir) * rr;
      const py = y + Math.sin(t * dir) * rr;
      if (t === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }

  // A rose sitting on a ring of leaves, with a few sprigs peeking out.
  bloom(x, y, r) {
    const n = 5 + Math.floor(this.rnd() * 3);
    const base = this.rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = base + (i * TAU) / n + this.rand(-0.3, 0.3);
      this.leaf(x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.6, a, r * this.rand(0.75, 1.05), r * 0.6);
    }
    for (let i = 0; i < 3; i++) {
      const a = this.rand(0, TAU);
      this.sprig(x + Math.sin(a) * r * 0.8, y - Math.cos(a) * r * 0.8, a, r * 0.7, 5);
    }
    this.rose(x, y, r);
  }

  // A bouquet: one large bloom flanked by two smaller ones, blossoms and pearls.
  cluster(x, y, s, rot) {
    for (const side of [-1, 1]) {
      const a = rot + side * this.rand(0.75, 1.05);
      const d = s * this.rand(1.25, 1.45);
      this.bloom(x + Math.sin(a) * d, y - Math.cos(a) * d, s * this.rand(0.5, 0.6));
    }
    for (let i = 0; i < 4; i++) {
      const a = rot + this.rand(-2.2, 2.2);
      const d = s * this.rand(1.3, 1.8);
      this.blossom(x + Math.sin(a) * d, y - Math.cos(a) * d, s * this.rand(0.22, 0.3));
    }
    for (let i = 0; i < 2; i++) {
      const a = rot + this.rand(-1.6, 1.6);
      const d = s * this.rand(1.5, 1.9);
      this.bud(x + Math.sin(a) * d, y - Math.cos(a) * d, a, s * 0.22);
    }
    for (let i = 0; i < 26; i++) {
      const a = this.rand(0, TAU);
      const d = s * this.rand(1.1, 2.2);
      this.dome(x + Math.sin(a) * d, y - Math.cos(a) * d, s * this.rand(0.03, 0.055), 180);
    }
    this.bloom(x, y, s);
  }

  // A vine along a cubic bezier, dressed with leaves, side shoots, sprigs, blossoms and roses.
  garland(p, o) {
    const { width, leaves = 8, leafLen, roses = [], blossoms = 0, sprigs = 0, curls = 0, dust = 0, bud = 0, branches = 0 } = o;
    this.stem(p, width);
    for (let i = 0; i < branches; i++) {
      const t = this.rand(0.15, 0.85);
      const [x, y] = bez(p, t);
      const a = bezAngle(p, t) + (i % 2 ? 1 : -1) * this.rand(0.5, 0.9);
      const len = leafLen * this.rand(1.8, 2.8);
      const bend = this.rand(-0.6, 0.6);
      const q = [
        x, y,
        x + Math.sin(a) * len * 0.4, y - Math.cos(a) * len * 0.4,
        x + Math.sin(a + bend * 0.5) * len * 0.75, y - Math.cos(a + bend * 0.5) * len * 0.75,
        x + Math.sin(a + bend) * len, y - Math.cos(a + bend) * len,
      ];
      this.garland(q, {
        width: width * 0.65, leaves: 6, leafLen: leafLen * 0.7, sprigs: 1, dust: 3,
        bud: this.rnd() < 0.5 ? leafLen * 0.3 : 0, blossoms: this.rnd() < 0.6 ? 1 : 0,
      });
    }
    for (let i = 1; i < leaves; i++) {
      const t = Math.min(0.97, i / leaves + this.rand(-0.02, 0.02));
      const [x, y] = bez(p, t);
      const side = i % 2 ? 1 : -1;
      const len = leafLen * this.rand(0.75, 1.1) * (1 - t * 0.3);
      const a = bezAngle(p, t);
      this.leaf(x, y, a + side * this.rand(0.5, 0.9), len, len * 0.62);
      if (this.rnd() < 0.55) this.leaf(x, y, a - side * this.rand(0.5, 0.9), len * 0.8, len * 0.5);
    }
    for (let i = 0; i < curls; i++) {
      const t = this.rand(0.1, 0.9);
      const [x, y] = bez(p, t);
      const a = bezAngle(p, t) + (this.rnd() < 0.5 ? 1.4 : -1.4);
      this.curl(x + Math.sin(a) * width * 3, y - Math.cos(a) * width * 3, width * this.rand(1.6, 2.6), this.rnd() < 0.5 ? 1 : -1);
    }
    for (let i = 0; i < sprigs; i++) {
      const t = this.rand(0.08, 0.95);
      const [x, y] = bez(p, t);
      this.sprig(x, y, bezAngle(p, t) + this.rand(-1.4, 1.4), leafLen * this.rand(0.6, 0.95));
    }
    for (let i = 0; i < blossoms; i++) {
      const t = this.rand(0.1, 0.92);
      const [x, y] = bez(p, t);
      const a = bezAngle(p, t) + (this.rnd() < 0.5 ? 1 : -1) * 1.2;
      this.blossom(x + Math.sin(a) * leafLen * 0.5, y - Math.cos(a) * leafLen * 0.5, leafLen * this.rand(0.32, 0.45));
    }
    for (let i = 0; i < dust; i++) {
      const [x, y] = bez(p, this.rnd());
      const a = this.rand(0, TAU);
      const d = leafLen * this.rand(0.4, 1.4);
      this.dome(x + Math.cos(a) * d, y + Math.sin(a) * d, width * this.rand(0.35, 0.7), 175);
    }
    if (bud) {
      const [x, y] = bez(p, 1);
      this.bud(x, y, bezAngle(p, 1), bud);
    }
    for (const [t, r] of roses) {
      const [x, y] = bez(p, t);
      this.bloom(x, y, r);
    }
  }

  lotus(x, y, r) {
    this.leaf(x - r * 0.08, y + r * 0.1, -1.72, r * 1.05, r * 0.75, 125);
    this.leaf(x + r * 0.08, y + r * 0.1, 1.72, r * 1.05, r * 0.75, 125);
    for (const a of [-1.15, -0.58, 0, 0.58, 1.15]) this.petal(x, y, a, r * (a === 0 ? 1.12 : 1.0), r * 0.42, 105, 168, 72, false);
    for (const a of [-0.8, -0.27, 0.27, 0.8]) this.petal(x, y + r * 0.05, a, r * 0.78, r * 0.36, 138, 205, 92, false);
    this.petal(x, y + r * 0.06, 0, r * 0.6, r * 0.3, 162, 224, 112, false);
    for (let i = 0; i < 7; i++) {
      const a = -0.9 + i * 0.3;
      this.dome(x + Math.sin(a) * r * 0.34, y - Math.cos(a) * r * 0.3, r * 0.045, 226);
    }
    for (const dx of [-0.3, 0, 0.3]) this.dome(x + dx * r, y + r * 0.45, r * 0.05, 200);
  }

  // Paisley (ambi): teardrop body with a curled tip, an inner echo and a pearl border.
  paisley(x, y, s, rot = 0) {
    const g = this.g;
    const outline = () => {
      g.beginPath();
      g.moveTo(0.04 * s, -0.62 * s);
      g.bezierCurveTo(0.3 * s, -0.5 * s, 0.46 * s, -0.12 * s, 0.4 * s, 0.2 * s);
      g.bezierCurveTo(0.34 * s, 0.62 * s, -0.36 * s, 0.66 * s, -0.42 * s, 0.24 * s);
      g.bezierCurveTo(-0.48 * s, -0.14 * s, -0.18 * s, -0.3 * s, 0.06 * s, -0.36 * s);
      g.quadraticCurveTo(0.2 * s, -0.42 * s, 0.04 * s, -0.62 * s);
      g.closePath();
    };
    const echo = (k) => {
      g.save();
      g.translate(0, 0.16 * s);
      g.scale(k, k);
      g.translate(0, -0.16 * s);
      outline();
      g.restore();
    };
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    // pearl border just outside the body
    g.save();
    g.translate(0, 0.16 * s);
    g.scale(1.1, 1.1);
    g.translate(0, -0.16 * s);
    const pts = [];
    const segs = [
      [0.04, -0.62, 0.3, -0.5, 0.46, -0.12, 0.4, 0.2],
      [0.4, 0.2, 0.34, 0.62, -0.36, 0.66, -0.42, 0.24],
      [-0.42, 0.24, -0.48, -0.14, -0.18, -0.3, 0.06, -0.36],
    ];
    for (const sg of segs) for (let t = 0; t < 1; t += 0.1) pts.push(bez(sg.map((v) => v * s), t));
    const m = g.getTransform();
    g.restore();
    for (const [px, py] of pts) {
      const qx = m.a * px + m.c * py + m.e;
      const qy = m.b * px + m.d * py + m.f;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      this.dome(qx, qy, s * 0.03, 205);
      g.restore();
    }
    outline();
    const grad = g.createRadialGradient(0, 0.18 * s, 0, 0, 0.18 * s, 0.6 * s);
    grad.addColorStop(0, shade(155));
    grad.addColorStop(1, shade(108));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = shade(70);
    g.lineWidth = Math.max(1, 0.014 * s);
    g.stroke();
    echo(0.76);
    g.strokeStyle = shade(172);
    g.lineWidth = Math.max(1, 0.018 * s);
    g.stroke();
    echo(0.48);
    g.fillStyle = shade(140);
    g.fill();
    g.strokeStyle = shade(92);
    g.lineWidth = Math.max(1, 0.012 * s);
    g.stroke();
    const inner = g.getTransform();
    g.restore();
    const bx = inner.a * 0 + inner.c * 0.2 * s + inner.e;
    const by = inner.b * 0 + inner.d * 0.2 * s + inner.f;
    this.blossom(bx, by, s * 0.11);
    const tx = inner.c * -0.62 * s + inner.a * 0.04 * s + inner.e;
    const ty = inner.d * -0.62 * s + inner.b * 0.04 * s + inner.f;
    this.dome(tx, ty, s * 0.05, 215);
  }

  // Circular medallion: rings of petals around a rose.
  mandala(x, y, R) {
    const g = this.g;
    for (let i = 0; i < 32; i++) {
      const a = (i * TAU) / 32;
      this.dome(x + Math.sin(a) * R, y - Math.cos(a) * R, R * 0.028, 200);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16;
      this.petal(x + Math.sin(a) * R * 0.56, y - Math.cos(a) * R * 0.56, a, R * 0.38, R * 0.16, 105, 165, 72, false);
    }
    g.beginPath();
    g.arc(x, y, R * 0.56, 0, TAU);
    g.strokeStyle = shade(178);
    g.lineWidth = R * 0.04;
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + TAU / 16;
      this.petal(x + Math.sin(a) * R * 0.22, y - Math.cos(a) * R * 0.22, a, R * 0.34, R * 0.2, 130, 192, 86, true);
    }
    g.beginPath();
    g.arc(x, y, R * 0.24, 0, TAU);
    g.strokeStyle = shade(90);
    g.lineWidth = R * 0.02;
    g.stroke();
    this.rose(x, y, R * 0.21);
  }
}

// The atlas: every motif gets a cell. Rects are in pixels of a 2048 x 1024 sheet.
const CELLS = {
  bouquet: [0, 0, 512, 512],
  corner: [512, 0, 512, 512],
  mandala: [1024, 0, 512, 512],
  lotus: [1536, 0, 512, 512],
  band: [0, 512, 1024, 256],
  sprigs: [0, 768, 1024, 256],
  rose: [1024, 512, 512, 512],
  paisley: [1536, 512, 512, 512],
};

const PAINT = {
  bouquet: (R, x, y, w, h) => R.cluster(x + w * 0.5, y + h * 0.53, w * 0.16, 0),
  corner: (R, x, y, w, h) => {
    const vine = { width: 0.012 * w, leaves: 14, leafLen: 0.07 * w, branches: 3, blossoms: 2, sprigs: 3, curls: 2, dust: 12, bud: 0.03 * w };
    R.garland([x + 0.14 * w, y + 0.1 * h, x + 0.4 * w, y + 0.0, x + 0.65 * w, y + 0.13 * h, x + 0.92 * w, y + 0.07 * h], { ...vine, roses: [[0.55, 0.06 * w]] });
    R.garland([x + 0.1 * w, y + 0.14 * h, x + 0.0, y + 0.4 * h, x + 0.13 * w, y + 0.65 * h, x + 0.07 * w, y + 0.92 * h], { ...vine, roses: [[0.55, 0.055 * w]] });
    R.cluster(x + 0.17 * w, y + 0.17 * h, 0.13 * w, 2.4);
  },
  mandala: (R, x, y, w, h) => R.mandala(x + w * 0.5, y + h * 0.5, w * 0.4),
  lotus: (R, x, y, w, h) => R.lotus(x + w * 0.5, y + h * 0.6, w * 0.3),
  band: (R, x, y, w, h) =>
    R.garland([x + 0.03 * w, y + 0.55 * h, x + 0.33 * w, y + 0.22 * h, x + 0.66 * w, y + 0.85 * h, x + 0.97 * w, y + 0.5 * h], {
      width: 0.006 * w, leaves: 26, leafLen: 0.045 * w, roses: [[0.25, 0.04 * w], [0.5, 0.05 * w], [0.78, 0.038 * w]], branches: 5, blossoms: 4, sprigs: 5, curls: 4, dust: 20, bud: 0.018 * w,
    }),
  sprigs: (R, x, y, w, h) =>
    R.garland([x + 0.03 * w, y + 0.5 * h, x + 0.35 * w, y + 0.28 * h, x + 0.65 * w, y + 0.72 * h, x + 0.97 * w, y + 0.5 * h], {
      width: 0.005 * w, leaves: 22, leafLen: 0.036 * w, branches: 3, blossoms: 6, sprigs: 8, curls: 5, dust: 16, bud: 0.016 * w,
    }),
  rose: (R, x, y, w, h) => {
    R.bud(x + w * 0.22, y + h * 0.3, -0.9, w * 0.06);
    R.bud(x + w * 0.78, y + h * 0.7, 2.3, w * 0.06);
    R.bloom(x + w * 0.5, y + h * 0.5, w * 0.21);
  },
  paisley: (R, x, y, w, h) => R.paisley(x + w * 0.5, y + h * 0.52, h * 0.6, 0.2),
};

// Paints every motif into one atlas. Returns raw texture bytes plus cell rects.
export function bakeAtlas(width = 2048) {
  const k = width / 2048;
  const W = Math.round(2048 * k);
  const H = Math.round(1024 * k);
  const R = new Relief(W, H, 31);
  const cells = {};
  for (const [name, [x, y, w, h]] of Object.entries(CELLS)) {
    cells[name] = [x * k, y * k, w * k, h * k];
    R.g.save();
    R.g.beginPath();
    R.g.rect(x * k, y * k, w * k, h * k);
    R.g.clip();
    PAINT[name](R, x * k, y * k, w * k, h * k);
    R.g.restore();
  }
  const maps = bakeRaw(R, { unit: W / 2, strength: 14, ao: 2, cast: 1.9 });
  const grain = bakeRaw(paintGrain(256, 256), { unit: 256, grain: 0, strength: 24, normalOnly: true });
  return { width: W, height: H, cells, normal: maps.normal, data: maps.data, grain: grain.normal, grainSize: 256 };
}

// Oval seal with the couple's initials.
export function paintSeal(w, h, initials) {
  const R = new Relief(w, h, 5);
  const g = R.g;
  const cx = w / 2, cy = h / 2;
  g.fillStyle = shade(110);
  g.beginPath();
  g.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU);
  g.fill();
  g.lineWidth = w * 0.045;
  g.strokeStyle = shade(190);
  g.beginPath();
  g.ellipse(cx, cy, w * 0.41, h * 0.415, 0, 0, TAU);
  g.stroke();
  g.lineWidth = w * 0.01;
  g.strokeStyle = shade(80);
  g.beginPath();
  g.ellipse(cx, cy, w * 0.35, h * 0.36, 0, 0, TAU);
  g.stroke();

  const [a, b] = initials;
  const big = w * 0.3, small = w * 0.2, gap = w * 0.02;
  const serif = `500 ${big}px "Cormorant Garamond", Georgia, serif`;
  const script = `italic 400 ${small}px "Cormorant Garamond", Georgia, serif`;
  g.font = serif;
  const wa = g.measureText(a).width, wb = g.measureText(b).width;
  g.font = script;
  const wamp = g.measureText('&').width;
  const total = wa + wb + wamp + gap * 2;
  const fit = Math.min(1, (w * 0.56) / total);
  g.save();
  g.translate(cx, cy + big * 0.3);
  g.scale(fit, fit);
  g.textBaseline = 'alphabetic';
  let x = -total / 2;
  g.font = serif;
  g.fillStyle = shade(222);
  g.fillText(a, x, 0);
  x += wa + gap;
  g.font = script;
  g.fillStyle = shade(190);
  g.fillText('&', x, -big * 0.05);
  x += wamp + gap;
  g.font = serif;
  g.fillStyle = shade(222);
  g.fillText(b, x, 0);
  g.restore();

  R.leaf(cx - w * 0.02, cy + h * 0.21, -1.95, w * 0.13, w * 0.08, 165);
  R.leaf(cx + w * 0.02, cy + h * 0.21, 1.95, w * 0.13, w * 0.08, 165);
  R.dome(cx, cy + h * 0.21, w * 0.024, 220);
  for (const dx of [-0.07, 0, 0.07]) R.dome(cx + dx * w, cy - h * 0.2, w * 0.016, 205);
  return R;
}

// Fine paper tooth, tiled over plain surfaces.
export function paintGrain(w, h) {
  const R = new Relief(w, h, 3);
  const img = R.g.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 90 + R.rnd() * 70;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  R.g.putImageData(img, 0, 0);
  return R;
}

function boxPass(src, dst, w, h, r, horizontal) {
  const inv = 1 / (2 * r + 1);
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const step = horizontal ? 1 : w;
  for (let l = 0; l < lines; l++) {
    const base = horizontal ? l * w : l;
    let acc = src[base] * (r + 1);
    for (let k = 1; k <= r; k++) acc += src[base + Math.min(k, len - 1) * step];
    for (let i = 0; i < len; i++) {
      dst[base + i * step] = acc * inv;
      acc += src[base + Math.min(i + r + 1, len - 1) * step] - src[base + Math.max(i - r, 0) * step];
    }
  }
}

// Two box passes each way: close enough to a gaussian, and fast.
function blur(src, w, h, r) {
  const a = new Float32Array(src.length);
  const b = new Float32Array(src.length);
  boxPass(src, a, w, h, r, true);
  boxPass(a, b, w, h, r, false);
  boxPass(b, a, w, h, r, true);
  boxPass(a, b, w, h, r, false);
  return b;
}

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};


// Turns a painted height field into texture bytes, rows stored bottom-up like an
// image texture (v = 0 at the bottom).
// Normal map: tangent-space normal in RGB.
// Data map: R = how much of the pixel is raised lace, G = baked light (contact
// shade plus the shadow cast to the lower right), A = coverage.
export function bakeRaw(R, o) {
  const { w, h } = R;
  const n = w * h;
  const px = R.g.getImageData(0, 0, w, h).data;
  const raw = new Float32Array(n);
  for (let i = 0; i < n; i++) raw[i] = px[i * 4] / 255;

  const sc = o.unit / 1024;
  const fine = blur(raw, w, h, Math.max(1, Math.round(1.2 * sc)));
  const soft = blur(raw, w, h, Math.max(1, Math.round(3.5 * sc)));
  const rnd = mulberry32(7);
  const grain = o.grain ?? 0.014;
  const hf = new Float32Array(n);
  for (let i = 0; i < n; i++) hf[i] = fine[i] * 0.45 + soft[i] * 0.55 + (rnd() - 0.5) * grain;

  const normal = new Uint8Array(n * 4);
  const s = (o.strength ?? 10) * Math.max(sc, 0.25);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const out = (h - 1 - y) * w;
    const up = (y > 0 ? y - 1 : y) * w;
    const down = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const xl = x > 0 ? x - 1 : x;
      const xr = x < w - 1 ? x + 1 : x;
      const dx = (hf[row + xr] - hf[row + xl]) * s;
      const dy = (hf[down + x] - hf[up + x]) * s;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const j = (out + x) * 4;
      normal[j] = (-dx * inv * 0.5 + 0.5) * 255;
      normal[j + 1] = (dy * inv * 0.5 + 0.5) * 255;
      normal[j + 2] = (inv * 0.5 + 0.5) * 255;
      normal[j + 3] = 255;
    }
  }
  if (o.normalOnly) return { normal };

  const wide = blur(hf, w, h, Math.max(2, Math.round(14 * sc)));
  const occ = blur(hf, w, h, Math.max(1, Math.round(4 * sc)));
  const ox = Math.max(1, Math.round(5 * sc));
  const oy = Math.max(1, Math.round(7 * sc));
  const ao = o.ao ?? 1.6;
  const cast = o.cast ?? 1.4;
  const data = new Uint8Array(n * 4);
  for (let y = 0; y < h; y++) {
    const out = (h - 1 - y) * w;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = hf[i];
      const caster = occ[Math.max(0, y - oy) * w + Math.max(0, x - ox)];
      const light = 1 - Math.min(0.55, Math.max(0, wide[i] - v) * ao + Math.max(0, caster - v) * cast);
      const j = (out + x) * 4;
      data[j] = smooth(0.06, 0.4, v) * 255;
      data[j + 1] = light * 255;
      data[j + 3] = Math.max(smooth(0.03, 0.12, soft[i]), Math.min(1, (1 - light) * 3)) * 255;
    }
  }
  return { normal, data };
}
