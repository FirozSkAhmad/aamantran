// Only this application's owner can read analytics. Customer sessions never grant
// access. Visitors can submit bounded events; IP/location come from Vercel itself.
import { createHmac, createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { sql, NAME, readSiteFile } from './_lib.js';

const COOKIE = '__Host-lf_owner';
const CSRF_COOKIE = '__Host-lf_owner_csrf';
const AGE = 8 * 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENTS = new Set(['view', 'open', 'directions', 'calendar']);
const secret = () => process.env.OWNER_ANALYTICS_SECRET || '';
const ownerEmail = () => (process.env.OWNER_EMAIL || '').trim().toLowerCase();
const clientId = () => process.env.OWNER_GOOGLE_CLIENT_ID || '';
const ownerKey = () => process.env.ADMIN_KEY || '';
export const analyticsEnabled = () => process.env.ANALYTICS_ENABLED === '1';
const configured = () => secret().length >= 32 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail());
const mac = (body, purpose = 'session') => createHmac('sha256', secret()).update(purpose + ':' + body).digest('base64url');
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 8000 });
const equal = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const reply = (status, body, extra = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie', 'X-Content-Type-Options': 'nosniff', ...extra } });
const empty = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
const sameOrigin = (request) => request.headers.get('origin') === new URL(request.url).origin && request.headers.get('sec-fetch-site') !== 'cross-site';
const readCookie = (request, name) => (request.headers.get('cookie') || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(name + '='))?.slice(name.length + 1);

function csrfToken(request) {
  const raw = readCookie(request, CSRF_COOKIE);
  if (!raw || raw.length > 1024) return null;
  const [body, signature, extra] = raw.split('.');
  if (!body || !signature || extra || !equal(mac(body, 'csrf'), signature)) return null;
  try { const token = JSON.parse(Buffer.from(body, 'base64url').toString()); return token.exp > Date.now() / 1000 && typeof token.r === 'string' ? raw : null; } catch { return null; }
}

function csrfStatus(request) {
  const existing = csrfToken(request);
  if (existing) return { token: existing, headers: {} };
  const body = Buffer.from(JSON.stringify({ r: randomBytes(24).toString('base64url'), exp: Math.floor(Date.now() / 1000) + AGE })).toString('base64url');
  const token = `${body}.${mac(body, 'csrf')}`;
  return { token, headers: { 'Set-Cookie': `${CSRF_COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${AGE}` } };
}

export function ownerSession(request) {
  if (!configured()) return null;
  const raw = readCookie(request, COOKIE);
  if (!raw || raw.length > 2048) return null;
  const [body, signature, extra] = raw.split('.');
  if (!body || !signature || extra || !equal(mac(body), signature)) return null;
  try {
    const user = JSON.parse(Buffer.from(body, 'base64url').toString());
    const now = Date.now() / 1000;
    return user.role === 'owner' && user.email === ownerEmail() && Number.isFinite(user.exp) && user.exp > now && user.exp <= now + AGE + 60 ? user : null;
  } catch { return null; }
}

function sessionCookie(user) {
  const body = Buffer.from(JSON.stringify({ email: user.email, role: 'owner', exp: Math.floor(Date.now() / 1000) + AGE })).toString('base64url');
  return `${COOKIE}=${body}.${mac(body)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${AGE}`;
}

async function bodyOf(request, max = 4096) {
  if (Number(request.headers.get('content-length')) > max) return null;
  const text = await request.text();
  if (Buffer.byteLength(text) > max) return null;
  try { const value = JSON.parse(text); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; } catch { return null; }
}

function publicIP(request) {
  const value = (request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '').split(',')[0].trim();
  return isIP(value) ? value : null;
}

export async function adminLogin(request) {
  if (!sameOrigin(request)) return reply(403, { error: 'This request must come from the owner dashboard.' });
  if (!configured()) return reply(503, { error: 'Owner sign-in is not configured yet.' });
  const body = await bodyOf(request, 8192);
  if (!body) return reply(400, { error: 'Sign-in details were not received.' });
  const csrf = csrfToken(request);
  if (!csrf || typeof body.csrf !== 'string' || !equal(csrf, body.csrf)) return reply(403, { error: 'Please refresh the owner dashboard and sign in again.' });
  const ipHash = createHmac('sha256', secret()).update(publicIP(request) || 'unknown').digest('hex');
  const [limit] = await sql`
    insert into invitation_analytics_login_limits (ip_hash) values (${ipHash})
    on conflict (ip_hash) do update set
      attempts = case when invitation_analytics_login_limits.started_at < now() - interval '15 minutes' then 1 else invitation_analytics_login_limits.attempts + 1 end,
      started_at = case when invitation_analytics_login_limits.started_at < now() - interval '15 minutes' then now() else invitation_analytics_login_limits.started_at end
    returning attempts`;
  if (Number(limit.attempts) > 10) return reply(429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' }, { 'Retry-After': '900' });
  let allowed = false;
  if (typeof body.credential === 'string' && body.credential.length <= 6000 && clientId()) {
    const verified = await jwtVerify(body.credential, googleKeys, { audience: clientId(), issuer: ['accounts.google.com', 'https://accounts.google.com'], algorithms: ['RS256'] }).catch(() => null);
    const info = verified?.payload;
    allowed = Boolean(info && typeof info.sub === 'string' && info.sub && info.nonce === csrf && info.email_verified === true && String(info.email || '').toLowerCase() === ownerEmail());
  } else if (typeof body.key === 'string' && body.key.length <= 256 && ownerKey().length >= 16) {
    allowed = equal(body.key, ownerKey());
  }
  if (!allowed) return reply(403, { error: 'Only the application owner can sign in here.' });
  return reply(200, { owner: { email: ownerEmail() } }, { 'Set-Cookie': sessionCookie({ email: ownerEmail() }) });
}

export async function adminLogout(request) {
  if (!sameOrigin(request)) return reply(403, { error: 'This request must come from the owner dashboard.' });
  const body = await bodyOf(request);
  const csrf = csrfToken(request);
  if (!csrf || typeof body?.csrf !== 'string' || !equal(csrf, body.csrf)) return reply(403, { error: 'Please refresh the owner dashboard.' });
  const response = reply(200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0` });
  response.headers.append('Set-Cookie', `${CSRF_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`);
  return response;
}

export function isPreviewBot(ua) {
  return /bot\b|crawler|spider|preview|headlesschrome|google-inspectiontool|^whatsapp\/|^facebookexternalhit|^facebot|^curl\/|python-requests/i.test(ua);
}

export function deviceInfo(ua, touch = false) {
  const ipad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touch);
  const android = /Android/i.test(ua);
  const device = ipad || /Tablet|Kindle|Silk/i.test(ua) || (android && !/Mobile/i.test(ua)) ? 'Tablet' : /iPhone|iPod|Mobile/i.test(ua) || android ? 'Mobile' : ua ? 'Desktop' : 'Unknown';
  const os = ipad ? 'iPadOS' : /iPhone|iPod/i.test(ua) ? 'iOS' : android ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS X/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg(?:e|A|iOS)?\//i.test(ua) ? 'Edge' : /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /OPR\/|Opera/i.test(ua) ? 'Opera' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Other';
  return { device, os, browser };
}

const clean = (value, max) => String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) || null;
const decode = (value) => { try { return decodeURIComponent(value || ''); } catch { return ''; } };

export async function collectEvent(request) {
  if (!sameOrigin(request)) return reply(403, { error: 'Invalid origin.' });
  if (!analyticsEnabled() || ownerSession(request) || request.headers.get('dnt') === '1' || request.headers.get('sec-gpc') === '1') return empty();
  const ua = (request.headers.get('user-agent') || '').slice(0, 500);
  if (isPreviewBot(ua)) return empty();
  const name = (new URL(request.url).searchParams.get('name') || '').toLowerCase();
  const body = await bodyOf(request);
  if (!NAME.test(name) || !body || typeof body.id !== 'string' || typeof body.session !== 'string' || !UUID.test(body.id) || !UUID.test(body.session) || !EVENTS.has(body.event)) return reply(400, { error: 'Invalid event.' });
  const site = await readSiteFile(name);
  if (!site || new Date(site.expiresAt) <= new Date()) return empty();
  const ip = publicIP(request);
  const country = /^[A-Z]{2}$/.test(request.headers.get('x-vercel-ip-country') || '') ? request.headers.get('x-vercel-ip-country') : null;
  const region = clean(request.headers.get('x-vercel-ip-country-region'), 10);
  const city = clean(decode(request.headers.get('x-vercel-ip-city')), 100);
  const { device, os, browser } = deviceInfo(ua, body.touch === true);
  let referrer = null;
  try { const ref = new URL(body.referrer); if (['http:', 'https:'].includes(ref.protocol)) referrer = clean(ref.hostname, 150); } catch {}
  const source = clean(body.source, 80);
  // The record and the rate check share one database request. A repeated beacon's
  // event ID is ignored. Analytics failure never prevents the invitation opening.
  await sql`
    insert into invitation_analytics_events (event_id, site_name, event_type, session_id, ip, country, region, city, device, os, browser, referrer, source)
    select ${body.id}::uuid, ${name}, ${body.event}, ${body.session}::uuid, ${ip}::inet, ${country}, ${region}, ${city}, ${device}, ${os}, ${browser}, ${referrer}, ${source}
    where (select count(*) from invitation_analytics_events where ip is not distinct from ${ip}::inet and created_at > now() - interval '1 minute') < 600
    on conflict (event_id) do nothing`;
  return empty();
}

function filters(request) {
  const query = new URL(request.url).searchParams;
  const name = query.get('name') || '';
  if (name && !NAME.test(name)) return null;
  const days = [1, 7, 30].includes(Number(query.get('days'))) ? Number(query.get('days')) : 7;
  const page = Math.min(1000, Math.max(0, Math.floor(Number(query.get('page')) || 0)));
  return { name, days, page };
}

export async function adminGet(request) {
  const action = new URL(request.url).searchParams.get('admin');
  const owner = ownerSession(request);
  if (action === 'status') {
    const csrf = configured() ? csrfStatus(request) : { token: '', headers: {} };
    return reply(200, { configured: configured(), enabled: analyticsEnabled(), csrf: csrf.token, googleClientId: configured() ? clientId() : '', keyAvailable: configured() && ownerKey().length >= 16, owner: owner ? { email: owner.email } : null }, csrf.headers);
  }
  if (!owner) return reply(401, { error: 'Owner sign-in required.' });
  const filter = filters(request);
  if (!filter) return reply(400, { error: 'Invalid invitation filter.' });
  if (!['report', 'export'].includes(action)) return reply(404, { error: 'Unknown analytics request.' });
  const { name, days, page } = filter;
  // Cleanup runs on dashboard access; a rolling month is the maximum report window.
  await sql`delete from invitation_analytics_events where created_at < now() - interval '30 days'`;
  await sql`delete from invitation_analytics_login_limits where started_at < now() - interval '1 day'`;
  if (action === 'export') {
    const rows = await sql`select created_at, site_name, ip::text, country, city, device, os, browser, referrer, source from invitation_analytics_events where event_type = 'view' and created_at >= now() - ${days} * interval '1 day' and (${name} = '' or site_name = ${name}) order by created_at desc limit 5000`;
    const columns = ['created_at', 'site_name', 'ip', 'country', 'city', 'device', 'os', 'browser', 'referrer', 'source'];
    const cell = (value) => { const text = String(value ?? ''); return `"${(/^[=+\-@\t\r]/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`; };
    const csv = [columns.join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n');
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="lovefinch-analytics.csv"', 'Cache-Control': 'private, no-store', 'Vary': 'Cookie', 'X-Content-Type-Options': 'nosniff' } });
  }
  const [row] = await sql`
    with filtered as (
      select * from invitation_analytics_events
      where created_at >= now() - ${days} * interval '1 day' and (${name} = '' or site_name = ${name})
    ), views as (select * from filtered where event_type = 'view')
    select jsonb_build_object(
      'summary', (select jsonb_build_object('views', count(*) filter (where event_type = 'view'), 'sessions', count(distinct (site_name, session_id)) filter (where event_type = 'view'), 'opens', count(*) filter (where event_type = 'open'), 'directions', count(*) filter (where event_type = 'directions'), 'calendar', count(*) filter (where event_type = 'calendar')) from filtered),
      'daily', (select coalesce(jsonb_agg(t order by t.day), '[]'::jsonb) from (select (created_at at time zone 'Asia/Kolkata')::date::text as day, count(*) as count from views group by 1) t),
      'devices', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select device as label, count(*) as count from views group by 1) t),
      'browsers', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select browser as label, count(*) as count from views group by 1) t),
      'systems', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select os as label, count(*) as count from views group by 1) t),
      'countries', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select coalesce(country, 'Unknown') as label, count(*) as count from views group by 1) t),
      'sources', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select coalesce(source, referrer, 'Direct / unknown') as label, count(*) as count from views group by 1 order by 2 desc limit 10) t),
      'links', (select coalesce(jsonb_agg(t order by t.count desc), '[]'::jsonb) from (select site_name as label, count(*) as count from views group by 1 order by 2 desc limit 10) t),
      'choices', (select coalesce(jsonb_agg(t order by t.name), '[]'::jsonb) from (select name from sites union select distinct site_name as name from invitation_analytics_events) t),
      'visits', (select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) from (select created_at, site_name, ip::text, country, city, device, os, browser, referrer, source from views order by created_at desc limit 50 offset ${page * 50}) t)
    ) as report`;
  return reply(200, { ...row.report, page, days, name, timezone: 'Asia/Kolkata', generatedAt: new Date().toISOString() });
}

export async function analyticsPost(request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get('admin') === 'login') return await adminLogin(request);
    if (url.searchParams.get('admin') === 'logout') return await adminLogout(request);
    if (url.searchParams.get('event') === '1') return await collectEvent(request);
    return reply(404, { error: 'Unknown request.' });
  } catch {
    if (new URL(request.url).searchParams.get('event') === '1') { console.warn('analytics_write_failed'); return empty(); }
    return reply(503, { error: 'Analytics is temporarily unavailable. Please try again.' });
  }
}
