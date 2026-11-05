// Drafts for the hosted preview on Vercel: the same contract as serve.py's
// /api/drafts, kept in a private Vercel Blob store instead of data/drafts/, so the
// studio's QR code opens on any phone, not only on the same Wi-Fi.
// (Files starting with "_" are not routes; this is shared by the two below.)
import { randomBytes } from 'node:crypto';
import { get, put } from '@vercel/blob';
import catalog from '../site/catalog.json' with { type: 'json' };

export const DRAFT_ID = /^[\w-]{4,32}$/;
const MAX_BODY = 200_000;
const ready = new Set(catalog.templates.filter((t) => t.ready).map((t) => t.id));

export const json = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const token = (bytes) => randomBytes(bytes).toString('base64url');
const where = (id) => `drafts/${id}.json`;

// The request body, or null when it isn't a draft we can keep.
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

export const knownTemplate = (id) => ready.has(id);

export async function load(id) {
  if (!DRAFT_ID.test(id)) return null;
  const found = await get(where(id), { access: 'private', useCache: false });
  if (!found) return null;
  return JSON.parse(await new Response(found.stream).text());
}

export function save(id, record) {
  return put(where(id), JSON.stringify(record), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
}
