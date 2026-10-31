// The immersive 3D world. Palace gates, sealed with the couple's monogram, open
// onto a corridor of embossed paper arches. Every page of the invitation lives
// at one arch; turning a page glides the camera through to the next.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { bakeAtlas, bakeRaw, paintSeal } from './emboss.js';
import { windowFrame, scaleFrame, growFrame, archPath } from './arch.js';

const DOOR_DIST = 2.2; // camera to the gates at rest
const VIEW = 2.0; // camera to an arch at rest
const SPACING = 3.2; // distance between arches
const DOOR_T = 0.02;
const SEAL_RY = 1.3;
const restZ = (k) => -k * SPACING + VIEW;
const fovFor = (aspect) => (aspect < 1 ? 42 : 34);
const halfH = (dist, fov) => dist * Math.tan(THREE.MathUtils.degToRad(fov / 2));

// ---------- textures and materials ----------

function bakeInBackground(width) {
  return new Promise((resolve) => {
    let done = false;
    let worker = null;
    const finish = (atlas) => {
      if (done) return;
      done = true;
      worker?.terminate();
      resolve(atlas);
    };
    const onMainThread = () => !done && finish(bakeAtlas(width));
    try {
      if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) return onMainThread();
      worker = new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = onMainThread;
      worker.postMessage({ width });
    } catch {
      onMainThread();
    }
  });
}

function dataTexture(bytes, w, h, repeat) {
  const t = new THREE.DataTexture(bytes, w, h, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Lit embossed surface driven by a data map: R picks paper or lace, G is baked light, A is coverage.
function embossMaterial(maps, look, transparent, stencil) {
  const m = new THREE.MeshStandardMaterial({
    map: maps.data,
    normalMap: maps.normal,
    transparent,
    depthWrite: !transparent,
    roughness: 1,
    metalness: 0,
    envMapIntensity: look.env ?? 0.4,
  });
  if (stencil) {
    // lace only shows where its own arch's paper is
    Object.assign(m, { stencilWrite: true, stencilRef: stencil, stencilFunc: THREE.EqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
  }
  const uniforms = {
    uA: { value: new THREE.Color(look.a) },
    uB: { value: new THREE.Color(look.b) },
    uMat: { value: new THREE.Vector4(look.roughA, look.roughB, look.metalA, look.metalB) },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uA;\nuniform vec3 uB;\nuniform vec4 uMat;\nvec4 embossData;')
      .replace('#include <map_fragment>', 'embossData = texture2D( map, vMapUv );\ndiffuseColor.rgb = mix( uA, uB, embossData.r ) * embossData.g;\ndiffuseColor.a *= embossData.a;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( uMat.x, uMat.y, embossData.r );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix( uMat.z, uMat.w, embossData.r );');
  };
  m.customProgramCacheKey = () => 'emboss';
  return m;
}

// Garland pieces sway in the vertex shader: aSway.x = how free the piece is, aSway.y = phase.
function swayPatch(material, uniforms) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSway;\nuniform float uTime;\nuniform float uWind;').replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
float swayAmp = aSway.x * ( 0.016 + 0.06 * uWind );
mvPosition.x += sin( uTime * 1.3 + aSway.y ) * swayAmp;
mvPosition.z += cos( uTime * 1.05 + aSway.y * 1.7 ) * swayAmp * 0.8;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  material.customProgramCacheKey = () => 'sway';
}

function dustPatch(material, uniforms) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;\nvarying float vTw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += cos( uTime * 0.27 + aPhase * 1.3 ) * 0.03;\ntransformed.y += sin( uTime * 0.35 + aPhase ) * 0.04;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvTw = 0.5 + 0.5 * sin( uTime * 1.7 + aPhase * 3.0 );\ngl_PointSize *= 0.65 + 0.35 * vTw;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTw;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 0.3 + 0.7 * vTw;');
  };
  material.customProgramCacheKey = () => 'dust';
}

function sparkPatch(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLife;\nvarying float vLife;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLife = aLife;\ngl_PointSize *= 0.4 + 0.8 * aLife;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLife;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vLife;');
  };
  material.customProgramCacheKey = () => 'spark';
}

// ---------- geometry ----------

const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]]; // quad corners as (from left, from top)

