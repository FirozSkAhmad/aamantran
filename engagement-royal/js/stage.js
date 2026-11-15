// Royal Courtyard: Palace Courtyard's story, told in the owner's photographs.
//
// The owner made eight pictures, each from the one before (art/palace/; tools/art/royal.py
// prepares them): the entrance seen through flowers, the entrance, the doors close, the
// courtyard through the open doors, the golden gates close, the garden through the open
// gates, the arch where the card is written, and petals. They are "stations", each one
// inside the last: the doors of station 1 are station 0's doors, 1.5 times nearer.
// Moving between them is a flight: the camera closes in on the place in one picture
// where the next picture sits, and hands over to it as they match.
//
// What moves, and how:
// - the flowers near the lens part, to the left and the right, softening as they pass;
// - the carved doors and the golden gates are cut out of their pictures and swing open
//   on their hinges in perspective, onto what lies behind them (cut from the next
//   picture); the doorway around them never changes;
// - light pours through the doors as they open; the flights rush a little (a zoom blur);
// - petals fall on the card (a plain canvas over the scene and under the words).
//
// The story (main.js) moves `state`; this file only draws it. It draws the phone's
// portrait view on every screen (owner's decision, 15 Nov 2026): on a tablet or a
// computer the invitation stands in a portrait column, with a soft, blurred copy of the
// scene filling the sides.

const art = (f) => new URL(`../art/${f}`, import.meta.url).href;
const W = 941; // every picture's size, in picture pixels
const H = 1672;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const FOCAL = 1300; // the camera's distance from the doors, in picture pixels: the doors' perspective

const VERT = `#version 300 es
in vec4 aPos;   // clip space, with w for perspective-correct texturing
in vec2 aUv;
out vec2 vUv;
void main() { vUv = aUv; gl_Position = aPos; }`;

// one layer: a picture (or a part of it), its opacity, a shade, a blur
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uAlpha, uShade, uLod;
uniform int uMode;  // 0 picture, 1 light (additive, a soft glow)
in vec2 vUv;
out vec4 outColor;
void main() {
  if (uMode == 1) {
    vec2 d = (vUv - .5) * vec2(1.6, 1.);
    float g = exp(-dot(d, d) * 5.) * uAlpha;
    outColor = vec4(vec3(1., .86, .6) * g, g);
    return;
  }
  vec4 c = textureLod(uTex, vUv, uLod);
  c.rgb *= uShade;
  outColor = c * uAlpha; // premultiplied
}`;

// the finished frame: the flights' rush, a soft vignette, grain against banding, the opening's fade
const POST = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uRush, uFade, uT;
uniform vec2 uFocus;
in vec2 vUv;
out vec4 outColor;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  if (uRush > .002) {
    float j = hash(gl_FragCoord.xy);
    vec3 acc = c;
    for (int i = 1; i < 8; i++) acc += texture(uTex, uFocus + (vUv - uFocus) * (1. - uRush * (float(i) - j) / 7.)).rgb;
    c = mix(c, acc / 8., min(1., uRush * 8.));
  }
  vec2 sp = vUv * 2. - 1.;
  c *= mix(.86, 1., smoothstep(1.6, .6, length(sp * vec2(.95, 1.))));
  c *= uFade;
  c += (hash(gl_FragCoord.xy + fract(uT) * 91.7) - .5) * .022;
  outColor = vec4(c, 1.);
}`;

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });

