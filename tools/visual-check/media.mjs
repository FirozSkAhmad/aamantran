// Checks every film in site/catalog.json the way the owner would notice a problem:
//  1. the file is tagged as standard web video (H.264, yuv420p, BT.709, limited range).
//     Full-range BT.601 files ("yuvj420p") decode slightly off in browsers.
//  2. the browser decodes the film's first frame like its poster image, so the
//     hand-over from poster to film on the phone is invisible.
// Needs ffprobe on the PATH.
//
//   node media.mjs
//
// To convert a film (the grade is untouched; CRF 22 stays visually identical):
//   ffmpeg -i in.mp4 -vf "scale=in_color_matrix=bt470bg:in_range=full:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
//     -c:v libx264 -preset slower -crf 22 -profile:v high -level 3.1 -color_range tv -colorspace bt709 \
//     -color_primaries bt709 -color_trc bt709 -an -movflags +faststart out.mp4
// (drop the in_color_matrix/in_range options if the source is already limited range)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { launch, BASE, HERE } from './lib.mjs';

const ROOT = path.resolve(HERE, '..', '..');
const cat = JSON.parse(readFileSync(path.join(ROOT, 'site', 'catalog.json'), 'utf8'));
const films = cat.templates.filter((t) => t.video);
let ok = true;

for (const t of films) {
  const file = path.join(ROOT, t.video);
  const info = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,color_range,color_space,color_primaries,color_transfer', '-of', 'json', file], { encoding: 'utf8' });
  const s = JSON.parse(info).streams[0];
  const good = s.codec_name === 'h264' && s.pix_fmt === 'yuv420p' && s.color_range === 'tv' && s.color_space === 'bt709' && s.color_primaries === 'bt709' && s.color_transfer === 'bt709';
  console.log(`${t.id}: ${s.codec_name} ${s.pix_fmt} range=${s.color_range} matrix=${s.color_space} primaries=${s.color_primaries} transfer=${s.color_transfer} ${good ? 'ok' : 'NOT STANDARD, convert it'}`);
  if (!good) ok = false;
}

const browser = await launch();
const page = await browser.newPage();
await page.goto(`${BASE}/site/catalog.json`);
for (const t of films.filter((t) => t.poster)) {
  const r = await page.evaluate(async ({ video, poster }) => {
    const stats = (src) => {
      const c = document.createElement('canvas');
      c.width = src.videoWidth || src.naturalWidth;
      c.height = src.videoHeight || src.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(src, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0, l = 0, dark = 0;
      for (let i = 0; i < d.length; i += 4) {
        const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        n++; l += y; if (y < 40) dark++;
      }
      return { luma: l / n, dark: dark / n };
    };
    const img = new Image();
    img.src = poster;
    await img.decode();
    const v = document.createElement('video');
    v.muted = true;
    v.src = video;
    await new Promise((res) => v.addEventListener('loadeddata', res, { once: true }));
    v.currentTime = 0.001;
    await new Promise((res) => v.addEventListener('seeked', res, { once: true }));
    return { poster: stats(img), film: stats(v) };
  }, { video: t.video, poster: t.poster });
  const dl = Math.abs(r.film.luma - r.poster.luma);
  const dd = Math.abs(r.film.dark - r.poster.dark);
  const good = dl < 6 && dd < 0.015;
  console.log(`${t.id}: first frame vs poster: brightness ${r.film.luma.toFixed(1)} vs ${r.poster.luma.toFixed(1)}, deep shadows ${(r.film.dark * 100).toFixed(1)}% vs ${(r.poster.dark * 100).toFixed(1)}% ${good ? 'ok' : 'MISMATCH'}`);
  if (!good) ok = false;
}
await browser.close();
process.exit(ok ? 0 : 1);
