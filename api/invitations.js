// POST /api/invitations: publish an invitation at its own link, live until its plan
// ends. The site goes into the database, and a copy into Blob storage for guests'
// visits to read. Payment stays "pending" until Razorpay is wired in; for now
// (early access) the link goes live straight away.
import { catalog, json, knownTemplate, liveUrl, nameProblem, readBody, saveSiteFile, sql } from './_lib.js';

export async function POST(request) {
  const body = await readBody(request);
  if (!body || !knownTemplate(body.template)) {
    return json(400, { error: "Something in the details didn't come through. Reload the studio and try again." });
  }
  const name = String(body.name || '').toLowerCase();
  const plan = catalog.plans.find((p) => p.id === body.plan);
  const problem = (await nameProblem(name)) || (plan ? null : 'Choose how long your link should stay live.');
  if (problem) return json(409, { error: problem });

  const created = new Date();
  const expires = new Date(created.getTime() + plan.days * 864e5);
  // "on conflict do nothing": if two people publish the same name at once, one wins
  const [site] = await sql`
    insert into sites (name, template_id, plan, data, created_at, expires_at)
    values (${name}, ${body.template}, ${plan.id}, ${JSON.stringify(body.data)}, ${created.toISOString()}, ${expires.toISOString()})
    on conflict (name) do nothing
    returning name`;
  if (!site) return json(409, { error: 'Someone took that link a moment ago. Try another.' });

  await saveSiteFile(name, { name, template: body.template, plan: plan.id, data: body.data, createdAt: created.toISOString(), expiresAt: expires.toISOString() });
  const live = liveUrl(name, request);
  return json(201, { name, expiresAt: expires.toISOString(), path: `/i/${name}/`, live, local: live });
}
