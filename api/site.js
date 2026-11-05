// GET /i/:name/ (rewritten here by vercel.json): a guest opens a published invitation.
// Reads only the site's copy in Blob storage, never the database, so a sleeping
// free-tier database can't slow a guest down. The template page comes with the
// details inlined (no second request), the title and description WhatsApp shows,
// and a <base> so the template's own files load from its folder.
import { catalog, coupleNames, escape, notice, readSiteFile, NAME } from './_lib.js';

const html = (page) =>
  new Response(page, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });

export async function GET(request) {
  const url = new URL(request.url);
  const name = (url.searchParams.get('name') || '').toLowerCase();
  const home = `${url.origin}/`;
  const site = NAME.test(name) ? await readSiteFile(name) : null;
  if (!site) return notice(404, 'No invitation here yet', "This link isn't taken. It could be yours.", '', home);
  if (new Date(site.expiresAt) < new Date()) {
    return notice(410, 'This invitation has ended', 'Thank you for celebrating with us.', coupleNames(site.data), home);
  }

  const res = await fetch(new URL(`/${site.template}/index.html`, url.origin));
  if (!res.ok) return notice(503, 'This invitation is resting', 'Please try again in a moment.', '', home);
  const data = { ...site.data, brand: { name: process.env.SITE_DOMAIN || catalog.brand.domain, url: home } };
  // inside a <script>, "<" must never appear raw, or the details could end the tag
  const inline = JSON.stringify(data).replace(/</g, '\\u003c');
  const names = escape(coupleNames(site.data));
  const line = escape(site.data.headline || 'You are invited');
  const page = (await res.text())
    .replace(/<head>/i, `<head>\n  <base href="/${site.template}/">\n  <script type="application/json" id="invite-data">${inline}</script>`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${names}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*/i, `$1${names}`)
    .replace(/(<meta property="og:description" content=")[^"]*/i, `$1${line}`);
  return html(page);
}

// Link-preview bots sometimes ask with HEAD before fetching the page.
export async function HEAD(request) {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
