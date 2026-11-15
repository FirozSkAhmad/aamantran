import * as THREE from 'three';

const WOOD = {
  depth: 0.16, bevel: 0.017, color: '#734727',
  specular: '#493827', gloss: 22, reflection: 0.028, relief: 0.019,
};
const GOLD = {
  depth: 0.066, bevel: 0.008, color: '#ad752e',
  specular: '#d8ac68', gloss: 46, reflection: 0.065, relief: 0.005,
};

// Fit the hidden top of each wooden leaf to the visible arch throughout its
// inward swing. A point on the leaf is farther from the camera than the stone,
// so the same screen height needs more timber once the door starts turning.
export function woodenHeadProfile(opening, { width, floor, eye, hingeZ, cameras, angle }) {
  const divisions = 128;
  const arch = Array.from({ length: divisions + 1 }, (_, i) => {
    const x = width * i / divisions;
    let top = floor;
    for (let j = 1; j < opening.length; j++) {
      const [ax, ay] = opening[j - 1];
      const [bx, by] = opening[j];
      if (x < Math.min(ax, bx) || x > Math.max(ax, bx)) continue;
      const y = ax === bx ? Math.max(ay, by) : THREE.MathUtils.lerp(ay, by, (x - ax) / (bx - ax));
      top = Math.max(top, y);
    }
    return top;
  });
  const sample = (x) => {
    const column = THREE.MathUtils.clamp(Math.abs(x) * divisions / width, 0, divisions);
    const lo = Math.min(divisions - 1, Math.floor(column));
    return THREE.MathUtils.lerp(arch[lo], arch[lo + 1], column - lo);
  };

  let last = 0;
  return Array.from({ length: 97 }, (_, i) => {
    const reach = width * i / 96;
    let head = last;
    for (let j = 0; j <= 48; j++) {
      const turn = angle * j / 48;
      const x = width - reach * Math.cos(turn);
      const z = hingeZ - reach * Math.sin(turn);
      for (const cameraZ of cameras) {
        const ratio = cameraZ / (cameraZ - z);
        const projectedX = x * ratio;
        if (projectedX > width) continue;
        const required = eye - floor + (sample(projectedX) - eye) / ratio;
        head = Math.max(head, required + 0.055);
      }
    }
    last = head;
    return head;
  });
}

function simplify(points, tolerance) {
  const first = points[0];
  const last = points.at(-1);
  const line = last.clone().sub(first);
  const lengthSq = line.lengthSq();
  let farthest = tolerance * tolerance;
  let split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const offset = points[i].clone().sub(first);
    const t = lengthSq ? THREE.MathUtils.clamp(offset.dot(line) / lengthSq, 0, 1) : 0;
    const distance = offset.addScaledVector(line, -t).lengthSq();
    if (distance > farthest) {
      split = i;
      farthest = distance;
    }
  }
  if (!split) return [first, last];
  return simplify(points.slice(0, split + 1), tolerance).slice(0, -1)
    .concat(simplify(points.slice(split), tolerance));
}

// Measure in world units so the setback is the same on the arch and stiles.
function insetField(pixels, cols, rows, width, height) {
  const values = new Float32Array(cols * rows);
  const dx = width / cols;
  const dy = height / rows;
  const diagonal = Math.hypot(dx, dy);
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const i = row * cols + col;
    const boundary = !row || row === rows - 1 || !col || col === cols - 1;
    values[i] = boundary || pixels[4 * i + 3] < 128 ? 0 : 10;
  }
  for (let row = 1; row < rows - 1; row++) for (let col = 1; col < cols - 1; col++) {
    const i = row * cols + col;
    values[i] = Math.min(values[i], values[i - 1] + dx, values[i - cols] + dy,
      values[i - cols - 1] + diagonal, values[i - cols + 1] + diagonal);
  }
  for (let row = rows - 2; row > 0; row--) for (let col = cols - 2; col > 0; col--) {
    const i = row * cols + col;
    values[i] = Math.min(values[i], values[i + 1] + dx, values[i + cols] + dy,
      values[i + cols - 1] + diagonal, values[i + cols + 1] + diagonal);
  }
  return values;
}

