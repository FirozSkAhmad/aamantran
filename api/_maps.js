import { googleMapsUrl, mapsLink } from '../shared/invitation-actions.js';

const short = (u) => ['maps.app.goo.gl', 'goo.gl', 'share.google'].includes(u.hostname);

// Resolve only when publishing/updating the guest copy, never while an invitation
// is opening. A Maps short link may secretly contain the sender's whole old route.
export async function normalizeSiteMaps(site, fetcher = fetch) {
  const venue = site?.data?.venue;
  let current = googleMapsUrl(venue?.map);
  if (!current) return site;
  let map = mapsLink(venue);
  if (short(current)) {
    try {
      for (let hop = 0; hop < 3; hop++) {
        const response = await fetcher(current.href, { redirect: 'manual', signal: AbortSignal.timeout(2000) });
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (response.status < 300 || response.status >= 400 || !location) break;
        const next = googleMapsUrl(new URL(location, current).href);
        // Never follow arbitrary redirects, private IPs, credentials or HTTP.
        if (!next) break;
        current = next;
        if (!short(current)) { map = mapsLink({ ...venue, map: current.href }); break; }
      }
    } catch {} // A Google lookup outage must not prevent publishing the invitation.
  }
  return map === venue.map ? site : { ...site, data: { ...site.data, venue: { ...venue, map } } };
}
