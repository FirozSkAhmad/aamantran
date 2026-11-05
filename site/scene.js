// The landing page's one 3D object: a phone in black glass and brushed gold,
// floating in the page's own light. The page decides where it stands for each
// section (setPose) and what its screen shows (setScreen); the real invitations
// play on it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FOV = 30;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const DIST = 10;
const SCREEN = { w: 0.931, h: 2.016 }; // the films are 640 × 1386
const PHONE = { w: 1, h: 2.09, d: 0.086, r: 0.165 };
const BEVEL = 0.024;

// The finish, in one place: the frame, the frosted back, the polished camera
// plateau and the metal rings round each lens.
const FINISH = { frame: '#c9a66b', back: '#141415', plateau: '#0b0b0c', ring: '#cfae76' };

// Wrap a line of canvas text into lines no wider than w.
function wrap(g, text, w) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > w) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// A slab with softened edges, centred on z = 0. Group 0 is the faces, group 1 the rim.
// The outline goes in as clean points: no point repeated, not even a hair apart. Where
// a straight edge meets a corner's arc, the arc's first point lands a rounding error
// away from the edge's last, and the outline's last point repeats its first. The bevel
// at such a point works from an edge of almost no length and kinks the rim into a
// little lip (it showed on the camera plateau's corners).
function slab(w, h, d, r, bevel) {
  const pts = [];
  for (const p of roundedRect(w - 2 * bevel, h - 2 * bevel, r - bevel).getPoints(18)) {
    if (!pts.length || p.distanceTo(pts.at(-1)) > 1e-6) pts.push(p);
  }
  if (pts.length > 2 && pts[0].distanceTo(pts.at(-1)) < 1e-6) pts.pop();
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), {
    depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6,
  });
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return g;
}

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// White where the screen shows, black at its rounded corners.
const screenMask = () =>
  canvasTexture(512, Math.round(512 / (SCREEN.w / SCREEN.h)), (g, W, H) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(0, 0, W, H, W * 0.15);
    g.fill();
  }, false);

// The design that isn't ready yet: an ivory card set in the house type.
function soonCard() {
  return canvasTexture(640, 1386, (g, W, H) => {
    g.fillStyle = '#f3eee6';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(168, 139, 90, .7)';
    g.lineWidth = 2;
    g.strokeRect(44, 44, W - 88, H - 88);
    g.strokeRect(56, 56, W - 112, H - 112);
    g.fillStyle = '#141210';
    g.textAlign = 'center';
    g.font = '400 72px "Bodoni Moda", Didot, serif';
    g.fillText('Balloon', W / 2, H * 0.44);
    g.fillText('Garden', W / 2, H * 0.44 + 84);
    g.fillStyle = '#a88b5a';
    g.fillRect(W / 2 - 40, H * 0.53, 80, 2);
    g.fillStyle = '#4a433c';
    g.font = '300 30px "Jost", sans-serif';
    g.fillText('First birthday', W / 2, H * 0.58);
    g.font = 'italic 400 30px "Bodoni Moda", serif';
    g.fillText('In preparation', W / 2, H * 0.62);
  });
}

