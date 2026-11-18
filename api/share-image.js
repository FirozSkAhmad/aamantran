// WhatsApp fetches this PNG itself. Every published link gets its own opening
// card from the saved details, without a browser, a screenshot or a manual upload.
import { readFileSync } from 'node:fs';
import { ImageResponse } from '@vercel/og';
import { NAME, readSiteFile } from './_lib.js';
import { nameFont } from '../shared/name-fonts.js';

const serif = readFileSync(new URL('../shared/fonts/cormorant-italic.ttf', import.meta.url));
const fonts = new Map();
const svg = (body) => `data:image/svg+xml;base64,${Buffer.from(body).toString('base64')}`;
// The same jali, gold, diamonds and rings as the invitation's opening curtain.
const pattern = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><g fill="none" stroke="#b0812a" stroke-opacity=".075"><circle cx="0" cy="0" r="14"/><circle cx="56" cy="0" r="14"/><circle cx="0" cy="56" r="14"/><circle cx="56" cy="56" r="14"/><circle cx="28" cy="28" r="14"/><path d="M28 6l4 4-4 4-4-4zM28 42l4 4-4 4-4-4zM6 28l4-4 4 4-4 4zM42 28l4-4 4 4-4 4z"/></g></svg>`);
const rings = svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 112"><defs><linearGradient id="gold" x1="30" y1="30" x2="130" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="#f3d98a"/><stop offset=".35" stop-color="#c8922e"/><stop offset=".62" stop-color="#8d6119"/><stop offset="1" stop-color="#e6c46a"/></linearGradient><linearGradient id="gem" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#eef6fb"/><stop offset="1" stop-color="#bfd8e6"/></linearGradient><g id="diamond"><path d="M-6.5 -3.2Q0 4.5 6.5 -3.2" fill="none" stroke="url(#gold)" stroke-width="2"/><path d="M-5 -14H5L8.5 -8.5L0 1L-8.5 -8.5Z" fill="url(#gem)" stroke="#9fb7c4" stroke-width=".6"/><path d="M-8.5 -8.5H8.5M-5 -14L-3 -8.5L0 -14L3 -8.5L5 -14M-3 -8.5L0 1L3 -8.5" fill="none" stroke="#a9c3d1" stroke-width=".45"/></g></defs><g fill="none" stroke="url(#gold)" stroke-width="2.2"><circle cx="64" cy="68" r="30"/><circle cx="96" cy="68" r="30"/></g><use href="#diamond" transform="translate(64 38)"/><use href="#diamond" transform="translate(96 38) scale(.74)"/></svg>`);
const ornament = svg(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="12" viewBox="0 0 120 12"><defs><linearGradient id="line" x1="0" y1="6" x2="104" y2="6" gradientUnits="userSpaceOnUse"><stop stop-color="#b0812a" stop-opacity="0"/><stop offset="1" stop-color="#b0812a"/></linearGradient></defs><path d="M0 6H104" stroke="url(#line)"/><path d="M113 1l5 5-5 5-5-5z" fill="#c99a3d"/><path d="M113 4l2 2-2 2-2-2z" fill="#fff3d6"/></svg>`);
const el = (type, style, children, props = {}) => ({ type, props: { ...props, style, children } });

async function invitation(request) {
  const name = (new URL(request.url).searchParams.get('name') || '').toLowerCase();
  const site = NAME.test(name) ? await readSiteFile(name) : null;
  if (!site) return { error: 404 };
  const seconds = Math.floor((new Date(site.expiresAt) - Date.now()) / 1000);
  if (seconds <= 0) return { error: 410 };
  return { site, headers: { 'content-type': 'image/png', 'cache-control': `public, max-age=0, s-maxage=${Math.min(300, seconds)}`, 'x-content-type-options': 'nosniff' } };
}

const unavailable = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request) {
  const { site, headers, error } = await invitation(request);
  if (error) return unavailable(error);
  const data = site.data;
  const font = nameFont(data.nameFont);
  if (!fonts.has(font.id)) fonts.set(font.id, readFileSync(new URL(`../shared/fonts/${font.id}.ttf`, import.meta.url)));
  const names = (data.couple || []).map((n) => typeof n === 'string' ? n : n?.name || '').filter(Boolean);
  const stacked = names.join('').length > 28;
  const letters = stacked ? Math.max(...names.map((n) => n.length), 1) : Math.max(names.join('').length + 3, 1);
  const size = Math.min(104 * font.scale, 1020 / (letters * .7));
  const headline = data.headline ?? 'You are invited';
  const corners = [[26, 26], [1165, 26], [26, 595], [1165, 595]].map(([left, top]) => el('div', { position: 'absolute', left, top, width: 9, height: 9, backgroundColor: '#c99a3d', transform: 'rotate(45deg)' }));
  const nameNodes = names.flatMap((n, i) => [
    ...(i ? [el('span', { fontFamily: 'Cormorant', fontStyle: 'italic', fontSize: size * .44, color: '#b0812a', margin: stacked ? '0' : '0 22px' }, '&')] : []),
    el('span', { padding: '0 16px 8px', fontFamily: font.family, fontSize: size, lineHeight: 1.12, color: 'transparent', textAlign: 'center', backgroundImage: 'linear-gradient(176deg, #9c7022 0%, #d9b257 22%, #a87a24 40%, #7a5614 68%, #94691f 100%)', backgroundClip: 'text' }, n),
  ]);
  const image = new ImageResponse(el('div', {
    display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', position: 'relative',
    backgroundColor: '#f6e9d6', backgroundImage: `radial-gradient(ellipse at 50% 42%, rgba(255,251,242,.92) 0%, rgba(251,243,230,.6) 46%, rgba(236,216,190,.9) 100%), url("${pattern}")`, backgroundSize: '100% 100%, 56px 56px',
  }, [
    el('div', { position: 'absolute', top: 30, right: 30, bottom: 30, left: 30, border: '1px solid rgba(176,129,42,.55)' }),
    el('div', { position: 'absolute', top: 35, right: 35, bottom: 35, left: 35, border: '1px solid rgba(176,129,42,.28)' }),
    ...corners,
    el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', width: 1060 }, [
      el('img', { width: 168, height: 118, marginBottom: 12 }, null, { src: rings }),
      el('div', { display: 'flex', flexDirection: stacked ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', maxWidth: 1060 }, nameNodes),
      ...(headline ? [el('div', { display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 22, maxWidth: 1000 }, [
        el('img', { width: 120, height: 12, marginRight: 18 }, null, { src: ornament }),
        el('span', { fontFamily: 'Cormorant', fontStyle: 'italic', fontSize: 34, color: '#123f3a', textAlign: 'center', maxWidth: 650 }, String(headline)),
        el('img', { width: 120, height: 12, marginLeft: 18, transform: 'scaleX(-1)' }, null, { src: ornament }),
      ])] : []),
    ]),
  ]), { width: 1200, height: 630, fonts: [
    { name: font.family, data: fonts.get(font.id), weight: 400, style: 'normal' },
    { name: 'Cormorant', data: serif, weight: 500, style: 'italic' },
  ], headers });
  return image;
}

// A bot's HEAD check doesn't need to render the image.
export async function HEAD(request) {
  const { headers, error } = await invitation(request);
  return error ? unavailable(error) : new Response(null, { headers });
}
