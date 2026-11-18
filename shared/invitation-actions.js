// Shared by the card and its downloadable event, so both use the same place/time.
export function mapsLink(venue = {}) {
  const given = String(venue.map || '').trim();
  try {
    const u = new URL(given);
    const host = u.hostname.toLowerCase();
    const googleHost = /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/.test(host);
    const isMaps = u.protocol === 'https:' && (
      (host === 'share.google' && /^\/[\w-]+\/?$/.test(u.pathname)) ||
      host === 'maps.app.goo.gl' ||
      (host === 'goo.gl' && u.pathname.startsWith('/maps')) ||
      (googleHost && (host.startsWith('maps.') || u.pathname === '/maps' || u.pathname.startsWith('/maps/')))
    );
    if (isMaps) return u.href;
  } catch {}
  const place = (given && !/^[a-z]+:/i.test(given) ? given : '') || venue.mapQuery || [venue.name, venue.city].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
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
