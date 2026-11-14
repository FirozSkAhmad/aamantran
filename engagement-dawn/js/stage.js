// The sunrise: four photographs brought to life, drawn by one small shader.
//
// Three are the same lake from the same spot, before sunrise, at first light and in the
// golden morning (they line up to the pixel), and the fourth looks out through the
// pavilion's arch, where the invitation is written. Nothing here is drawn by hand: the
// owner found the first engagement design "cartoonish" beside photographs, so this one
// is photographs, and the code only adds what a photograph can't hold:
// - the water moves, the mist drifts, the stars and the lamps flicker;
// - the dawn arrives from where the sun will rise and spreads across the sky and the
//   lake, it is never a flat fade from one picture to the next;
// - the sun's rays, and its sparkle on the water;
// - the flight across the lake and in through the arch, into the light.
// The story (main.js) moves `state`; this file only draws it. Birds, dust in the light
// and petals are drawn on a second, plain canvas over the scene and under the words.

const IMG = { w: 941, h: 1672 }; // every picture's size
const PAVILION = [0.52, 0.455]; // the middle arch of the pavilion, where the flight is headed
const REST = { lake: [0.5, 0.47], arch: [0.48, 0.5] }; // what each view centres on at rest
// the arch's opening in its picture: the pillars' inner edges, the top of the clear
// sky under the arch, and where its curve meets the pillars
const OPENING = { left: 0.105, right: 0.85, apex: 0.075, spring: 0.2 };

const art = (name) => new URL(`../art/${name}.webp`, import.meta.url).href;
const PICTURES = ['lake-1', 'lake-2', 'lake-3', 'arch'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * .5 + .5, .5 - aPos.y * .5); // (0, 0) is the top left, as in a picture
  gl_Position = vec4(aPos, 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uL1, uL2, uL3, uArch;
uniform vec4 uCamL, uCamA; // each view: its centre, and half its width and height, in picture units
uniform float uLodL, uLodA; // how much smaller than its pixels each picture is drawn
uniform float uT;     // seconds
uniform float uDawn;  // 0 before sunrise, 1 first light, 2 the golden morning
uniform float uMix;   // 0 the lake, 1 through the arch
uniform float uBlur;  // the rush of the flight
uniform float uFlash; // the light we fly into
uniform float uFade;  // the opening: 0 dark, 1 shown
uniform float uMist;  // the opening's extra mist
in vec2 vUv;
out vec4 outColor;

const float SHORE = .538;            // where the water begins
const vec2 SUN = vec2(.868, .430);   // where the sun comes up
const vec2 PAV = vec2(${PAVILION[0]}, ${PAVILION[1]});
const float ASP = ${(IMG.h / IMG.w).toFixed(4)};

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }

// A picture. Past its sides (a screen wider than the picture) it carries on, softer the
// further out it goes, and the hills, the shore and the water keep their heights, so
// the lake simply continues. How, in ext:
// - to the left it is mirrored (x: how much of the picture the mirror may show): more
//   hills and trees, or beside the arch a second arch, like a colonnade;
// - to the right a plain mirror would show a second sun. The lake's edge is drawn out
//   instead (y: how wide a strip of it), and the arch's right pillar, marble from top
//   to bottom, is repeated, mirrored each time (z: its width), into a wall.
const vec3 LAKE = vec3(.5, .1, 0.);
const vec3 ARCH = vec3(.5, 0., .125);
vec3 pic(sampler2D t, vec2 p, float lod, vec3 ext) {
  float e = max(max(-p.x, p.x - 1.), 0.);
  if (p.x < 0.) p.x = ext.x * (1. - exp(-e / ext.x));
  else if (p.x > 1.) p.x = 1. - (ext.z > 0. ? ext.z - abs(mod(e, 2. * ext.z) - ext.z) : ext.y * (1. - exp(-e / ext.y)));
  p.y = clamp(p.y, .001, .999);
  return textureLod(t, p, lod + e * 8.).rgb;
}