// Many flat flower quads merged into one draw call. Each entry: cell, x, y, size
// (width), optional rot, flipX, flipY and an anchor (ax from left, ay from top).
function decalGeometry(list, atlas) {
  const pos = new Float32Array(list.length * 12);
  const nor = new Float32Array(list.length * 12);
  const uv = new Float32Array(list.length * 8);
  const index = [];
  list.forEach((d, i) => {
    const [cx, cy, cw, ch] = atlas.cells[d.cell];
    const w = d.size;
    const h = (d.size * ch) / cw;
    const ax = d.ax ?? 0.5;
    const ay = d.ay ?? 0.5;
    const c = Math.cos(d.rot || 0);
    const s = Math.sin(d.rot || 0);
    CORNERS.forEach(([fu, ft], j) => {
      const lx = (fu - ax) * w;
      const ly = (ay - ft) * h;
      const o = i * 4 + j;
      pos[o * 3] = d.x + lx * c - ly * s;
      pos[o * 3 + 1] = d.y + lx * s + ly * c;
      nor[o * 3 + 2] = 1;
      const su = d.flipX ? 1 - fu : fu;
      const st = d.flipY ? 1 - ft : ft;
      uv[o * 2] = (cx + su * cw) / atlas.width;
      uv[o * 2 + 1] = 1 - (cy + st * ch) / atlas.height;
    });
    const b = i * 4;
    index.push(b + 3, b + 2, b + 1, b + 3, b + 1, b);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const mirrorX = (list) => list.map((d) => ({ ...d, x: -d.x, rot: -(d.rot || 0), flipX: !d.flipX, ax: 1 - (d.ax ?? 0.5) }));

// Flowers on one gate, for the left gate (hinge at x = -w/2, seam at x = +w/2).
function doorLayout(w, H, sealY, sealR) {
  const L = [];
  const sl = Math.min(H * 0.38, w * 1.25);
  L.push({ cell: 'sprigs', x: w / 2 - sl * 0.13, y: sealY + sealR * SEAL_RY + sl * 0.55, size: sl, rot: Math.PI / 2 });
  L.push({ cell: 'sprigs', x: w / 2 - sl * 0.13, y: sealY - sealR * SEAL_RY - sl * 0.55, size: sl, rot: -Math.PI / 2 });
  const cs = Math.min(w * 1.15, H * 0.45);
  const bl = Math.min(H - 1.5 * cs, w * 2.0);
  if (bl > cs * 0.4) L.push({ cell: 'band', x: -w / 2 + bl * 0.12, y: 0, size: bl, rot: -Math.PI / 2 });
  if (w > H * 0.6) {
    // wide gates (desktop) get a fuller composition
    L.push({ cell: 'lotus', x: -w * 0.2, y: -H * 0.32, size: Math.min(w * 0.5, H * 0.25) });
    L.push({ cell: 'mandala', x: w * 0.12, y: -H * 0.06, size: Math.min(w * 0.45, H * 0.3) });
    L.push({ cell: 'bouquet', x: -w * 0.22, y: H * 0.2, size: Math.min(w * 0.6, H * 0.36) });
  } else {
    L.push({ cell: 'lotus', x: -w * 0.04, y: -H * 0.21, size: Math.min(w * 0.72, H * 0.24) });
    L.push({ cell: 'bouquet', x: -w * 0.08, y: H * 0.17, size: Math.min(w * 1.05, H * 0.38) });
  }
  const ps = Math.min(w * 0.48, H * 0.18);
  L.push({ cell: 'paisley', x: w / 2 - sealR - ps * 0.45, y: sealY + H * 0.01, size: ps, rot: 0.35 });
  L.push({ cell: 'corner', x: -w / 2, y: H / 2, size: cs, ax: 0, ay: 0 });
  L.push({ cell: 'corner', x: -w / 2, y: -H / 2, size: cs, ax: 0, ay: 1, flipY: true });
  return L;
}

// Flowers around one arch. f is the arch in world units; VW x VH is the screen at rest.
function stationLayout(k, f, VW, VH) {
  const v = k % 3;
  const L = [];
  const gapTop = VH / 2 - f.T;
  if (gapTop > 0.06 * VH) L.push({ cell: ['mandala', 'lotus', 'rose'][v], x: 0, y: f.T + gapTop * 0.5, size: Math.min(gapTop * 1.45, VW * 0.42, VH * 0.24) });
  const side = VW / 2 - f.R;
  if (side > 0.16 * VH) {
    const col = [['paisley', 'lotus', 'paisley'], ['bouquet', 'mandala', 'rose'], ['lotus', 'bouquet', 'lotus']][v];
    const size = Math.min(side * 0.72, VH * 0.25);
    const cx = f.R + side * 0.55;
    col.forEach((cell, i) => {
      const y = VH * (0.17 - i * 0.27);
      const rot = cell === 'paisley' ? 0.35 : 0;
      L.push({ cell, x: -cx, y, size, rot });
      L.push({ cell, x: cx, y, size, rot: -rot, flipX: true });
    });
    const len = (f.S - f.B) * 0.92;
    const thick = len * 0.25;
    if (thick < side * 0.32) {
      L.push({ cell: 'band', x: f.L - thick * 0.5, y: (f.S + f.B) / 2, size: len, rot: Math.PI / 2 });
      L.push({ cell: 'band', x: f.R + thick * 0.5, y: (f.S + f.B) / 2, size: len, rot: -Math.PI / 2 });
    }
  }
  const sh = Math.min(VH * 0.13, (f.R - f.L) * 0.3);
  L.push({ cell: 'rose', x: f.L, y: f.S + f.k * 0.5, size: sh });
  L.push({ cell: 'rose', x: f.R, y: f.S + f.k * 0.5, size: sh, flipX: true });
  const cs = Math.min(VW * 0.46, VH * 0.32);
  L.push({ cell: 'corner', x: -VW / 2, y: VH / 2, size: cs, ax: 0, ay: 0 });
  L.push({ cell: 'corner', x: VW / 2, y: VH / 2, size: cs, ax: 1, ay: 0, flipX: true });
  L.push({ cell: 'corner', x: -VW / 2, y: -VH / 2, size: cs * 0.78, ax: 0, ay: 1, flipY: true });
  L.push({ cell: 'corner', x: VW / 2, y: -VH / 2, size: cs * 0.78, ax: 1, ay: 1, flipX: true, flipY: true });
  return L;
}

function archShape(f) {
  const s = new THREE.Shape();
  archPath(s, f);
  return s;
}

// A paper wall with the arch cut out of it. Front face at z = 0.
function sheetGeometry(f, size) {
  const s = new THREE.Shape();
  s.moveTo(-size, -size);
  s.lineTo(size, -size);
  s.lineTo(size, size);
  s.lineTo(-size, size);
  const hole = new THREE.Path();
  archPath(hole, f);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 20 });
  g.translate(0, 0, -0.028);
  return g;
}

// A raised moulding following the arch, standing on z = 0.
function ringGeometry(f, width, depth) {
  const s = archShape(growFrame(f, width));
  const hole = new THREE.Path();
  archPath(hole, f);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: width * 0.22, bevelSegments: 2, curveSegments: 20 });
  g.translate(0, 0, depth * 0.4);
  return g;
}

