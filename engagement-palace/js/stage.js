// The 3D stage: flowers in front of a carved palace doorway, the doors, an open
// courtyard with a reflecting pool, and a freestanding arch with golden lattice gates.
// The scroll timeline moves `state`; this file only draws it.
import * as THREE from 'three';
import {
  rasterize, archRise, facadeSVG, bayTileSVG, doorSVG, frameGeometry, frameSVG, jaliSVG,
  skySVG, palaceSVG, PALACE_TOP, floorTileSVG, waterTileSVG, flowerAtlasSVG, FLOWER_CELLS,
  pondAtlasSVG, POND_CELLS, WATERLINE, FLAMES,
} from './art.js';

const FOV = 45;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
export const Z0 = 10; // camera at the start
export const Z_END = -0.3; // camera at the end
// The end view zooms out a touch (a wider lens), so more of the arch's top is in view.
// The camera can't step back: the doorway is right behind it. 1 is no zoom; 1.05 is
// the owner's pick of five levels shown side by side.
const END_ZOOM = 1.05;
const WALK_FROM = 5.1; // where the walk into the courtyard starts (main.js)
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
  // gently translucent: solid enough behind the words that the palace beyond never
  // shows through them, the courtyard glowing through softly towards the carved edges
  const alpha = g.createRadialGradient(128, 250, 30, 128, 280, 300);
  alpha.addColorStop(0, 'rgba(0,0,0,.995)');
  alpha.addColorStop(0.45, 'rgba(0,0,0,.985)');
  alpha.addColorStop(0.75, 'rgba(0,0,0,.9)');
  alpha.addColorStop(1, 'rgba(0,0,0,.74)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = alpha;
  g.fillRect(0, 0, 256, 512);
  return texture(c);
}

