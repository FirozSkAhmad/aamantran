// Shared by the card and its downloadable event, so both use the same place/time.
export function googleMapsUrl(value) {
  try {
    const u = new URL(value);
    const host = u.hostname.toLowerCase();
    const googleHost = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/.test(host);
    const isMaps = u.protocol === 'https:' && !u.username && !u.password && !u.port && (
      (host === 'share.google' && /^\/[\w-]+\/?$/.test(u.pathname)) ||
      host === 'maps.app.goo.gl' ||
      (host === 'goo.gl' && u.pathname.startsWith('/maps')) ||
      (googleHost && (host.startsWith('maps.') || u.pathname === '/maps' || u.pathname.startsWith('/maps/')))
    );
    if (isMaps) return u;
  } catch {}
  return null;
}

const mapSearch = (place, placeId) => {
  const q = new URLSearchParams({ api: '1', query: place });
  if (placeId) q.set('query_place_id', placeId);
  return `https://www.google.com/maps/search/?${q}`;
};

export function mapsLink(venue = {}) {
  const given = String(venue.map || '').trim();
  const u = googleMapsUrl(given);
  if (u) {
    const q = u.searchParams;
    const route = /\/maps\/dir(?:\/|$)/.test(u.pathname);
    if (route || q.has('destination') || q.has('daddr')) {
      let path;
      try { path = decodeURIComponent(u.pathname); } catch { path = u.pathname; }
      const destination = q.get('destination') || q.get('daddr');
      const placeId = q.get('destination_place_id');
      if (placeId && destination) return mapSearch(destination, placeId);
      // Google shared routes embed the destination's exact listing ID. Keep it,
      // rather than the sender's starting coordinate or the route's camera centre.
      const listings = [...path.matchAll(/!1s0x[\da-f]+:0x([\da-f]{1,16})(?=!|\/|$)/gi)];
      if (listings.length && typeof BigInt === 'function') return `https://www.google.com/maps?cid=${BigInt('0x' + listings.at(-1)[1])}`;
      if (destination) return mapSearch(destination);
      const points = [...path.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
      if (points.length) return mapSearch(points.at(-1).slice(1).join(','));
      const places = path.split(/\/maps\/dir\//)[1]?.split('/').filter((s) => s && !s.startsWith('data=') && !s.startsWith('@'));
      if (places?.length) return mapSearch(places.at(-1).replace(/\+/g, ' '));
      return mapSearch(venue.mapQuery || [venue.name, venue.city].filter(Boolean).join(', '));
    }
    // Even an ordinary place link can carry a sender's old starting-point fields.
    for (const key of ['origin', 'origin_place_id', 'saddr', 'dir_action']) q.delete(key);
    return u.href;
  }
  const place = (given && !/^[a-z]+:/i.test(given) ? given : '') || venue.mapQuery || [venue.name, venue.city].filter(Boolean).join(', ');
  // Show the venue first. Guests choose Directions in Maps from their own location.
  return mapSearch(place);
}

export function calendarPlatform(device) {
  if (/iPad|iPhone|iPod|Macintosh/.test(device.userAgent || '') || /^Mac/.test(device.platform || '')) return 'apple';
  if (/Android/.test(device.userAgent || '') || device.userAgentData?.platform === 'Android') return 'android';
  return 'web';
}

const utc = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function calendarEvent(data, invitationUrl) {
  const names = (data.couple || []).map((n) => typeof n === 'string' ? n : n?.name || '').filter(Boolean).join(' & ');
  const start = new Date(data.date);
  if (!Number.isFinite(start.getTime())) throw new RangeError('The invitation date is invalid');
  const hours = Number(data.hours) > 0 ? Number(data.hours) : 4;
  return {
    title: `${names} · Engagement`, start,
    end: new Date(start.getTime() + hours * 3600e3),
    location: [data.venue?.name, data.venue?.city].filter(Boolean).join(', '),
    details: `${names} invite you to their engagement.\n${invitationUrl}\nDirections: ${mapsLink(data.venue)}`,
  };
}

export function googleCalendarUrl(data, invitationUrl) {
  const ev = calendarEvent(data, invitationUrl);
  const query = new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${utc(ev.start)}/${utc(ev.end)}`, details: ev.details, location: ev.location, ctz: data.timezone || 'Asia/Kolkata' });
  return `https://calendar.google.com/calendar/render?${query}`;
}

// A real link, tapped by the guest, lets Android hand off to the installed app.
// Chrome uses the ordinary event editor if the app can't handle the request.
export function googleCalendarAppUrl(data, invitationUrl) {
  const web = googleCalendarUrl(data, invitationUrl);
  return `${web.replace(/^https:/, 'intent:')}#Intent;scheme=https;package=com.google.android.calendar;S.browser_fallback_url=${encodeURIComponent(web)};end`;
}

const escapeText = (value) => String(value || '').replace(/\r\n?/g, '\n').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&');
// iCalendar lines are limited to 75 UTF-8 bytes, including on names in Indian scripts.
function fold(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let part = '', bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) { parts.push(part); part = ' '; bytes = 1; }
    part += char; bytes += size;
  }
  parts.push(part);
  return parts.join('\r\n');
}

export function calendarText(data, invitationUrl, stamp = new Date()) {
  const ev = calendarEvent(data, invitationUrl);
  const url = new URL(invitationUrl);
  const uid = `${encodeURIComponent(url.host + url.pathname + url.search)}@lovefinch`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lovefinch//Invitation//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${utc(stamp)}`, `DTSTART:${utc(ev.start)}`, `DTEND:${utc(ev.end)}`,
    `SUMMARY:${escapeText(ev.title)}`, `LOCATION:${escapeText(ev.location)}`, `DESCRIPTION:${escapeText(ev.details)}`,
    `URL:${invitationUrl}`, 'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}