// A message in a chat, the way guests receive the invitation: a few words and a
// link that unfurls into a preview card with the couple's names.
function chatScreen(still, domain) {
  return canvasTexture(640, 1386, (g, W, H) => {
    g.fillStyle = '#efe9e1';
    g.fillRect(0, 0, W, H);
    // the faint paper pattern chat apps sit on
    g.fillStyle = 'rgba(120, 100, 80, .05)';
    for (let y = 150; y < H; y += 46) for (let x = (y / 46) % 2 ? 23 : 0; x < W; x += 46) g.fillRect(x, y, 4, 4);

    // status bar and header
    g.fillStyle = '#f8f5f0';
    g.fillRect(0, 0, W, 196);
    g.fillStyle = '#141210';
    g.font = '500 26px "Jost", sans-serif';
    g.fillText('9:41', 52, 64);
    g.fillRect(W - 110, 46, 50, 22);
    g.strokeStyle = 'rgba(20, 18, 16, .12)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 196);
    g.lineTo(W, 196);
    g.stroke();
    const av = g.createLinearGradient(40, 110, 116, 186);
    av.addColorStop(0, '#d9bd8c');
    av.addColorStop(1, '#a88b5a');
    g.fillStyle = av;
    g.beginPath();
    g.arc(80, 146, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '400 30px "Bodoni Moda", serif';
    g.textAlign = 'center';
    g.fillText('I K', 80, 157);
    g.textAlign = 'left';
    g.fillStyle = '#141210';
    g.font = '500 30px "Jost", sans-serif';
    g.fillText('Ishita & Kabir', 134, 140);
    g.fillStyle = '#8a8075';
    g.font = '300 22px "Jost", sans-serif';
    g.fillText('online', 134, 172);

    // date chip
    g.fillStyle = 'rgba(255, 255, 255, .8)';
    g.beginPath();
    g.roundRect(W / 2 - 60, 236, 120, 40, 12);
    g.fill();
    g.fillStyle = '#8a8075';
    g.font = '400 20px "Jost", sans-serif';
    g.textAlign = 'center';
    g.fillText('Today', W / 2, 263);
    g.textAlign = 'left';

    // the message: a preview card, then the words and the link
    const bx = 34;
    const bw = 470;
    const by = 316;
    const pad = 14;
    const imgH = 300;
    g.font = '300 26px "Jost", sans-serif';
    const words = wrap(g, 'We would love you to be there. Tap to open your invitation.', bw - 2 * pad - 10);
    const bh = pad + imgH + 120 + 16 + words.length * 36 + 40 + 44;
    g.shadowColor = 'rgba(0, 0, 0, .08)';
    g.shadowBlur = 6;
    g.shadowOffsetY = 2;
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 22);
    g.fill();
    g.shadowColor = 'transparent';
    // preview
    g.save();
    g.beginPath();
    g.roundRect(bx + pad, by + pad, bw - 2 * pad, imgH + 120, 14);
    g.clip();
    g.fillStyle = '#f4efe7';
    g.fillRect(bx + pad, by + pad, bw - 2 * pad, imgH + 120);
    if (still) {
      const iw = still.width;
      const ih = still.height;
      const sw = iw;
      const sh = (iw * imgH) / (bw - 2 * pad);
      g.drawImage(still, 0, Math.max(0, ih * 0.08), sw, Math.min(sh, ih), bx + pad, by + pad, bw - 2 * pad, imgH);
    }
    g.fillStyle = '#141210';
    g.font = '500 25px "Jost", sans-serif';
    g.fillText('Ishita & Kabir are getting engaged', bx + pad + 18, by + pad + imgH + 46);
    g.fillStyle = '#8a8075';
    g.font = '300 21px "Jost", sans-serif';
    g.fillText('An invitation, 13 December', bx + pad + 18, by + pad + imgH + 78);
    g.fillText(domain, bx + pad + 18, by + pad + imgH + 106);
    g.restore();
    // words and link
    let ty = by + pad + imgH + 120 + 16 + 30;
    g.fillStyle = '#141210';
    g.font = '300 26px "Jost", sans-serif';
    for (const l of words) {
      g.fillText(l, bx + pad + 6, ty);
      ty += 36;
    }
    g.fillStyle = '#2f6fb0';
    g.font = '300 24px "Jost", sans-serif';
    g.fillText(`ishita-and-kabir.${domain}`, bx + pad + 6, ty + 4);
    g.fillStyle = '#8a8075';
    g.font = '300 19px "Jost", sans-serif';
    g.textAlign = 'right';
    g.fillText('7:02 pm', bx + bw - 18, by + bh - 16);
    g.textAlign = 'left';

    // a reply on its way
    const ry = by + bh + 34;
    g.fillStyle = '#e3f0d4';
    g.beginPath();
    g.roundRect(W - 34 - 300, ry, 300, 70, 22);
    g.fill();
    g.fillStyle = '#141210';
    g.font = '300 26px "Jost", sans-serif';
    g.fillText('This is beautiful!', W - 34 - 300 + 24, ry + 44);

    // composer
    g.fillStyle = '#f8f5f0';
    g.fillRect(0, H - 150, W, 150);
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect(34, H - 126, W - 68, 66, 33);
    g.fill();
    g.fillStyle = '#b4aa9e';
    g.font = '300 24px "Jost", sans-serif';
    g.fillText('Message', 70, H - 84);
  });
}