// Carved stone, shaded smooth along its curves and sharp at its edges: each corner of a
// triangle takes the average of the faces meeting there that turn by less than the
// crease angle (as three's toCreasedNormals does). With one flat normal per strip, the
// curved sides of the doorway and the arch read as facets of folded card up close.
function creased(geometry, crease = Math.PI / 5) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = g.attributes.position;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const faces = [];
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    faces.push(new THREE.Vector3().subVectors(c, b).cross(a.sub(b)).normalize());
  }
  const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  const at = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(Math.floor(i / 3));
  }
  const limit = Math.cos(crease);
  const normals = new Float32Array(pos.count * 3);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const own = faces[Math.floor(i / 3)];
    n.set(0, 0, 0);
    for (const f of at.get(key(i))) if (faces[f].dot(own) >= limit) n.add(faces[f]);
    n.normalize().toArray(normals, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return g;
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

function flowerMesh(items, atlas, material, cells = FLOWER_CELLS) {
  items.sort((a, b) => a.z - b.z); // far to near, so blending stacks correctly
  const geo = new THREE.PlaneGeometry(1, 1);
  const rect = new Float32Array(items.length * 4);
  const phase = new Float32Array(items.length);
  const mesh = new THREE.InstancedMesh(geo, material, items.length);
  const o = new THREE.Object3D();
  items.forEach((it, i) => {
    const c = cells.indexOf(it.cell);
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
  // where each opening bloom lies on the screen, in heights of the screen, and how far
  // round its middle it really covers (a sprig or baby's breath is mostly air)
  const discs = [];
  const COVER = { daisy: 0.44, cosmos: 0.42, rose: 0.4, peony: 0.4, bougainvillea: 0.33, sprig: 0.15, babysbreath: 0.2 };
  const screen = (cell, fx, fy, z, size) => {
    const hh = (Z0 - z) * TAN;
    items.push({ cell, x: fx * hh * aspect, y: EYE + fy * hh, z, size: size * hh, rot: (r() - 0.5) * 1.4, flip: r() < 0.5, phase: r() * 6.28 });
    discs.push({ x: fx * aspect, y: fy, r: size * COVER[cell] });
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
  // A wide screen: the flowers above, spread over three times a phone's width, left
  // bare palace wall either side of the door. A phone's charm is a few large blooms
  // close up round a large door, so a wide screen gets the same: a frame of blooms
  // round the door, the size a phone's are beside it, growing larger and nearer the
  // camera towards the edges (and so parting first), with a few large ones below the
  // door. Measured in heights of the screen, as the door is. (A grid of same-sized
  // daisies filling the gap read as wallpaper, owner's feedback.) Last, so the random
  // sequence, and so the phone layout, is unchanged.
  if (aspect >= 0.7) {
    const frame = [['rose', 0.16], ['cosmos', 0.22], ['peony', 0.17], ['daisy', 0.17], ['bougainvillea', 0.12], ['sprig', 0.08], ['babysbreath', 0.08]];
    // (never the same bloom twice running, so no clump of one kind)
    let last = '';
    const vary = () => {
      let c = pick(frame);
      if (c === last) c = pick(frame);
      return (last = c);
    };
    for (const side of [-1, 1]) {
      for (let x = 0.48; x < aspect + 0.25; ) {
        const size = 0.44 + (x - 0.48) * 0.38;
        for (let y = -1.02 + r() * size * 0.3; y < 0.66; y += size * 0.64) {
          const z = 7.2 + Math.min(1.8, (x - 0.48) * 0.9) + r() * 0.4;
          screen(vary(), (side * (x + (r() - 0.5) * size * 0.3)) / aspect, y + (r() - 0.5) * size * 0.25, z, size * (0.85 + r() * 0.3));
        }
        x += size * 0.64;
      }
    }
    // below the door, reaching up to its threshold as a phone's do
    for (let i = 0; i < 6; i++) screen(vary(), ((i / 5 - 0.5) * 0.95 + (r() - 0.5) * 0.12) / aspect, -0.64 - r() * 0.24, 7.4 + r() * 1.2, 0.52 + r() * 0.22);
    // Then every gap still left (random blooms leave a few on a wide screen: the owner's
    // screenshot showed wall and arches at the sides and floor below the door) gets a
    // bloom of its own. The screen is checked on a fine grid, nearest the door first,
    // and each point no bloom covers, outside the door's window, gets one, sized by its
    // distance from the door like the frame, and never so big that it covers the door.
    const dense = [['rose', 0.2], ['cosmos', 0.26], ['peony', 0.2], ['daisy', 0.18], ['bougainvillea', 0.16]];
    const WIN = { x: 0.32, y0: -0.44, y1: 0.66 }; // the door, its carved arch and garland
    const pts = [];
    for (let y = -1.02; y <= 1.02; y += 0.07)
      for (let x = -aspect - 0.02; x <= aspect + 0.02; x += 0.07) {
        const out = Math.hypot(Math.max(0, Math.abs(x) - WIN.x), Math.max(0, WIN.y0 - y, y - WIN.y1)); // how far outside the window
        if (out > 0) pts.push({ x, y, out, d: Math.hypot(x, (y - 0.1) * 0.8) });
      }
    pts.sort((p, q) => p.d - q.d);
    for (const p of pts) {
      if (discs.some((c) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < c.r * c.r)) continue;
      const cell = (() => {
        let c = pick(dense);
        if (c === last) c = pick(dense);
        return (last = c);
      })();
      // (so along the door's foot they come small, a little row of roses and peonies on
      // the threshold: the owner liked it so)
      const size = Math.min(0.42 + Math.max(0, p.d - 0.5) * 0.38, (p.out + 0.06) / COVER[cell]);
      screen(cell, (p.x + (r() - 0.5) * 0.05) / aspect, p.y + (r() - 0.5) * 0.05, 7.2 + Math.min(1.8, Math.max(0, p.d - 0.5) * 0.9) + r() * 0.4, Math.max(0.2, size) * (0.94 + r() * 0.12));
    }
  }
  // bougainvillea spilling over the palace wall, and bushes either side of the door
  const wallSpan = Math.max(3.4, Z0 * TAN * aspect * 1.1);
  for (let x = -wallSpan; x < wallSpan; x += 0.32) items.push({ cell: r() < 0.82 ? 'bougainvillea' : 'sprig', x: x + r() * 0.2, y: 2.75 + r() * 0.75, z: 0.08 + r() * 0.3, size: 0.42 + r() * 0.3, rot: (r() - 0.5) * 2, flip: r() < 0.5, phase: r() * 6.28 });
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) items.push({ cell: pick(bed), x: s * (1.25 + r() * 0.9), y: FLOOR + 0.12 + r() * 0.35, z: 0.25 + r() * 0.5, size: 0.3 + r() * 0.2, rot: (r() - 0.5) * 0.8, flip: r() < 0.5, phase: r() * 6.28 });
  return items;
}

// The pool, kept quiet: a single line of floating diyas either side of its centre,
// and a few small clusters of lotuses and lily pads placed symmetrically towards the
// edges, with open water between them. Floating things sit with their waterline on the
// water (the sheet's WATERLINE).
const floats = (y, size) => y + (size * WATERLINE) / 512;
// [x, z, has a pink lotus (else white), has a bud] for the right side; the left mirrors it
const CLUSTERS = [[1.2, -8.3, 1, 0], [2.4, -11.6, 0, 1], [1.8, -14.6, 1, 0], [4.4, -9.4, 0, 0], [6.2, -13, 1, 1], [8.6, -10.2, 0, 0], [10.5, -14.8, 1, 0]];
function pondLayout() {
  const r = seeded(43);
  const out = [];
  const add = (cell, x, z, size, flip = false) => out.push({ cell, x, y: floats(WATER, size), z, size, rot: (r() - 0.5) * 0.08, flip, phase: r() * 6.28 });
  for (let z = -7.2; z > POOL_FAR + 0.4; z -= 1.6) for (const s of [-1, 1]) add('diya', s * 0.6, z, 0.18);
  for (const s of [-1, 1]) {
    for (const [x, z, pink, bud] of CLUSTERS) {
      const zz = z + (s < 0 ? 0.35 : 0); // the sides answer each other without being identical
      add('pads', s * x, zz - 0.1, 0.62, s < 0);
      add(pink ? 'lotus' : 'lotusW', s * (x + 0.18), zz, 0.44, s > 0);
      if (bud) add('bud', s * (x - 0.3), zz + 0.15, 0.4, s < 0);
    }
  }
  return out;
}

// Where every flame of a lamp in a layout is, in world space.
function flamesOf(items) {
  const out = [];
  for (const it of items) for (const [lx, ly] of FLAMES[it.cell] || []) out.push(new THREE.Vector3(it.x + ((it.flip ? -lx : lx) / 512) * it.size, it.y - (ly / 512) * it.size, it.z + 0.01));
  return out;
}

// Lamplight: a soft additive glow on every flame, each flickering in its own rhythm.
function flameGlows(points, map, size, strength = 1) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), Math.max(1, points.length));
  const o = new THREE.Object3D();
  const warm = new THREE.Color(0.75 * strength, 0.54 * strength, 0.27 * strength);
  points.forEach((p, i) => {
    o.position.copy(p);
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, warm);
  });
  mesh.count = points.length;
  mesh.userData.seeds = points.map((_, i) => [i * 1.7, i * 2.9 + 1]);
  mesh.userData.strength = strength;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.6;
  return mesh;
}
function flicker(mesh, t) {
  const c = mesh.instanceColor;
  if (!c) return;
  mesh.userData.seeds.forEach(([a, b], i) => {
    const f = (0.72 + 0.16 * Math.sin(t * 9.3 + a) + 0.12 * Math.sin(t * 15.7 + b)) * mesh.userData.strength;
    c.setXYZ(i, 1 * f, 0.72 * f, 0.36 * f);
  });
  c.needsUpdate = true;
}

