// Paints the flower atlas off the main thread so the loader stays smooth.
import { bakeAtlas } from './emboss.js';

self.onmessage = (e) => {
  const atlas = bakeAtlas(e.data.width);
  self.postMessage(atlas, [atlas.normal.buffer, atlas.data.buffer, atlas.grain.buffer]);
};