// What guests see once the plan ends: a short thank-you note in place of the invitation.
function thanksCard() {
  return canvasTexture(640, 1386, (g, W, H) => {
    const bg = g.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.45, H * 0.7);
    bg.addColorStop(0, '#2a221c');
    bg.addColorStop(1, '#16110e');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(201, 166, 107, .55)';
    g.lineWidth = 2;
    g.strokeRect(44, 44, W - 88, H - 88);
    g.strokeStyle = 'rgba(201, 166, 107, .25)';
    g.strokeRect(58, 58, W - 116, H - 116);
    g.textAlign = 'center';
    g.fillStyle = '#c9a66b';
    g.font = 'italic 400 34px "Bodoni Moda", serif';
    g.fillText('With gratitude', W / 2, H * 0.36);
    g.fillStyle = '#f3eee6';
    g.font = '400 76px "Bodoni Moda", Didot, serif';
    g.fillText('Ishita', W / 2, H * 0.45);
    g.font = 'italic 400 44px "Bodoni Moda", serif';
    g.fillStyle = '#c9a66b';
    g.fillText('&', W / 2, H * 0.45 + 62);
    g.fillStyle = '#f3eee6';
    g.font = '400 76px "Bodoni Moda", Didot, serif';
    g.fillText('Kabir', W / 2, H * 0.45 + 140);
    g.fillStyle = '#c9a66b';
    g.fillRect(W / 2 - 40, H * 0.62, 80, 2);
    g.fillStyle = 'rgba(243, 238, 230, .7)';
    g.font = '300 27px "Jost", sans-serif';
    g.fillText('Thank you for celebrating with us.', W / 2, H * 0.67);
    g.fillStyle = 'rgba(243, 238, 230, .45)';
    g.font = '300 22px "Jost", sans-serif';
    g.fillText('This invitation has now closed.', W / 2, H * 0.7);
  });
}

