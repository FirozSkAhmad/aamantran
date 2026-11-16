// The 3D stage: flowers in front of a carved palace doorway, the doors, an open
// courtyard with a reflecting pool, and a freestanding arch with golden lattice gates.
// The scroll timeline moves `state`; this file only draws it.
import * as THREE from 'three';
import { makeDoorLeaf, settleOpenGate, woodenHeadProfile } from './door-depth.js';
import {
  rasterize, archRise, facadeSVG, bayTileSVG, doorSVG, frameGeometry,
  skySVG, floorTileSVG, waterTileSVG, flowerAtlasSVG, FLOWER_CELLS,
} from './art.js';
import { loadPhotoArt, doorPhoto, entranceWithVases, entranceBay, approvedPalace, PALACE_BOTANICALS } from './photo-art.js';

const FOV = 45;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
export const Z0 = 10; // camera at the start
export const Z_END = -6.05; // camera stops on the stone path, facing the gold doorway
// The end view zooms out a touch (a wider lens), so more of the arch's top is in view.
// The camera can't step back: the doorway is right behind it. 1 is no zoom; 1.05 is
// the owner's pick of five levels shown side by side.
const END_ZOOM = 1.05;
const WALK_FROM = 5.1; // where the walk into the courtyard starts (main.js)
const EYE = 0.1;
const FLOOR = -1.6;
const WATER = FLOOR - 0.08;
const DOOR = { hw: 0.95, jamb: 2.2 };
const DOOR_WALL = 0.3;
const DOOR_TURN = 1.85;
const DOOR_VIEW_Z = 6;
const DOOR_FRAME_HALF = 1.38; // keep the carved doorway; the outer flowers can crop
const DOOR_PORTRAIT_HALF = 1.21;
const FACADE_W = 6.5;
const GATE_Z = -11.85;
const GATE_RISE = 0.14;
const GATE_FLOOR = FLOOR + GATE_RISE;
const STAIR_FRONT = -9.55;
// Scale shared by the Royal Courtyard wall and the two photographed gate leaves.
const ROYAL_SCALE = 210;
const GATE_HALF = 405 / (2 * ROYAL_SCALE);
const GATE_H = 731 / ROYAL_SCALE;
const GATE_SPRING = GATE_FLOOR + (731 - 185) / ROYAL_SCALE;
const COURTYARD_FRAME_HALF = 1.59;
const GATE_FRAME_HALF = 1.34; // include the original garland along the arch
const GATE_PORTRAIT_HALF = 1.10;
// Lower edge of the balcony trim, just above the flower garland on the wall scan.
const GATE_FRAME_TOP = GATE_FLOOR + GATE_H + 112 / ROYAL_SCALE;
const POOL_HALF = 2.12;
const PATH_HALF = 0.71;
const POOL_NEAR = -2.8;
const POOL_FAR = -8.95;
const SKY_Z = -45;

function framingForSize(w, h) {
  const aspect = w / h;
  const portrait = w <= 600 && w <= h;
  const shortLandscape = w > h && matchMedia('(pointer: coarse)').matches
    ? 1 - THREE.MathUtils.smoothstep(h, 320, 390) : 0;
  const endLens = THREE.MathUtils.lerp(END_ZOOM, 0.86, shortLandscape);
  // Let the narrowest phones see both sides of the original doorway.
  const distance = Math.max(Z_END - GATE_Z, GATE_HALF / (0.95 * TAN * END_ZOOM * aspect));
  const lensForWidth = (halfWidth) => Math.max(endLens, halfWidth / (distance * TAN * aspect));
  const doorWidth = portrait ? DOOR_PORTRAIT_HALF : DOOR_FRAME_HALF;
  // Ease back the small portrait push on short screens to keep the crown in view.
  const cardZoom = portrait ? 1 + 0.025 * THREE.MathUtils.smoothstep(h, 500, 620) : 1;
  const gateLens = lensForWidth(portrait ? GATE_PORTRAIT_HALF : GATE_FRAME_HALF) / cardZoom;
  const gateHeight = 2 * distance * TAN * gateLens;
  // Fit the palace itself so it is ready when seen through the wooden entrance.
  const palaceScale = portrait ? Math.min(1, gateHeight * aspect / (2 * GATE_FRAME_HALF)) : 1;
  const frameTop = 0.5 - (GATE_FRAME_TOP - EYE) / gateHeight;
  const gateBottom = 0.5 + (EYE - GATE_FLOOR) / gateHeight;
  // Start the portrait view at the arch's own stone cap and keep room for the footer.
  const gateShift = portrait
    ? Math.min(-frameTop, 1 - 104 / h - gateBottom)
    : shortLandscape * 0.086;
  return {
    portrait,
    distance,
    rest: GATE_Z + distance,
    doorLens: THREE.MathUtils.clamp(doorWidth / (DOOR_VIEW_Z * TAN * aspect), 1, Z0 / DOOR_VIEW_Z),
    courtyardLens: lensForWidth(COURTYARD_FRAME_HALF),
    gateLens,
    gateShift,
    palaceScale,
  };
}
function reflectingWater(grain, wall, gold, sky, wallSize) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uGrain: { value: grain },
      uWall: { value: wall },
      uGold: { value: gold },
      uSky: { value: sky },
      uWallSize: { value: wallSize.clone() },
      uWallZ: { value: GATE_Z },
      uWallFoot: { value: GATE_FLOOR },
      uGateSize: { value: new THREE.Vector2(2 * GATE_HALF, GATE_H) },
      uGateClosed: { value: 1 },
      uClock: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWater;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWater = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform sampler2D uGrain;
      uniform sampler2D uWall;
      uniform sampler2D uGold;
      uniform sampler2D uSky;
      uniform vec2 uWallSize;
      uniform vec2 uGateSize;
      uniform float uWallZ;
      uniform float uWallFoot;
      uniform float uGateClosed;
      uniform float uClock;
      varying vec3 vWater;

      float inside(vec2 point) {
        vec2 edges = smoothstep(vec2(0.0), vec2(0.018), point)
          * (1.0 - smoothstep(vec2(0.982), vec2(1.0), point));
        return edges.x * edges.y;
      }

      void main() {
        vec2 p = vWater.xz;
        vec3 viewDir = normalize(cameraPosition - vWater);
        // Small travelling waves distort the reflected building as the camera moves.
        float rippleA = sin(dot(p, vec2(8.3, 16.1)) - uClock * 1.24);
        float rippleB = sin(dot(p, vec2(-13.1, 8.6)) + uClock * 0.93);
        float swell = sin(dot(p, vec2(4.9, 3.8)) + uClock * 0.66);
        vec3 normal = normalize(vec3(0.0031 * rippleA + 0.0015 * swell, 1.0, 0.0037 * rippleB + 0.0015 * swell));
        vec3 ray = reflect(-viewDir, normal);
        vec3 hit = vWater + ray * ((uWallZ - vWater.z) / min(-0.04, ray.z));
        vec3 sky = texture2D(uSky, vec2(0.5 + ray.x * 0.34, 0.23 + ray.y * 0.64)).rgb;
        vec2 wallUv = vec2(0.5 + hit.x / uWallSize.x, (hit.y - uWallFoot) / uWallSize.y);
        vec4 wall = texture2D(uWall, wallUv, 1.05);
        vec3 reflected = mix(sky, wall.rgb, wall.a * inside(wallUv));
        vec2 leafUv = vec2(0.5 + hit.x / uGateSize.x, (hit.y - uWallFoot) / uGateSize.y);
        vec4 leaf = texture2D(uGold, leafUv, 1.05);
        reflected = mix(reflected, leaf.rgb, leaf.a * inside(leafUv) * uGateClosed);
        vec3 lining = texture2D(uGrain, p * vec2(0.49, 0.37) + vec2(uClock * 0.008, 0.0)).rgb;
        lining = mix(vec3(0.045, 0.083, 0.077), lining, 0.44);
        float fresnel = pow(1.0 - clamp(dot(viewDir, normal), 0.0, 1.0), 3.0);
        float edge = smoothstep(0.0, 0.17, min(abs(p.x) - 0.71, 2.12 - abs(p.x)));
        vec3 colour = mix(lining, reflected * vec3(0.92, 0.89, 0.81), 0.30 + 0.60 * fresnel);
        colour *= mix(0.76, 1.0, edge);
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

const seeded = (seed) => {
  let a = seed;
  return () => (a = (a * 16807) % 2147483647) / 2147483647;
};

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

function photoOrPaint(image, fallback, opts) {
  return image ? texture(image, opts) : paint(fallback(), opts);
}

function shadeFloor(material, centerZ) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloorPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorPoint = position.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFloorPoint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float z = ${centerZ.toFixed(3)} - vFloorPoint.y;
        float jambs = smoothstep(0.62, 1.55, abs(vFloorPoint.x));
        float atThreshold = z / 0.65;
        float threshold = exp(-atThreshold * atThreshold) * (0.08 + 0.24 * jambs);
        vec2 bounce = vec2(vFloorPoint.x / 1.8, (z + 2.7) / 4.3);
        float stoneBounce = exp(-dot(bounce, bounce));
        diffuseColor.rgb *= 1.0 - threshold;
        diffuseColor.rgb += vec3(0.075, 0.048, 0.022) * stoneBounce;
      `);
  };
}

function softenCourtyard(material, focus) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCourtyardFocus = focus;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCourtyardFocus;')
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
        diffuseColor *= texture2D(map, vMapUv, uCourtyardFocus);
        #endif
      `);
  };
}