vec3 lake(vec2 p) {
  float t = uT;
  float d = clamp((p.y - SHORE) / (1. - SHORE), 0., 1.); // 0 at the shore, 1 at our feet
  float water = smoothstep(0., .05, d);
  // the water moves: fine ripples far off, slower and wider near us
  vec2 q = p;
  float yy = pow(d, .6);
  float w = (noise(vec2(p.x * 5. + t * .05, yy * 46. - t * .5)) - .5) + .5 * (noise(vec2(p.x * 11. - t * .08, yy * 90. + t * .38)) - .5);
  q += vec2(w * .0075, w * .0022) * water * (.35 + .65 * d);

  // the dawn spreads from where the sun will rise
  float a = clamp(uDawn, 0., 1.), b = clamp(uDawn - 1., 0., 1.);
  float ds = length((p - SUN) * vec2(1., ASP)) / 1.35;
  float ma = smoothstep(0., 1., clamp(a * 2.2 - ds * 1.2, 0., 1.));
  float mb = smoothstep(0., 1., clamp(b * 2.2 - ds * 1.2, 0., 1.));
  vec3 c;
  if (uDawn <= 0.) c = pic(uL1, q, uLodL, LAKE);
  else if (uDawn < 1.) c = mix(pic(uL1, q, uLodL, LAKE), pic(uL2, q, uLodL, LAKE), ma);
  else if (uDawn < 2.) c = mix(pic(uL2, q, uLodL, LAKE), pic(uL3, q, uLodL, LAKE), mb);
  else c = pic(uL3, q, uLodL, LAKE);

  // the last stars, twinkling, gone as the light reaches them
  float night = 1. - ma;
  if (night > .01 && p.y < .36) {
    vec2 g = p * vec2(70., 70. * ASP);
    vec2 id = floor(g);
    float h = hash(id);
    vec2 f = fract(g) - .5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .6;
    float star = smoothstep(.1, 0., length(f)) * step(.84, h);
    c += vec3(.8, .87, 1.) * star * (.5 + .5 * sin(t * (1. + 3. * h) + h * 40.)) * night * smoothstep(.36, .2, p.y);
  }
  // the lamps along the railing flicker, and so do their reflections (only there, in the
  // band of the picture that holds them: anything warm and bright flickered at first,
  // and the gold sky stood in faint pale columns)
  float warm = smoothstep(.1, .38, c.r - c.b) * smoothstep(.5, .85, c.r) * (1. - b) * smoothstep(.45, .48, p.y) * smoothstep(.74, .7, p.y);
  c += c * warm * .2 * (noise(vec2(t * 2.3, p.x * 30.)) - .5);

  // mist lies on the water at the shore and drifts
  float band = exp(-pow((p.y - (SHORE - .006)) / .03, 2.));
  float fog = smoothstep(.25, .75, fbm(vec2(p.x * 3. - t * .018, p.y * 16. + t * .01)));
  vec3 fogCol = mix(mix(vec3(.5, .58, .82), vec3(.93, .74, .8), a), vec3(1., .86, .62), b);
  c = mix(c, fogCol, band * fog * (.3 + .5 * uMist));

  if (b > 0.) {
    // the sun: its glow, and rays that turn slowly
    vec2 s = (p - SUN) * vec2(1., ASP);
    float r = length(s);
    vec2 dir = s / max(r, 1e-4);
    float rays = pow(noise(dir * 3. + t * .05) * .6 + noise(dir * 7. - t * .04) * .4, 3.) * exp(-r * 2.4);
    // (the rays come last, once the sun is up to cast them)
    c += vec3(1., .78, .46) * (exp(-r * 6.) * .3 + rays * .55 * b * b) * b * (.92 + .08 * sin(t * .7));
    // and its path on the water, sparkling
    // (glints lie flat on the water, wider than tall, each in its own place and time,
    // and only where the sun's path is bright: evenly spaced dots read as a grid)
    vec2 g = vec2(p.x * 90., pow(d, .55) * 150.);
    vec2 id = floor(g);
    float h = hash(id);
    vec2 f = fract(g) - .5 - (vec2(hash(id + 1.7), hash(id + 9.2)) - .5) * .7;
    float tw = pow(max(0., sin(t * (1.2 + 3. * h) + h * 50.)), 10.);
    float path = exp(-pow((p.x - SUN.x) / .06, 2.)) * water * (1. - smoothstep(.2, .5, d));
    c += vec3(1., .93, .7) * step(.55, h) * tw * path * smoothstep(.22, 0., length(f * vec2(.55, 1.6))) * b * .9;
  }
  return c;
}