// --- the petals on the card ----------------------------------------------------------
function createPetals(canvas, atlas, info, { tier, reducedMotion }) {
  const ctx = canvas.getContext('2d');
  const N = tier === 'low' ? 9 : 16;
  const rnd = (i, k) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  let w = 1, h = 1, drawn = false;
  return {
    layout(W2, H2, pr) {
      w = W2;
      h = H2;
      canvas.width = Math.round(W2 * pr);
      canvas.height = Math.round(H2 * pr);
      ctx.setTransform(pr, 0, 0, pr, 0, 0);
    },
    draw(t, amount) {
      if (amount <= 0.001 || reducedMotion) {
        if (drawn) ctx.clearRect(0, 0, w, h);
        drawn = false;
        return;
      }
      drawn = true;
      ctx.clearRect(0, 0, w, h);
      const unit = clamp(w / 390, 0.85, 1.6);
      for (let i = 0; i < N; i++) {
        const cell = Math.floor(rnd(i, 1) * info.count);
        const sx = (cell % info.cols) * info.cell;
        const sy = Math.floor(cell / info.cols) * info.cell;
        const speed = 0.035 + rnd(i, 2) * 0.03;
        const k = (((rnd(i, 3) + t * speed) % 1) + 1) % 1; // its way down the screen
        const size = (26 + rnd(i, 4) * 26) * unit;
        const x = (rnd(i, 5) * 1.1 - 0.05) * w + Math.sin(t * (0.6 + rnd(i, 6) * 0.5) + i * 1.9) * 22 * unit;
        const y = (k * 1.2 - 0.1) * h;
        ctx.globalAlpha = amount * Math.min(1, Math.sin(Math.PI * k) * 3) * (0.75 + 0.25 * rnd(i, 7));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (0.4 + rnd(i, 8) * 0.6) * (rnd(i, 9) > 0.5 ? 1 : -1) + i);
        ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(t * (0.9 + rnd(i, 10)) + i))); // turning over as it falls
        ctx.drawImage(atlas, sx, sy, info.cell, info.cell, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// canvas: the scene; fx: the petals' canvas; back: the backdrop behind the column on
// wide screens; progress(0…1) is told as the pictures arrive
export async function createStage(canvas, { tier, reducedMotion, size, fx, back, progress }) {
  // flowers: 0 → 1 as they part; cam: which station the camera is at (0 to 3, between
  // them a flight); doors, gates: 0 closed → 1 open; glow: light through the doors;
  // intro: the opening fade; petals: on the card; card: the words are up
  const state = { flowers: 0, cam: 0, doors: 0, gates: 0, glow: 0, intro: 0, petals: 0, card: 0 };
  const info = await fetch(art('royal.json')).then((r) => r.json());
  const NAMES = ['entrance', 'flowers', 'doors-closed', 'courtyard', 'doors', 'gate-closed', 'garden', 'gates', 'arch', 'petals'];
  let got = 0;
  const imgs = Object.fromEntries(
    await Promise.all(
      NAMES.map((n) =>
        loadImage(art(`${n}.webp`)).then((img) => {
          progress?.(++got / NAMES.length);
          return [n, img];
        }),
      ),
    ),
  );
  const petals = createPetals(fx, imgs.petals, info.petals, { tier, reducedMotion });
  const F = info.flights;
  // each station's place inside the one before
  const inside = [null, F['entrance-door'], F['courtyard-gate'], F['garden-arch']];
  const STATION_PICTURE = ['entrance', 'doors-closed', 'gate-closed', 'arch'];
  const low = tier === 'low';

  let w = size.w, h = size.h, pr = 1;
  let scale = 1; // the share of the screen's pixels drawn (less on a phone that struggles)

  // The camera at a station: the picture covering the column, centred. Between two
  // stations it closes in on where the next picture sits, its centre moving in step with
  // the zoom, as a camera walking straight ahead would see it.
  function camera(cam = state.cam) {
    const k = Math.min(2, Math.floor(cam));
    const u = cam - k; // (at 3, the last station: k = 2, u = 1)
    const z0 = Math.min(W / w, H / h); // picture pixels per screen pixel, covering the column
    const R = inside[k + 1];
    const c0 = [W / 2, H / 2];
    const c1 = [R.x + R.s * (W / 2), R.y + R.s * (H / 2)];
    const z1 = z0 * R.s;
    const e = u; // (the story eases each flight itself)
    const z = Math.exp(mix(Math.log(z0), Math.log(z1), e));
    const f = (z0 - z) / (z0 - z1);
    return { k, u, z, c: [mix(c0[0], c1[0], f), mix(c0[1], c1[1], f)] };
  }

  let stageResize = () => {}; // (the frame buffer follows the canvas's size)

  // --- WebGL2: the layers drawn into a frame, then the frame finished (post)
  const gl = new URLSearchParams(location.search).get('gl') !== '0' ? canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: true }) : null;
  let draw = () => {};
  let probeGL = false;
  if (gl) {
    probeGL = true;
    const compile = (vs, fs) => {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    let P, Q, U, UQ, buf, tex, fbo, fboTex;
    const build = () => {
      P = compile(VERT, FRAG);
      Q = compile(VERT, POST);
      U = Object.fromEntries(['uTex', 'uAlpha', 'uShade', 'uLod', 'uMode'].map((n) => [n, gl.getUniformLocation(P, n)]));
      UQ = Object.fromEntries(['uTex', 'uRush', 'uFade', 'uT', 'uFocus'].map((n) => [n, gl.getUniformLocation(Q, n)]));
      buf = gl.createBuffer();
      tex = {};
      for (const n of NAMES.filter((x) => x !== 'petals')) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgs[n]);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        tex[n] = t;
      }
      fbo = gl.createFramebuffer();
      fboTex = gl.createTexture();
      sizeFbo();
    };
    const sizeFbo = () => {
      if (!fboTex) return;
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    build();
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', build);
    stageResize = sizeFbo;

    // one quad: four corners [x, y] on screen (column pixels) with w (perspective) and uv
    const verts = new Float32Array(6 * 6);
    function quad(corners, texName, { alpha = 1, shade = 1, lod = 0, mode = 0 } = {}) {
      if (alpha <= 0.001) return;
      // corners: top-left, top-right, bottom-right, bottom-left; each [sx, sy, w, u, v]
      const order = [0, 1, 2, 0, 2, 3];
      order.forEach((ci, i) => {
        const [sx, sy, ww, u, v] = corners[ci];
        verts.set([(sx / w) * 2 - 1, 1 - (sy / h) * 2, 0, 1, u, v], i * 6);
        // perspective: clip = ndc * w
        verts[i * 6] *= ww;
        verts[i * 6 + 1] *= ww;
        verts[i * 6 + 3] = ww;
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      const aPos = gl.getAttribLocation(P, 'aPos');
      const aUv = gl.getAttribLocation(P, 'aUv');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 4, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 24, 16);
      gl.uniform1f(U.uAlpha, alpha);
      gl.uniform1f(U.uShade, shade);
      gl.uniform1f(U.uLod, lod);
      gl.uniform1i(U.uMode, mode);
      if (texName) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex[texName]);
        gl.uniform1i(U.uTex, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    // a flat rectangle of a station's picture: px, py (picture pixels of that station),
    // mapped through the camera (cam) and, for the next station, its place (R)
    function rect(cam, R, x0, y0, x1, y1, texName, opts, uv = [0, 0, 1, 1]) {
      const toStation = (x, y) => (R ? [R.x + R.s * x, R.y + R.s * y] : [x, y]);
      const toScreen = ([x, y]) => [w / 2 + (x - cam.c[0]) / cam.z, h / 2 + (y - cam.c[1]) / cam.z];
      const a = toScreen(toStation(x0, y0));
      const b = toScreen(toStation(x1, y1));
      quad(
        [
          [a[0], a[1], 1, uv[0], uv[1]],
          [b[0], a[1], 1, uv[2], uv[1]],
          [b[0], b[1], 1, uv[2], uv[3]],
          [a[0], b[1], 1, uv[0], uv[3]],
        ],
        texName,
        opts,
      );
    }
    // a door (or gate) leaf swinging on its hinge, away from us, in perspective
    function leaf(cam, R, box, seam, side, angle, texName, alpha) {
      const [bx0, by0, bx1, by1] = box;
      const hinge = side < 0 ? bx0 : bx1;
      const free = seam;
      const toStation = (x, y) => (R ? [R.x + R.s * x, R.y + R.s * y] : [x, y]);
      const sw = R ? R.s : 1;
      const c = Math.cos(angle), s = Math.sin(angle);
      const corner = (x, y) => {
        const d = x - hinge;
        const X = hinge + d * c;
        const Z = Math.abs(d) * s * sw; // depth, in the current station's pixels
        const [px, py] = toStation(X, y);
        const q = FOCAL / (FOCAL + Z);
        const sx = w / 2 + ((px - cam.c[0]) * q) / cam.z;
        const sy = h / 2 + ((py - cam.c[1]) * q) / cam.z;
        return [sx, sy, 1 / q];
      };
      const uOf = (x) => (x - bx0) / (bx1 - bx0);
      const xa = side < 0 ? bx0 : free; // the leaf's left edge, in the picture
      const xb = side < 0 ? free : bx1;
      const tl = corner(xa, by0), tr = corner(xb, by0), br = corner(xb, by1), bl = corner(xa, by1);
      quad(
        [
          [...tl, uOf(xa), 0],
          [...tr, uOf(xb), 0],
          [...br, uOf(xb), 1],
          [...bl, uOf(xa), 1],
        ],
        texName,
        { alpha, shade: 1 - 0.42 * s },
      );
    }

    // everything one station holds, drawn through the camera; R: its place in the
    // station the camera is at (none if it is that station)
    function station(n, cam, R, alpha) {
      if (alpha <= 0.001) return;
      const full = (name, opts = {}) => rect(cam, R, 0, 0, W, H, name, { alpha, ...opts });
      if (n === 0) {
        full('entrance');
      } else if (n === 1) {
        full('doors-closed');
        const d = info.doors;
        const [x0, y0, x1, y1] = d.box;
        const open = state.doors;
        if (open > 0.001) {
          rect(cam, R, x0, y0, x1, y1, 'courtyard', { alpha });
          // the doors are on the closed picture already; while they swing, that picture
          // is covered by the courtyard inside the doorway, and the leaves drawn over it
          const angle = Math.min(1.62, open * 1.62);
          leaf(cam, R, d.box, d.seam, -1, angle, 'doors', alpha);
          leaf(cam, R, d.box, d.seam, 1, angle, 'doors', alpha);
        }
        if (state.glow > 0.002) rect(cam, R, x0, y0, x1, y1, null, { alpha: state.glow * alpha, mode: 1 });
      } else if (n === 2) {
        full('gate-closed');
        const g = info.gates;
        const [x0, y0, x1, y1] = g.box;
        const open = state.gates;
        if (open > 0.001) {
          rect(cam, R, x0, y0, x1, y1, 'garden', { alpha });
          const angle = Math.min(1.62, open * 1.62);
          leaf(cam, R, g.box, g.seam, -1, angle, 'gates', alpha);
          leaf(cam, R, g.box, g.seam, 1, angle, 'gates', alpha);
        }
      } else if (n === 3) {
        full('arch');
      }
    }

    let lastZ = 0;
    draw = (t) => {
      if (gl.isContextLost()) return;
      const cam = camera();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(P);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0.96, 0.91, 0.84, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // this station; the next one handing over as its picture comes to fill the screen
      station(cam.k, cam, null, 1);
      const hand = smooth(0.6, 0.97, cam.u);
      if (cam.u > 0) station(cam.k + 1, cam, inside[cam.k + 1], hand);
      // the flowers near the lens: two halves part to the sides, softening
      if (cam.k === 0 && state.flowers < 0.999) {
        const p = state.flowers;
        const spread = p * 0.62 * w; // screen pixels each half moves out
        const grow = 1 + 0.45 * p;
        const a = 1 - smooth(0.55, 1, p);
        const lod = reducedMotion ? 0 : p * 2.2;
        const full0 = [w / 2 + (0 - cam.c[0]) / cam.z, h / 2 + (0 - cam.c[1]) / cam.z];
        const full1 = [w / 2 + (W - cam.c[0]) / cam.z, h / 2 + (H - cam.c[1]) / cam.z];
        const mid = (full0[0] + full1[0]) / 2;
        const sc = (x, y) => [w / 2 + (x - w / 2) * grow, h / 2 + (y - h / 2) * grow];
        for (const side of [-1, 1]) {
          const xa = side < 0 ? full0[0] : mid, xb = side < 0 ? mid : full1[0];
          const ua = side < 0 ? 0 : 0.5, ub = side < 0 ? 0.5 : 1;
          const [ax, ay] = sc(xa, full0[1]);
          const [bx, by] = sc(xb, full1[1]);
          const dx = side * spread;
          quad(
            [
              [ax + dx, ay, 1, ua, 0],
              [bx + dx, ay, 1, ub, 0],
              [bx + dx, by, 1, ub, 1],
              [ax + dx, by, 1, ua, 1],
            ],
            'flowers',
            { alpha: a, lod },
          );
        }
      }
      // finish: the rush of a flight, towards the place the camera closes in on
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(Q);
      gl.disable(gl.BLEND);
      const speed = Math.abs(Math.log(cam.z) - lastZ);
      lastZ = Math.log(cam.z);
      const rush = reducedMotion || low ? 0 : clamp(speed * 1.8, 0, 0.09);
      gl.uniform1f(UQ.uRush, rush);
      gl.uniform1f(UQ.uFade, smooth(0, 0.6, state.intro));
      gl.uniform1f(UQ.uT, t);
      gl.uniform2f(UQ.uFocus, 0.5, 0.5);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fboTex);
      gl.uniform1i(UQ.uTex, 0);
      verts.set([-1, -1, 0, 1, 0, 0, 1, -1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1, -1, -1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, -1, 1, 0, 1, 0, 1]);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      const aPos = gl.getAttribLocation(Q, 'aPos');
      const aUv = gl.getAttribLocation(Q, 'aUv');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 4, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 24, 16);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
  } else {
    // Without WebGL2 (a very old phone, or ?gl=0): the stations' pictures, one fading
    // into the next as the story passes them, the flowers fading over the first.
    canvas.hidden = true;
    const box = document.createElement('div');
    box.id = 'still';
    const layers = STATION_PICTURE.map((n) => imgs[n]);
    const flowers = imgs.flowers;
    for (const img of [...layers, flowers]) {
      img.alt = '';
      box.append(img);
    }
    canvas.before(box);
    draw = () => {
      const cam = state.cam;
      layers.forEach((img, i) => (img.style.opacity = i === 0 ? 1 : smooth(i - 0.4, i, cam)));
      flowers.style.opacity = 1 - smooth(0.2, 0.9, state.flowers);
      box.style.opacity = smooth(0, 0.6, state.intro);
    };
  }

  // The backdrop on a wide screen: the station's own picture, softly blurred, behind the
  // column. It changes as the guest arrives at each station.
  let backAt = -1;
  function backdrop() {
    if (!back) return;
    const at = Math.round(state.cam);
    if (at === backAt) return;
    backAt = at;
    back.style.backgroundImage = `url("${art(`${STATION_PICTURE[at]}.webp`)}")`;
  }

  function layout(W2, H2) {
    w = W2;
    h = H2;
    pr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2) * scale;
    canvas.width = Math.round(W2 * pr);
    canvas.height = Math.round(H2 * pr);
    stageResize();
    petals.layout(W2, H2, Math.min(window.devicePixelRatio || 1, 2));
  }

  // One loop draws both canvases. A phone that can't keep up draws fewer pixels.
  let t = 0;
  let last = performance.now();
  let frames = 0, spent = 0, counted = 0, struggling = 0;
  layout(w, h);
  function frame(now) {
    requestAnimationFrame(frame);
    const real = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    if (!reducedMotion) t += Math.min(0.1, real);
    draw(t);
    petals.draw(t, state.petals);
    backdrop();
    frames++;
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
    // the arch's opening on screen, as shares of the column, at the last station
    openingBox() {
      const z0 = Math.min(W / w, H / h);
      const toX = (x) => (w / 2 + (x * W - W / 2) / z0) / w;
      const toY = (y) => (h / 2 + (y * H - H / 2) / z0) / h;
      const a = info.arch;
      return { left: clamp(toX(a.left), 0, 1), right: clamp(toX(a.right), 0, 1), apex: toY(a.apex), spring: toY(a.spring) };
    },
    probe: () => ({ webgl: probeGL, pixelRatio: +pr.toFixed(2), frames, cam: state.cam, flowers: state.flowers, doors: state.doors, gates: state.gates, card: state.card }),
  };
}
