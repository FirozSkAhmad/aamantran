// The 3D stage: flowers in front of a carved palace doorway, the doors, an open
// courtyard with a reflecting pool, and a freestanding arch with golden lattice gates.
// The scroll timeline moves `state`; this file only draws it.
import * as THREE from 'three';
import {
  rasterize, archRise, facadeSVG, bayTileSVG, doorSVG, frameGeometry, frameSVG, jaliSVG,
  skySVG, colonnadeSVG, floorTileSVG, waterTileSVG, flowerAtlasSVG, FLOWER_CELLS,
} from './art.js';

const FOV = 45;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
export const Z0 = 10; // camera at the start
export const Z_END = -0.3; // camera at the end
const EYE = 0.1;
const FLOOR = -1.6;
const WATER = FLOOR - 0.08;
const DOOR = { hw: 0.95, jamb: 2.2 };
const FACADE_W = 6.5;
const INNER_Z = -2.5;
const POOL_NEAR = -6.2;
const POOL_FAR = -17;
const SKY_Z = -45;

// The freestanding arch is shaped for the screen so it frames the final view. On wide
// screens it sits a little lower, so open sky shows around its crown.
function innerArch(aspect) {
  const halfH = (Z_END - INNER_Z) * TAN;
  const hw = Math.min(halfH * aspect * 0.8, halfH * 0.75);
  const rise = archRise(hw);
  const apex = EYE + halfH * (aspect < 1 ? 0.86 : 0.78);
  const band = Math.min(Math.max(hw * 0.36, 0.12), 0.22); // wide enough to carry a full garland
  return { hw, rise, apex, band, spring: apex - rise, jamb: apex - rise - FLOOR, halfH, halfW: halfH * aspect };
}

const seeded = (seed) => {
  let a = seed;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
};

// Blooms heaped at the feet of the arch, sprays where it springs, a crown at the top.
function frameFlowers(arch, geo, frontZ) {
  const r = seeded(17);
  const pick = (cells) => cells[Math.floor(r() * cells.length)];
  const out = [];
  const add = (cell, x, y, z, size) => out.push({ cell, x, y, z, size, rot: (r() - 0.5) * 1.2, flip: r() < 0.5, phase: r() * 6.28 });
  const mid = arch.hw + arch.band / 2;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 11; i++) add(pick(['peony', 'rose', 'daisy', 'cosmos', 'babysbreath', 'sprig']), s * (mid + (r() - 0.3) * 0.5), FLOOR + 0.1 + r() * 0.42, frontZ + 0.04 + r() * 0.25, 0.2 + r() * 0.18);
    // sprays on the outer shoulders, clear of the words inside the arch
    for (let i = 0; i < 5; i++) add(pick(['rose', 'peony', 'bougainvillea', 'sprig']), s * (geo.ow + 0.02 + r() * 0.1), arch.spring + (r() - 0.2) * 0.32, frontZ + 0.02 + r() * 0.05, 0.13 + r() * 0.09);
  }
  for (let i = 0; i < 5; i++) add(pick(['rose', 'peony', 'bougainvillea']), (r() - 0.5) * arch.band * 2.4, geo.apexOuter + 0.02 + r() * 0.08, frontZ + 0.03 + r() * 0.04, 0.1 + r() * 0.06);
  return out;
}

// Flowering bushes along the near edge of the pool, kept to the sides so the
// middle of the final view (behind the buttons) stays clean.
function rimFlowers() {
  const r = seeded(29);
  const cells = ['peony', 'rose', 'daisy', 'cosmos', 'sprig', 'bougainvillea'];
  const out = [];
  for (let x = -10; x <= 10; x += 0.7) {
    if (Math.abs(x) < 2.2) continue;
    out.push({ cell: cells[Math.floor(r() * cells.length)], x: x + (r() - 0.5) * 0.4, y: FLOOR + 0.16 + r() * 0.1, z: POOL_NEAR + 0.2 + r() * 0.2, size: 0.34 + r() * 0.2, rot: (r() - 0.5) * 0.6, flip: r() < 0.5, phase: r() * 6.28 });
  }
  return out;
}