vec3 archView(vec2 p) {
  float t = uT;
  // only the water seen through the arch moves: not the pillars, the ledge or its rose
  float edge = .825 + .065 * p.x; // the ledge's far edge, which slopes
  float m = smoothstep(.1, .17, p.x) * smoothstep(.85, .78, p.x) * smoothstep(.595, .635, p.y) * smoothstep(edge - .005, edge - .04, p.y);
  m *= 1. - (1. - smoothstep(.18, .24, p.x)) * smoothstep(.74, .77, p.y);
  float w = noise(vec2(p.x * 6. + t * .05, p.y * 70. - t * .45)) - .5;
  vec3 c = pic(uArch, p + vec2(w * .004, w * .0012) * m, uLodA, ARCH);
  // the sun's path on the water flickers, and the sun itself breathes
  float path = exp(-pow((p.x - .812) / .035, 2.)) * smoothstep(.6, .65, p.y) * smoothstep(.9, .84, p.y);
  c += c * path * .45 * (noise(vec2(p.y * 46. - t * 1.3, t * .6)) - .42);
  float r = length((p - vec2(.812, .475)) * vec2(1., ASP));
  c += vec3(1., .8, .5) * exp(-r * 7.) * .1 * (.5 + .5 * sin(t * .6));
  return c;
}