function rectRing(w, h, t) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  const hole = new THREE.Path();
  hole.moveTo(-w / 2 + t, -h / 2 + t);
  hole.lineTo(w / 2 - t, -h / 2 + t);
  hole.lineTo(w / 2 - t, h / 2 - t);
  hole.lineTo(-w / 2 + t, h / 2 - t);
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false });
}

// One half of the wax seal, split along a jagged crack (side -1 = left, 1 = right).
function sealHalf(side) {
  const crack = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) crack.push([i === 0 || i === steps ? 0 : i % 2 ? 0.06 : -0.05, SEAL_RY - (2 * SEAL_RY * i) / steps]);
  const s = new THREE.Shape();
  s.moveTo(crack[0][0], crack[0][1]);
  const N = 48;
  for (let i = 1; i <= N; i++) {
    const a = Math.PI / 2 - (side * Math.PI * i) / N;
    s.lineTo(Math.cos(a), SEAL_RY * Math.sin(a));
  }
  for (let i = steps - 1; i >= 1; i--) s.lineTo(crack[i][0], crack[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 4, curveSegments: 4 });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 1) / 2, (uv.getY(i) + SEAL_RY) / (2 * SEAL_RY));
  g.userData.keep = true;
  return g;
}

// Ruffled paper flower for the garlands: a lumpy, faceted ball.
function pomGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const ruffle = 0.84 + 0.16 * Math.abs(Math.sin(v.x * 9) * Math.sin(v.y * 9 + 1.3) * Math.sin(v.z * 9 + 0.7));
    p.setXYZ(i, v.x * ruffle, v.y * ruffle, v.z * ruffle);
  }
  g.computeVertexNormals();
  g.userData.keep = true;
  return g;
}

function bellGeometry() {
  const pts = [[0.0, 0.0], [0.42, 0.02], [0.46, 0.14], [0.4, 0.42], [0.28, 0.78], [0.13, 0.98], [0.0, 1.05]].map(([x, y]) => new THREE.Vector2(x, y - 1.05));
  const g = new THREE.LatheGeometry(pts, 14);
  g.userData.keep = true;
  return g;
}

function instanced(base, material, items, colorOf) {
  const g = base.clone();
  const sway = new Float32Array(items.length * 2);
  const mesh = new THREE.InstancedMesh(g, material, Math.max(1, items.length));
  mesh.count = items.length;
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    o.scale.setScalar(it.s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (colorOf) mesh.setColorAt(i, c.set(colorOf(i)).offsetHSL(0, 0, (Math.sin(i * 12.9898) * 0.5) * 0.04));
    sway[i * 2] = it.sway;
    sway[i * 2 + 1] = it.phase;
  });
  g.setAttribute('aSway', new THREE.InstancedBufferAttribute(sway, 2));
  mesh.frustumCulled = false; // the shader moves them, and they span the corridor
  return mesh;
}