// How far a petal sways either side of its line, as a share of the screen's half-width.
const SWAY = 0.06;

// Three white doves crossing the sky: a body, a tail and two wings that beat and glide.
// Drawn as three instanced meshes (bodies, left wings, right wings): three draw calls for
// the whole flock.
const DOVES = 3;
// one geometry from several (positions only, which is all the doves need)
function merged(list) {
  const arrays = list.map((g) => (g.index ? g.toNonIndexed() : g).attributes.position.array);
  const out = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
  arrays.reduce((at, a) => (out.set(a, at), at + a.length), 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return g;
}
function doves() {
  const mat = new THREE.MeshLambertMaterial({ color: '#fbfaf6', emissive: '#bdb6ac', side: THREE.DoubleSide });
  const body = new THREE.OctahedronGeometry(1, 0);
  body.scale(0.1, 0.03, 0.034);
  const head = new THREE.OctahedronGeometry(0.026, 1);
  head.translate(0.085, 0.018, 0);
  const tail = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.06, 0, 0), new THREE.Vector3(-0.17, 0.01, 0.05), new THREE.Vector3(-0.17, 0.01, -0.05)]);
  const bird = merged([body, head, tail]);
  bird.computeVertexNormals();
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.05, 0);
  wingShape.quadraticCurveTo(0.06, 0.12, 0.0, 0.2);
  wingShape.quadraticCurveTo(-0.03, 0.12, -0.05, 0);
  wingShape.lineTo(0.05, 0);
  const wing = new THREE.ShapeGeometry(wingShape, 4);
  wing.rotateX(Math.PI / 2); // lie flat, reaching out along +z
  const flock = new THREE.Group();
  const parts = [bird, wing, wing].map((g) => {
    const m = new THREE.InstancedMesh(g, mat, DOVES);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    flock.add(m);
    return m;
  });
  const r = seeded(71);
  flock.userData = {
    parts,
    birds: Array.from({ length: DOVES }, (_, i) => ({ off: new THREE.Vector3(-i * 0.55 - r() * 0.3, (r() - 0.5) * 0.6 + (i % 2) * 0.25, -(i % 3) * 0.5), phase: r() * 6.28 })),
    o: new THREE.Object3D(),
    w: new THREE.Matrix4(),
    m: new THREE.Matrix4(),
  };
  return flock;
}
function flyDoves(flock, t) {
  const { parts, birds, o, w, m } = flock.userData;
  const span = 22;
  const head = ((t * 1.25) % (span + 8)) - span / 2; // across, then a pause out of sight
  birds.forEach(({ off, phase }, i) => {
    o.position.set(head + off.x, 2.3 + off.y + Math.sin(t * 1.6 + phase) * 0.06, -11.5 + off.z);
    o.rotation.set(0, 0, Math.sin(t * 1.6 + phase + 1) * 0.08);
    o.scale.setScalar(2.2);
    o.updateMatrix();
    parts[0].setMatrixAt(i, o.matrix);
    // the wings beat about the body's long axis, with a glide now and then
    const beat = Math.sin(t * 8 + phase) * (0.35 + 0.65 * Math.max(0, Math.sin(t * 0.8 + phase))) * 0.9;
    parts[1].setMatrixAt(i, m.multiplyMatrices(o.matrix, w.makeRotationX(beat)));
    parts[2].setMatrixAt(i, m.multiplyMatrices(o.matrix, w.makeRotationX(Math.PI - beat)));
  });
  for (const p of parts) p.instanceMatrix.needsUpdate = true;
}

