// Shared by the hosted backend's functions (files starting with "_" are not routes).
// The same contract and rules as serve.py, with drafts and sites in Neon Postgres
// and each published site also kept as a small JSON file in Blob storage, which is
// all a guest's visit ever reads.
import { randomBytes } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { get, put } from '@vercel/blob';
import catalog from '../site/catalog.json' with { type: 'json' };
import { normalizeSiteMaps } from './_maps.js';

export { catalog };
export const sql = neon(process.env.DATABASE_URL);

export const DRAFT_ID = /^[\w-]{4,32}$/;
export const NAME = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/; // 3 to 40 characters
// Invitation names now share the root with the studio, account and template pages.
const RESERVED = new Set(['www', 'app', 'api', 'admin', 'mail', 'studio', 'help', 'support', 'blog', 'static', 'assets', 'cdn', 'dev', 'test', 'demo', 'shop', 'pay', 'account', 'privacy', 'site', 'shared', 'data', 'docs', 'db', 'art', 'tools', 'engagement-dawn', 'engagement-royal', 'wedding-gatefold', ...catalog.templates.map((t) => t.id)]);
const MAX_BODY = 200_000;
const ready = new Set(catalog.templates.filter((t) => t.ready).map((t) => t.id));

export const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const token = (bytes) => randomBytes(bytes).toString('base64url');
export const knownTemplate = (id) => ready.has(id);

// The request body, or null when it isn't one we can keep.
export async function readBody(request) {
  const text = await request.text();
  if (!text || text.length > MAX_BODY) return null;
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || !body.data || typeof body.data !== 'object') return null;
    return body;
  } catch {
    return null;
  }
}

// Why a link name can't be had, or null when it's free.
export async function nameProblem(name) {
  if (!NAME.test(name || '')) return 'Use 3 to 40 small letters, numbers or hyphens, starting and ending with a letter or number.';
  if (RESERVED.has(name)) return 'That name is reserved. Try another.';
  const [taken] = await sql`select 1 from sites where name = ${name}`;
  return taken ? 'Someone already has that link. Try another.' : null;
}

// Where a published invitation opens. With a real domain set up (SITE_DOMAIN and a
// wildcard record) that's its own subdomain; until then a path on this site.
export function liveUrl(name, request) {
  const domain = process.env.SITE_DOMAIN;
  return domain ? `https://${name}.${domain}/` : `${new URL(request.url).origin}/${name}`;
}

// The copy of a published site that guests' visits read.
export const siteFile = (name) => `sites/${name}.json`;
export async function saveSiteFile(name, site) {
  const published = await normalizeSiteMaps(site);
  return put(siteFile(name), JSON.stringify(published), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
export async function readSiteFile(name) {
  // always the current copy: a cached one would keep showing a taken-down or edited site
  const found = await get(siteFile(name), { access: 'private', useCache: false });
  return found ? JSON.parse(await new Response(found.stream).text()) : null;
}

export const coupleNames = (data) =>
  (data.couple || [])
    .map((c) => (typeof c === 'string' ? c : c?.name || ''))
    .filter(Boolean)
    .join(' & ');

export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Shown at a customer's address when there's nothing (or nothing any more) to open.
export function notice(status, title, line, names, home) {
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><meta name="robots" content="noindex">
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400&family=Jost:wght@300;400&display=swap" rel="stylesheet"><style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f3eee6;color:#4a433c;font:300 17px/1.65 Jost,system-ui,sans-serif;text-align:center;padding:24px}
h1{font:400 clamp(34px,7vw,64px)/1.05 "Bodoni Moda",Didot,Georgia,serif;color:#141210;letter-spacing:-.02em;margin:0 0 18px}
p{margin:0 0 8px} a{color:#141210;text-underline-offset:5px}</style></head>
<body><main><h1>${escape(title)}</h1><p>${escape(line)}</p>${names ? `<p>${escape(names)}</p>` : ''}
<p><a href="${escape(home)}">Make your own invitation with ${escape(catalog.brand.name)}</a></p></main></body></html>`;
  return new Response(page, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
}
