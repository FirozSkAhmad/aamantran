// GET /:name (and legacy /i/:name/), rewritten here by vercel.json.
// Reads only the site's copy in Blob storage, never the database, so a sleeping
// free-tier database can't slow a guest down. The template page comes with the
// details inlined (no second request), the title and description WhatsApp shows,
// and a <base> so the template's own files load from its folder.
import { catalog, coupleNames, escape, liveUrl, notice, readSiteFile, NAME } from './_lib.js';
import { createHash } from 'node:crypto';
import { calendarText } from '../shared/invitation-actions.js';

const html = (page) =>
  new Response(page, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });

async function respond(request, head = false) {
  const url = new URL(request.url);
  if (url.searchParams.has('admin')) {
    const { adminGet } = await import('./_analytics.js');
    try { return await adminGet(request); }
    catch { return Response.json({ error: 'Analytics is temporarily unavailable. Please try again.' }, { status: 503, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' } }); }
  }
  const name = (url.searchParams.get('name') || '').toLowerCase();
  const home = `${url.origin}/`;
  const site = NAME.test(name) ? await readSiteFile(name) : null;
  if (!site) return notice(404, 'No invitation here yet', "This link isn't taken. It could be yours.", '', home);
  if (new Date(site.expiresAt) < new Date()) {
    return notice(410, 'This invitation has ended', 'Thank you for celebrating with us.', coupleNames(site.data), home);
  }

  // Share images use this existing function too, keeping within the hosting plan.
  // The renderer is loaded only for the bot's image request, not a guest's page.
  if (url.searchParams.get('image') === '1') {
    const { shareImage } = await import('../shared/share-image.js');
    return shareImage(site, head);
  }

  if (url.searchParams.get('calendar') === '1') {
    return new Response(head ? null : calendarText(site.data, liveUrl(name, request)), {
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `inline; filename="${name}.ics"`, 'Cache-Control': 'no-store' },
    });
  }

  const res = await fetch(new URL(`/${site.template}/index.html`, url.origin));
  if (!res.ok) return notice(503, 'This invitation is resting', 'Please try again in a moment.', '', home);
  const data = { ...site.data, brand: { name: process.env.SITE_DOMAIN || catalog.brand.domain, url: home } };
  // inside a <script>, "<" must never appear raw, or the details could end the tag
  const inline = JSON.stringify(data).replace(/</g, '\\u003c');
  const names = escape(coupleNames(site.data));
  const line = escape(site.data.headline || 'You are invited');
  // The opening card is rendered for any link from its saved details. A new image
  // URL when those details change prevents a crawler reusing an older couple's card.
  const version = createHash('sha256').update(JSON.stringify([site.template, site.data.couple, site.data.headline, site.data.nameFont])).digest('hex').slice(0, 12);
  const image = escape(`${url.origin}/api/site?name=${name}&image=1&v=${version}`);
  const sharing = `
  <link rel="alternate" type="text/calendar" href="${escape(`${url.origin}/${name}/event.ics`)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${escape(liveUrl(name, request))}">
  <meta property="og:site_name" content="${escape(catalog.brand.name)}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:secure_url" content="${image}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${names} — invitation opening card">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${names}">
  <meta name="twitter:description" content="${line}">
  <meta name="twitter:image" content="${image}">`;
  let page = (await res.text())
    .replace(/<head>/i, () => `<head>\n  <base href="/${site.template}/">\n  <script type="application/json" id="invite-data">${inline}</script>${sharing}`)
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${names}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*/i, (_, tag) => `${tag}${names}`)
    .replace(/(<meta property="og:description" content=")[^"]*/i, (_, tag) => `${tag}${line}`);
  if (process.env.ANALYTICS_ENABLED === '1') {
    page = page.replace(/<\/body>/i, () => `<script type="module" src="/shared/invitation-analytics.js" data-invitation-analytics="${name}"></script>\n</body>`);
  }
  return html(page);
}

export function GET(request) {
  return respond(request);
}

export async function POST(request) {
  const { analyticsPost } = await import('./_analytics.js');
  return analyticsPost(request);
}

// Link-preview bots sometimes ask with HEAD before fetching the page.
export async function HEAD(request) {
  const res = await respond(request, true);
  return new Response(null, { status: res.status, headers: res.headers });
}