// The shading of a rose petal, multiplied into each petal's colour: deeper where it
// cups at its base, brightest across its middle, a velvety edge at the top, and faint
// veins fanning out from the base. Without it, a petal near the eye was one flat colour,
// a cut-out polygon.
let petalMap = null;
function petalTexture() {
  if (petalMap) return petalMap;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // (the base, where the petal joins the flower, is at the bottom of the picture)
  const along = g.createLinearGradient(0, 128, 0, 0);
  along.addColorStop(0, '#b9b2b0');
  along.addColorStop(0.28, '#f2eeec');
  along.addColorStop(0.62, '#ffffff');
  along.addColorStop(0.9, '#ebe6e5');
  along.addColorStop(1, '#d6d0cf');
  g.fillStyle = along;
  g.fillRect(0, 0, 128, 128);
  const across = g.createLinearGradient(0, 0, 128, 0);
  across.addColorStop(0, 'rgba(120,110,110,.22)');
  across.addColorStop(0.22, 'rgba(120,110,110,0)');
  across.addColorStop(0.78, 'rgba(120,110,110,0)');
  across.addColorStop(1, 'rgba(120,110,110,.22)');
  g.fillStyle = across;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(90,70,70,.1)';
  g.lineWidth = 1.2;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(64, 126);
    g.quadraticCurveTo(64 + i * 9, 70, 64 + i * 15, 8);
    g.stroke();
  }
  petalMap = texture(c);
  return petalMap;
}

