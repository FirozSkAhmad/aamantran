// The owner's own way in: publish or take down an invitation without paying, for the
// people who run Lovefinch (a friend's invitation, a test, a fix). It is a secret key
// in Vercel's environment (ADMIN_KEY, 24+ random characters) sent as
// `Authorization: Bearer <key>`. With no key set, or a wrong one, every admin route
// answers 404, so nothing here shows to anyone else.
import { timingSafeEqual } from 'node:crypto';
import { json } from './_lib.js';

export function adminOnly(request) {
  const key = process.env.ADMIN_KEY || '';
  const sent = /^Bearer (.+)$/.exec(request.headers.get('authorization') || '')?.[1] || '';
  const ok = key.length >= 24 && sent.length === key.length && timingSafeEqual(Buffer.from(sent), Buffer.from(key));
  return ok ? null : json(404, { error: 'Not found.' });
}
