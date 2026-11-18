// GET    /api/auth   who is signed in, and whether Google sign-in is set up here
// POST   /api/auth   { credential } from Google's sign-in button: checks it and signs in
// DELETE /api/auth   signs out
import { json } from './_lib.js';
import { googleClientId, googleOn, readSession, verifyGoogle, withSession, withoutSession } from './_auth.js';

const pick = (u) => (u ? { email: u.email, name: u.name, picture: u.picture } : null);

export const GET = (request) => json(200, { googleClientId: googleOn() ? googleClientId() : '', user: pick(readSession(request)) });

export async function POST(request) {
  if (!googleOn()) return json(503, { error: 'Google sign-in isn’t set up on this site yet.' });
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json(403, { error: 'That request did not come from this site.' });
  const body = await request.json().catch(() => null);
  const user = await verifyGoogle(body?.credential);
  if (!user) return json(401, { error: 'Google couldn’t confirm that sign-in. Try again.' });
  return withSession(json(200, { user: pick(user) }), user, request);
}

export const DELETE = (request) => withoutSession(json(200, { ok: true }), request);