// Rose petals tumbling down. `near` and `far` set how far in front of the camera they
// fall; `scale` their size; `from` and `spread` the band of the screen they fall in, as
// shares of its half-width either side of the middle.
class Petals {
  constructor(count, { near = 1.3, far = 4.2, scale = 1 } = {}) {
    this.near = near;
    this.far = far;
    this.scale = scale;
    this.minZ = -Infinity; // petals further away than this are let go
    this.fade = 1;
    this.from = 0;
    this.spread = 1.1;
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(0.45, -0.32, 0.52, 0.28, 0.1, 0.5);
    s.quadraticCurveTo(0, 0.4, -0.1, 0.5);
    s.bezierCurveTo(-0.52, 0.28, -0.45, -0.32, 0, -0.5);
    // finely divided: a petal falling close to the eye is a hundred pixels tall on a phone
    const geo = new THREE.ShapeGeometry(s, 14);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getX(i) ** 2 * 0.9);
      uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) + 0.5);
    }
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: petalTexture() }), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const colors = ['#d8213f', '#b8132f', '#f08aa1', '#f7b6c6', '#e8455f'];
    const c = new THREE.Color();
    this.items = [];
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
      this.items.push({ live: false, shown: true, pos: new THREE.Vector3(), x0: 0, rot: new THREE.Euler(), spin: new THREE.Vector3(), vy: 0, phase: 0, size: 0 });
    }
    this.o = new THREE.Object3D();
    this.active = 8;
  }

  spawn(p, camZ, aspect, top) {
    p.pos.z = camZ - (this.near + Math.random() * this.far); // never right against the lens
    const hh = (camZ - p.pos.z) * TAN;
    // anywhere in the band, either side; it sways about where it starts by SWAY at most,
    // so a petal kept off the words stays off them
    const from = Math.min(this.spread, this.from > 0 ? this.from + SWAY : 0);
    p.x0 = (Math.random() < 0.5 ? -1 : 1) * (from + Math.random() * (this.spread - from)) * hh * aspect;
    p.pos.x = p.x0;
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
      const hh = (camZ - p.pos.z) * TAN;
      p.pos.y -= p.vy * dt;
      // a gentle sideways sway, the same on screen at every depth, so a petal close to the
      // eye doesn't wander off the arch it is falling over
      p.pos.x = p.x0 + Math.sin(t * 1.1 + p.phase) * SWAY * hh * aspect;
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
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
  const [sky, floorTex, waterTex, atlas, pondSheet] = await Promise.all([
    paint(skySVG()),
    paint(floorTileSVG(), { repeat: true, aniso }),
    paint(waterTileSVG(), { repeat: true, aniso }),
    // the opening flowers fill the screen, so capable devices get a sharper sheet
    paint(flowerAtlasSVG(low ? 2048 : (navigator.deviceMemory ?? 8) >= 6 ? Math.min(4096, maxTex) : 2048), { aniso: 4 }),
    paint(pondAtlasSVG(low ? 1024 : 2048), { aniso: 4 }),
  ]);
  // wide enough that the open courtyard never shows its edge, horizon three quarters down
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 52), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
  skyMesh.position.set(0, EYE + 0.75 * 52 - 26, SKY_Z);
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 12 - POOL_NEAR), new THREE.MeshBasicMaterial({ map: floorTex }));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, FLOOR, (12 + POOL_NEAR) / 2);
  floorTex.repeat.set(44 / 0.9, (12 - POOL_NEAR) / 0.9);
  // the water is deeper near the rim and lighter towards the palace; it writes no depth,
  // so lotuses and diyas floating on it show whole
  const waterGeo = new THREE.PlaneGeometry(44, POOL_NEAR - POOL_FAR, 1, 8);
  const tint = [];
  const nearC = new THREE.Color('#bcdfe0');
  const farC = new THREE.Color('#fff3ea');
  for (let i = 0; i < waterGeo.attributes.position.count; i++) {
    const f = waterGeo.attributes.position.getY(i) / (POOL_NEAR - POOL_FAR) + 0.5; // 0 near, 1 far
    const c = nearC.clone().lerp(farC, f);
    tint.push(c.r, c.g, c.b);
  }
  waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const water = new THREE.Mesh(waterGeo, new THREE.MeshBasicMaterial({ map: waterTex, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, WATER, (POOL_NEAR + POOL_FAR) / 2);
  water.renderOrder = 2;
  waterTex.repeat.set(10, 4);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(44, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: '#d7ad83' }));
  rim.position.set(0, FLOOR - 0.03, POOL_NEAR);
  const flowerMat = flowerMaterial(atlas, uniforms);
  // the pond's lotuses and diyas rock very gently on the water
  const pondMat = flowerMaterial(pondSheet, { ...uniforms, uIntro: { value: 1 }, uSway: { value: reducedMotion ? 0 : 0.45 } });
  const glowMap = glowTexture();
  const pondItems = pondLayout();
  const pond = flowerMesh(pondItems, pondSheet, pondMat, POND_CELLS);
  pond.renderOrder = 2.5;
  const pondGlow = flameGlows(flamesOf(pondItems), glowMap, 0.13, 0.6); // a soft warm halo, not a blaze
  const flock = reducedMotion ? null : doves();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.position.set(0, 0.2, -0.75); // behind the doors, which stand at the far end of the doorway
  const petals = new Petals(50); // over the words; on older phones, the whole shower
  scene.add(skyMesh, floorMesh, water, rim, glow, petals.mesh, pond, pondGlow);
  if (flock) scene.add(flock);
  petals.mesh.renderOrder = 4; // petals drift in front of the ivory, not behind it

  // Beside the words, the petals fall in front of the card: a second, see-through layer
  // above it draws only them, with the same camera and light. (Over the words they fall
  // in the scene, under the words: see bands().)
  let fx = null;
  // (older phones keep to one 3D layer: their petals all fall behind the card)
  if (frontCanvas && !reducedMotion && !low) {
    const r = new THREE.WebGLRenderer({ canvas: frontCanvas, alpha: true, antialias: !low });
    r.setPixelRatio(dpr);
    r.setClearColor(0x000000, 0);
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0xd9b38c, 1.7), sun.clone());
    // the finale's petals either side of the words, between the guest and the card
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
    // the palace across the pool spans the whole view once you step into the courtyard
    const palW = Math.min(44, Math.max(20, 2 * (Z_END - POOL_FAR + 0.6) * TAN * aspect * 1.15));
    const kPal = Math.min((px / (2 * (Z_END - POOL_FAR) * TAN)) * (low ? 1 : 1.3), maxTex / palW);

    const [facade, bay, doorL, doorR, inner, jaliL, jaliR, pal] = await Promise.all([
      paint(facadeSVG({ PW: FACADE_W, floor: FLOOR, top, k: kFacade, door: { hw: DOOR.hw, spring: FLOOR + DOOR.jamb } }), { aniso }),
      paint(bayTileSVG({ floor: FLOOR, top, k: kFacade * 0.7 }), { repeat: true, aniso }),
      paint(doorSVG({ hw: DOOR.hw, rise: doorRise, spring: DOOR.jamb, k: kFacade * 1.3, side: -1 }), { aniso }),
      paint(doorSVG({ hw: DOOR.hw, rise: doorRise, spring: DOOR.jamb, k: kFacade * 1.3, side: 1 }), { aniso }),
      paint(frameSVG({ hw: arch.hw, floor: FLOOR, spring: arch.spring, apex: arch.apex, band: arch.band, k: kIn, HW: frameHW, top: frameTop, geo }), { aniso }),
      paint(jaliSVG({ hw: arch.hw, rise: arch.rise, spring: arch.jamb, k: kIn, side: -1 }), { aniso }),
      paint(jaliSVG({ hw: arch.hw, rise: arch.rise, spring: arch.jamb, k: kIn, side: 1 }), { aniso }),
      paint(palaceSVG({ CW: palW, floor: WATER, k: kPal }), { aniso }),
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
    // The wall has real thickness: the doorway is a short passage through it, and the
    // doors are set at its far end, so passing through shows stone, not a paper edge.
    const WALL = 0.3;
    doors.left.position.set(-DOOR.hw, FLOOR, -WALL - 0.02);
    doors.right.position.set(DOOR.hw, FLOOR, -WALL - 0.02);
    // (the opening reaches a little below the floor: a sill exactly at floor level
    // would share the floor's plane and flicker against it as the camera moves)
    const way = frameGeometry({ hw: DOOR.hw, floor: FLOOR, spring: FLOOR + DOOR.jamb, band: 0.3, lobes: 4 }).opening.map(([x, y]) => [x, y <= FLOOR + 1e-6 ? FLOOR - 0.03 : y]);
    const reveal = new THREE.Shape([
      new THREE.Vector2(-DOOR.hw - 0.5, FLOOR - 0.05), new THREE.Vector2(DOOR.hw + 0.5, FLOOR - 0.05),
      new THREE.Vector2(DOOR.hw + 0.5, FLOOR + DOOR.jamb + doorRise + 0.5), new THREE.Vector2(-DOOR.hw - 0.5, FLOOR + DOOR.jamb + doorRise + 0.5),
    ]);
    reveal.holes.push(new THREE.Path(way.map(([x, y]) => new THREE.Vector2(x, y))));
    const passage = new THREE.Mesh(creased(new THREE.ExtrudeGeometry(reveal, { depth: WALL, bevelEnabled: false, curveSegments: 4 })), new THREE.MeshLambertMaterial({ color: '#e2b386' }));
    passage.position.z = -WALL - 0.01;

    // The freestanding arch: a carved frame with real depth, standing in the open courtyard.
    const depth = 0.14;
    const frameGeo = creased(new THREE.ExtrudeGeometry(new THREE.Shape(geo.outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }));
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
    ivory.renderOrder = 2.9; // after the pool and everything on it, which it hides

    const palH = PALACE_TOP - WATER;
    const palace = new THREE.Mesh(new THREE.PlaneGeometry(palW, palH), cutout(pal));
    palace.position.set(0, WATER + palH / 2, POOL_FAR);
    const reflection = new THREE.Mesh(new THREE.PlaneGeometry(palW, palH), new THREE.MeshBasicMaterial({ map: pal, transparent: true, opacity: 0.45, color: '#bfe3e4', side: THREE.DoubleSide, depthWrite: false }));
    reflection.position.set(0, WATER - palH / 2, POOL_FAR + 0.01);
    reflection.scale.y = -1;
    reflection.renderOrder = 1;

    const flowers = flowerMesh([...flowerLayout(aspect), ...frameFlowers(arch, geo, frontZ), ...rimFlowers()], atlas, flowerMat);
    flowers.renderOrder = 3; // after the see-through water, so the pool never washes over a bloom
    world.add(doors.left, doors.right, passage, frame, ivory, jali.left, jali.right, palace, reflection, flowers);
    built = { aspect, arch, w, h, frontZ };
    // The petals fall on the card and its garland, not across the sky beside the arch:
    // as a share of the screen's half-width, the card's edge plus half the carved band
    // (on phones that is about the whole width, which the arch fills anyway).
    const spread = Math.min(1.1, (arch.hw + arch.band * 0.6) / ((Z_END - frontZ) * TAN * aspect));
    built.spread = spread;
    bands();
    // upload every picture now, so nothing hitches the first time it comes into view
    scene.traverse((o) => [o.material].flat().forEach((m) => m?.map && renderer.initTexture(m.map)));
  }

  // Every letter of the invitation stays readable: over the words the petals fall
  // behind them (the scene's petals, drawn under the words), and only to either side of
  // the words, over the garland and the pillars, in front (the front layer). `words` is
  // how far the words reach from the middle, as a share of the screen's half-width; the
  // petals' own shares are of the unzoomed lens, so wider by the end view's zoom.
  let words = 0.6;
  function bands() {
    const clear = Math.min(built.spread, words * END_ZOOM);
    petals.from = 0;
    petals.spread = fx ? clear : built.spread;
    if (fx) {
      fx.near.from = clear;
      // (when long names reach the garland, the band moves out past it rather than vanish)
      fx.near.spread = Math.max(built.spread, clear + 3 * SWAY);
    }
    built.clear = clear;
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
    const halfH = (Z_END - frontZ) * TAN * END_ZOOM;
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
    // the lens widens through the walk into the courtyard, to the end view's zoom
    const walked = Math.min(1, Math.max(0, (WALK_FROM - state.camZ) / (WALK_FROM - Z_END)));
    const fov = (2 * Math.atan(TAN * (1 + (END_ZOOM - 1) * walked * walked * (3 - 2 * walked))) * 180) / Math.PI;
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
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
    if (!reducedMotion) {
      flicker(pondGlow, t);
    }
    if (flock) flyDoves(flock, t);
    if (ivory) {
      ivory.material.opacity = state.card; // the paper's own translucency is in its texture
    }
    // Petals only ever fall between the guest and the arch, never behind its frame: a
    // petal is born in that space (however close the arch has come) and let go if it
    // ends up past it. With the front layer, the scene's petals are the ones over the
    // words (drawn under them); without it (older phones) the whole shower falls here.
    const room = camZ - built.frontZ - 0.15;
    petals.minZ = built.frontZ + 0.05;
    petals.near = Math.min(state.card > 0.5 ? 0.55 : 1.3, room * 0.4);
    petals.far = Math.max(0.15, Math.min(4.2, room - petals.near));
    petals.scale = state.card > 0.5 ? 0.75 : 1; // close to the eye, as small as the front layer's
    // Petals belong to the card: none fall on the way in, the shower starts as the card
    // appears, and if the guest scrolls back out the petals in the air shrink away with
    // the card.
    // Each layer's share of the shower follows the width of its band, so the shower is as
    // dense across the words as beside them.
    const middle = fx ? built.clear / built.spread : 1;
    if (reducedMotion) petals.active = 0;
    else petals.active = Math.round(state.shower * (fx ? 44 * middle : 36));
    petals.update(dt, t, camZ, built.aspect, state.card);
    renderer.render(scene, camera);
    if (fx) {
      fx.near.active = Math.round(state.shower * fx.near.items.length * (1 - middle));
      fx.near.update(dt, t, camZ, built.aspect, state.card);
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
      // where a petal is across the screen, as a share of the half-width (0 centre, 1 edge)
      const across = (p) => Math.abs(p.pos.x) / ((camera.position.z - p.pos.z) * TAN * built.aspect);
      const all = [...seen(petals), ...(fx ? seen(fx.near) : [])];
      return {
        scene: seen(petals).length,
        behind: seen(petals).filter((p) => p.pos.z < built.frontZ).length,
        front: fx ? seen(fx.near).length : 0,
        spread: built.spread,
        outside: all.filter((p) => across(p) > built.spread + 0.3).length,
        // petals of the front layer in front of the words (always 0)
        overWords: fx ? seen(fx.near).filter((p) => p.pos.y < EYE + (camera.position.z - p.pos.z) * TAN && across(p) < built.clear - 0.005).length : 0,
        card: state.card,
      };
    },
    // how far the words reach from the middle, as a share of the screen's half-width
    keepClear(share) {
      words = share;
      bands();
    },
    async layout(w, h) {
      if (Math.abs(w / h - built.aspect) / built.aspect > 0.08) await build(w, h);
      built.w = w;
      built.h = h;
      resize(w, h);
    },
  };
}