function texture(canvas, { repeat, aniso = 1, flip = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.flipY = flip;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

async function paint({ svg, w, h }, opts) {
  return texture(await rasterize(svg, w, h), opts);
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,248,226,1)');
  grad.addColorStop(0.35, 'rgba(255,236,196,.55)');
  grad.addColorStop(1, 'rgba(255,236,196,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return texture(c);
}

// The ivory that fills the arch's opening for the invitation: warm paper, a touch
// lighter at the heart where the names sit and deeper towards the carved edges.
function ivoryTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 230, 10, 128, 250, 330);
  grad.addColorStop(0, '#fffdf8');
  grad.addColorStop(0.55, '#fcf5e8');
  grad.addColorStop(1, '#f1e2c6');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);
  // the faintest paper grain
  const img = g.getImageData(0, 0, 256, 512);
  let seed = 9;
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const n = ((seed / 2147483647) - 0.5) * 5;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // gently translucent: nearly solid behind the words, the courtyard glowing through
  // softly towards the carved edges
  const alpha = g.createRadialGradient(128, 250, 30, 128, 280, 300);
  alpha.addColorStop(0, 'rgba(0,0,0,.96)');
  alpha.addColorStop(0.55, 'rgba(0,0,0,.9)');
  alpha.addColorStop(1, 'rgba(0,0,0,.7)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = alpha;
  g.fillRect(0, 0, 256, 512);
  return texture(c);
}

// A cut-out painted plane: crisp edges with MSAA, no sorting needed.
const cutout = (map, extra = {}) => new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, ...extra });

// A plane whose pivot sits at its bottom-left (side -1) or bottom-right (side 1) corner.
function leaf(map, w, h, side) {
  const g = new THREE.PlaneGeometry(w, h);
  g.translate((-side * w) / 2, h / 2, 0);
  return new THREE.Mesh(g, cutout(map));
}