function gardenMaterial(map, focus) {
  const material = new THREE.MeshBasicMaterial({
    map, side: THREE.DoubleSide, transparent: true, alphaTest: 0.025, depthWrite: false,
  });
  if (focus) softenCourtyard(material, focus);
  return material;
}

function poolWalkways(floorTex, width, depth) {
  const sideWidth = (width - 2 * POOL_HALF) / 2;
  const pathTiles = floorTex.clone();
  pathTiles.repeat.set(sideWidth / 0.9, depth / 0.9);
  const pathMaterial = new THREE.MeshBasicMaterial({ map: pathTiles });
  const coping = new THREE.MeshBasicMaterial({ color: '#e2cba8' });
  const centerZ = (POOL_NEAR + POOL_FAR) / 2;
  const group = new THREE.Group();
  const bridgeTiles = floorTex.clone();
  bridgeTiles.repeat.set(2 * PATH_HALF / 0.9, depth / 0.9);
  const bridge = new THREE.Mesh(new THREE.PlaneGeometry(2 * PATH_HALF, depth), new THREE.MeshBasicMaterial({ map: bridgeTiles }));
  bridge.rotation.x = -Math.PI / 2;
  bridge.position.set(0, FLOOR, centerZ);
  group.add(bridge);
  for (const side of [-1, 1]) {
    const path = new THREE.Mesh(new THREE.PlaneGeometry(sideWidth, depth), pathMaterial);
    path.rotation.x = -Math.PI / 2;
    path.position.set(side * (POOL_HALF + sideWidth / 2), FLOOR, centerZ);
    group.add(path);
    for (const x of [PATH_HALF, POOL_HALF]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, depth), coping);
      edge.position.set(side * x, FLOOR - 0.062, centerZ);
      group.add(edge);
    }
  }
  for (const z of [POOL_NEAR, POOL_FAR]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2 * POOL_HALF + 0.12, 0.12, 0.115), coping);
    edge.position.set(0, FLOOR - 0.034, z);
    group.add(edge);
  }
  return group;
}

