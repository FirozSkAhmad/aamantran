// Tests the engagement card's two buttons the way guests use them, without leaving
// the page (outside requests are intercepted, never sent):
//   Directions  → Google Maps directions to the venue; a pasted Google Maps link is
//                 used as is; anything that isn't a Google Maps link (a phishing link,
//                 javascript:) is never followed and becomes a search for the venue.
//   Palace Courtyard uses Android app links and inline Apple .ics events.
//   Other designs: Save the date → Android and computers: Google Calendar opens with the event filled
//                 in (title, exact UTC start/end, venue, a link back); iPhone: a choice
//                 of Apple Calendar (a valid .ics file) or Google Calendar.
//
//   node template-actions.mjs
//   node template-actions.mjs --id engagement-dawn   the same buttons on the sunrise design
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { args, launch, newPage, BASE, HERE } from './lib.mjs';

const o = args({ id: 'engagement-palace' });
const base = JSON.parse(readFileSync(path.resolve(HERE, '..', '..', o.id, 'invite.json'), 'utf8'));
// the sample invitation's own place and time, as the maps and calendars should receive them
const place = `${base.venue.name}, ${base.venue.city}`;
const start = new Date(base.date);
const end = new Date(start.getTime() + base.hours * 3600e3);
const utc = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures++;
};

const browser = await launch();
async function open(venue, { ua, mobile = true } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile, userAgent: ua, acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  const { routeAssets } = await import('./lib.mjs');
  await routeAssets(page);
  const data = { ...base, venue: { ...base.venue, ...venue } };
  await page.route(`${BASE}/${o.id}/__act.json`, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(data) }));
  // never actually leave for Google: answer outside pages with a blank page
  await ctx.route(/^https:\/\/(www\.google\.com|calendar\.google\.com|maps\.app\.goo\.gl|maps\.google\.com|share\.google)\//, (r) => r.fulfill({ contentType: 'text/html', body: '<title>outside</title>' }));
  await page.goto(`${BASE}/${o.id}/?data=__act.json`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 120000 });
  await page.evaluate(() => window.__seek(1));
  await page.waitForFunction(() => document.body.classList.contains('shine'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(800);
  return { ctx, page };
}

// --- Directions
const mapPrefix = o.id === 'engagement-palace' ? 'https://www.google.com/maps/search/' : 'https://www.google.com/maps/dir/';
const mapParameter = o.id === 'engagement-palace' ? 'query' : 'destination';
const mapPlace = (u) => new URL(u).searchParams.get(mapParameter);
const dirCases = [
  ['no link: show the venue by name', {}, (u) => u.startsWith(mapPrefix) && mapPlace(u) === place],
  ...(o.id === 'engagement-palace' ? [
    ['a shared Google place is preserved', { map: 'https://share.google/JmYhtDxCgWJ5GMwqH' }, (u) => u === 'https://share.google/JmYhtDxCgWJ5GMwqH'],
    ['a route loses the sender start', { map: 'https://www.google.com/maps/dir/?api=1&origin=Sender&destination=Exact+Venue&destination_place_id=exact-place' }, (u) => new URL(u).searchParams.get('query_place_id') === 'exact-place' && !u.includes('Sender') && !u.includes('origin=')],
  ] : []),
  ['a shared Maps link is preserved until publication', { map: 'https://maps.app.goo.gl/AbCdEf123' }, (u) => u === 'https://maps.app.goo.gl/AbCdEf123'],
  ['a full place link stays on that place', { map: 'https://www.google.com/maps/place/Rambagh+Palace/@26.8973,75.8090,17z' }, (u) => u.startsWith('https://www.google.com/maps/place/Rambagh+Palace')],
  ['a typed address selects that venue', { map: 'Bhawani Singh Rd, Rambagh, Jaipur 302005' }, (u) => mapPlace(u).includes('Bhawani Singh Rd')],
  ['coordinates select that pin', { map: '26.8973, 75.8090' }, (u) => mapPlace(u) === '26.8973, 75.8090'],
  ['a non-Google link is never followed', { map: 'https://evil.example.com/maps/phish' }, (u) => u.startsWith(mapPrefix) && !u.includes('evil')],
  ['a look-alike host is never followed', { map: 'https://maps.app.goo.gl.evil.com/x' }, (u) => u.startsWith(mapPrefix) && !u.includes('evil')],
  ['javascript: is never followed', { map: 'javascript:alert(1)' }, (u) => u.startsWith(mapPrefix) && !u.includes('javascript')],
];
for (const [what, venue, ok] of dirCases) {
  const { ctx, page } = await open(venue, { ua: ANDROID });
  const href = await page.getAttribute('#dir', 'href');
  const target = await page.getAttribute('#dir', 'target');
  const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), page.click('#dir')]);
  check(ok(href) && target === '_blank' && popup && popup.url() === href, `Directions: ${what}  → ${href.slice(0, 90)}`);
  await ctx.close();
}

