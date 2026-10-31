// The arch window, shared by the 3D arches and the HTML layout.
// Everything is in "height units": 1 = the screen height at the resting view,
// with x = 0 at the centre, y = 0 at the middle and y pointing up.

export function windowFrame(aspect) {
  const portrait = aspect < 1;
  const T = portrait ? 0.37 : 0.38;
  const B = portrait ? -0.465 : -0.445;
  const h = T - B;
  // Phones: the arch nearly fills the screen. Wide screens: a grand arch in the middle.
  const W = portrait ? 0.84 * aspect : Math.min(0.46 * aspect, 0.95 * h);
  const L = -W / 2;
  const R = W / 2;
  const k = W * 0.07;
  const rise = Math.min(W * 0.45, h * 0.3);
  const S = T - rise - k;
  const pad = W * 0.075;
  return {
    aspect,
    L, R, B, T, S, k,
    content: { x0: L + pad, x1: R - pad, y0: B + (portrait ? 0.095 : 0.1), y1: T - (portrait ? 0.1 : 0.11) },
    pillY: B + 0.047,
  };
}

export const scaleFrame = (f, s) => ({ L: f.L * s, R: f.R * s, B: f.B * s, T: f.T * s, S: f.S * s, k: f.k * s });

export const growFrame = (f, m) => ({ L: f.L - m, R: f.R + m, B: f.B - m, T: f.T + m, S: f.S, k: f.k });

// Traces the arch (y up) on anything with path methods: THREE.Path or a recorder.
export function archPath(p, { L, R, B, T, S, k }) {
  const cx = (L + R) / 2;
  const half = cx - L - k;
  const rise = T - (S + k);
  p.moveTo(L, B);
  p.lineTo(L, S);
  p.quadraticCurveTo(L, S + k, L + k, S + k);
  p.bezierCurveTo(L + k, S + k + rise * 0.62, cx - half * 0.55, T, cx, T);
  p.bezierCurveTo(cx + half * 0.55, T, R - k, S + k + rise * 0.62, R - k, S + k);
  p.quadraticCurveTo(R, S + k, R, S);
  p.lineTo(R, B);
  p.lineTo(L, B);
}

// The same arch as an SVG path in screen pixels.
export function archSvgPath(frame, vw, vh) {
  const out = [];
  const x = (v) => (vw / 2 + v * vh).toFixed(1);
  const y = (v) => (vh / 2 - v * vh).toFixed(1);
  archPath(
    {
      moveTo: (a, b) => out.push(`M${x(a)} ${y(b)}`),
      lineTo: (a, b) => out.push(`L${x(a)} ${y(b)}`),
      quadraticCurveTo: (a, b, c, d) => out.push(`Q${x(a)} ${y(b)} ${x(c)} ${y(d)}`),
      bezierCurveTo: (a, b, c, d, e, f) => out.push(`C${x(a)} ${y(b)} ${x(c)} ${y(d)} ${x(e)} ${y(f)}`),
    },
    frame,
  );
  return `${out.join('')}Z`;
}
