// Security and behaviour checks without any real credentials, network or database.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHmac, randomUUID } from 'node:crypto';
import * as jose from 'jose';

process.env.OWNER_EMAIL = 'owner@example.test';
process.env.OWNER_ANALYTICS_SECRET = 'unit-test-only-owner-secret-'.repeat(3);
process.env.OWNER_GOOGLE_CLIENT_ID = 'unit-client.apps.googleusercontent.com';
process.env.ADMIN_KEY = 'unit-test-only-access-key-123456';
process.env.ANALYTICS_ENABLED = '1';
const origin = 'https://analytics.example.test';
const report = { summary: { views: 1, sessions: 1, opens: 1, directions: 0, calendar: 0 }, daily: [], devices: [], browsers: [], systems: [], countries: [], sources: [], links: [], choices: [], visits: [{ ip: '203.0.113.7' }] };
let queries = [], attempts = 1, blobReads = 0, failDatabase = false;
let site = { expiresAt: '2099-01-01', template: 'engagement-palace', data: { couple: ['Alice', 'Bob'], date: '2026-11-21T11:00:00+05:30' } };
globalThis.__analyticsLib = {
  NAME: /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/,
  readSiteFile: async () => { blobReads++; return site; },
  sql: async (strings, ...values) => {
    if (failDatabase) throw Error('simulated database outage');
    const text = strings.join('?'); queries.push({ text, values });
    if (text.includes('returning attempts')) return [{ attempts }];
    if (text.includes('as report')) return [{ report }];
    if (text.startsWith('select created_at')) return [{ created_at: '2026-11-19', site_name: 'sample-couple', ip: '203.0.113.7', city: '=HYPERLINK("https://example.test")' }];
    return [];
  },
};
globalThis.__analyticsJose = jose;
const { publicKey, privateKey } = await jose.generateKeyPair('RS256');
globalThis.__analyticsKeys = jose.createLocalJWKSet({ keys: [{ ...await jose.exportJWK(publicKey), kid: 'test', alg: 'RS256' }] });
let source = await readFile(new URL('../../api/_analytics.js', import.meta.url), 'utf8');
source = source.replace("import { sql, NAME, readSiteFile } from './_lib.js';", 'const {sql,NAME,readSiteFile}=globalThis.__analyticsLib;')
  .replace("import { createRemoteJWKSet, jwtVerify } from 'jose';", 'const {createRemoteJWKSet,jwtVerify}=globalThis.__analyticsJose;')
  .replace("const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'), { timeoutDuration: 8000 });", 'const googleKeys=globalThis.__analyticsKeys;');
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const analytics = await import(moduleUrl);
const request = (query, body, cookie = '', headers = {}) => new Request(origin + '/api/site?' + query, {
  method: body === undefined ? 'GET' : 'POST', headers: { origin, cookie, 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0 Mobile Safari/537.36', 'x-vercel-forwarded-for': '203.0.113.7', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
});
const pair = (response, prefix) => response.headers.getSetCookie().find((c) => c.startsWith(prefix + '='))?.split(';')[0];
const status = await analytics.adminGet(request('admin=status'));
const config = await status.json(), csrfCookie = pair(status, '__Host-lf_owner_csrf');
assert.equal(config.owner, null); assert.ok(config.csrf); assert.ok(!JSON.stringify(config).includes(process.env.OWNER_EMAIL));
assert.match(csrfCookie, /^__Host-lf_owner_csrf=/);
const queryCount = queries.length;
for (const cookie of ['', 'lf_session=valid-customer-session', '__Host-lf_owner=forged.payload']) {
  for (const action of ['report', 'export']) assert.equal((await analytics.adminGet(request('admin=' + action + '&name=sample-couple&role=owner', undefined, cookie))).status, 401);
}
assert.equal(queries.length, queryCount, 'unauthorized callers must not query analytics');
assert.equal((await analytics.adminLogin(request('admin=login', { key: process.env.ADMIN_KEY, csrf: config.csrf }, csrfCookie, { origin: 'https://attacker.example' }))).status, 403);
assert.equal((await analytics.adminLogin(request('admin=login', { key: process.env.ADMIN_KEY }, csrfCookie))).status, 403);
assert.equal((await analytics.adminLogin(request('admin=login', { key: 'wrong', csrf: config.csrf }, csrfCookie))).status, 403);
attempts = 11; assert.equal((await analytics.adminLogin(request('admin=login', { key: process.env.ADMIN_KEY, csrf: config.csrf }, csrfCookie))).status, 429); attempts = 1;

const token = async (overrides = {}, options = {}) => {
  let jwt = new jose.SignJWT({ email: process.env.OWNER_EMAIL, email_verified: true, nonce: config.csrf, ...overrides }).setProtectedHeader({ alg: 'RS256', kid: 'test' }).setSubject('test-google-owner').setIssuer(options.issuer || 'https://accounts.google.com').setAudience(options.audience || process.env.OWNER_GOOGLE_CLIENT_ID).setIssuedAt().setExpirationTime(options.expiry || '5m');
  return jwt.sign(options.key || privateKey);
};
for (const [claims, options] of [[{ email: 'buyer@example.test' }, {}], [{ email_verified: false }, {}], [{ nonce: 'wrong-nonce' }, {}], [{}, { audience: 'wrong-client' }], [{}, { issuer: 'https://attacker.example' }], [{}, { expiry: 1 }]]) {
  const credential = await token(claims, options);
  assert.equal((await analytics.adminLogin(request('admin=login', { credential, csrf: config.csrf }, csrfCookie))).status, 403);
}
const other = await jose.generateKeyPair('RS256');
assert.equal((await analytics.adminLogin(request('admin=login', { credential: await token({}, { key: other.privateKey }), csrf: config.csrf }, csrfCookie))).status, 403);
const loggedIn = await analytics.adminLogin(request('admin=login', { credential: await token(), csrf: config.csrf }, csrfCookie));
assert.equal(loggedIn.status, 200);
const ownerCookie = pair(loggedIn, '__Host-lf_owner');
assert.match(loggedIn.headers.get('set-cookie'), /Secure; HttpOnly; SameSite=Strict/);
assert.equal(analytics.ownerSession(request('admin=report', undefined, ownerCookie)).email, process.env.OWNER_EMAIL);
const keyLogin = await analytics.adminLogin(request('admin=login', { key: process.env.ADMIN_KEY, csrf: config.csrf }, csrfCookie)); assert.equal(keyLogin.status, 200);
const forge = (fields) => {
  const body = Buffer.from(JSON.stringify({ role: 'owner', email: process.env.OWNER_EMAIL, exp: Math.floor(Date.now() / 1000) + 1000, ...fields })).toString('base64url');
  return '__Host-lf_owner=' + body + '.' + createHmac('sha256', process.env.OWNER_ANALYTICS_SECRET).update('session:' + body).digest('base64url');
};
for (const fields of [{ role: 'buyer' }, { email: 'buyer@example.test' }, { exp: 1 }, { exp: Date.now() / 1000 + 999999 }]) assert.equal((await analytics.adminGet(request('admin=report', undefined, forge(fields)))).status, 401);
const ownerReport = await analytics.adminGet(request('admin=report', undefined, ownerCookie)); assert.equal(ownerReport.status, 200); assert.equal((await ownerReport.json()).visits[0].ip, '203.0.113.7'); assert.equal(ownerReport.headers.get('cache-control'), 'private, no-store');
const csv = await analytics.adminGet(request('admin=export', undefined, ownerCookie)); assert.equal(csv.status, 200); assert.ok((await csv.text()).includes("'=HYPERLINK"), 'CSV formulas must be escaped');
assert.equal((await analytics.adminLogout(request('admin=logout', {}, ownerCookie))).status, 403);
const logout = await analytics.adminLogout(request('admin=logout', { csrf: config.csrf }, ownerCookie + '; ' + csrfCookie)); assert.equal(logout.status, 200); assert.equal(logout.headers.getSetCookie().length, 2);

const event = { id: randomUUID(), session: randomUUID(), event: 'view', ip: '8.8.8.8', country: 'ZZ', city: 'Fake', source: 'whatsapp', referrer: 'https://example.test/private?token=do-not-store' };
const reset = () => { queries = []; blobReads = 0; };
for (const ua of ['WhatsApp/2.24.0 A', 'facebookexternalhit/1.1', 'Mozilla/5.0 Googlebot/2.1', 'HeadlessChrome/126']) {
  reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event, '', { 'user-agent': ua }))).status, 204); assert.equal(queries.length, 0); assert.equal(blobReads, 0);
}
for (const headers of [{ dnt: '1' }, { 'sec-gpc': '1' }]) { reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event, '', headers))).status, 204); assert.equal(queries.length, 0); }
for (const invalid of [{ ...event, event: 'admin' }, { ...event, id: [event.id] }, { ...event, session: 'bad' }]) { reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', invalid))).status, 400); assert.equal(queries.length, 0); }
reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event, ownerCookie))).status, 204); assert.equal(queries.length, 0);
reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event, '', { origin: 'https://attacker.example' }))).status, 403); assert.equal(queries.length, 0);
reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event, '', { 'x-vercel-ip-country': 'IN', 'x-vercel-ip-city': 'Hyderabad' }))).status, 204);
assert.equal(queries.length, 1); const values = queries[0].values;
assert.ok(values.includes('203.0.113.7')); assert.ok(!values.includes('8.8.8.8')); assert.ok(values.includes('IN')); assert.ok(!values.includes('ZZ')); assert.ok(values.includes('example.test')); assert.ok(!values.includes(event.referrer)); assert.ok(values.includes('Android'));
assert.equal(analytics.isPreviewBot('Mozilla/5.0 Chrome/126 WhatsApp/2.24.0'), false, 'a normal in-app browser must not be mistaken for a preview fetch');
const savedSite = site; site = { ...site, expiresAt: '2000-01-01' }; reset(); assert.equal((await analytics.collectEvent(request('event=1&name=sample-couple', event))).status, 204); assert.equal(queries.length, 0); site = savedSite;
failDatabase = true; assert.equal((await analytics.analyticsPost(request('event=1&name=sample-couple', event))).status, 204); failDatabase = false;
assert.deepEqual(analytics.deviceInfo('Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/17 Safari/605', true), { device: 'Tablet', os: 'iPadOS', browser: 'Safari' });
console.log('PASS: owner-only access, buyer/guest denial, real JWT signatures and claims, CSRF/nonce, cookie expiry/role, owner-key fallback, login throttling, private exports/CSV safety, bot and opt-out exclusion, trusted IP/geo, bounded events and fail-open collection.');
