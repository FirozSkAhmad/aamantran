// POST   /api/admin/sites          publish an invitation with no payment; `replace: true`
//                                  takes over a link that is already used
// DELETE /api/admin/sites?name=x   take an invitation down (its row and its guest copy)
// Only with the owner's ADMIN_KEY (see api/_admin.js).
import { del } from '@vercel/blob';
import { catalog, json, knownTemplate, liveUrl, NAME, readBody, saveSiteFile, siteFile, sql } from '../_lib.js';
import { adminOnly } from '../_admin.js';

export async function POST(request) {
  const denied = adminOnly(request);
  if (denied) return denied;
  const body = await readBody(request);
  const name = String(body?.name || '').toLowerCase();
  const plan = catalog.plans.find((p) => p.id === body?.plan) || catalog.plans.at(-1);
  if (!body || !knownTemplate(body.template) || !NAME.test(name)) return json(400, { error: 'Needs name, template and data.' });
  if (body.replace) await sql`delete from sites where name = ${name}`;
  const created = new Date();
  const expires = new Date(created.getTime() + plan.days * 864e5);
  const [site] = await sql`
    insert into sites (name, template_id, plan, data, created_at, expires_at, email)
    values (${name}, ${body.template}, ${plan.id}, ${JSON.stringify(body.data)}, ${created.toISOString()}, ${expires.toISOString()}, ${body.email ? String(body.email).toLowerCase() : null})
    on conflict (name) do nothing
    returning name`;
  if (!site) return json(409, { error: 'That link is taken. Send replace: true to take it over.' });
  await saveSiteFile(name, { name, template: body.template, plan: plan.id, data: body.data, createdAt: created.toISOString(), expiresAt: expires.toISOString() });
  const live = liveUrl(name, request);
  return json(201, { name, expiresAt: expires.toISOString(), path: `/i/${name}/`, live });
}

export async function DELETE(request) {
  const denied = adminOnly(request);
  if (denied) return denied;
  const name = String(new URL(request.url).searchParams.get('name') || '').toLowerCase();
  if (!NAME.test(name)) return json(400, { error: 'Needs ?name=' });
  const gone = await sql`delete from sites where name = ${name} returning name`;
  await del(siteFile(name)).catch(() => {});
  return json(200, { deleted: gone.map((r) => r.name) });
}