function gardenApproach(floorTex) {
  const stepTiles = floorTex.clone();
  stepTiles.repeat.set(3, 1);
  const stone = new THREE.MeshBasicMaterial({ map: stepTiles, color: '#dcb997' });
  const tread = new THREE.MeshBasicMaterial({ map: stepTiles, color: '#fff5e5' });
  const edge = new THREE.MeshBasicMaterial({ color: '#e9c798' });
  const group = new THREE.Group();
  const landing = GATE_Z + 0.60;
  const steps = 2;
  const run = (STAIR_FRONT - landing) / steps;
  const floor = floorTex.clone();
  floor.repeat.set(44 / 0.9, (POOL_FAR - GATE_Z) / 0.9);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(44, POOL_FAR - GATE_Z), new THREE.MeshBasicMaterial({ map: floor }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, FLOOR, (POOL_FAR + GATE_Z) / 2);
  group.add(apron);
  for (let i = 0; i < steps; i++) {
    const height = GATE_RISE * (i + 1) / steps;
    const z = STAIR_FRONT - (i + 0.5) * run;
    const step = new THREE.Mesh(new THREE.BoxGeometry(4.58, height, run), [stone, stone, tread, stone, stone, stone]);
    step.position.set(0, FLOOR + height / 2, z);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.027, 0.075), edge);
    lip.position.set(0, FLOOR + height - 0.016, z + run / 2);
    group.add(step, lip);
  }
  const plinthHeight = GATE_RISE - 0.012;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(42, plinthHeight, 1), stone);
  plinth.position.set(0, FLOOR + plinthHeight / 2, GATE_Z + 0.1);
  group.add(plinth);
  const gardenDepth = 17;
  const gardenTiles = floorTex.clone();
  gardenTiles.repeat.set(44 / 0.9, gardenDepth / 0.9);
  const gardenFloor = new THREE.Mesh(new THREE.PlaneGeometry(44, gardenDepth), new THREE.MeshBasicMaterial({ map: gardenTiles }));
  gardenFloor.rotation.x = -Math.PI / 2;
  gardenFloor.position.set(0, GATE_FLOOR, landing - gardenDepth / 2);
  group.add(gardenFloor);
  const trim = new THREE.MeshBasicMaterial({ color: '#d4aa6f' });
  for (const x of [-0.82, 0.82]) {
    const inlay = new THREE.Mesh(new THREE.PlaneGeometry(0.017, 14.7), trim);
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.set(x, GATE_FLOOR + 0.004, GATE_Z - 7.4);
    group.add(inlay);
  }
  return group;
}

function planterShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, 'rgba(105,72,42,.40)');
  shade.addColorStop(0.46, 'rgba(105,72,42,.23)');
  shade.addColorStop(1, 'rgba(105,72,42,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: texture(canvas), transparent: true, depthWrite: false });
}