// Flowers are instanced quads that each pick a cell of the atlas and sway gently.
function flowerMaterial(map, uniforms) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;\nattribute float aPhase;\nuniform float uTime;\nuniform float uIntro;\nuniform float uSway;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2( mix( aRect.x, aRect.z, uv.x ), mix( aRect.y, aRect.w, uv.y ) );')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float sw = sin( uTime * 0.9 + aPhase ) * 0.05 * uSway;
transformed.xy = mat2( cos( sw ), sin( sw ), -sin( sw ), cos( sw ) ) * transformed.xy;
transformed.xy *= mix( 0.55, 1.0, clamp( uIntro * 1.4 - fract( aPhase ) * 0.4, 0.0, 1.0 ) );`,
      );
  };
  m.customProgramCacheKey = () => 'flower';
  return m;
}

function flowerMesh(items, atlas, material) {
  items.sort((a, b) => a.z - b.z); // far to near, so blending stacks correctly
  const geo = new THREE.PlaneGeometry(1, 1);
  const rect = new Float32Array(items.length * 4);
  const phase = new Float32Array(items.length);
  const mesh = new THREE.InstancedMesh(geo, material, items.length);
  const o = new THREE.Object3D();
  items.forEach((it, i) => {
    const c = FLOWER_CELLS.indexOf(it.cell);
    const u0 = (c % 4) / 4;
    const v1 = 1 - Math.floor(c / 4) / 2;
    rect.set([u0, v1 - 0.5, u0 + 0.25, v1], i * 4);
    phase[i] = it.phase;
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(0, 0, it.rot);
    o.scale.set(it.size * (it.flip ? -1 : 1), it.size, 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  mesh.frustumCulled = false;
  return mesh;
}

// Where every flower goes. Sizes and positions are in screen terms at the start view,
// so the opening frame looks the same on a phone and a wide monitor.
function flowerLayout(aspect, seed = 7) {
  let a = seed;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const pick = (table) => {
    let x = r();
    for (const [cell, w] of table) if ((x -= w) <= 0) return cell;
    return table[0][0];
  };
  const items = [];
  const screen = (cell, fx, fy, z, size) => {
    const hh = (Z0 - z) * TAN;
    items.push({ cell, x: fx * hh * aspect, y: EYE + fy * hh, z, size: size * hh, rot: (r() - 0.5) * 1.4, flip: r() < 0.5, phase: r() * 6.28 });
  };
  const more = Math.max(1, aspect * 0.75);
  const canopy = [['bougainvillea', 0.68], ['daisy', 0.14], ['sprig', 0.18]];
  const bed = [['daisy', 0.3], ['cosmos', 0.22], ['peony', 0.1], ['rose', 0.1], ['sprig', 0.16], ['babysbreath', 0.12]];
  for (let i = 0; i < 26 * more; i++) screen(pick(canopy), (r() * 2 - 1) * 1.15, 0.55 + r() * 0.65, 7 + r() * 2.2, 0.42 + r() * 0.35);
  for (let i = 0; i < 32 * more; i++) screen(pick(bed), (r() * 2 - 1) * 1.15, -0.45 - r() * 0.75, 7 + r() * 2.3, 0.34 + r() * 0.36);
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    screen(pick(bed), side * (0.72 + r() * 0.5), -0.5 + r() * 1.1, 7.4 + r() * 1.8, 0.32 + r() * 0.3);
  }
  for (let i = 0; i < 8; i++) screen(pick([['babysbreath', 0.5], ['daisy', 0.5]]), (r() * 2 - 1) * 0.6, i % 2 ? -0.3 - r() * 0.15 : 0.45 + r() * 0.15, 5.4 + r() * 1.2, 0.16 + r() * 0.1);
  // bougainvillea spilling over the palace wall, and bushes either side of the door
  const wallSpan = Math.max(3.4, Z0 * TAN * aspect * 1.1);
  for (let x = -wallSpan; x < wallSpan; x += 0.32) items.push({ cell: r() < 0.82 ? 'bougainvillea' : 'sprig', x: x + r() * 0.2, y: 2.75 + r() * 0.75, z: 0.08 + r() * 0.3, size: 0.42 + r() * 0.3, rot: (r() - 0.5) * 2, flip: r() < 0.5, phase: r() * 6.28 });
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) items.push({ cell: pick(bed), x: s * (1.25 + r() * 0.9), y: FLOOR + 0.12 + r() * 0.35, z: 0.25 + r() * 0.5, size: 0.3 + r() * 0.2, rot: (r() - 0.5) * 0.8, flip: r() < 0.5, phase: r() * 6.28 });
  return items;
}

// Rose petals tumbling down. `near` and `far` set how far in front of the camera they
// fall; `scale` their size.
class Petals {
  constructor(count, { near = 1.3, far = 4.2, scale = 1 } = {}) {
    this.near = near;
    this.far = far;
    this.scale = scale;
    this.minZ = -Infinity; // petals further away than this are let go
    this.fade = 1;
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(0.45, -0.32, 0.52, 0.28, 0.1, 0.5);
    s.quadraticCurveTo(0, 0.4, -0.1, 0.5);
    s.bezierCurveTo(-0.52, 0.28, -0.45, -0.32, 0, -0.5);
    const geo = new THREE.ShapeGeometry(s, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getX(i) ** 2 * 0.9);
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const colors = ['#d8213f', '#b8132f', '#f08aa1', '#f7b6c6', '#e8455f'];
    const c = new THREE.Color();
    this.items = [];
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
      this.items.push({ live: false, shown: true, pos: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), vy: 0, phase: 0, size: 0 });
    }
    this.o = new THREE.Object3D();
    this.active = 8;
  }

  spawn(p, camZ, aspect, top) {
    p.pos.z = camZ - (this.near + Math.random() * this.far); // never right against the lens
    const hh = (camZ - p.pos.z) * TAN;
    p.pos.x = (Math.random() * 2 - 1) * hh * aspect * 1.1;
    p.pos.y = EYE + hh * (top ? 1.05 + Math.random() * 0.3 : Math.random() * 2 - 1);
    p.vy = 0.22 + Math.random() * 0.34;
    p.phase = Math.random() * 6.28;
    p.rot.set(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
    p.spin.set((Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 1.4);
    p.size = (0.026 + Math.random() ** 2 * 0.05) * this.scale; // mostly small, a few large
    p.live = true;
  }

  // fade: 1 normally; towards 0 the petals in the air shrink away and no new ones fall
  update(dt, t, camZ, aspect, fade = 1) {
    const o = this.o;
    this.fade = fade;
    if (fade < 0.02) this.active = 0;
    this.items.forEach((p, i) => {
      if (!p.live) {
        // a shower (most of the petals in play) refills quickly; a few drifting ones slowly
        if (i < this.active && Math.random() < dt * (this.active > this.items.length * 0.5 ? 3.4 : 1.5)) this.spawn(p, camZ, aspect, true);
        else {
          if (p.shown) {
            o.scale.setScalar(0);
            o.updateMatrix();
            this.mesh.setMatrixAt(i, o.matrix);
            p.shown = false;
          }
          return;
        }
      }
      p.pos.y -= p.vy * dt;
      p.pos.x += Math.sin(t * 1.1 + p.phase) * 0.12 * dt;
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      const hh = (camZ - p.pos.z) * TAN;
      if (p.pos.y < EYE - hh - 0.1 || p.pos.z > camZ - 0.2 || p.pos.z < this.minZ || i >= this.active + 6) p.live = false;
      o.position.copy(p.pos);
      o.rotation.copy(p.rot);
      o.scale.setScalar(p.live ? p.size * fade : 0);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
      p.shown = p.live;
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export async function createStage(canvas, { tier, reducedMotion, size, front: frontCanvas }) {
  const low = tier === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  let dpr = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor('#b3dbef');
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#f3e6d6', 22, 80);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 120);
  const sun = new THREE.DirectionalLight(0xfff2e0, 1.4);
  sun.position.set(-2, 4, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9b38c, 1.7), sun); // only the petals are lit

  const state = { camZ: Z0, lift: 0.7, intro: 0, doors: 0, glow: 0, jali: 0, shower: 0, card: 0 };
  const ivoryMap = ivoryTexture();
  let ivory = null;
  const uniforms = { uTime: { value: 0 }, uIntro: { value: 0 }, uSway: { value: reducedMotion ? 0 : 1 } };

  // size-independent pieces
  const [sky, floorTex, waterTex, atlas] = await Promise.all([
    paint(skySVG()),
    paint(floorTileSVG(), { repeat: true, aniso }),
    paint(waterTileSVG(), { repeat: true, aniso }),
    // the opening flowers fill the screen, so capable devices get a sharper sheet
    paint(flowerAtlasSVG(low ? 2048 : (navigator.deviceMemory ?? 8) >= 6 ? Math.min(4096, maxTex) : 2048), { aniso: 4 }),
  ]);
  // wide enough that the open courtyard never shows its edge, horizon three quarters down
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 52), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
  skyMesh.position.set(0, EYE + 0.75 * 52 - 26, SKY_Z);
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 12 - POOL_NEAR), new THREE.MeshBasicMaterial({ map: floorTex }));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, FLOOR, (12 + POOL_NEAR) / 2);
  floorTex.repeat.set(44 / 0.9, (12 - POOL_NEAR) / 0.9);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(44, POOL_NEAR - POOL_FAR), new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: 0.78 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER, (POOL_NEAR + POOL_FAR) / 2);
  water.renderOrder = 2;
  waterTex.repeat.set(10, 4);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(44, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: '#d7ad83' }));
  rim.position.set(0, FLOOR - 0.03, POOL_NEAR);
  const flowerMat = flowerMaterial(atlas, uniforms);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.position.set(0, 0.2, -0.3);
  const petals = new Petals(50); // a few on the way in; on older phones, the whole shower
  scene.add(skyMesh, floorMesh, water, rim, glow, petals.mesh);
  petals.mesh.renderOrder = 4; // petals drift in front of the ivory, not behind it

  // The petals nearest the guest fall in front of the words: a second, see-through layer
  // above the card draws only them, with the same camera and light, so far petals pass
  // behind the card and near ones across it.
  let fx = null;
  // (older phones keep to one 3D layer: their petals all fall behind the card)
  if (frontCanvas && !reducedMotion && !low) {
    const r = new THREE.WebGLRenderer({ canvas: frontCanvas, alpha: true, antialias: !low });
    r.setPixelRatio(dpr);
    r.setClearColor(0x000000, 0);
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0xd9b38c, 1.7), sun.clone());
    // every petal of the finale's shower falls here, between the guest and the card
    const near = new Petals(44, { near: 0.55, far: 1.25, scale: 0.75 });
    s.add(near.mesh);
    fx = { r, s, near, drawn: false };
  }

  // size-dependent pieces, rebuilt when the screen shape changes a lot
  const world = new THREE.Group();
  scene.add(world);
  const doors = { left: null, right: null };
  const jali = { left: null, right: null };
  let built = null;

  async function build(w, h) {
    const aspect = w / h;
    const px = h * dpr;
    const top = EYE + Z0 * TAN * 1.12;
    const kFacade = Math.min((px / (2 * 5.2 * TAN)) * 0.9, maxTex / FACADE_W, maxTex / (top - FLOOR));
    const arch = innerArch(aspect);
    const geo = frameGeometry({ hw: arch.hw, floor: FLOOR, spring: arch.spring, band: arch.band });
    const frameHW = geo.ow + geo.plinth + 0.02;
    const frameTop = geo.finial + 0.05;
    const kIn = Math.min((px / (2 * arch.halfH)) * 0.85, maxTex / (2 * frameHW), maxTex / (frameTop - FLOOR));
    const doorRise = archRise(DOOR.hw);
    const sideW = Math.max(0, Z0 * TAN * aspect * 1.2 - FACADE_W / 2);
    // the colonnade spans the whole view once you step into the courtyard
    const colW = Math.min(44, Math.max(20, 2 * (Z_END - POOL_FAR + 0.6) * TAN * aspect * 1.15));
    const colTop = 1.0;
    const kCol = Math.min((px / (2 * (Z_END - POOL_FAR) * TAN)) * 1.3, maxTex / colW);

    const [facade, bay, doorL, doorR, inner, jaliL, jaliR, col] = await Promise.all([
      paint(facadeSVG({ PW: FACADE_W, floor: FLOOR, top, k: kFacade, door: { hw: DOOR.hw, spring: FLOOR + DOOR.jamb } }), { aniso }),
      paint(bayTileSVG({ floor: FLOOR, top, k: kFacade * 0.7 }), { repeat: true, aniso }),
      paint(doorSVG({ hw: DOOR.hw, rise: doorRise, spring: DOOR.jamb, k: kFacade * 1.3, side: -1 }), { aniso }),
      paint(doorSVG({ hw: DOOR.hw, rise: doorRise, spring: DOOR.jamb, k: kFacade * 1.3, side: 1 }), { aniso }),
      paint(frameSVG({ hw: arch.hw, floor: FLOOR, spring: arch.spring, apex: arch.apex, band: arch.band, k: kIn, HW: frameHW, top: frameTop, geo }), { aniso }),
      paint(jaliSVG({ hw: arch.hw, rise: arch.rise, spring: arch.jamb, k: kIn, side: -1 }), { aniso }),
      paint(jaliSVG({ hw: arch.hw, rise: arch.rise, spring: arch.jamb, k: kIn, side: 1 }), { aniso }),
      paint(colonnadeSVG({ CW: colW, floor: WATER, top: colTop, k: kCol }), { aniso }),
    ]);

    world.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) {
        if (!m || m === flowerMat) continue; // the flower atlas is shared and kept
        m.map?.dispose();
        m.dispose();
      }
    });
    world.clear();

    const front = new THREE.Mesh(new THREE.PlaneGeometry(FACADE_W, top - FLOOR), cutout(facade));
    front.position.set(0, (top + FLOOR) / 2, 0);
    world.add(front);
    if (sideW > 0) {
      for (const s of [-1, 1]) {
        const t = s < 0 ? bay : bay.clone();
        t.repeat.set(sideW / 1.3, 1);
        t.needsUpdate = true;
        const side = new THREE.Mesh(new THREE.PlaneGeometry(sideW, top - FLOOR), new THREE.MeshBasicMaterial({ map: t }));
        side.position.set(s * (FACADE_W / 2 + sideW / 2), (top + FLOOR) / 2, 0);
        side.scale.x = s;
        world.add(side);
      }
    }
    doors.left = leaf(doorL, DOOR.hw, DOOR.jamb + doorRise, -1);
    doors.right = leaf(doorR, DOOR.hw, DOOR.jamb + doorRise, 1);
    doors.left.position.set(-DOOR.hw, FLOOR, -0.03);
    doors.right.position.set(DOOR.hw, FLOOR, -0.03);

    // The freestanding arch: a carved frame with real depth, standing in the open courtyard.
    const depth = 0.14;
    const frameGeo = new THREE.ExtrudeGeometry(new THREE.Shape(geo.outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });
    const uv = frameGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + frameHW) / (2 * frameHW), (uv.getY(i) - FLOOR) / (frameTop - FLOOR));
    const frame = new THREE.Mesh(frameGeo, [new THREE.MeshBasicMaterial({ map: inner }), new THREE.MeshLambertMaterial({ color: '#d4a377' })]);
    frame.position.z = INNER_Z - depth / 2;
    const frontZ = INNER_Z + depth / 2;
    jali.left = leaf(jaliL, arch.hw, arch.jamb + arch.rise, -1);
    jali.right = leaf(jaliR, arch.hw, arch.jamb + arch.rise, 1);
    jali.left.position.set(-arch.hw, FLOOR, frontZ + 0.005);
    jali.right.position.set(arch.hw, FLOOR, frontZ + 0.005);
    // Fully open, each gate points straight at the final viewpoint, so it shows only as
    // a hairline beside the arch and never covers the garland or the card. The angle
    // depends on the screen's shape, because the arch does.
    jali.open = Math.atan2(Z_END - (frontZ + 0.005), arch.hw);

    // The invitation is written on ivory that fills the arch's opening exactly, set just
    // behind the carved frame, so the arch itself is the card's border, with real depth.
    const fill = new THREE.ShapeGeometry(new THREE.Shape(geo.opening.map(([x, y]) => new THREE.Vector2(x, y))), 24);
    const fuv = fill.attributes.uv;
    const fillTop = arch.apex + 0.05;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (fuv.getX(i) + arch.hw) / (2 * arch.hw), (fuv.getY(i) - FLOOR) / (fillTop - FLOOR));
    ivory = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ map: ivoryMap, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    ivory.position.z = INNER_Z - depth / 2 - 0.002;
    ivory.renderOrder = 2;

    const colH = colTop - WATER;
    const colonnade = new THREE.Mesh(new THREE.PlaneGeometry(colW, colH), cutout(col));
    colonnade.position.set(0, WATER + colH / 2, POOL_FAR);
    const reflection = new THREE.Mesh(new THREE.PlaneGeometry(colW, colH), new THREE.MeshBasicMaterial({ map: col, transparent: true, opacity: 0.45, color: '#bfe3e4', side: THREE.DoubleSide, depthWrite: false }));
    reflection.position.set(0, WATER - colH / 2, POOL_FAR + 0.01);
    reflection.scale.y = -1;
    reflection.renderOrder = 1;

    const flowers = flowerMesh([...flowerLayout(aspect), ...frameFlowers(arch, geo, frontZ), ...rimFlowers()], atlas, flowerMat);
    flowers.renderOrder = 3; // after the see-through water, so the pool never washes over a bloom
    world.add(doors.left, doors.right, frame, ivory, jali.left, jali.right, colonnade, reflection, flowers);
    built = { aspect, arch, w, h, frontZ };
    // upload every picture now, so nothing hitches the first time it comes into view
    scene.traverse((o) => [o.material].flat().forEach((m) => m?.map && renderer.initTexture(m.map)));
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    fx?.r.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  await build(size.w, size.h);
  resize(size.w, size.h);
  camera.position.set(0, EYE, Z0 + state.lift);
  await renderer.compileAsync(scene, camera);
  if (fx) await fx.r.compileAsync(fx.s, camera);

  // The arch's opening at the end, as screen fractions: its sides, the apex and the
  // spring line of its pointed head, measured at the arch's front face.
  function openingBox() {
    const { arch, aspect, frontZ } = built;
    const halfH = (Z_END - frontZ) * TAN;
    const sx = (x) => 0.5 + x / (2 * halfH * aspect);
    const sy = (y) => 0.5 - (y - EYE) / (2 * halfH);
    return { left: sx(-arch.hw), right: sx(arch.hw), apex: sy(arch.apex), spring: sy(arch.spring) };
  }

  const clock = new THREE.Clock();
  const perf = { warm: 0, acc: 0, n: 0, spike: false, slow: 0 };
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const camZ = state.camZ + state.lift;
    // a locked, straight-on view: only the scroll moves the camera
    camera.position.set(0, EYE, camZ);
    uniforms.uTime.value = t;
    waterTex.offset.set(t * 0.012, Math.sin(t * 0.3) * 0.01); // the pool shimmers gently
    uniforms.uIntro.value = state.intro;
    const open = state.doors * 1.85;
    if (doors.left) {
      doors.left.rotation.y = open;
      doors.right.rotation.y = -open;
      // the golden gates swing open towards us until they stand edge-on
      jali.left.rotation.y = -state.jali * jali.open;
      jali.right.rotation.y = state.jali * jali.open;
    }
    glow.material.opacity = state.glow;
    if (ivory) {
      ivory.material.opacity = state.card; // the paper's own translucency is in its texture
    }
    // Petals only ever fall between the guest and the arch, never behind its frame: a
    // petal is born in that space (however close the arch has come) and let go if it
    // ends up past it. A few drift on the way in. For the finale's shower, the front
    // layer takes over and the scene's petals shrink away, so every petal of the
    // shower falls in front of the words too; without that layer (older phones) the
    // shower falls here, still in front of the arch.
    const room = camZ - built.frontZ - 0.15;
    petals.minZ = built.frontZ + 0.05;
    petals.near = Math.min(state.card > 0.5 ? 0.55 : 1.3, room * 0.4);
    petals.far = Math.max(0.15, Math.min(4.2, room - petals.near));
    petals.scale = state.card > 0.5 ? 0.75 : 1; // close to the eye, as small as the front layer's
    if (reducedMotion) petals.active = 0;
    else if (fx) petals.active = 8;
    else petals.active = Math.round(8 + state.shower * 36); // as many as the front layer's shower
    petals.update(dt, t, camZ, built.aspect, fx ? 1 - state.card : 1);
    renderer.render(scene, camera);
    if (fx) {
      fx.near.active = Math.round(state.shower * fx.near.items.length);
      fx.near.update(dt, t, camZ, built.aspect);
      const live = fx.near.items.some((p) => p.live);
      if (live || fx.drawn) fx.r.render(fx.s, camera); // once more after the last, to clear
      fx.drawn = live;
    }

    // Drop the pixel ratio a step if this device can't keep up: two slow stretches
    // in a row, ignoring stretches with a one-off hitch (tab switch, garbage collection).
    if (perf.warm++ > 90) {
      perf.acc += dt;
      if (dt >= 0.05) perf.spike = true;
      if (++perf.n === 90) {
        const slow = !perf.spike && perf.acc / perf.n > 1 / 48;
        perf.slow = slow ? perf.slow + 1 : 0;
        if (perf.slow >= 2 && dpr > 1) {
          dpr = Math.max(1, dpr - 0.25);
          renderer.setPixelRatio(dpr);
          renderer.setSize(built.w, built.h, false);
          fx?.r.setPixelRatio(dpr);
          fx?.r.setSize(built.w, built.h, false);
          perf.slow = 0;
        }
        perf.acc = 0;
        perf.n = 0;
        perf.spike = false;
      }
    }
  });

  return {
    state,
    openingBox,
    // for the visual checks: how many petals are in sight, and how many of the scene's
    // are behind the arch's front face (always 0)
    petalCount() {
      const seen = (set) => set.items.filter((p) => p.live && set.fade > 0.01);
      return {
        scene: seen(petals).length,
        behind: seen(petals).filter((p) => p.pos.z < built.frontZ).length,
        front: fx ? seen(fx.near).length : 0,
        card: state.card,
      };
    },
    async layout(w, h) {
      if (Math.abs(w / h - built.aspect) / built.aspect > 0.08) await build(w, h);
      built.w = w;
      built.h = h;
      resize(w, h);
    },
  };
}