// Swags across the top of every arch, pearl chains, tassels with bells, and side strands.
function garlandItems(pages, fov, aspect, frame) {
  const poms = [];
  const pearls = [];
  const bells = [];
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const rnd = (i) => (Math.sin(i * 78.233) * 43758.5453) % 1;
  for (let k = 1; k <= pages; k++) {
    const camZ = restZ(k);
    const at = (dist, fx, fy) => [fx * dist * tan * aspect, fy * dist * tan, camZ - dist];
    const dS = VIEW - 0.35;
    const r = 0.027 * dS * tan;
    const span = 1.12;
    const n = Math.max(12, Math.round((2 * span * dS * tan * aspect) / (r * 1.75)));
    for (let i = 0; i <= n; i++) {
      const fx = -span + (2 * span * i) / n;
      const q = 1 - (fx / span) ** 2;
      const [x, y, z] = at(dS, fx, 0.98 - 0.17 * q);
      poms.push({ x, y, z, s: r * (0.9 + 0.2 * Math.abs(rnd(i + k))), rx: i, ry: i * 2.1, sway: 0.2 + 0.5 * q, phase: k * 1.7 + fx });
      // tassels: a short drop of pearls ending in a bell
      if (i % 5 === 2 && Math.abs(fx) < 1.0) {
        for (let j = 1; j <= 4; j++) pearls.push({ x, y: y - r * (0.6 + j * 1.0), z, s: r * 0.36, sway: 0.3 + 0.5 * q + j * 0.12, phase: k * 1.7 + fx });
        bells.push({ x, y: y - r * 5.0, z, s: r * 1.5, sway: 0.4 + 0.5 * q + 0.6, phase: k * 1.7 + fx });
      }
    }
    // a pearl chain hanging a little lower, slightly behind
    const dP = dS + 0.06;
    const rp = r * 0.36;
    const np = Math.round((2 * span * dP * tan * aspect) / (rp * 2.4));
    for (let i = 0; i <= np; i++) {
      const fx = -span + (2 * span * i) / np;
      const q = 1 - (fx / span) ** 2;
      const [x, y, z] = at(dP, fx, 0.96 - 0.24 * q);
      pearls.push({ x, y, z, s: rp, sway: 0.25 + 0.5 * q, phase: k * 1.7 + fx + 0.4 });
    }
    // side strands, outside the arch
    const dT = VIEW - 0.22;
    const edge = frame.R / (aspect / 2);
    const xs = [];
    if (aspect < 1) xs.push(0.95);
    else for (let fx = edge + 0.12; fx < 0.98; fx += 0.13) xs.push(fx);
    xs.forEach((fx0, si) => {
      for (const sgn of [-1, 1]) {
        const end = aspect < 1 ? 0.45 - 0.1 * (k % 2) : 0.2 - 0.45 * Math.abs(rnd(si * 7 + k));
        const [, top] = at(dT, 0, 1.04);
        const [, bottom] = at(dT, 0, end);
        const step = r * 1.8;
        let j = 0;
        for (let y = top; y > bottom; y -= step, j++) {
          const [x, , z] = at(dT, sgn * fx0, 0);
          const t = (top - y) / Math.max(0.001, top - bottom);
          const item = { x, y, z, s: j % 2 ? r * 0.4 : r * 0.85, rx: j, sway: 0.15 + t * 0.9, phase: k + si + sgn };
          (j % 2 ? pearls : poms).push(item);
        }
        const [x, , z] = at(dT, sgn * fx0, 0);
        bells.push({ x, y: bottom - r * 0.4, z, s: r * 1.6, sway: 1.1, phase: k + si + sgn });
      }
    });
  }
  return { poms, pearls, bells };
}

// ---------- particles ----------