function gardenBeds(image, focus, aniso) {
  const tiles = texture(image, { aniso });
  const approach = new THREE.Group();
  const innerGarden = new THREE.Group();
  const shade = planterShadow();
  const beds = [
    // Atlas cell, x, z, width and height of each planting or planter.
    [0, 2.04, -3.1, 0.78, 0.89],
    [1, 2.28, -4.3, 1.62, 1.06],
    [2, 2.20, -5.7, 1.48, 0.91],
    [1, 2.30, -7.3, 1.76, 1.11],
    [3, 3.26, -8.8, 1.59, 2.1],
    [0, 2.62, -10.45, 1.02, 1.20],
    [1, 1.51, -17.8, 1.68, 1.18],
    [3, 3.18, -18.1, 1.86, 2.68],
    [2, 4.67, -18.8, 2.26, 1.36],
    [2, 1.77, -20.1, 1.65, 1.10],
    [1, 3.50, -20.6, 2.52, 1.43],
    [3, 5.68, -21.6, 2.44, 3.04],
    [1, 2.12, -22.8, 2.12, 1.32],
    [2, 4.33, -23, 2.38, 1.39],
    [3, 2.94, -24.7, 1.58, 2.12],
  ];
  const geometry = new THREE.PlaneGeometry(1, 1);
  for (let cell = 0; cell < 4; cell++) {
    const map = cell ? tiles.clone() : tiles;
    map.repeat.x = 0.25;
    map.offset.x = cell * 0.25;
    const foreground = gardenMaterial(map);
    const background = gardenMaterial(map, focus);
    const placements = beds.filter(([i]) => i === cell);
    const behindGate = placements.filter(([, , z]) => z < GATE_Z);
    const mesh = new THREE.InstancedMesh(geometry, background, behindGate.length * 2);
    mesh.renderOrder = 1.6;
    const transform = new THREE.Object3D();
    let index = 0;
    for (const [, x, z, w, h] of placements) for (const side of [-1, 1]) {
      const level = z < GATE_Z ? GATE_FLOOR : FLOOR;
      const offPath = z > POOL_FAR ? 0.51 : 0;
      const offset = z < GATE_Z && side < 0 ? 0.22 : 0;
      transform.position.set(side * (x + offPath), level + h / 2 - 0.014, z + offset);
      // InstancedMesh does not support a negative determinant. Use a turn to
      // mirror the planting where the camera sees the other side of the plane.
      transform.scale.set(w, h, 1);
      transform.rotation.y = side < 0 ? Math.PI : 0;
      transform.updateMatrix();
      if (z < GATE_Z) {
        mesh.setMatrixAt(index++, transform.matrix);
      } else {
        // The approach plants are between the viewer and the palace. Draw them
        // after the transparent wall so it cannot paint over their bouquets.
        const plant = new THREE.Mesh(geometry, foreground);
        plant.renderOrder = 2.98;
        plant.position.copy(transform.position);
        plant.scale.copy(transform.scale);
        plant.rotation.copy(transform.rotation);
        approach.add(plant);
        if (cell === 0) {
          const shadow = new THREE.Mesh(geometry, shade);
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.set(plant.position.x, FLOOR + 0.004, plant.position.z);
          shadow.scale.set(w * 0.72, 0.45, 1);
          approach.add(shadow);
        }
      }
    }
    if (behindGate.length) innerGarden.add(mesh);
  }
  return { approach, innerGarden };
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

// The wall occludes this wash, so its stone opening is the only visible outline.
function ivoryTexture(refined) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const grad = refined
    ? g.createLinearGradient(0, 0, 0, c.height)
    : g.createRadialGradient(128, 223, 28, 128, 240, 264);
  if (refined) {
    grad.addColorStop(0, 'rgba(255,252,246,0.87)');
    grad.addColorStop(0.52, 'rgba(255,251,245,0.79)');
    grad.addColorStop(1, 'rgba(249,241,227,0.74)');
  } else {
    grad.addColorStop(0, 'rgba(255,252,246,0.77)');
    grad.addColorStop(0.46, 'rgba(255,250,242,0.67)');
    grad.addColorStop(0.75, 'rgba(252,246,236,0.34)');
    grad.addColorStop(1, 'rgba(250,242,229,0)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const foot = g.createLinearGradient(0, c.height * 0.79, 0, c.height);
  foot.addColorStop(0, '#fff');
  foot.addColorStop(1, 'transparent');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = foot;
  g.fillRect(0, 0, c.width, c.height);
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

// The fixed blooms pass the lens as the camera moves. The welcome still brings
// them into view at their original positions.
function flowerMaterial(map, uniforms) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;\nattribute float aPhase;\nuniform float uIntro;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2( mix( aRect.x, aRect.z, uv.x ), mix( aRect.y, aRect.w, uv.y ) );')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed.xy *= mix( 0.55, 1.0, clamp( uIntro * 1.4 - fract( aPhase ) * 0.4, 0.0, 1.0 ) );`,
      );
  };
  m.customProgramCacheKey = () => 'flower-crisp-photo';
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

// The flowers form the same full border at every screen width. A slight shift
// at the inner edge gives the wooden doorway a little more breathing room.
function flowerLayout(aspect, seed = 7, floorVases = false) {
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
  const halfView = Z0 * TAN;
  const doorHalf = DOOR.hw / halfView;
  const doorTop = (FLOOR + DOOR.jamb + archRise(DOOR.hw) - EYE) / halfView;
  const doorBottom = (FLOOR - EYE) / halfView;
  const screen = (cell, fx, fy, z, size) => {
    const x = fx * aspect;
    const cover = size * COVER[cell];
    const side = doorHalf + cover - Math.abs(x);
    const crown = doorTop + cover - fy;
    const foot = fy - doorBottom + cover;
    const overlap = Math.min(side, crown, foot);
    // At most 1.5% of the viewport height. Keep the original density map
    // so the filler blooms keep their positions and the same random picks.
    const nudge = Math.min(0.03, Math.max(0, overlap) * 0.28);
    const dx = overlap === side ? (x < 0 ? -nudge : nudge) : 0;
    const dy = overlap === side ? 0 : overlap === crown ? nudge : -nudge;
    const hh = (Z0 - z) * TAN;
    items.push({ cell, x: (x + dx) * hh, y: EYE + (fy + dy) * hh, z, size: size * hh, rot: (r() - 0.5) * 1.4, flip: r() < 0.5, phase: r() * 6.28 });
    discs.push({ x, y: fy, r: cover });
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
  // door. Measured in heights of the screen, as the door is. A grid of same-sized
  // daisies filling the gap read as wallpaper, owner's feedback.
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
  // Bougainvillea spills over the wall, with low flowers beside the entrance.
  const wallSpan = Math.max(3.4, Z0 * TAN * aspect * 1.1);
  for (let x = -wallSpan; x < wallSpan; x += 0.32) items.push({ cell: r() < 0.82 ? 'bougainvillea' : 'sprig', x: x + r() * 0.2, y: 2.75 + r() * 0.75, z: 0.08 + r() * 0.3, size: 0.42 + r() * 0.3, rot: (r() - 0.5) * 2, flip: r() < 0.5, phase: r() * 6.28 });
  if (!floorVases) for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) items.push({ cell: pick(bed), x: s * (1.25 + r() * 0.9), y: FLOOR + 0.12 + r() * 0.35, z: 0.25 + r() * 0.5, size: 0.3 + r() * 0.2, rot: (r() - 0.5) * 0.8, flip: r() < 0.5, phase: r() * 6.28 });
  return items;
}

// How far a petal sways either side of its line, as a share of the screen's half-width.
const SWAY = 0.06;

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
  constructor(count, { near = 1.3, far = 4.2, scale = 1, photo } = {}) {
    this.near = near;
    this.far = far;
    this.scale = scale;
    this.minZ = -Infinity; // petals further away than this are let go
    this.fade = 1;
    this.from = 0;
    this.spread = 1.1;
    this.maxSize = 0.036 * scale;
    const s = new THREE.Shape();
    s.moveTo(0, -0.5);
    s.bezierCurveTo(0.45, -0.32, 0.52, 0.28, 0.1, 0.5);
    s.quadraticCurveTo(0, 0.4, -0.1, 0.5);
    s.bezierCurveTo(-0.52, 0.28, -0.45, -0.32, 0, -0.5);
    // Let the photograph set the silhouette. Bow the surface slightly when it flutters.
    const geo = photo ? new THREE.PlaneGeometry(1, 1, 6, 6) : new THREE.ShapeGeometry(s, 14);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getX(i) ** 2 * 0.32);
      uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) + 0.5);
    }
    geo.computeVertexNormals();
    // The photographic texture already contains the petal's dimensional shading.
    // An unlit material keeps its blush colour stable instead of turning burgundy
    // whenever a tumbling face points away from the scene light.
    const material = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide, map: photo ?? petalTexture(), transparent: true, alphaTest: 0.025, depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const colors = photo
      ? ['#fff5f6', '#f7cfd1', '#fffaf4', '#f7dde1', '#ffe4e4']
      : ['#d8213f', '#b8132f', '#f08aa1', '#f7b6c6', '#e8455f'];
    const c = new THREE.Color();
    this.items = [];
    for (let i = 0; i < count; i++) {
      this.mesh.setColorAt(i, c.set(colors[i % colors.length]));
      this.items.push({ live: false, shown: true, pos: new THREE.Vector3(), x0: 0, rot: new THREE.Euler(), spin: new THREE.Vector3(), vy: 0, phase: 0, size: 0 });
    }
    this.o = new THREE.Object3D();
    this.active = 8;
    this.wasActive = false;
  }

  spawn(p, camZ, aspect, top) {
    p.pos.z = camZ - (this.near + Math.random() * this.far); // never right against the lens
    const hh = (camZ - p.pos.z) * TAN;
    // anywhere in the band, either side; it sways about where it starts by SWAY at most,
    // so a petal kept off the words stays off them
    const from = Math.min(this.spread, this.from > 0 ? this.from + SWAY : 0);
    p.x0 = (Math.random() < 0.5 ? -1 : 1) * (from + Math.random() * (this.spread - from)) * hh * aspect;
    p.pos.x = p.x0;
    p.pos.y = EYE + hh * (top ? 1.05 + Math.random() * 0.3 : 0.25 + Math.random() * 0.65);
    p.vy = hh * (0.30 + Math.random() * 0.28);
    p.phase = Math.random() * 6.28;
    p.rot.set(0, 0, Math.random() * 6.28);
    p.spin.set(0.9 + Math.random() * 0.9, 1 + Math.random() * 1.1, (Math.random() - 0.5) * 0.95);
    p.size = 2 * hh * (0.019 + Math.random() * 0.017) * this.scale;
    p.live = true;
  }

  // fade: 1 normally; towards 0 the petals in the air shrink away and no new ones fall
  update(dt, t, camZ, aspect, fade = 1) {
    const o = this.o;
    this.fade = fade;
    if (fade < 0.02) this.active = 0;
    const starting = !this.wasActive && this.active > 0;
    this.wasActive = this.active > 0;
    this.items.forEach((p, i) => {
      if (!p.live) {
        // a shower (most of the petals in play) refills quickly; a few drifting ones slowly
        const firstPetal = starting && i < 3;
        const nextPetal = Math.random() < dt * (this.active > this.items.length * 0.5 ? 3.4 : 1.5);
        if (i < this.active && (firstPetal || nextPetal)) this.spawn(p, camZ, aspect, !firstPetal);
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
      p.rot.x = Math.sin(t * p.spin.x + p.phase) * 0.72;
      p.rot.y = Math.cos(t * p.spin.y + p.phase) * 0.83;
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

// progress(0…1) is told as each picture goes up to the graphics chip
export async function createStage(canvas, { tier, reducedMotion, size, front: frontCanvas, progress }) {
  const low = tier === 'low';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
  const ratioLimit = (w, h) => {
    const budget = Math.sqrt((low ? 2600000 : 4600000) / (w * h));
    return Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2.5, Math.max(1, budget));
  };
  let dpr = ratioLimit(size.w, size.h);
  // Match the light and highlight rolloff across the doors, garden, reflections and petals.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(dpr);
  renderer.setClearColor('#b3dbef');
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const maxTex = Math.min(4096, renderer.capabilities.maxTextureSize);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#f3e6d6', 22, 80);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 120);
  const palace = new THREE.Group();
  const goldenGate = new THREE.Group();
  palace.add(goldenGate);
  scene.add(palace);
  const sun = new THREE.DirectionalLight(0xfff2e0, 1.4);
  sun.position.set(-2, 4, 3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9b38c, 1.7), sun);

  const state = { camZ: Z0, lift: 0.7, intro: 0, doors: 0, glow: 0, jali: 0, shower: 0, card: 0 };
  let ivory = null;
  const uniforms = { uIntro: { value: 0 } };
  const focus = { value: 0 };
  const photo = await loadPhotoArt({ detailedFlowers: !low });
  if (photo.entrance && photo.bay && photo['niche-vases']) {
    photo.entrance = entranceWithVases(photo.entrance, photo['niche-vases']);
    photo.bay = entranceBay(photo.entrance, photo.bay);
  }
  if (!(photo.refinedWall || photo.royalWallDetail || photo.royalWall) || !photo.royalLeaves || !photo.royalPavilion) {
    throw new Error('Royal Courtyard artwork could not load. Refresh to retry.');
  }
  const wall = photo.refinedWall ?? photo.royalWallDetail ?? approvedPalace(photo['royalWall-six-domes'], photo.royalWall,
    Math.round(2 * GATE_HALF * ROYAL_SCALE), Math.round(GATE_H * ROYAL_SCALE));
  // The new wash extends behind the stone on all sides. Only the wall texture
  // defines its edge. The older painted wash still matches the older wall.
  const refined = Boolean(photo.refinedWall);
  const ivoryMap = !refined && photo.royalWallDetail && photo.cardWash
    ? texture(photo.cardWash, { aniso }) : ivoryTexture(refined);
  const wallScan = texture(wall, { aniso });
  const goldScan = texture(photo.royalLeaves, { aniso });
  const wallSize = new THREE.Vector2(wall.width / ROYAL_SCALE, wall.height / ROYAL_SCALE);
  // Load the close artwork during the entrance. It only supplies surface detail;
  // the original wall still defines the doorway and the moving gate's occlusion.
  photo.wallBotanicals?.then((image) => {
    if (!image || image.width > maxTex || image.height > maxTex) return;
    const { left, top, right, bottom } = PALACE_BOTANICALS;
    const map = texture(image, { aniso });
    const material = new THREE.MeshBasicMaterial({
      map, transparent: true, alphaTest: 0.01, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -1,
    });
    const surface = new THREE.PlaneGeometry((right - left) / ROYAL_SCALE, (bottom - top) / ROYAL_SCALE);
    const detail = new THREE.Mesh(surface, material);
    detail.position.set(
      ((left + right) / 2 - wall.width / 2) / ROYAL_SCALE,
      GATE_FLOOR + (wall.height - (top + bottom) / 2) / ROYAL_SCALE,
      GATE_Z,
    );
    detail.renderOrder = 2.951;
    renderer.initTexture(map);
    palace.add(detail);
  });

  // size-independent pieces
  const [sky, floorTex, waterTex, atlas] = await Promise.all([
    photoOrPaint(photo.sky, skySVG),
    photoOrPaint(photo.floor, floorTileSVG, { repeat: true, aniso }),
    photoOrPaint(photo.water, waterTileSVG, { repeat: true, aniso }),
    // the opening flowers fill the screen, so capable devices get a sharper sheet
    photoOrPaint(photo.flowers, () => flowerAtlasSVG(low ? 2048 : (navigator.deviceMemory ?? 8) >= 6 ? Math.min(4096, maxTex) : 2048), { aniso }),
  ]);
  // wide enough that the open courtyard never shows its edge, horizon three quarters down
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 52), new THREE.MeshBasicMaterial({ map: sky, fog: false }));
  skyMesh.position.set(0, EYE + 0.75 * 52 - 26, SKY_Z);
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(44, 12 - POOL_NEAR), new THREE.MeshBasicMaterial({ map: floorTex }));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, FLOOR, (12 + POOL_NEAR) / 2);
  if (photo.floor) shadeFloor(floorMesh.material, floorMesh.position.z);
  floorTex.repeat.set(44 / 0.9, (12 - POOL_NEAR) / 0.9);
  const poolDepth = POOL_NEAR - POOL_FAR;
  const waterPaint = reflectingWater(waterTex, wallScan, goldScan, sky, wallSize);
  const channel = new THREE.PlaneGeometry(POOL_HALF - PATH_HALF, poolDepth);
  for (const side of [-1, 1]) {
    const water = new THREE.Mesh(channel, waterPaint);
    water.rotation.x = -Math.PI / 2;
    water.position.set(side * (POOL_HALF + PATH_HALF) / 2, WATER, (POOL_NEAR + POOL_FAR) / 2);
    scene.add(water);
  }
  const walkways = poolWalkways(floorTex, 44, poolDepth);
  const approach = gardenApproach(floorTex);
  const flowerMat = flowerMaterial(atlas, uniforms);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  glow.position.set(0, 0.2, -0.75); // behind the doors, which stand at the far end of the doorway
  const petalPhoto = photo.petal ? texture(photo.petal) : undefined;
  const petals = new Petals(17, { photo: petalPhoto });
  scene.add(skyMesh, floorMesh, walkways, glow);
  palace.add(approach, petals.mesh);
  if (photo.garden) {
    const beds = gardenBeds(photo.garden, focus, aniso);
    scene.add(beds.approach);
    palace.add(beds.innerGarden);
  }
  const pavilionPaint = gardenMaterial(texture(photo.royalPavilion, { aniso }), focus);
  const pavilionW = photo.royalPavilion.width * 5.45 / 392;
  const pavilionH = pavilionW * photo.royalPavilion.height / photo.royalPavilion.width;
  const pavilion = new THREE.Mesh(new THREE.PlaneGeometry(pavilionW, pavilionH), pavilionPaint);
  pavilion.position.set(0, GATE_FLOOR + pavilionH / 2, -23.65);
  pavilion.renderOrder = 1.4;
  palace.add(pavilion);
  if (photo.gardenBackdrop) {
    const backdropPaint = gardenMaterial(texture(photo.gardenBackdrop, { aniso }), focus);
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(30, 9.2), backdropPaint);
    backdrop.position.set(0, GATE_FLOOR + 4.6, -25.7);
    backdrop.renderOrder = 1.2;
    palace.add(backdrop);
  }
  petals.mesh.renderOrder = 4; // petals drift in front of the ivory, not behind it

  // Beside the words, the petals fall in front of the card: a second, see-through layer
  // above it draws only them, with the same camera and light. (Over the words they fall
  // in the scene, under the words: see bands().)
  let fx = null;
  // (older phones keep to one 3D layer: their petals all fall behind the card)
  if (frontCanvas && !reducedMotion && !low) {
    const r = new THREE.WebGLRenderer({ canvas: frontCanvas, alpha: true, antialias: !low });
    r.toneMapping = renderer.toneMapping;
    r.toneMappingExposure = renderer.toneMappingExposure;
    r.setPixelRatio(dpr);
    r.setClearColor(0x000000, 0);
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0xd9b38c, 1.7), sun.clone());
    // the finale's petals either side of the words, between the guest and the card
    const near = new Petals(10, { near: 0.68, far: 1.25, scale: 0.94, photo: petalPhoto });
    s.add(near.mesh);
    fx = { r, s, near, drawn: false };
  }

  // size-dependent pieces, rebuilt when the screen shape changes a lot
  const entrance = new THREE.Group();
  scene.add(entrance);
  const doors = { left: null, right: null };
  const jali = { left: null, right: null };
  let built = null;

  async function build(w, h, view = framingForSize(w, h)) {
    const aspect = w / h;
    const px = h * dpr;
    const top = EYE + Z0 * TAN * 1.12;
    const kFacade = Math.min((px / (2 * 5.2 * TAN)) * 0.9, maxTex / FACADE_W, maxTex / (top - FLOOR));
    const doorRise = archRise(DOOR.hw);
    const sideW = Math.max(0, Z0 * TAN * aspect * 1.2 - FACADE_W / 2);
    // Keep the detail in the wood carving when the camera passes close to it.
    const doorHeight = DOOR.jamb + doorRise;
    const way = frameGeometry({ hw: DOOR.hw, floor: FLOOR, spring: FLOOR + DOOR.jamb, band: 0.3, lobes: 4 }).opening
      .map(([x, y]) => [x, y <= FLOOR + 1e-6 ? FLOOR - 0.03 : y]);
    const head = woodenHeadProfile(way, {
      width: DOOR.hw, floor: FLOOR, eye: EYE, hingeZ: -DOOR_WALL - 0.02,
      cameras: [WALK_FROM, DOOR_VIEW_Z], angle: DOOR_TURN,
    });
    const kDoor = !low && photo.doors
      ? Math.min(maxTex / doorHeight, Math.max(kFacade * 1.3, photo.doors.height / doorHeight))
      : kFacade * 1.3;
    const renderDoor = async (side) => {
      const art = doorSVG({ hw: DOOR.hw, rise: doorRise, spring: DOOR.jamb, k: kDoor, side });
      if (!photo.doors) return { map: await paint(art, { aniso }), height: doorHeight };
      const skin = await doorPhoto(photo.doors, art, side, doorHeight, head);
      return { map: texture(skin.canvas, { aniso }), height: skin.height };
    };

    const [facade, bay, doorL, doorR] = await Promise.all([
      photoOrPaint(photo.entrance, () => facadeSVG({ PW: FACADE_W, floor: FLOOR, top, k: kFacade, door: { hw: DOOR.hw, spring: FLOOR + DOOR.jamb } }), { aniso }),
      sideW > 0 ? photoOrPaint(photo.bay, () => bayTileSVG({ floor: FLOOR, top, k: kFacade * 0.7 }), { repeat: true, aniso }) : null,
      renderDoor(-1),
      renderDoor(1),
    ]);

    for (const group of [entrance, goldenGate]) {
      group.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          if (!m || m === flowerMat) continue; // the flower atlas is shared and kept
          if (m.map !== ivoryMap) m.map?.dispose();
          m.dispose();
        }
      });
      group.clear();
    }

    const front = new THREE.Mesh(new THREE.PlaneGeometry(FACADE_W, top - FLOOR),
      cutout(facade, { alphaTest: 0.025, alphaToCoverage: false, transparent: true }));
    front.position.set(0, (top + FLOOR) / 2, 0);
    front.renderOrder = 2.1;
    entrance.add(front);
    if (photo['floor-vase']) {
      const image = photo['floor-vase'];
      const height = 1.35;
      const width = height * image.width / image.height;
      const map = texture(image, { aniso });
      for (const side of [-1, 1]) {
        const vase = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
          new THREE.MeshBasicMaterial({ map: map.clone(), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        vase.position.set(side * 1.52, FLOOR + height / 2 - 0.025, 0.22);
        vase.scale.x = side;
        vase.renderOrder = 2.2;
        entrance.add(vase);
      }
    }
    if (sideW > 0) {
      for (const s of [-1, 1]) {
        const t = s < 0 ? bay : bay.clone();
        t.repeat.set(sideW / 1.3, 1);
        t.needsUpdate = true;
        const side = new THREE.Mesh(new THREE.PlaneGeometry(sideW, top - FLOOR), new THREE.MeshBasicMaterial({ map: t }));
        side.position.set(s * (FACADE_W / 2 + sideW / 2), (top + FLOOR) / 2, 0);
        side.scale.x = s;
        entrance.add(side);
      }
    }
    doors.left = makeDoorLeaf(doorL.map, DOOR.hw, doorL.height, -1);
    doors.right = makeDoorLeaf(doorR.map, DOOR.hw, doorR.height, 1);
    // The timber pivots at the back of the stone passage.
    doors.left.position.set(-DOOR.hw, FLOOR, -DOOR_WALL - 0.02);
    doors.right.position.set(DOOR.hw, FLOOR, -DOOR_WALL - 0.02);
    const reveal = new THREE.Shape([
      new THREE.Vector2(-DOOR.hw - 0.5, FLOOR - 0.05), new THREE.Vector2(DOOR.hw + 0.5, FLOOR - 0.05),
      new THREE.Vector2(DOOR.hw + 0.5, FLOOR + DOOR.jamb + doorRise + 0.5), new THREE.Vector2(-DOOR.hw - 0.5, FLOOR + DOOR.jamb + doorRise + 0.5),
    ]);
    // Let the inner stone lap under the painted lip. The small overlap keeps
    // light from the courtyard from showing through the join between surfaces.
    reveal.holes.push(new THREE.Path(way.map(([x, y]) => new THREE.Vector2(
      x * 0.991, y - 0.012 * THREE.MathUtils.smoothstep(y, FLOOR, FLOOR + DOOR.jamb),
    ))));
    const passageMaterial = photo.stone
      ? new THREE.MeshBasicMaterial({ color: '#d5bea5', map: texture(photo.stone, { repeat: true, aniso }) })
      : new THREE.MeshLambertMaterial({ color: '#e2b386' });
    const passage = new THREE.Mesh(creased(new THREE.ExtrudeGeometry(reveal, { depth: DOOR_WALL, bevelEnabled: false, curveSegments: 4 })), passageMaterial);
    passage.position.z = -DOOR_WALL - 0.01;

    const frontZ = GATE_Z - 0.016;
    const leftGold = goldScan.clone();
    const rightGold = goldScan.clone();
    leftGold.repeat.x = rightGold.repeat.x = 0.5;
    rightGold.offset.x = 0.5;
    // Seat the closed gate just behind the stone lip, where the overlap closes
    // the seam. As the leaves swing outward they clear the lip and pass in front.
    jali.left = makeDoorLeaf(leftGold, GATE_HALF, GATE_H, -1, { golden: true, lattice: photo.lattice });
    jali.right = makeDoorLeaf(rightGold, GATE_HALF, GATE_H, 1, { golden: true, lattice: photo.lattice });
    jali.left.renderOrder = jali.right.renderOrder = 2.94;
    jali.left.position.set(-GATE_HALF, GATE_FLOOR, frontZ);
    jali.right.position.set(GATE_HALF, GATE_FLOOR, frontZ);

    // Behind the masonry on all three sides. Only the stone shapes the opening.
    const washHeight = GATE_H * 1.09;
    const fill = new THREE.PlaneGeometry(2.56 * GATE_HALF, washHeight);
    ivory = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ map: ivoryMap, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    ivory.position.set(0, GATE_FLOOR + washHeight / 2, GATE_Z - 0.025);
    ivory.renderOrder = 2.9;

    // Blend the carved edge over the garden and card without a second outline.
    const palaceWall = new THREE.Mesh(new THREE.PlaneGeometry(wallSize.x, wallSize.y), cutout(wallScan.clone(), { alphaTest: 0.02, alphaToCoverage: false, transparent: true }));
    palaceWall.renderOrder = 2.95;
    palaceWall.position.set(0, GATE_FLOOR + wallSize.y / 2, GATE_Z);
    const flowers = flowerMesh(flowerLayout(aspect, 7, Boolean(photo['floor-vase'])), atlas, flowerMat);
    flowers.renderOrder = 3;
    entrance.add(doors.left, doors.right, passage, flowers);
    goldenGate.add(ivory, jali.left, jali.right, palaceWall);
    built = { flowerAspect: aspect, frontZ };
    resize(w, h, view);
    // Upload every picture now, so nothing hitches the first time it comes into view. One
    // at a time, with a breath between: all at once took the page a second or more (on a
    // phone, nearer four) in which nothing could draw, and the curtain's rings stood still
    // half-drawn (owner's report). Each one uploaded moves the rings on.
    const maps = new Set();
    scene.traverse((o) => [o.material].flat().forEach((m) => m?.map && maps.add(m.map)));
    let sent = 0;
    for (const map of maps) {
      renderer.initTexture(map);
      progress?.(++sent / maps.size);
      // (a frame, or a moment in a hidden tab, where frames never come)
      await new Promise((r) => {
        requestAnimationFrame(r);
        setTimeout(r, 60);
      });
    }
  }

  // Every letter of the invitation stays readable: over the words the petals fall
  // behind them (the scene's petals, drawn under the words), and only to either side of
  // the words, over the garland and the pillars, in front (the front layer). `words` is
  // how far the words reach from the middle, as a share of the screen's half-width; the
  // petals' own shares are in the unzoomed view, so use the horizontal lens scale.
  let words = 0.6;
  function bands() {
    const clear = Math.min(built.spread, words * built.view.gateLens);
    petals.from = 0;
    petals.spread = fx ? clear : built.spread;
    if (fx) {
      // Leave room for the whole petal, including its drift, on either side of the lettering.
      fx.near.from = clear + Math.SQRT2 * fx.near.maxSize / built.petalAspect;
      fx.near.spread = Math.max(built.spread, fx.near.from + SWAY);
    }
    built.clear = clear;
  }

  function resize(w, h, view) {
    const aspect = w / h;
    const petalAspect = aspect / view.palaceScale;
    Object.assign(built, { aspect, petalAspect, view, w, h });
    palace.scale.x = view.palaceScale;
    if (fx) fx.near.mesh.scale.x = view.palaceScale;
    waterPaint.uniforms.uWallSize.value.x = wallSize.x * view.palaceScale;
    waterPaint.uniforms.uGateSize.value.x = 2 * GATE_HALF * view.palaceScale;
    jali.open = Math.atan2(view.rest - built.frontZ, GATE_HALF);
    // The petals fall on the card and its garland, in shares of the unzoomed view.
    built.spread = Math.min(view.gateLens, (GATE_HALF + 0.07) / (view.distance * TAN * petalAspect));
    bands();
    const ratio = Math.min(dpr, ratioLimit(w, h));
    if (ratio < dpr) {
      dpr = ratio;
      renderer.setPixelRatio(dpr);
      fx?.r.setPixelRatio(dpr);
    }
    renderer.setSize(w, h, false);
    fx?.r.setSize(w, h, false);
    camera.aspect = aspect;
    camera.clearViewOffset();
  }

  await build(size.w, size.h);
  camera.position.set(0, EYE, Z0 + state.lift);
  await renderer.compileAsync(scene, camera);
  if (fx) await fx.r.compileAsync(fx.s, camera);

  // The gold doorway at the end, in screen coordinates.
  function openingBox() {
    const halfH = built.view.distance * TAN * built.view.gateLens;
    const sx = (x) => 0.5 + x * built.view.palaceScale / (2 * halfH * built.aspect);
    const sy = (y) => 0.5 - (y - EYE) / (2 * halfH) + built.view.gateShift;
    return { left: sx(-GATE_HALF), right: sx(GATE_HALF), apex: sy(GATE_FLOOR + GATE_H),
      spring: sy(GATE_SPRING), bottom: sy(GATE_FLOOR) };
  }

  const clock = new THREE.Clock();
  const perf = { warm: 0, acc: 0, n: 0, spike: false, slow: 0 };
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const walked = Math.min(1, Math.max(0, (WALK_FROM - state.camZ) / (WALK_FROM - Z_END)));
    const camZ = state.camZ + (built.view.rest - Z_END) * walked + state.lift;
    camera.position.set(0, EYE, camZ);
    // Keep the first floral composition and let each doorway fill the portrait
    // frame on approach. The camera position stays on its path.
    const view = built.view;
    // Interpolate the apparent distance to the wood so the frame keeps growing
    // towards the first stop, even on a phone that needs a much wider lens there.
    const entranceZ = Math.max(state.camZ, DOOR_VIEW_Z);
    const approach = (Z0 - entranceZ) / (Z0 - DOOR_VIEW_Z);
    const doorLens = 1 + (view.doorLens - 1) * approach * DOOR_VIEW_Z / entranceZ;
    const framing = walked * walked * (3 - 2 * walked);
    // Leave room for the palace reveal before tightening onto the floral arch.
    const courtyardLens = THREE.MathUtils.lerp(doorLens, view.courtyardLens, framing);
    const gateApproach = THREE.MathUtils.smoothstep(walked, 0.65, 1);
    const lens = THREE.MathUtils.lerp(courtyardLens, view.gateLens, gateApproach);
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(TAN * lens));
    const offsetY = -built.h * view.gateShift * (view.portrait ? gateApproach : framing);
    const currentOffset = camera.view?.enabled ? camera.view.offsetY : 0;
    if (Math.abs(camera.fov - fov) > 1e-4 || Math.abs(currentOffset - offsetY) > 0.01) {
      camera.fov = fov;
      if (offsetY) camera.setViewOffset(built.w, built.h, 0, offsetY, built.w, built.h);
      else camera.clearViewOffset();
    }
    focus.value = state.card * 0.22;
    if (!reducedMotion) waterPaint.uniforms.uClock.value = t;
    waterPaint.uniforms.uGateClosed.value = 1 - state.jali;
    uniforms.uIntro.value = state.intro;
    const open = state.doors * DOOR_TURN;
    if (doors.left) {
      doors.left.rotation.y = open;
      doors.right.rotation.y = -open;
      // The free edge of each leaf swings toward the viewer.
      jali.left.rotation.y = -state.jali * jali.open;
      jali.right.rotation.y = state.jali * jali.open;
      settleOpenGate(jali.left, state.jali);
      settleOpenGate(jali.right, state.jali);
    }
    glow.material.opacity = state.glow * 0.42;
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
    // Petals belong to the card: none fall on the way in, the shower starts as the card
    // appears, and if the guest scrolls back out the petals in the air shrink away with
    // the card.
    // Each layer's share of the shower follows the width of its band, so the shower is as
    // dense across the words as beside them.
    const middle = fx ? built.clear / built.spread : 1;
    if (reducedMotion) petals.active = 0;
    else petals.active = Math.round(state.shower * (fx ? petals.items.length * middle : 12));
    petals.update(dt, t, camZ, built.petalAspect, state.card);
    renderer.render(scene, camera);
    if (fx) {
      fx.near.active = Math.round(state.shower * fx.near.items.length * (1 - middle));
      fx.near.update(dt, t, camZ, built.petalAspect, state.card);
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
    doorThreshold() {
      return 0.5 + (EYE - FLOOR) / (2 * DOOR_VIEW_Z * TAN * built.view.doorLens);
    },
    // for the visual checks: how many petals are in sight, and how many of the scene's
    // are behind the arch's front face (always 0)
    petalCount() {
      const seen = (set) => set.items.filter((p) => p.live && set.fade > 0.01);
      // where a petal is across the screen, as a share of the half-width (0 centre, 1 edge)
      const across = (p) => Math.abs(p.pos.x) / ((camera.position.z - p.pos.z) * TAN * built.petalAspect);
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
      const view = framingForSize(w, h);
      if (Math.abs(w / h - built.flowerAspect) / built.flowerAspect > 0.08) await build(w, h, view);
      else resize(w, h, view);
    },
  };
}