// A soft round shadow under the phone, the way a studio light would cast it.
const contactShadow = () =>
  canvasTexture(256, 256, (g, W) => {
    const r = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
    r.addColorStop(0, 'rgba(40, 30, 20, .55)');
    r.addColorStop(0.45, 'rgba(40, 30, 20, .22)');
    r.addColorStop(1, 'rgba(40, 30, 20, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, W, W);
  });

// A soft band of reflected light that slides across the glass as the phone turns.
const sheen = () =>
  canvasTexture(512, 512, (g, W, H) => {
    const s = g.createLinearGradient(0, 0, W, H);
    s.addColorStop(0.3, 'rgba(255,255,255,0)');
    s.addColorStop(0.46, 'rgba(255,255,255,.5)');
    s.addColorStop(0.52, 'rgba(255,255,255,.12)');
    s.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
  });

function film(src) {
  const v = document.createElement('video');
  Object.assign(v, { src, muted: true, loop: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' });
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', '');
  const t = new THREE.VideoTexture(v);
  t.colorSpace = THREE.SRGBColorSpace;
  return { video: v, texture: t };
}

// A camera lens seen through its sapphire cover: a dark well of glass elements
// with a faint coloured glint from the coating.
const lensFace = () =>
  canvasTexture(256, 256, (g, W) => {
    const c = W / 2;
    const disc = (r, fill) => {
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.fillStyle = fill;
      g.fill();
    };
    const ring = (r, w, stroke) => {
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.lineWidth = w;
      g.strokeStyle = stroke;
      g.stroke();
    };
    g.fillStyle = '#0a0b10';
    g.fillRect(0, 0, W, W);
    ring(c * 0.9, c * 0.12, '#191c24');
    const deep = g.createRadialGradient(c, c, 0, c, c, c * 0.76);
    deep.addColorStop(0, '#040509');
    deep.addColorStop(0.5, '#0e1119');
    deep.addColorStop(1, '#1c2130');
    disc(c * 0.76, deep);
    ring(c * 0.6, 2, 'rgba(130, 140, 170, .2)');
    ring(c * 0.42, 2, 'rgba(130, 140, 170, .16)');
    disc(c * 0.24, '#020203');
    const glint = g.createRadialGradient(c * 0.74, c * 0.7, 0, c * 0.74, c * 0.7, c * 0.3);
    glint.addColorStop(0, 'rgba(160, 130, 255, .5)');
    glint.addColorStop(1, 'rgba(80, 140, 255, 0)');
    g.fillStyle = glint;
    g.fillRect(0, 0, W, W);
  });

// The flash: a pale, ridged Fresnel window.
const flashFace = () =>
  canvasTexture(128, 128, (g, W) => {
    const c = W / 2;
    const f = g.createRadialGradient(c, c, 0, c, c, c);
    f.addColorStop(0, '#f6f1e4');
    f.addColorStop(1, '#d6cfbd');
    g.fillStyle = f;
    g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(140, 128, 100, .35)';
    g.lineWidth = 1.5;
    for (let r = c * 0.15; r < c; r += c * 0.13) {
      g.beginPath();
      g.arc(c, c, r, 0, Math.PI * 2);
      g.stroke();
    }
  });

// The back of the phone: frosted glass, and a raised plateau of polished glass in
// the top corner carrying three lenses (two stacked, one beside them), the flash,
// the depth sensor and a microphone. Positions are given as seen from behind:
// u to the right, v up. Seen from behind the camera sits top left, so u = -x.
function cameraBack() {
  const back = new THREE.Group();
  const z0 = -PHONE.d / 2;
  const flat = (geo, mat, u, v, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.y = Math.PI; // face the back
    m.position.set(-u, v, z);
    back.add(m);
    return m;
  };

  // frosted back glass, laid exactly over the body's back face
  const frosted = new THREE.MeshPhysicalMaterial({ color: FINISH.back, roughness: 0.46, metalness: 0.05, clearcoat: 0.35, clearcoatRoughness: 0.5, envMapIntensity: 0.8 });
  flat(new THREE.ShapeGeometry(roundedRect(PHONE.w - 2 * BEVEL, PHONE.h - 2 * BEVEL, PHONE.r - BEVEL), 18), frosted, 0, 0, z0 - 0.0006);

  // the plateau
  const P = { size: 0.52, r: 0.13, rise: 0.016, depth: 0.03, margin: 0.042 };
  const pu = -(PHONE.w / 2 - P.margin - P.size / 2);
  const pv = PHONE.h / 2 - P.margin - P.size / 2;
  const polished = new THREE.MeshPhysicalMaterial({ color: FINISH.plateau, roughness: 0.12, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04 });
  const plateau = new THREE.Mesh(slab(P.size, P.size, P.depth, P.r, 0.012), polished);
  plateau.position.set(-pu, pv, z0 - P.rise + P.depth / 2);
  back.add(plateau);
  const top = z0 - P.rise; // the plateau's outer face

  // a metal housing turned on a lathe: rounded crown, an inner lip, then down to the glass
  const ring = new THREE.MeshPhysicalMaterial({ color: FINISH.ring, metalness: 1, roughness: 0.18, side: THREE.DoubleSide });
  const housing = (R, tall, u, v) => {
    const pts = [
      [0.8, 0.6], [0.83, 0.88], [0.88, 1], [0.95, 1], [0.99, 0.84], [1, 0.56], [1, 0.1], [1.03, 0],
    ].map(([r, h]) => new THREE.Vector2(r * R, h * tall));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), ring);
    m.rotation.x = -Math.PI / 2; // the lathe's axis now points out of the back
    m.position.set(-u, pv + v, top);
    back.add(m);
  };

  // three lenses
  const lensMat = new THREE.MeshPhysicalMaterial({ map: lensFace(), color: '#9a9a9a', roughness: 0.04, metalness: 0, envMapIntensity: 0.6 });
  const R = 0.106;
  for (const [u, v] of [[-0.124, 0.125], [-0.124, -0.125], [0.12, 0]]) {
    housing(R, 0.024, pu + u, v);
    flat(new THREE.CircleGeometry(R * 0.8, 48), lensMat, pu + u, pv + v, top - 0.024 * 0.6);
  }

  // flash, depth sensor and microphone down the right-hand side
  housing(0.036, 0.004, pu + 0.15, 0.165);
  flat(new THREE.CircleGeometry(0.036 * 0.8, 32), new THREE.MeshPhysicalMaterial({ map: flashFace(), roughness: 0.35, clearcoat: 1 }), pu + 0.15, pv + 0.165, top - 0.003);
  housing(0.034, 0.004, pu + 0.15, -0.165);
  flat(new THREE.CircleGeometry(0.034 * 0.8, 32), new THREE.MeshPhysicalMaterial({ color: '#08090c', roughness: 0.08, clearcoat: 1 }), pu + 0.15, pv - 0.165, top - 0.003);
  flat(new THREE.CircleGeometry(0.008, 16), new THREE.MeshBasicMaterial({ color: '#0b0c10' }), pu + 0.04, pv + 0.215, top - 0.0006);

  return back;
}

// films: the invitation films; posters: each film's first frame, shown until the film
// plays; stills: a card image of each design, used in the chat preview.
export async function createScene(canvas, { films, posters: posterUrls = {}, stills: stillUrls, domain = 'yourdomain.in', fontsReady = Promise.resolve(), reducedMotion, low }) {
  const loader = new THREE.TextureLoader();
  const load = async (urls) => {
    const out = {};
    await Promise.all(
      Object.entries(urls).map(async ([k, url]) => {
        out[k] = await loader.loadAsync(url);
        out[k].colorSpace = THREE.SRGBColorSpace;
      }),
    );
    return out;
  };
  // As it arrives the phone shows only the first design, so only its pictures load
  // now; the others follow once it has landed (loadTheRest).
  const FIRST = 'engagement';
  const only = (urls, first) => Object.fromEntries(Object.entries(urls).filter(([k]) => (k === FIRST) === first));
  const [stills, posters] = await Promise.all([load(only(stillUrls, true)), load(only(posterUrls, true))]);
  performance.mark('open:images');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  // A phone draws this canvas over its whole screen at up to 3 pixels per point, which
  // costs smoothness when scrolling. At 1.75 the 3D phone, a third of the screen, still
  // looks crisp; slower devices step down further on their own (see frame()).
  const touch = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 760;
  let dpr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : touch ? 1.75 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0); // the page itself is the backdrop
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  performance.mark('open:lighting');
  scene.environmentIntensity = 0.95;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, DIST);

  // light: a warm key from the upper left and a rim from behind that draws the gold edge
  const key = new THREE.DirectionalLight('#fff4e6', 2.2);
  key.position.set(-4, 5, 6);
  const rim = new THREE.DirectionalLight('#ffe0b0', 1.6);
  rim.position.set(5, 2, -5);
  scene.add(key, rim);

  // --- the phone
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0c0b0b', roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
  const metal = new THREE.MeshPhysicalMaterial({ color: FINISH.frame, metalness: 1, roughness: 0.34, anisotropy: 0.6, anisotropyRotation: Math.PI / 2 });
  const phone = new THREE.Group();
  const turn = new THREE.Group(); // the body spins inside this, so turns don't fight the pose
  phone.add(turn);
  turn.add(new THREE.Mesh(slab(PHONE.w, PHONE.h, PHONE.d, PHONE.r, BEVEL), [glass, metal]));

  // screen
  const mask = screenMask();
  const screenMat = new THREE.MeshBasicMaterial({ map: stills.engagement, alphaMap: mask, alphaTest: 0.5, alphaToCoverage: true, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), screenMat);
  screen.position.z = PHONE.d / 2 + 0.0015;
  const sheenTex = sheen();
  sheenTex.wrapS = THREE.RepeatWrapping;
  const glare = new THREE.Mesh(screen.geometry, new THREE.MeshBasicMaterial({ map: sheenTex, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glare.position.z = PHONE.d / 2 + 0.003;
  // (no camera island on the screen: the invitation fills the glass, edge to edge, and
  // the phone still reads as a phone from its frame, bezel and the camera on its back)
  turn.add(screen, glare);

  // side buttons
  const button = (len, x, y) => {
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, len, 4, 10), metal);
    b.position.set(x, y, 0);
    b.scale.z = 1.6;
    turn.add(b);
  };
  button(0.2, PHONE.w / 2 + 0.003, 0.42);
  button(0.1, -PHONE.w / 2 - 0.003, 0.52);
  button(0.1, -PHONE.w / 2 - 0.003, 0.34);

  turn.add(cameraBack());
  scene.add(phone);

  // the shadow on the studio floor below
  const shadowMat = new THREE.MeshBasicMaterial({ map: contactShadow(), transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat);
  scene.add(shadow);

  // --- what the screen can show: the films, and a few still cards
  await fontsReady; // the cards are set in the house fonts
  const screens = {
    engagement: film(films.engagement),
    wedding: film(films.wedding),
    soon: { texture: soonCard(), video: null },
    chat: { texture: chatScreen(stills.engagement?.image, domain), video: null },
    thanks: { texture: thanksCard(), video: null },
  };
  for (const [k, s] of Object.entries(screens)) {
    if (!s.video) continue;
    s.ready = false;
    s.video.addEventListener('playing', () => (s.ready = true));
    s.still = posters[k] || stills[k] || posters[FIRST]; // the first design stands in until a design's own picture arrives
  }
  let showing = '';
  let wanted = 'engagement';
  let quiet = false; // change only while the back is to us, never by dimming in view
  let filmsOn = false; // films hold on their first frame until the page says play
  let bright = 1; // the screen dims to black and wakes again when it changes in view
  let awake = 1; // the page wakes the screen from black as the phone arrives (wake())
  function playShowing() {
    for (const [k, s] of Object.entries(screens)) if (s.video && (k !== showing || !filmsOn)) s.video.pause();
    const s = screens[showing];
    if (s?.video && filmsOn && !reducedMotion) s.video.play().catch(() => {});
  }
  function showScreen(name) {
    if (name === showing) return;
    showing = name;
    playShowing();
    const s = screens[name];
    setMap(s.video ? (s.ready ? s.texture : s.still) : s.texture);
  }
  // A film and a picture need different shaders: a film's colours are decoded in the
  // shader, a picture's by the GPU. Switching between them must rebuild the screen's
  // shader, or the film is drawn as if already decoded and comes out pale and washed.
  function setMap(tex) {
    if (screenMat.map === tex) return;
    if (!!screenMat.map?.isVideoTexture !== !!tex.isVideoTexture) screenMat.needsUpdate = true;
    screenMat.map = tex;
  }
  for (const s of Object.values(screens)) {
    s.video?.addEventListener('playing', () => {
      if (screens[showing] === s) setMap(s.texture);
    });
  }

  // --- poses: where the phone is, in screen terms
  // x, y: centre in the viewport (-1…1); h: its height as a share of the viewport;
  // ry etc.: rotation; turns: whole spins; dark: 0 by day, 1 at night; sway: how much
  // it turns gently to and fro while it waits (none on a phone, where it faces you).
  const target = { x: 0.4, y: -1.6, h: 0.6, rx: 0, ry: -0.4, rz: 0, turns: 0, dark: 0, shadow: 1, sway: 1 };
  const now = { ...target };
  const offFrame = (p) => Math.abs(p.y) > 1 + p.h * 1.1 || Math.abs(p.x) > 1 + p.h;
  // the phone leans a little towards the pointer
  const look = { x: 0, y: 0 };
  const looking = { x: 0, y: 0 };
  let size = { w: 1, h: 1 };

  function layout(w, h) {
    size = { w, h };
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const clock = new THREE.Clock();
  let time = 0;
  let wasHidden = false;
  let frames = 0;
  let spent = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    // Smooth follow, the same at any frame rate. While the phone travels with the page
    // (glue), it follows exactly, so it never trails behind the words around it.
    const k = reducedMotion || target.glue ? 1 : 1 - Math.exp(-dt * 5.5);
    // Never sweep across the window to reach a place out of sight: if the target is out
    // of frame on the far side, or both ends are out of frame, go straight there.
    const across = offFrame(target) && Math.sign(target.y) !== Math.sign(now.y) && Math.abs(target.y - now.y) > 1.5;
    if ((offFrame(now) && offFrame(target)) || across) Object.assign(now, target);
    else for (const p in target) now[p] += (target[p] - now[p]) * k;
    now.turns = target.turns; // turns arrive already eased from the page
    const kl = 1 - Math.exp(-dt * 2.5);
    looking.x += (look.x - looking.x) * kl;
    looking.y += (look.y - looking.y) * kl;

    const halfH = DIST * TAN;
    // while it turns over, the phone draws in a touch and lifts, as a hand would lift it
    const spin = Math.sin(Math.PI * (now.turns - Math.floor(now.turns)));
    const s = ((now.h * 2 * halfH) / PHONE.h) * (1 - 0.035 * spin);
    const bob = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.012;
    const sway = reducedMotion ? 0 : Math.sin(time * 0.45) * 0.03 * now.sway;
    phone.position.set(now.x * halfH * camera.aspect, (now.y + bob + 0.02 * spin) * halfH, 0);
    phone.scale.setScalar(s);
    phone.rotation.set(now.rx - looking.y * 0.07 + 0.06 * spin, 0, now.rz - 0.02 * spin);
    turn.rotation.y = now.ry + sway + looking.x * 0.16 + now.turns * Math.PI * 2;

    // a new screen: swapped unseen while the back is to us, otherwise the screen
    // sleeps for a moment and wakes on the new one
    const facing = Math.cos(turn.rotation.y) * Math.cos(phone.rotation.x) > 0.15;
    if (wanted !== showing) {
      if (!facing || reducedMotion || !showing) showScreen(wanted);
      else if (quiet) bright = Math.min(1, bright + dt * 3.2); // a turn is coming: wait for the back
      else if ((bright -= dt * 5) <= 0) {
        bright = 0;
        showScreen(wanted);
      }
    } else bright = Math.min(1, bright + dt * 3.2);
    screenMat.color.setScalar(bright * bright * awake);
    sheenTex.offset.x = -turn.rotation.y * 0.18;

    // floor shadow
    const floor = phone.position.y - s * (PHONE.h / 2 + 0.32);
    shadow.position.set(phone.position.x, floor, 0);
    shadow.scale.set(s * 1.5 * (0.55 + 0.45 * Math.abs(Math.cos(turn.rotation.y))), 1, s * 0.55);
    shadowMat.opacity = now.shadow * (1 - now.dark) * 0.85;

    // night: the studio dims and the rim light warms the gold edge
    scene.environmentIntensity = 0.95 - now.dark * 0.7;
    key.intensity = 2.2 - now.dark * 1.6;
    rim.intensity = 1.6 + now.dark * 2.4;

    // nothing to draw while the phone is out of frame
    const hidden = Math.abs(now.y) > 1 + now.h * 1.1 || Math.abs(now.x) > 1 + now.h;
    if (hidden && wasHidden) return;
    wasHidden = hidden;
    renderer.render(scene, camera);

    // if this device can't keep up, draw at a lower resolution
    if (dpr > 1) {
      frames++;
      spent += dt;
      if (frames === 120) {
        if (spent / frames > 1 / 40) {
          dpr = Math.max(1, dpr - 0.5);
          renderer.setPixelRatio(dpr);
          renderer.setSize(size.w, size.h, false);
        }
        frames = 0;
        spent = 0;
      }
    }
  }

  // Upload every texture and compile every shader before the first visible frame.
  layout(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
  for (const t of [mask, sheenTex, shadowMat.map, screens.soon.texture, screens.chat.texture, screens.thanks.texture, ...Object.values(stills), ...Object.values(posters)]) renderer.initTexture(t);
  // both kinds of screen shader, so the first film doesn't stall a frame
  performance.mark('open:textures');
  await renderer.compileAsync(scene, camera);
  performance.mark('open:compiled');
  const first = screenMat.map;
  screenMat.map = screens.engagement.texture;
  screenMat.needsUpdate = true;
  await renderer.compileAsync(scene, camera);
  screenMat.map = first;
  screenMat.needsUpdate = true;

  // The other designs' pictures download now, but go to the GPU only once the phone
  // has landed (the first playFilms): each upload costs a frame or two on a phone, and
  // made the phone falter as it arrived.
  let landed;
  const hasLanded = new Promise((r) => (landed = r));
  (async function loadTheRest() {
    const [moreStills, morePosters] = await Promise.all([load(only(stillUrls, false)), load(only(posterUrls, false)), hasLanded]);
    for (const t of [...Object.values(moreStills), ...Object.values(morePosters)]) renderer.initTexture(t);
    Object.assign(stills, moreStills);
    Object.assign(posters, morePosters);
    for (const [k, s] of Object.entries(screens)) {
      if (!s.video || !(posters[k] || stills[k])) continue;
      s.still = posters[k] || stills[k];
      // (the stand-in is the first design's picture, so ask what's showing, not which picture)
      if (screens[showing] === s && !s.ready) setMap(s.still);
    }
  })().catch(() => {}); // a missing picture leaves the first design's in its place

  let running = false;
  return {
    layout,
    setPose(p) {
      Object.assign(target, p);
    },
    // quiet: wait for the phone to turn its back before changing, rather than dimming
    setScreen(name, isQuiet = false) {
      if (!screens[name]) return;
      wanted = name;
      quiet = isQuiet;
    },
    // Wake a film while the phone is still out of sight: play it for a moment, then
    // hold it on its first frame. Its first frame goes to the GPU now, and the screen
    // switches to the film's shader now, so neither costs a frame later, when the film
    // really starts just as the phone lands.
    async warmFilm(name) {
      const s = screens[name];
      const v = s?.video;
      if (!v) return;
      try {
        await v.play();
        // wait until a frame has really been shown, not just until playback was accepted
        await new Promise((done) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => done()) : v.addEventListener('playing', done, { once: true })));
      } catch {
        return; // not allowed to play yet: it will start normally later
      }
      s.ready = true;
      if (screens[showing] === s) setMap(s.texture);
      if (filmsOn) return; // the page already asked for it to play
      v.pause();
      v.currentTime = 0;
    },
    // let the films play (after the opening), or hold them
    playFilms(on) {
      filmsOn = on;
      playShowing();
      if (on) landed();
    },
    // how lit the screen is, 0 (asleep, black glass) to 1: the page wakes it as the phone arrives
    wake(v) {
      awake = v;
    },
    // the pointer, -1…1 across the window
    look(x, y) {
      look.x = x;
      look.y = y;
    },
    // where the phone is right now, in pose terms
    where() {
      return { x: now.x, y: now.y, h: now.h, dark: now.dark };
    },
    jump() {
      Object.assign(now, target); // no easing, e.g. after a resize or for reduced motion
    },
    start() {
      if (running) return;
      running = true;
      clock.getDelta();
      renderer.setAnimationLoop(frame);
      showing = '';
    },
    stop() {
      running = false;
      renderer.setAnimationLoop(null);
      for (const s of Object.values(screens)) s.video?.pause();
    },
  };
}
