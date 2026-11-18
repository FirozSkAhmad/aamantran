// GET /api/my/:name  the details of one of your invitations, for the studio to edit.
// PUT /api/my/:name  saves changed details. The link, the design and the end date stay
// as they were bought; only the details change. Only the Google account that paid can.
import { NAME, json, readBody, saveSiteFile, sql } from '../_lib.js';
import { needUser } from '../_auth.js';

const nameOf = (request) => decodeURIComponent(new URL(request.url).pathname.split('/').pop());
const mine = async (name, email) => {
  const [site] = NAME.test(name) ? await sql`select name, template_id, plan, data, created_at, expires_at from sites where name = ${name} and email = ${email}` : [];
  return site;
};
const notYours = () => json(404, { error: 'We couldn’t find that invitation on your account.' });

export async function GET(request) {
  const { user, error } = needUser(request);
  if (error) return error;
  const site = await mine(nameOf(request), user.email);
  return site ? json(200, { name: site.name, template: site.template_id, data: site.data, expiresAt: site.expires_at }) : notYours();
}

export async function PUT(request) {
  const { user, error } = needUser(request, { write: true });
  if (error) return error;
  const body = await readBody(request);
  if (!body) return json(400, { error: "Something in the details didn't come through. Reload and try again." });
  const site = await mine(nameOf(request), user.email);
  if (!site) return notYours();
  if (new Date(site.expires_at) < new Date()) return json(410, { error: 'This invitation has ended, so it can no longer be changed.' });
  await sql`update sites set data = ${JSON.stringify(body.data)} where name = ${site.name} and email = ${user.email}`;
  // the copy guests read, with the same dates as before
  await saveSiteFile(site.name, { name: site.name, template: site.template_id, plan: site.plan, data: body.data, createdAt: new Date(site.created_at).toISOString(), expiresAt: new Date(site.expires_at).toISOString() });
  return json(200, { name: site.name });
}
