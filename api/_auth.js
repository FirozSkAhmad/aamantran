// Sign in with Google, server side. The Google account that pays for an invitation is
// the one that can change it later: its email is stored on the site (`sites.email`).
//
// A visitor's session is a signed cookie, so no table or lookup is needed to know who
// is asking. Settings live in Vercel's environment:
//   GOOGLE_CLIENT_ID   the OAuth web client's ID (Google Cloud Console); public, the
//                      studio needs it too
//   SESSION_SECRET     a long random string that signs the cookie; keep it private
// Until both are set, sign-in is off and the studio asks for an email as before.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { json } from './_lib.js';

const COOKIE = 'lf_session';
const DAYS = 30;
const secret = () => process.env.SESSION_SECRET || '';
export const googleClientId = () => process.env.GOOGLE_CLIENT_ID || '';
export const googleOn = () => Boolean(googleClientId() && secret().length >= 24);

const sign = (body) => createHmac('sha256', secret()).update(body).digest('base64url');

// The signed-in person, or null (no cookie, a forged one, or one that has expired).
export function readSession(request) {
  if (!googleOn()) return null;
  const raw = /(?:^|;\s*)lf_session=([\w.-]+)/.exec(request.headers.get('cookie') || '')?.[1];
  const [body, mac] = (raw || '').split('.');
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const user = JSON.parse(Buffer.from(body, 'base64url').toString());
    return user.exp > Date.now() / 1000 && user.email ? user : null;
  } catch {
    return null;
  }
}

const cookie = (value, maxAge, request) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

export function withSession(response, user, request) {
  const body = Buffer.from(JSON.stringify({ ...user, exp: Math.floor(Date.now() / 1000) + DAYS * 86400 })).toString('base64url');
  response.headers.append('Set-Cookie', cookie(`${body}.${sign(body)}`, DAYS * 86400, request));
  return response;
}
export function withoutSession(response, request) {
  response.headers.append('Set-Cookie', cookie('', 0, request));
  return response;
}

// Asks Google whether this sign-in token is real, then checks it was issued to this site.
export async function verifyGoogle(credential) {
  if (!googleOn() || typeof credential !== 'string' || credential.length > 4000) return null;
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`).catch(() => null);
  const info = res?.ok ? await res.json().catch(() => null) : null;
  if (!info || info.aud !== googleClientId() || String(info.email_verified) !== 'true' || Number(info.exp) < Date.now() / 1000 || !info.email) return null;
  return { email: String(info.email).toLowerCase(), name: info.name || '', picture: info.picture || '' };
}

// For routes that need a signed-in person. Changes also have to come from our own pages,
// so another site can't make a signed-in browser change an invitation.
export function needUser(request, { write = false } = {}) {
  const user = readSession(request);
  if (!user) return { error: json(401, { error: 'Sign in with Google to continue.' }) };
  const origin = request.headers.get('origin');
  if (write && origin && origin !== new URL(request.url).origin) return { error: json(403, { error: 'That request did not come from this site.' }) };
  return { user };
}