function leafOutline(map, width, height, inset = 0) {
  // Derive the shaped panel from the same alpha as its photograph. Gold leaves
  // each read one half of the shared gate texture, like their face material.
  const cols = 176;
  const rows = 416;
  const canvas = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = map.image;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, image.width * map.offset.x, 0, image.width * map.repeat.x, image.height,
    0, 0, cols, rows);
  const pixels = ctx.getImageData(0, 0, cols, rows).data;
  const left = [];
  const right = [];
  const field = inset ? insetField(pixels, cols, rows, width, height) : null;
  const cutoff = field ? inset : 128;
  for (let row = 0; row < rows; row++) {
    const sample = (col) => field ? field[row * cols + col] : pixels[4 * (row * cols + col) + 3];
    let a = 0;
    let b = cols - 1;
    while (a < cols && sample(a) < cutoff) a++;
    if (a === cols) continue;
    while (b > a && sample(b) < cutoff) b--;
    const x0 = a ? a - 0.5 + (cutoff - sample(a - 1)) / (sample(a) - sample(a - 1)) : 0;
    const x1 = b < cols - 1 ? b + 0.5 + (sample(b) - cutoff) / (sample(b) - sample(b + 1)) : cols;
    const y = row === rows - 1 ? 0 : height * (1 - (row + 0.5) / rows);
    left.push(new THREE.Vector2(x0 * width / cols, y));
    right.push(new THREE.Vector2(x1 * width / cols, y));
  }
  const outline = left.length > 1
    ? simplify(left, 0.0025).concat(simplify(right, 0.0025).reverse())
    : [new THREE.Vector2(0, height), new THREE.Vector2(0, 0), new THREE.Vector2(width, 0), new THREE.Vector2(width, height)];
  return new THREE.Shape(outline);
}

function faceMaterial(map, finish, golden) {
  const material = new THREE.MeshBasicMaterial({
    map, alphaTest: golden ? 0.02 : 0.5, alphaToCoverage: !golden, transparent: golden,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafReflection = { value: finish.reflection };
    shader.uniforms.uLeafRelief = { value: finish.relief };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafNormal;\nvarying vec3 vLeafPosition;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLeafNormal = normalize(normalMatrix * normal); vLeafPosition = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLeafNormal;\nvarying vec3 vLeafPosition;\nuniform float uLeafReflection;\nuniform float uLeafRelief;')
      .replace('#include <map_fragment>', [
        '#include <map_fragment>',
        // The bright faces of the carving act as a small height signal. Vary
        // the normal in view space so the relief responds to the swing.
        'vec3 flatNormal = normalize(vLeafNormal);',
        'vec3 across = dFdx(vLeafPosition);',
        'vec3 upwards = dFdy(vLeafPosition);',
        'vec3 alongX = cross(upwards, flatNormal);',
        'vec3 alongY = cross(flatNormal, across);',
        'float area = dot(across, alongX);',
        'float relief = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));',
        'vec3 slope = dFdx(relief) * alongX + dFdy(relief) * alongY;',
        'vec3 carved = normalize(flatNormal - uLeafRelief * sign(area) * slope / max(abs(area), 0.00001));',
        'float light = max(0.0, dot(carved, normalize(vec3(-0.42, 0.35, 0.84))));',
        // Keep the closed artwork close to its original exposure. As the leaf
        // turns, its face catches less of that light and the bevel catches more.
        'diffuseColor.rgb *= 0.89 + 0.132 * light;',
        'diffuseColor.rgb += vec3(1.0, 0.61, 0.25) * uLeafReflection * pow(light, 6.0) * diffuseColor.rgb;',
      ].join('\n'));
  };
  material.customProgramCacheKey = () => 'palace-directional-leaf';
  return material;
}

function edgeMaterial(finish, golden) {
  const material = new THREE.MeshPhongMaterial({
    color: finish.color,
    specular: finish.specular,
    shininess: finish.gloss,
    transparent: golden,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vJoinery;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJoinery = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vJoinery;')
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        golden
          ? 'diffuseColor.rgb *= 0.91 + 0.11 * sin(vJoinery.z * 150.0 + sin(vJoinery.y * 7.0));'
          : 'diffuseColor.rgb *= 0.84 + 0.10 * sin(vJoinery.z * 112.0 + sin(vJoinery.y * 8.0 + vJoinery.x * 17.0)) + 0.06 * sin(vJoinery.z * 305.0 + vJoinery.y * 6.0);',
      ].join('\n'));
  };
  material.customProgramCacheKey = () => golden ? 'palace-cast-brass-edge' : 'palace-wood-grain-edge';
  return material;
}

