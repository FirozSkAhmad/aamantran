// Regression: a shared route must never lend the sender's start to every guest.
import assert from 'node:assert/strict';
import { mapsLink } from '../../shared/invitation-actions.js';
import { normalizeSiteMaps } from '../../api/_maps.js';

const venue = { name: 'Smt. Kovvuru Lakshmi & Gangireddy Memorial Community Hall', city: 'Aravalli' };
const short = 'https://maps.app.goo.gl/VYapVQyW5VvxGgxCA';
// Actual redirect of the supplied link, including its unwanted saved starting point.
const route = 'https://www.google.com/maps/dir/16.5383799,81.5047764/Kalyana+Mandapam%2FFunction+hall/data=!4m12!4m11!1m1!4e1!1m5!1m4!1s0x3a37cea71043717d:0x73d048e8edab384!8m2!3d16.6321926!4d81.60541409999999!2m1!11b1!3e0?utm_source=mstt_0';
const pin = 'https://www.google.com/maps?cid=521578142173410180';
assert.equal(mapsLink({ ...venue, map: route }), pin);
assert.ok(!mapsLink({ ...venue, map: route }).includes('16.5383799'));
const feature = mapsLink({ ...venue, map: 'https://www.google.com/maps/dir/?api=1&origin=Sender&destination=Exact+Venue&origin_place_id=sender-id&destination_place_id=destination-id&waypoints=Old+Stop' });
const featureQuery = new URL(feature).searchParams;
assert.equal(featureQuery.get('query'), 'Exact Venue'); assert.equal(featureQuery.get('query_place_id'), 'destination-id');
assert.equal(featureQuery.get('origin'), null); assert.equal(featureQuery.get('waypoints'), null);
assert.equal(new URL(mapsLink({ ...venue, map: 'https://maps.google.com/?saddr=Old+Location&daddr=16.6,81.6' })).searchParams.get('query'), '16.6,81.6');
assert.equal(new URL(mapsLink({ ...venue, map: 'https://www.google.com/maps/dir/Old+City/Exact+Venue/' })).searchParams.get('query'), 'Exact Venue');
assert.equal(new URL(mapsLink({ ...venue, map: 'https://www.google.com/maps/dir/Old/Target/data=!3d16.1!4d81.1!3d16.6!4d81.6' })).searchParams.get('query'), '16.6,81.6');
for (const map of ['', 'https://evil.test/maps/dir/A/B', 'https://maps.app.goo.gl.evil.test/fake', 'javascript:alert(1)', 'https://user:password@maps.google.com/maps', 'https://127.0.0.1/maps', 'https://maps.google.com:8443/maps']) {
  const url = new URL(mapsLink({ ...venue, map })); assert.equal(url.origin, 'https://www.google.com'); assert.equal(url.pathname, '/maps/search/'); assert.equal(url.searchParams.get('query'), venue.name+', '+venue.city);
}
assert.equal(new URL(mapsLink({ ...venue, map: 'A complete street address' })).searchParams.get('query'), 'A complete street address');
assert.equal(new URL(mapsLink({ ...venue, map: '16.6321926, 81.6054141' })).searchParams.get('query'), '16.6321926, 81.6054141');
assert.equal(mapsLink({ ...venue, map: short }), short, 'the browser must not try to expand short links');
const place = 'https://www.google.com/maps/place/Rambagh+Palace/@26.8973,75.8090,17z';
assert.equal(mapsLink({ ...venue, map: place }), place);
assert.equal(mapsLink({ ...venue, map: pin+'&origin=Old&saddr=Old&dir_action=navigate' }), pin);

const site = { name: 'sample-couple', data: { couple: ['A','B'], venue: { ...venue, map: short } }, expiresAt: '2099-01-01' };
let calls = [];
const resolved = await normalizeSiteMaps(site, async (url, options) => { calls.push(url); assert.equal(options.redirect, 'manual'); assert.ok(options.signal); return new Response(null, { status: 302, headers: { location: route } }); });
assert.equal(resolved.data.venue.map, pin); assert.equal(site.data.venue.map, short); assert.equal(resolved.data.couple, site.data.couple); assert.equal(calls.length, 1);
assert.equal((await normalizeSiteMaps({ ...site, data: { ...site.data, venue: { ...venue, map: route } } }, () => { throw Error('must not fetch full routes'); })).data.venue.map, pin);
for (const target of ['https://evil.test/steal', 'http://www.google.com/maps/dir/A/B', 'https://127.0.0.1/maps', 'https://www.google.com:8443/maps', 'https://user:password@www.google.com/maps']) {
  calls=[];
  const unchanged=await normalizeSiteMaps(site,async url=>{calls.push(url);return new Response(null,{status:302,headers:{location:target}});});
  assert.equal(unchanged,site); assert.deepEqual(calls,[short], 'unsafe redirects must not be followed');
}
calls=[]; await normalizeSiteMaps(site,async url=>{calls.push(url);return new Response(null,{status:302,headers:{location:short}});}); assert.equal(calls.length,3,'redirect loops must be bounded');
assert.equal(await normalizeSiteMaps(site,()=>{throw Error('Google is temporarily unavailable');}),site);
assert.equal(await normalizeSiteMaps(site,async()=>new Response('not a redirect')),site);
const noVenue = { data: {} }; assert.equal(await normalizeSiteMaps(noVenue), noVenue);
console.log('PASS: exact shared-route destination, place IDs, coordinates and addresses; no saved origin; preserved place links; bounded publication lookup; immutable data; safe redirects and Google outage fallback.');