class Petals {
  constructor(colors, count) {
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(0.45, -0.32, 0.52, 0.28, 0.1, 0.5);
    s.quadraticCurveTo(0, 0.4, -0.1, 0.5);
    s.bezierCurveTo(-0.52, 0.28, -0.45, -0.32, 0, -0.5);
    const geo = new THREE.ShapeGeometry(s, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) + 0.5;
      pos.setZ(i, x * x * 0.9 + y * y * 0.12); // cupped, curling toward the tip
    }
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, envMapIntensity: 0.45 }), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    this.items = [];
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
      this.items.push({ live: false, shown: false, pos: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(), vy: 0, drift: 0, phase: 0, size: 0 });
    }
    this.dummy = new THREE.Object3D();
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.tan = 0.38;
    this.scale = 1;
    this.drizzle = 0;
  }

  spawn(p, camZ, aspect, near, far, spread) {
    p.pos.z = camZ - (near + Math.random() * (far - near));
    const hh = (camZ - p.pos.z) * this.tan;
    p.pos.x = (Math.random() * 2 - 1) * hh * aspect * 1.1;
    p.pos.y = hh * (0.95 + Math.random() * spread);
    p.vy = (0.22 + Math.random() * 0.22) * this.scale;
    p.drift = (Math.random() - 0.5) * 0.1 * this.scale;
    p.phase = Math.random() * Math.PI * 2;
    p.rot.set(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3);
    p.spin.set((Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 1.2);
    p.size = (0.032 + Math.random() * 0.03) * this.scale;
    p.live = true;
  }

  burst(camZ, aspect, near, far, share = 1) {
    let left = Math.floor(this.items.length * share);
    for (const p of this.items) {
      if (left <= 0) break;
      if (share < 1 && p.live) continue;
      this.spawn(p, camZ, aspect, near, far, 1.6);
      left--;
    }
    this.drizzle = Math.ceil(this.items.length * 0.15);
  }

  update(dt, t, camZ, aspect) {
    const d = this.dummy;
    let changed = false;
    this.items.forEach((p, i) => {
      if (!p.live) {
        if (i < this.drizzle && Math.random() < dt * 0.35) this.spawn(p, camZ, aspect, 0.5, 2.6, 0.15);
        else if (p.shown) {
          p.shown = false;
          d.scale.setScalar(0);
          d.updateMatrix();
          this.mesh.setMatrixAt(i, d.matrix);
          changed = true;
          return;
        } else return;
      }
      p.pos.y -= p.vy * dt;
      p.pos.x += (Math.sin(t * 1.2 + p.phase) * 0.12 + p.drift) * this.scale * dt;
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      if (p.pos.y < -(camZ - p.pos.z) * this.tan - 0.1 || p.pos.z > camZ - 0.12) p.live = false;
      d.position.copy(p.pos);
      d.rotation.copy(p.rot);
      d.scale.setScalar(p.live ? p.size : 0);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
      p.shown = p.live;
      changed = true;
    });
    if (changed) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

class Sparks {
  constructor(count, color, map, additive) {
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.lifeAttr = new THREE.BufferAttribute(this.life, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('aLife', this.lifeAttr);
    const m = new THREE.PointsMaterial({ color, size: 0.05, map, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    sparkPatch(m);
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.next = 0;
    this.active = false;
  }

  emit(x, y, z, n, speed) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.count;
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - e * e);
      const sp = speed * (0.3 + Math.random() * 0.7);
      this.pos.set([x, y, z], i * 3);
      this.vel.set([Math.cos(a) * r * sp, e * sp + speed * 0.35, Math.sin(a) * r * sp * 0.5], i * 3);
      this.life[i] = 1;
    }
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    let any = false;
    const damp = Math.exp(-dt * 1.6);
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      const j = i * 3;
      this.vel[j + 1] -= 0.45 * dt;
      this.vel[j] *= damp;
      this.vel[j + 1] *= damp;
      this.vel[j + 2] *= damp;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.life[i] = Math.max(0, this.life[i] - dt * 0.75);
    }
    this.posAttr.needsUpdate = true;
    this.lifeAttr.needsUpdate = true;
    this.active = any;
  }
}

function clearGroup(group) {
  const geos = new Set();
  group.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.isInstancedMesh) o.dispose();
  });
  geos.forEach((g) => !g.userData.keep && g.dispose());
  group.clear();
}

// ---------- the world ----------