// --- Palace Courtyard hands off through links, with the event already filled in.
if (o.id === 'engagement-palace') {
  for (const [label, opts] of [['Android', { ua: ANDROID }], ['desktop', { mobile: false }], ['Apple', { ua: IPHONE }]]) {
    const { ctx, page } = await open({}, opts);
    const href = await page.getAttribute('#cal', 'href');
    let url;
    if (label === 'Android') {
      const fallback = href.match(/S.browser_fallback_url=([^;]+);/)?.[1];
      url = new URL(decodeURIComponent(fallback));
      check(href.startsWith('intent://calendar.google.com/calendar/render?') && href.includes('package=com.google.android.calendar;') && href.split('#')[0].replace('intent:', 'https:') === url.href, 'Android: Google Calendar app intent with an equivalent browser fallback');
      await page.evaluate(() => document.querySelector('#cal').addEventListener('click', (event) => { window.__calendarTap = event.isTrusted; event.preventDefault(); }, { once: true }));
      await page.click('#cal');
      check(await page.evaluate(() => window.__calendarTap), 'Android: the intent is a directly tapped link');
    } else if (label === 'desktop') {
      const [popup] = await Promise.all([ctx.waitForEvent('page'), page.click('#cal')]);
      url = new URL(popup.url());
    } else {
      const ics = (await page.evaluate(async () => (await fetch(document.querySelector('#cal').href)).text())).replace(/\r\n /g, '');
      check(ics.includes('BEGIN:VCALENDAR') && ics.includes('SUMMARY:Ishita & Kabir · Engagement') && ics.includes('DTSTART:' + utc(start)) && ics.includes('DTEND:' + utc(end)), 'Apple: a complete event file with the correct time');
      check(!(await page.getAttribute('#cal', 'download')), 'Apple: inline calendar event instead of a forced file download');
    }
    if (url) {
      const q = url.searchParams;
      check(q.get('action') === 'TEMPLATE' && q.get('text') === 'Ishita & Kabir · Engagement' && q.get('dates') === utc(start) + '/' + utc(end) && q.get('location') === place && q.get('details').includes('/' + o.id + '/'), label + ': complete Google Calendar event');
    }
    check(!page.errors.length, label + ': no page errors ' + page.errors.join(' | '));
    await ctx.close();
  }
} else {
  // --- Save the date: Android and desktop go straight to Google Calendar
  for (const [label, opts] of [['Android phone', { ua: ANDROID }], ['computer', { mobile: false }]]) {
    const { ctx, page } = await open({}, opts);
    const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), page.click('#cal')]);
    const u = popup ? new URL(popup.url()) : null;
    const q = u?.searchParams;
    check(
      u && u.host === 'calendar.google.com' && q.get('action') === 'TEMPLATE' && q.get('text') === 'Ishita & Kabir · Engagement' && q.get('dates') === `${utc(start)}/${utc(end)}` && q.get('location') === place && q.get('details').includes(`/${o.id}/`),
      `Save the date on a ${label}: Google Calendar with ${q?.get('dates')} at ${q?.get('location')}`,
    );
    check(await page.isHidden('#cal-sheet'), `Save the date on a ${label}: no extra menu`);
    await ctx.close();
  }
  
  // --- Save the date on an iPhone: a choice of Apple Calendar or Google Calendar
  {
    const { ctx, page } = await open({}, { ua: IPHONE });
    await page.click('#cal');
    check(await page.isVisible('#cal-sheet'), 'iPhone: tapping Save the date shows the calendar choice');
    const labels = await page.$eval('#cal-sheet button', (b) => b.map((x) => x.textContent));
    check(labels.join('|') === 'Apple Calendar|Google Calendar|Not now', `iPhone: choices are ${labels.join(', ')}`);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#cal-sheet [data-cal="apple"]')]);
    const ics = readFileSync(await download.path(), 'utf8');
    const has = (...parts) => parts.every((p) => ics.includes(p));
    check(
      download.suggestedFilename() === 'engagement.ics' && has('BEGIN:VCALENDAR', 'BEGIN:VEVENT', `DTSTART:${utc(start)}`, 'SUMMARY:Ishita & Kabir · Engagement', `LOCATION:${place.replace(/,/g, '\\,')}`) && ics.trimEnd().endsWith('END:VCALENDAR'),
      `iPhone: Apple Calendar gets a valid event file (starting ${utc(start)}: the sample's time, in UTC)`,
    );
    check(await page.isHidden('#cal-sheet'), 'iPhone: the choice closes after picking');
    await page.click('#cal');
    const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), page.click('#cal-sheet [data-cal="google"]')]);
    check(popup && popup.url().startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'), 'iPhone: Google Calendar opens with the event');
    await page.click('#cal');
    await page.click('#cal-sheet [data-cal="close"]');
    check(await page.isHidden('#cal-sheet'), 'iPhone: "Not now" closes the choice');
    await page.click('#cal');
    await page.mouse.click(195, 300);
    check(await page.isHidden('#cal-sheet'), 'iPhone: tapping elsewhere closes the choice');
    check(!page.errors.length, `no page errors ${page.errors.join(' | ')}`);
    await ctx.close();
  }
}
await browser.close();
console.log(failures ? `\n${failures} checks failed` : '\nevery check passed');
process.exit(failures ? 1 : 0);

