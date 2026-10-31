// The landing page's one 3D object: a phone in blue titanium with a frosted glass
// back, floating in the page's own light. The page decides where it stands for each
// section (setPose); the real invitations play on its screen.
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
const FINISH = { frame: '#4d5669', back: '#222938', plateau: '#202736', ring: '#3f4759' };

// Every screen the phone can show, in the order the page turns through them.
export const DECK = ['engagement', 'wedding', 'soon', 'engagement'];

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
function slab(w, h, d, r, bevel) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w - 2 * bevel, h - 2 * bevel, r - bevel), {
    depth: d - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 18,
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
  const frosted = new THREE.MeshPhysicalMaterial({ color: FINISH.back, roughness: 0.5, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.6, envMapIntensity: 0.75 });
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
  const ring = new THREE.MeshPhysicalMaterial({ color: FINISH.ring, metalness: 1, roughness: 0.2, side: THREE.DoubleSide });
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

export async function createScene(canvas, { films, stills: stillUrls, reducedMotion, low }) {
  const loader = new THREE.TextureLoader();
  const stills = {};
  await Promise.all(
    Object.entries(stillUrls).map(async ([k, url]) => {
      stills[k] = await loader.loadAsync(url);
      stills[k].colorSpace = THREE.SRGBColorSpace;
    }),
  );

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let dpr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0); // the page itself is the backdrop
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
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
  const pill = new THREE.Shape();
  pill.absarc(-0.07, 0, 0.027, Math.PI / 2, Math.PI * 1.5, false);
  pill.absarc(0.07, 0, 0.027, -Math.PI / 2, Math.PI / 2, false);
  const island = new THREE.Mesh(new THREE.ShapeGeometry(pill, 12), new THREE.MeshBasicMaterial({ color: '#050505' }));
  island.position.set(0, SCREEN.h / 2 - 0.075, PHONE.d / 2 + 0.002);
  turn.add(screen, glare, island);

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

  // --- the films
  const screens = {
    engagement: film(films.engagement),
    wedding: film(films.wedding),
    soon: { texture: soonCard(), video: null },
  };
  for (const [k, s] of Object.entries(screens)) {
    if (!s.video) continue;
    s.ready = false;
    s.video.addEventListener('playing', () => (s.ready = true));
    s.still = stills[k];
  }
  let showing = '';
  function showScreen(name) {
    if (name === showing) return;
    showing = name;
    for (const [k, s] of Object.entries(screens)) if (s.video && k !== name) s.video.pause();
    const s = screens[name];
    if (s.video && !reducedMotion) s.video.play().catch(() => {});
    screenMat.map = s.video ? (s.ready ? s.texture : s.still) : s.texture;
  }
  for (const s of Object.values(screens)) {
    s.video?.addEventListener('playing', () => {
      if (screens[showing] === s) screenMat.map = s.texture;
    });
  }

  // --- poses: where the phone is, in screen terms
  // x, y: centre in the viewport (-1…1); h: its height as a share of the viewport;
  // ry etc.: rotation; turns: whole spins, which also step through DECK; dark: 0 by day, 1 at night.
  const target = { x: 0.4, y: -1.6, h: 0.6, rx: 0, ry: -0.4, rz: 0, turns: 0, dark: 0, shadow: 1 };
  const now = { ...target };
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
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5); // smooth follow, the same at any frame rate
    for (const p in target) now[p] += (target[p] - now[p]) * k;

    const halfH = DIST * TAN;
    const s = (now.h * 2 * halfH) / PHONE.h;
    const bob = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.012;
    const sway = reducedMotion ? 0 : Math.sin(time * 0.45) * 0.03;
    phone.position.set(now.x * halfH * camera.aspect, (now.y + bob) * halfH, 0);
    phone.scale.setScalar(s);
    phone.rotation.set(now.rx, 0, now.rz);
    turn.rotation.y = now.ry + sway + now.turns * Math.PI * 2;

    // a spin swaps the screen while its back is to us
    showScreen(DECK[Math.max(0, Math.min(DECK.length - 1, Math.round(now.turns)))]);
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
  for (const t of [mask, sheenTex, shadowMat.map, screens.soon.texture, stills.engagement, stills.wedding]) renderer.initTexture(t);
  await renderer.compileAsync(scene, camera);

  let running = false;
  return {
    layout,
    setPose(p) {
      Object.assign(target, p);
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