export async function createWorld(canvas, { theme, tier, initials, reducedMotion, pages, size, onDrift }) {
  const low = tier === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, stencil: true, powerPreference: 'high-performance' });
  const maxDpr = low ? 1.5 : 2;
  let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const paper = new THREE.Color(theme.paper);
  renderer.setClearColor(paper);

  const scene = new THREE.Scene();
  // Mist between the arches: the next arch is a soft hint behind the text, no more.
  scene.fog = new THREE.Fog(paper, VIEW + 0.3, VIEW + SPACING * 1.15);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.03, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(0xfff8f2, paper, 1.0);
  const key = new THREE.DirectionalLight(0xfff1e4, 3.4);
  scene.add(hemi, key, key.target);

  const raw = await bakeInBackground(low ? 1024 : 2048);
  const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const atlas = { ...raw, data: dataTexture(raw.data, raw.width, raw.height), normal: dataTexture(raw.normal, raw.width, raw.height) };
  atlas.data.anisotropy = atlas.normal.anisotropy = aniso;
  const grain = dataTexture(raw.grain, raw.grainSize, raw.grainSize, true);
  grain.repeat.set(4, 4);
  const sealRaw = bakeRaw(paintSeal(320, Math.round(320 * SEAL_RY), initials), { unit: 320, strength: 22, ao: 4, cast: 2.6 });
  const sealMaps = { data: dataTexture(sealRaw.data, 320, Math.round(320 * SEAL_RY)), normal: dataTexture(sealRaw.normal, 320, Math.round(320 * SEAL_RY)) };

  const lookPaper = { a: theme.paper, b: theme.lace, roughA: theme.paperRough, roughB: theme.laceRough, metalA: 0, metalB: theme.laceMetal };
  const paperMaterial = (stencil) =>
    new THREE.MeshStandardMaterial({
      color: theme.paper,
      roughness: theme.paperRough,
      normalMap: grain,
      normalScale: new THREE.Vector2(0.6, 0.6),
      envMapIntensity: 0.35,
      ...(stencil && { stencilWrite: true, stencilRef: stencil, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }),
    });
  const doorPaper = paperMaterial(0);
  const doorDecals = embossMaterial(atlas, lookPaper, true, 0);
  const stationMats = [];
  for (let k = 1; k <= pages; k++) stationMats[k] = { paper: paperMaterial(k), decals: embossMaterial(atlas, lookPaper, true, k) };
  const moldMat = new THREE.MeshStandardMaterial({ color: theme.lace, roughness: theme.laceRough, metalness: theme.laceMetal, envMapIntensity: 0.6 });
  const sealFace = embossMaterial(sealMaps, { a: theme.seal, b: theme.sealHi, roughA: theme.sealRough, roughB: theme.sealRough * 0.8, metalA: theme.sealMetal, metalB: theme.sealMetal, env: 0.9 }, false, 0);
  const sealSide = new THREE.MeshStandardMaterial({ color: theme.seal, roughness: theme.sealRough, metalness: theme.sealMetal, envMapIntensity: 0.9 });
  const swayUniforms = { uTime: { value: 0 }, uWind: { value: 0 } };
  const pomMat = new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true, envMapIntensity: 0.4 });
  const pearlMat = new THREE.MeshStandardMaterial({ color: theme.pearl, roughness: 0.25, metalness: 0.1, envMapIntensity: 1.0 });
  const bellMat = new THREE.MeshStandardMaterial({ color: theme.bell, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.1 });
  for (const m of [pomMat, pearlMat, bellMat]) swayPatch(m, swayUniforms);
  const backdropMat = new THREE.MeshBasicMaterial({ color: paper });

  const sealGeo = { left: sealHalf(-1), right: sealHalf(1) };
  const pomGeo = pomGeometry();
  const pearlGeo = new THREE.SphereGeometry(1, 12, 10);
  pearlGeo.userData.keep = true;
  const bellGeo = bellGeometry();

  const glow = glowTexture();
  const dustUniforms = { uTime: { value: 0 } };
  const dustMat = new THREE.PointsMaterial({ color: theme.dust, size: 0.03, map: glow, transparent: true, depthWrite: false, opacity: theme.dustAdd ? 1 : 0.8, blending: theme.dustAdd ? THREE.AdditiveBlending : THREE.NormalBlending });
  dustPatch(dustMat, dustUniforms);
  const dust = new THREE.Points(new THREE.BufferGeometry(), dustMat);
  dust.frustumCulled = false;
  const petals = new Petals(theme.petals, low ? 34 : 64);
  const sparks = new Sparks(low ? 90 : 160, theme.dustAdd ? '#fff0c8' : theme.accent || theme.dust, glow, theme.dustAdd);
  scene.add(dust, petals.mesh, sparks.points);

  const left = { pivot: new THREE.Group(), seal: null };
  const right = { pivot: new THREE.Group(), seal: null };
  const doors = new THREE.Group();
  doors.add(left.pivot, right.pivot);
  const corridor = new THREE.Group();
  scene.add(doors, corridor);

  let built = null;
  let vw = size.w;
  let vh = size.h;
  let mode = 'cover';

  function build(aspect) {
    const fov = fovFor(aspect);
    const VH = 2 * halfH(VIEW, fov);
    const VW = VH * aspect;
    const DH = 2 * halfH(DOOR_DIST, fov) * 1.04;
    const DW = DH * aspect;
    const frame = windowFrame(aspect);
    const f = scaleFrame(frame, VH);
    clearGroup(left.pivot);
    clearGroup(right.pivot);
    clearGroup(corridor);

    // the gates
    const w = DW / 2;
    const sealR = Math.min(DW * 0.11, DH * 0.07);
    const sealY = -DH * (aspect < 1 ? 0.06 : 0.04);
    const layout = doorLayout(w, DH, sealY, sealR);
    for (const side of [-1, 1]) {
      const d = side < 0 ? left : right;
      d.pivot.position.set((side * DW) / 2, 0, 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, DH, DOOR_T), doorPaper);
      box.position.x = (-side * w) / 2;
      const decals = new THREE.Mesh(decalGeometry(side < 0 ? layout : mirrorX(layout), atlas), doorDecals);
      decals.position.set((-side * w) / 2, 0, DOOR_T / 2 + 0.0055);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006 * DH, DH, 0.008), moldMat);
      seam.position.set(-side * (w - 0.018 * DH), 0, DOOR_T / 2);
      const ring = new THREE.Mesh(rectRing(w - 0.06 * DH, DH * 0.94, 0.006 * DH), moldMat);
      ring.position.set((-side * w) / 2, 0, DOOR_T / 2);
      const half = new THREE.Mesh(side < 0 ? sealGeo.left : sealGeo.right, [sealFace, sealSide]);
      half.scale.setScalar(sealR);
      half.position.set(-side * w, sealY, DOOR_T / 2 + 0.07 * sealR + 0.006);
      d.pivot.add(box, decals, seam, ring, half);
      d.seal = half;
    }

    // the corridor of arches
    const sheetGeo = sheetGeometry(f, 2.6 * Math.max(VW, VH));
    const innerRing = ringGeometry(f, 0.016 * VH, 0.012);
    const outerRing = ringGeometry(growFrame(f, 0.04 * VH), 0.006 * VH, 0.006);
    for (let k = 1; k <= pages; k++) {
      const g = new THREE.Group();
      g.position.z = -k * SPACING;
      const decals = new THREE.Mesh(decalGeometry(stationLayout(k, f, VW, VH), atlas), stationMats[k].decals);
      decals.position.z = 0.003;
      g.add(new THREE.Mesh(sheetGeo, stationMats[k].paper), new THREE.Mesh(innerRing, moldMat), new THREE.Mesh(outerRing, moldMat), decals);
      corridor.add(g);
    }
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backdropMat);
    backdrop.scale.setScalar(40);
    backdrop.position.z = restZ(pages) - VIEW - SPACING * 2;
    corridor.add(backdrop);

    const items = garlandItems(pages, fov, aspect, frame);
    corridor.add(
      instanced(pomGeo, pomMat, items.poms, (i) => theme.garland[i % theme.garland.length]),
      instanced(pearlGeo, pearlMat, items.pearls),
      instanced(bellGeo, bellMat, items.bells),
    );

    // gold dust through the whole corridor
    const n = low ? 110 : 240;
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const zTop = DOOR_DIST + 0.8;
    const zBottom = restZ(pages) - VIEW - 0.3;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * VW * 0.62;
      pos[i * 3 + 1] = (Math.random() * 2 - 1) * VH * 0.55;
      pos[i * 3 + 2] = zBottom + Math.random() * (zTop - zBottom);
      phase[i] = Math.random() * Math.PI * 2;
    }
    dust.geometry.dispose();
    dust.geometry = new THREE.BufferGeometry();
    dust.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dust.geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    dustMat.size = 0.028 * (VH / 1.45);

    petals.tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    petals.scale = VH / 1.45;
    sparks.points.material.size = 0.05 * (VH / 1.45);

    built = { aspect, fov, VH, VW, frame, seal: { y: sealY } };
  }

  // ---------- camera rig ----------

  const rig = { z: DOOR_DIST, fovKick: 0, roll: 0 };
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let station = 0;

  function layout(w, h) {
    vw = w;
    vh = h;
    renderer.setSize(vw, vh, false);
    const aspect = vw / vh;
    if (!built || Math.abs(aspect - built.aspect) / built.aspect > 0.02) build(aspect);
    camera.aspect = aspect;
    camera.fov = built.fov + rig.fovKick;
    camera.updateProjectionMatrix();
    return built.frame;
  }

  layout(vw, vh);
  camera.position.set(0, 0, rig.z);
  await renderer.compileAsync(scene, camera);

  // Steps the pixel ratio down if this device can't hold a smooth frame rate.
  const perf = { warm: 0, acc: 0, frames: 0 };
  function adapt(dt) {
    if (perf.warm < 90) {
      perf.warm++;
      return;
    }
    perf.acc += dt;
    perf.frames++;
    if (perf.frames < 90) return;
    const avg = perf.acc / perf.frames;
    perf.acc = 0;
    perf.frames = 0;
    if (avg > 1 / 48 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.25);
      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);
    }
  }

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const k = 1 - Math.exp(-dt * 2.5);
    look.x += (look.tx - look.x) * k;
    look.y += (look.ty - look.y) * k;
    const VH = built.VH;
    let cx = 0;
    let cy = 0;
    if (mode === 'cover') {
      doors.rotation.y = look.x * 0.045 + Math.sin(t * 0.4) * 0.01;
      doors.rotation.x = -look.y * 0.03 + Math.sin(t * 0.33) * 0.006;
    } else if (!reducedMotion) {
      cx = (Math.sin(t * 0.23) * 0.012 + look.x * 0.035) * VH;
      cy = (Math.sin(t * 0.19 + 1) * 0.009 - look.y * 0.025) * VH;
    }
    camera.position.set(cx, cy, rig.z);
    camera.rotation.z = rig.roll;
    const fov = built.fov + rig.fovKick;
    if (Math.abs(fov - camera.fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    // low, raking light so the embossing casts real highlights; it follows the finger/mouse
    key.position.set(cx - 2.4 + look.x * 2, cy + 2.2 - look.y * 1.4, rig.z - 0.4);
    key.target.position.set(cx * 0.5, cy * 0.5, rig.z - 2.4);
    swayUniforms.uTime.value = t;
    dustUniforms.uTime.value = t;
    petals.update(dt, t, rig.z, built.aspect);
    sparks.update(dt);
    onDrift?.(cx / VH, cy / VH);
    adapt(dt);
    renderer.render(scene, camera);
  });

  function wind(peak, dur) {
    gsap.fromTo(swayUniforms.uWind, { value: swayUniforms.uWind.value }, { value: peak, duration: dur * 0.45, ease: 'sine.out', yoyo: true, repeat: 1, overwrite: true });
  }

  function open() {
    const dur = reducedMotion ? 1.2 : 2.0;
    const fly = reducedMotion ? 1.4 : 2.6;
    const s = left.seal.scale.x;
    const sealPos = new THREE.Vector3();
    left.seal.getWorldPosition(sealPos);
    return new Promise((resolve) => {
      const tl = gsap.timeline();
      tl.to([left.seal.scale, right.seal.scale], { x: s * 0.93, y: s * 0.93, duration: 0.14, ease: 'power2.out' })
        .call(() => !reducedMotion && sparks.emit(sealPos.x, sealPos.y, sealPos.z + 0.05, 70, 0.9 * (built.VH / 1.45)))
        .to([left.seal.scale, right.seal.scale], { x: s, y: s, duration: 0.45, ease: 'back.out(3)' })
        .to(doors.rotation, { x: 0, y: 0, duration: 0.6, ease: 'power2.out' }, 0.2)
        .to(left.pivot.rotation, { y: 1.72, duration: dur, ease: 'power2.inOut' }, 0.35)
        .to(right.pivot.rotation, { y: -1.72, duration: dur, ease: 'power2.inOut' }, 0.43)
        .call(() => (mode = 'corridor'), null, 0.4)
        .to(rig, { z: restZ(1), duration: fly, ease: 'power2.inOut' }, 0.75)
        .call(() => !reducedMotion && petals.burst(DOOR_DIST, built.aspect, 0.6, DOOR_DIST - restZ(1) + VIEW - 0.3), null, 0.9)
        .call(resolve, null, 0.75 + fly * 0.68)
        .call(() => (doors.visible = false), null, 0.75 + fly + 0.3);
      if (!reducedMotion) {
        tl.to(rig, { fovKick: 6, duration: fly / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0.75);
        tl.call(() => wind(1, fly), null, 0.8);
      }
      station = 1;
    });
  }

  // Glides to the arch of page k (1-based). Returns the flight time in seconds.
  function goTo(k, dir) {
    const to = restZ(k);
    const hops = Math.abs(k - station);
    station = k;
    const dur = reducedMotion ? 0.6 : Math.min(2.8, 1.25 + 0.45 * hops);
    gsap.to(rig, { z: to, duration: dur, ease: 'power2.inOut', overwrite: 'auto' });
    if (!reducedMotion) {
      gsap.fromTo(rig, { fovKick: 0 }, { fovKick: 5, duration: dur / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 });
      gsap.fromTo(rig, { roll: 0 }, { roll: 0.018 * dir, duration: dur / 2, ease: 'sine.inOut', yoyo: true, repeat: 1 });
      wind(0.8, dur);
    }
    return dur;
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  function sparkle(clientX, clientY) {
    if (reducedMotion) return;
    ndc.set((clientX / vw) * 2 - 1, -(clientY / vh) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    plane.constant = -(mode === 'cover' ? DOOR_T : rig.z - VIEW * 0.75);
    if (ray.ray.intersectPlane(plane, hit)) sparks.emit(hit.x, hit.y, hit.z, 16, 0.35 * (built.VH / 1.45));
  }

  function celebrate() {
    if (reducedMotion) return;
    petals.burst(rig.z, built.aspect, 0.4, 2.6, 0.8);
    const VH = built.VH;
    for (const fx of [-0.3, 0, 0.3]) sparks.emit(fx * VH * built.aspect, 0.3 * VH, rig.z - VIEW * 0.8, 40, 0.7 * (VH / 1.45));
    wind(1, 2);
  }

  return {
    layout,
    open,
    goTo,
    sparkle,
    celebrate,
    setPointer(x, y) {
      look.tx = x;
      look.ty = y;
    },
  };
}
