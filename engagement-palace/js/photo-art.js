import { rasterize } from './art.js';

// Pixel bounds of the close view texture in the approved 3811 × 1495 palace wall.
export const PALACE_BOTANICALS = { left: 644, top: 627, right: 3170, bottom: 1495 };

async function loadImage(file) {
  const image = new Image();
  image.src = new URL(`../art/${file}`, import.meta.url).href;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

async function loadLattice() {
  try {
    const response = await fetch(new URL('../art/royalLattice.json', import.meta.url));
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

async function loadRefinedGate() {
  // Keep the cutout and its matching leaves together if one file fails to load.
  const arch = await Promise.all([loadImage('royalWall-arch.webp'), loadImage('royalLeaves-arch.webp')]);
  if (arch.every(Boolean)) {
    const botanicals = loadImage('royalWall-botanicals.webp');
    const lattice = await loadLattice();
    const matching = lattice?.width * 2 === arch[1].width && lattice?.height === arch[1].height;
    return [...arch, botanicals, matching ? lattice : null];
  }
  return Promise.all([loadImage('royalWall-refined.webp'), loadImage('royalLeaves-refined.webp')]);
}

export async function loadPhotoArt({ detailedFlowers = true } = {}) {
  const names = ['entrance', 'bay', 'stone', 'doors', 'sky', 'floor', 'water', 'petal',
    'royalPavilion', 'gardenBackdrop', 'niche-vases', 'floor-vase'];
  const [entries, flowers, garden, [refinedWall, refinedLeaves, wallBotanicals, lattice]] = await Promise.all([
    Promise.all(names.map(async (name) => {
      const extension = ['niche-vases', 'floor-vase'].includes(name) ? 'png' : 'webp';
      return [name, await loadImage(`${name}.${extension}`)];
    })),
    (async () => (detailedFlowers ? await loadImage('flowers-detail.webp') : null) ?? loadImage('flowers.webp'))(),
    loadImage('garden-refined.webp').then((image) => image ?? loadImage('garden.webp')),
    loadRefinedGate(),
  ]);
  const photo = { ...Object.fromEntries(entries), flowers, garden };
  if (refinedWall && refinedLeaves) {
    return { ...photo, refinedWall, royalLeaves: refinedLeaves, wallBotanicals, lattice };
  }
  [photo.royalWallDetail, photo.royalLeaves, photo.cardWash] = await Promise.all([
    loadImage('royalWall-detail.webp'), loadImage('royalLeaves.webp'), loadImage('cardWash.webp'),
  ]);
  if (!photo.royalWallDetail) {
    [photo.royalWall, photo['royalWall-six-domes']] = await Promise.all([
      loadImage('royalWall.webp'), loadImage('royalWall-six-domes.png'),
    ]);
  }
  return photo;
}

// Keep the original animated doorway and its exact opening while using the
// approved six-dome palace for the surrounding architecture. The two scans have
// the same straight-on framing; a soft blend meets outside the floral arch.
export function approvedPalace(approved, original, openingWidth, openingHeight) {
  const canvas = document.createElement('canvas');
  canvas.width = original.width;
  canvas.height = original.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(approved ?? original, 0, 0, canvas.width, canvas.height);
  const next = ctx.getImageData(0, 0, canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(original, 0, 0);
  const prev = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const w = canvas.width, h = canvas.height;
  for (let y = 0; approved && y < h; y++) {
    const vertical = Math.max(0, Math.min(1, (y / h - 0.42) / 0.08));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // Blue sky is transparent so the existing sky and camera move together.
      const blue = Math.min(next.data[i + 2] - next.data[i], 2 * (next.data[i + 2] - next.data[i + 1]));
      const skyAlpha = 255 * (1 - Math.max(0, Math.min(1, (blue - 5) / 21)));
      const distance = Math.abs(x - w / 2);
      // Blend within the stone border, before the neighbouring single-lantern
      // arches, so the old and new lanterns never overlap as ghost images.
      const blend = vertical * Math.max(0, Math.min(1, (350 - distance) / 40));
      for (let c = 0; c < 3; c++) next.data[i + c] = next.data[i + c] * (1 - blend) + prev.data[i + c] * blend;
      next.data[i + 3] = skyAlpha * (1 - blend) + prev.data[i + 3] * blend;
    }
  }
  ctx.putImageData(next, 0, 0);

  // Smooth only the arch cutout in the native wall scan. The blur samples the
  // stone's actual edge colour, avoiding a white rim or a second silhouette.
  const margin = 8;
  const left = Math.floor((w - openingWidth) / 2) - margin;
  const top = h - openingHeight - margin;
  const patch = document.createElement('canvas');
  patch.width = openingWidth + 2 * margin;
  patch.height = openingHeight + 2 * margin;
  const edge = patch.getContext('2d');
  edge.filter = 'blur(1.35px)';
  edge.drawImage(canvas, -left, -top);
  const smoothEdge = edge.getImageData(0, 0, patch.width, patch.height).data;
  const rim = ctx.getImageData(left, top, patch.width, h - top);
  for (let i = 0; i < rim.data.length - 5 * patch.width * 4; i += 4) {
    const alpha = smoothEdge[i + 3];
    if (alpha <= 2 || alpha >= 253) continue;
    if (rim.data[i + 3] < 128) {
      rim.data[i] = smoothEdge[i];
      rim.data[i + 1] = smoothEdge[i + 1];
      rim.data[i + 2] = smoothEdge[i + 2];
    }
    rim.data[i + 3] = alpha;
  }
  ctx.putImageData(rim, left, top);
  return canvas;
}

// Replace only the vase area inside each existing niche. The original wall and
// transparent doorway remain the exact same image everywhere outside these patches.
export function entranceWithVases(original, replacement) {
  const canvas = document.createElement('canvas');
  canvas.width = original.width;
  canvas.height = original.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(original, 0, 0);
  const patch = document.createElement('canvas');
  patch.width = canvas.width;
  patch.height = canvas.height;
  const p = patch.getContext('2d');
  p.drawImage(replacement, 0, 0, patch.width, patch.height);
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const m = mask.getContext('2d');
  m.filter = 'blur(4px)';
  m.fillStyle = '#fff';
  for (const x of [0.035, 0.83]) {
    m.fillRect(canvas.width * x + 5, canvas.height * 0.70 + 5,
      canvas.width * 0.135 - 10, canvas.height * 0.255 - 10);
  }
  p.globalCompositeOperation = 'destination-in';
  p.drawImage(mask, 0, 0);
  ctx.drawImage(patch, 0, 0);
  return canvas;
}

export function entranceBay(entrance, originalBay) {
  const canvas = document.createElement('canvas');
  canvas.width = originalBay.width;
  canvas.height = originalBay.height;
  canvas.getContext('2d').drawImage(entrance, 0, 0, Math.round(entrance.width * 0.2), entrance.height,
    0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function doorPhoto(image, { svg, w, h }, side, height, head) {
  const original = await rasterize(svg, w, h);
  const extra = Math.max(0, Math.ceil((Math.max(...head) - height) * h / height));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h + extra;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(original, 0, extra);

  // Lay the allowance over the original alpha, keeping the visible print
  // at its existing size and the close-up grain aligned across the join.
  ctx.beginPath();
  for (let i = 0; i < head.length; i++) {
    const fraction = i / (head.length - 1);
    const x = w * (side < 0 ? fraction : 1 - fraction);
    const y = canvas.height - head[i] * h / height;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.lineTo(side < 0 ? w : 0, canvas.height);
  ctx.lineTo(side < 0 ? 0 : w, canvas.height);
  ctx.closePath();
  ctx.fill();

  const half = image.width / 2;
  const left = side < 0 ? 0 : half;
  ctx.globalCompositeOperation = 'source-in';
  // A single paint operation preserves both the front and the hidden head.
  const wood = document.createElement('canvas');
  wood.width = w;
  wood.height = h + extra;
  const paint = wood.getContext('2d');
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(image, left, 0, half, image.height, 0, extra, w, h);
  if (extra) {
    paint.translate(0, extra);
    paint.scale(1, -1);
    paint.drawImage(image, left, 0, half, image.height * extra / h, 0, 0, w, extra);
  }
  ctx.drawImage(wood, 0, 0);
  return { canvas, height: height * canvas.height / h };
}