void main() {
  vec2 sp = vUv * 2. - 1.;
  vec3 col = vec3(0.);
  if (uMix < 1.) {
    vec2 p = uCamL.xy + sp * uCamL.zw;
    col = lake(p);
    if (uBlur > .002) { // the flight: everything streams out from the pavilion
      // (each pixel starts its samples at its own place, so the streaks are smooth, not stepped)
      float j = hash(gl_FragCoord.xy);
      vec3 acc = col;
      for (int i = 1; i < 8; i++) acc += pic(uL3, PAV + (p - PAV) * (1. - uBlur * (float(i) - j) / 7.), uLodL + 1., LAKE);
      col = mix(col, acc / 8., min(1., uBlur * 6.));
    }
  }
  if (uMix > 0.) {
    vec2 p = uCamA.xy + sp * uCamA.zw;
    vec3 a = archView(p);
    if (uBlur > .002) {
      vec2 c0 = vec2(.5, .47);
      float j = hash(gl_FragCoord.xy + 7.);
      vec3 acc = a;
      for (int i = 1; i < 5; i++) acc += pic(uArch, c0 + (p - c0) * (1. - uBlur * .6 * (float(i) - j) / 4.), uLodA + 1., ARCH);
      a = mix(a, acc / 5., min(1., uBlur * 6.));
    }
    col = mix(col, a, uMix);
  }
  col += vec3(1., .93, .78) * uFlash;
  // a soft darkening at the corners, and a little grain, so the sky's gradients never band
  col *= mix(.8, 1., smoothstep(1.55, .55, length(sp * vec2(.9, 1.))));
  col *= uFade;
  col += (hash(gl_FragCoord.xy + fract(uT) * 91.7) - .5) * .028;
  outColor = vec4(col, 1.);
}`;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });

// --- the air: birds at sunrise, dust in the light, a few petals at the arch -----------
function createAir(canvas, { tier, reducedMotion }) {
  const ctx = canvas.getContext('2d');
  const low = tier === 'low';
  let w = 1, h = 1;
  let drawn = false;
  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  // a mote of dust catching the light, and a petal out of focus, close to the lens
  const sprite = (size, paint) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size);
    return c;
  };
  const mote = sprite(48, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, 'rgba(255, 244, 214, 1)');
    r.addColorStop(0.25, 'rgba(255, 226, 160, .55)');
    r.addColorStop(1, 'rgba(255, 210, 130, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
  // a rose petal: a soft teardrop, paler at its heart, a little out of focus
  const petal = (heart, rim, soft) =>
    sprite(96, (g, s) => {
      g.filter = `blur(${soft}px)`;
      g.translate(s / 2, s / 2);
      const r = g.createRadialGradient(-4, 6, 2, 0, 0, s * 0.42);
      r.addColorStop(0, heart);
      r.addColorStop(1, rim);
      g.fillStyle = r;
      g.beginPath();
      g.moveTo(0, -34);
      g.bezierCurveTo(26, -30, 34, 4, 12, 28);
      g.bezierCurveTo(4, 36, -4, 36, -12, 28);
      g.bezierCurveTo(-34, 4, -26, -30, 0, -34);
      g.fill();
    });
  const petals = [petal('#fffaf3', '#f6dcd4', 1.5), petal('#ffd9de', '#ee9db0', 1.5), petal('#fff6ee', '#f3cfc9', 4), petal('#ffcdd6', '#e88ea5', 4)];
  const MOTES = low ? 12 : 26;
  const PETALS = low ? 4 : 8;
  const BIRDS = 7;

  return {
    layout(W, H, pr) {
      w = W;
      h = H;
      canvas.width = Math.round(W * pr);
      canvas.height = Math.round(H * pr);
      ctx.setTransform(pr, 0, 0, pr, 0, 0);
    },
    // t: seconds; s: the story's state; skyY: where the open sky above the hills is on screen
    draw(t, s, skyY) {
      const gold = clamp(s.dawn - 1, 0, 1);
      const flying = s.birds > 0.001 && s.birds < 0.999;
      if (reducedMotion || (!flying && gold <= 0 && s.arch <= 0)) {
        if (drawn) ctx.clearRect(0, 0, w, h);
        drawn = false;
        return;
      }
      drawn = true;
      ctx.clearRect(0, 0, w, h);
      const unit = clamp(Math.min(w, h * 0.6) / 390, 0.85, 1.7);

      // Birds cross the sky as the sun comes up: a loose skein, far off, each one two
      // short strokes for its wings. Where they are comes from the story, so they fly
      // back if it is played back; only their wingbeats keep their own time.
      if (flying) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(38, 32, 52, ${0.72 * (1 - s.arch)})`;
        for (let i = 0; i < BIRDS; i++) {
          const row = Math.ceil(i / 2); // the leader, then pairs behind, above and below
          const side = i % 2 ? 1 : -1;
          const u = s.birds * 1.42 - row * 0.05 - rnd(i, 1) * 0.02;
          if (u <= 0 || u >= 1.2) continue;
          const size = (5.5 + rnd(i, 2) * 3) * unit;
          const x = mix(-0.08, 1.1, u / 1.2) * w;
          const y = skyY - u * h * 0.05 + side * row * h * 0.014 + Math.sin(t * 0.7 + i) * 2.5;
          const flap = Math.sin(t * (6.2 + rnd(i, 3) * 1.6) + i * 1.7);
          const tip = -flap * size * 0.62;
          ctx.lineWidth = 1.25 * unit * (0.8 + rnd(i, 4) * 0.4);
          ctx.beginPath();
          ctx.moveTo(x - size, y + tip);
          ctx.quadraticCurveTo(x - size * 0.45, y + tip * 0.2 - size * 0.34, x, y);
          ctx.quadraticCurveTo(x + size * 0.45, y + tip * 0.2 - size * 0.34, x + size, y + tip);
          ctx.stroke();
        }
      }

      // dust in the morning light, rising slowly
      const air = Math.max(gold * (1 - s.arch) * 0.7, smooth(0.6, 1, s.arch));
      if (air > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < MOTES; i++) {
          const sp = 0.006 + rnd(i, 5) * 0.012;
          const y = (((rnd(i, 6) - t * sp) % 1) + 1) % 1;
          const x = rnd(i, 7) + Math.sin(t * 0.21 + i * 2.1) * 0.03;
          // (small: at three times this size they read as smudges on the words)
          const size = (3 + rnd(i, 8) * 7) * unit;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (0.5 + rnd(i, 9)) + i * 3.3));
          ctx.globalAlpha = air * tw * (0.35 + rnd(i, 10) * 0.5) * Math.sin(Math.PI * y);
          ctx.drawImage(mote, x * w - size / 2, y * h - size / 2, size, size);
        }
        ctx.globalCompositeOperation = 'source-over';
      }

      // At the arch, a few rose petals fall past, like the ones on the ledge: small and
      // turning over as they come down, the nearer ones larger and softer. They fall
      // behind the words (this canvas lies under them).
      const fall = smooth(0.82, 1, s.arch);
      if (fall > 0.01) {
        for (let i = 0; i < PETALS; i++) {
          const near = i % 4 >= 2; // (the two softer pictures)
          const sp = 0.03 + rnd(i, 11) * 0.022;
          const k = (((rnd(i, 12) + t * sp) % 1) + 1) % 1;
          const size = (near ? 30 + rnd(i, 13) * 16 : 15 + rnd(i, 13) * 11) * unit;
          const x = (rnd(i, 14) * 1.1 - 0.15 + k * 0.22) * w + Math.sin(t * 0.7 + i * 1.9) * 16;
          const y = (k * 1.2 - 0.1) * h;
          ctx.globalAlpha = fall * (near ? 0.5 : 0.85) * Math.min(1, Math.sin(Math.PI * k) * 4);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(t * (0.3 + rnd(i, 16) * 0.4) + i * 2.4);
          ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * (0.8 + rnd(i, 17) * 0.7) + i))); // turning over
          ctx.drawImage(petals[i % 4], -size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

// canvas: the scene; air: the canvas over it; progress(0…1) is told as each picture arrives
export async function createStage(canvas, { tier, reducedMotion, size, air: airCanvas, progress }) {
  // dawn: 0 → 2; arch: the flight, 0 → 1; pan: the slow drift towards the sunrise;
  // intro: the opening, 0 → 1; birds: their way across the sky; card: the words are up
  const state = { dawn: 0, arch: 0, pan: 0, intro: 0, birds: 0, card: 0 };
  const low = tier === 'low';
  let got = 0;
  const images = await Promise.all(
    PICTURES.map((name) =>
      loadImage(art(name)).then((img) => {
        progress?.(++got / PICTURES.length);
        return img;
      }),
    ),
  );
  const air = createAir(airCanvas, { tier, reducedMotion });
  let w = size.w, h = size.h;
  let pr = 1;

  // Each view's camera: what it centres on and how much of the picture it shows. A
  // picture fills a phone's screen; on a wider screen it keeps at least seven tenths of
  // its height in view, and its edges carry on sideways (pic() in the shader).
  function cameras() {
    const sH = h / IMG.h;
    const base = Math.max(sH, Math.min(w / IMG.w, sH * 1.42));
    const f = state.arch;
    const view = (cx, cy, zoom) => {
      const hw = w / (2 * base * zoom * IMG.w);
      const hh = h / (2 * base * zoom * IMG.h);
      return [cx, hh >= 0.5 ? 0.5 : clamp(cy, hh, 1 - hh), hw, hh];
    };
    // the lake: it settles as it opens, drifts a little towards the sunrise, and then
    // the flight: closer at an even pace (so the zoom itself grows), aimed at the pavilion
    const to = smooth(0, 0.6, f);
    const lake = view(mix(REST.lake[0] + 0.02 * state.pan, PAVILION[0], to), mix(REST.lake[1], PAVILION[1], to), (1 + 0.06 * (1 - state.intro) + 0.03 * state.pan) * Math.exp(2 * f));
    // the arch: we arrive still moving, and come to rest. (Where the screen shows less
    // than the picture's whole height, it keeps the arch's head rather than the ledge.)
    const cropped = clamp((0.5 - h / (2 * base * IMG.h)) / 0.15, 0, 1);
    const arch = view(REST.arch[0], REST.arch[1] - 0.06 * cropped, 1 + 0.5 * (1 - f) ** 1.6);
    return { lake, arch };
  }
  // a point of a picture, on screen
  const onScreen = ([cx, cy, hw, hh], x, y) => [((x - cx) / hw * 0.5 + 0.5) * w, ((y - cy) / hh * 0.5 + 0.5) * h];
  const lod = (cam) => Math.max(0, Math.log2((2 * cam[2] * IMG.w) / (w * pr)));

  // --- the scene, in WebGL; without it (a very old phone), the pictures themselves
  const wantGL = new URLSearchParams(location.search).get('gl') !== '0';
  const gl = wantGL ? canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }) : null;
  let draw;
  if (gl) {
    let U = null;
    const build = () => {
      const shader = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle over the whole view
      const at = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      images.forEach((img, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      });
      U = Object.fromEntries(['uL1', 'uL2', 'uL3', 'uArch', 'uCamL', 'uCamA', 'uLodL', 'uLodA', 'uT', 'uDawn', 'uMix', 'uBlur', 'uFlash', 'uFade', 'uMist'].map((n) => [n, gl.getUniformLocation(prog, n)]));
      ['uL1', 'uL2', 'uL3', 'uArch'].forEach((n, i) => gl.uniform1i(U[n], i));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    build();
    // (a phone may take the picture memory back while the page is in the background)
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', build);
    draw = (t, cams) => {
      if (gl.isContextLost()) return;
      const f = state.arch;
      gl.uniform4fv(U.uCamL, cams.lake);
      gl.uniform4fv(U.uCamA, cams.arch);
      gl.uniform1f(U.uLodL, lod(cams.lake));
      gl.uniform1f(U.uLodA, lod(cams.arch));
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uDawn, state.dawn);
      gl.uniform1f(U.uMix, smooth(0.42, 0.72, f));
      gl.uniform1f(U.uBlur, low || reducedMotion ? 0 : 0.2 * Math.sin(Math.PI * f) ** 1.5);
      gl.uniform1f(U.uFlash, 0.3 * Math.sin(Math.PI * clamp((f - 0.25) / 0.6, 0, 1)) ** 2);
      gl.uniform1f(U.uFade, smooth(0, 0.7, state.intro));
      gl.uniform1f(U.uMist, 1 - state.intro);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  } else {
    // the four pictures, stacked: they fade and grow by the same story, without the life
    canvas.hidden = true;
    const box = document.createElement('div');
    box.id = 'still';
    const layers = images.map((img) => {
      img.alt = '';
      box.append(img);
      return img;
    });
    canvas.before(box);
    draw = (t, cams) => {
      const f = state.arch;
      const place = (img, cam, opacity) => {
        img.style.opacity = opacity;
        if (opacity <= 0) return;
        const k = 1 / (2 * cam[2]); // the picture's width, in screen widths
        const [x, y] = onScreen(cam, 0, 0);
        img.style.width = `${k * w}px`;
        img.style.transform = `translate(${x}px, ${y}px)`;
      };
      const through = smooth(0.42, 0.72, f);
      place(layers[0], cams.lake, 1);
      place(layers[1], cams.lake, clamp(state.dawn, 0, 1));
      place(layers[2], cams.lake, clamp(state.dawn - 1, 0, 1));
      place(layers[3], cams.arch, through);
      box.style.opacity = smooth(0, 0.7, state.intro);
    };
  }

  function layout(W, H) {
    w = W;
    h = H;
    pr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2) * scale;
    canvas.width = Math.round(W * pr);
    canvas.height = Math.round(H * pr);
    gl?.viewport(0, 0, canvas.width, canvas.height);
    air.layout(W, H, Math.min(window.devicePixelRatio || 1, 2));
  }

  // One loop draws both canvases. Time stands still for a guest who asked for less
  // motion (the pictures then change only as the story does). A phone that can't keep
  // up draws fewer pixels, a step at a time, rather than stutter.
  let scale = 1;
  let t = 3;
  let last = performance.now();
  let frames = 0;
  let spent = 0; // the time the last 60 frames took
  let counted = 0;
  let struggling = 0;
  layout(w, h);
  function frame(now) {
    requestAnimationFrame(frame);
    const real = (now - last) / 1000;
    const dt = Math.min(0.1, real);
    last = now;
    if (document.hidden) return;
    if (!reducedMotion) t += dt;
    const cams = cameras();
    draw(t, cams);
    air.draw(t, state, onScreen(cams.lake, 0.5, 0.25)[1]);
    frames++;
    // (two seconds running at under 33 frames a second; one long frame, a tab coming
    // back or a screenshot being taken, is not a slow phone)
    if (gl && real < 0.25 && ++counted && (spent += real) && counted === 60) {
      struggling = spent / 60 > 0.03 ? struggling + 1 : 0;
      spent = counted = 0;
      if (struggling >= 2 && scale > 0.55) {
        scale = Math.max(0.5, scale - 0.25);
        struggling = 0;
        layout(w, h);
      }
    }
  }
  requestAnimationFrame(frame);

  return {
    state,
    layout,
    // the arch's opening on screen, as shares of the screen, once the flight has landed
    openingBox() {
      const was = state.arch;
      state.arch = 1;
      const cam = cameras().arch;
      state.arch = was;
      const [l, top] = onScreen(cam, OPENING.left, OPENING.apex);
      const [r, spring] = onScreen(cam, OPENING.right, OPENING.spring);
      return { left: Math.max(0, l / w), right: Math.min(1, r / w), apex: top / h, spring: spring / h };
    },
    // for the checks: how it is being drawn
    probe: () => ({ webgl: !!gl, pixelRatio: +pr.toFixed(2), frames, dawn: state.dawn, arch: state.arch, intro: state.intro, birds: state.birds }),
  };
}