function timberContactShadow(width, depth, side) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 32 });
  const ctx = canvas.getContext('2d');
  const shade = ctx.createLinearGradient(0, 0, 0, 32);
  shade.addColorStop(0, 'rgba(101,60,30,0)');
  shade.addColorStop(0.49, 'rgba(101,60,30,.46)');
  shade.addColorStop(1, 'rgba(101,60,30,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 128, 32);
  ctx.globalCompositeOperation = 'destination-in';
  const ends = ctx.createLinearGradient(0, 0, 128, 0);
  ends.addColorStop(0, 'transparent');
  ends.addColorStop(0.12, '#fff');
  ends.addColorStop(0.87, '#fff');
  ends.addColorStop(1, 'transparent');
  ctx.fillStyle = ends;
  ctx.fillRect(0, 0, 128, 32);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(width + 0.13, depth + 0.21);
  geometry.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
  }));
  shadow.position.set(-side * width / 2, 0.004, -depth * 0.48);
  shadow.renderOrder = 1.8;
  return shadow;
}

function extrudedLeaf(shape, width, height, side, depth, bevel, front = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    // The widest part of the panel follows the approved doorway. Its front
    // and back faces are inset a little, leaving room for a rounded edge.
    bevelOffset: -bevel,
    UVGenerator: {
      generateTopUV(_, vertices, ...indices) {
        return indices.map((i) => new THREE.Vector2(vertices[3 * i] / width, vertices[3 * i + 1] / height));
      },
      generateSideWallUV() {
        return [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];
      },
    },
  });
  // The front face and hinge stay where they were on the old flat leaf.
  geometry.translate(side < 0 ? 0 : -width, 0, front - (depth - bevel));
  return geometry;
}

export function makeDoorLeaf(map, width, height, side, { golden = false, lattice } = {}) {
  const finish = golden ? GOLD : WOOD;
  const { depth, bevel } = finish;
  const outline = leafOutline(map, width, height);
  const openings = golden ? lattice?.leaves?.[side < 0 ? 0 : 1] : null;
  const materials = [faceMaterial(map, finish, golden), edgeMaterial(finish, golden)];
  if (openings?.length) {
    // A solid beveled frame surrounds a thinner piece of pierced brass.
    // Every lattice opening has its own sidewall through that inner piece.
    outline.holes.push(leafOutline(map, width, height, 0.072));
    const panel = leafOutline(map, width, height, 0.024);
    for (const opening of openings) {
      const points = [];
      for (let i = 0; i < opening.length; i += 2) {
        points.push(new THREE.Vector2(
          (opening[i] + 0.5) * width / lattice.width,
          (1 - (opening[i + 1] + 0.5) / lattice.height) * height,
        ));
      }
      panel.holes.push(new THREE.Path(points));
    }
    const frame = new THREE.Mesh(extrudedLeaf(outline, width, height, side, depth, bevel), materials);
    const grill = new THREE.Mesh(extrudedLeaf(panel, width, height, side, 0.023, 0, -0.010), materials);
    grill.renderOrder = 2.94;
    frame.add(grill);
    return frame;
  }
  const mesh = new THREE.Mesh(extrudedLeaf(outline, width, height, side, depth, bevel), materials);
  if (!golden) mesh.add(timberContactShadow(width, depth, side));
  return mesh;
}

export function settleOpenGate(mesh, opening) {
  // Tuck the thickness out of sight as the leaf finishes edge-on. Keeping the
  // surface opaque avoids a ghost image just before the card appears.
  mesh.scale.z = Math.max(0.001, 1 - THREE.MathUtils.smoothstep(opening, 0.89, 1));
  mesh.visible = opening < 1;
}
