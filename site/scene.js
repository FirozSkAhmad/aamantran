// The landing page's one 3D object: a phone in black glass and brushed gold,
// floating in the page's own light. The page decides where it stands for each
// section (setPose); the real invitations play on its screen.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FOV = 30;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const DIST = 10;
const SCREEN = { w: 0.931, h: 2.016 }; // the films are 640 × 1386
const PHONE = { w: 1, h: 2.09, d: 0.086, r: 0.165 };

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
  const gold = new THREE.MeshPhysicalMaterial({ color: '#cba56b', metalness: 1, roughness: 0.3, anisotropy: 0.6, anisotropyRotation: Math.PI / 2 });
  const phone = new THREE.Group();
  const turn = new THREE.Group(); // the body spins inside this, so turns don't fight the pose
  phone.add(turn);
  turn.add(new THREE.Mesh(slab(PHONE.w, PHONE.h, PHONE.d, PHONE.r, 0.024), [glass, gold]));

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
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, len, 4, 10), gold);
    b.position.set(x, y, 0);
    b.scale.z = 1.6;
    turn.add(b);
  };
  button(0.2, PHONE.w / 2 + 0.003, 0.42);
  button(0.1, -PHONE.w / 2 - 0.003, 0.52);
  button(0.1, -PHONE.w / 2 - 0.003, 0.34);

  // camera module on the back
  const plate = new THREE.Mesh(slab(0.38, 0.38, 0.026, 0.1, 0.008), [glass, gold]);
  plate.position.set(-PHONE.w / 2 + 0.25, PHONE.h / 2 - 0.25, -PHONE.d / 2 - 0.008);
  turn.add(plate);
  const lensGlass = new THREE.MeshPhysicalMaterial({ color: '#050608', roughness: 0.05, clearcoat: 1, metalness: 0.2 });
  for (const [lx, ly] of [[-0.085, 0.085], [-0.085, -0.085], [0.09, 0]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 32), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(plate.position.x + lx, plate.position.y + ly, -PHONE.d / 2 - 0.03);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 32), lensGlass);
    lens.rotation.y = Math.PI;
    lens.position.set(ring.position.x, ring.position.y, -PHONE.d / 2 - 0.041);
    turn.add(ring, lens);
  }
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
