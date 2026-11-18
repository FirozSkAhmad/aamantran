// POST /api/invitations: publish an invitation at its own link, live until its plan
// ends. The site goes into the database, and a copy into Blob storage for guests'
// visits to read. This is the free early-access path, used only while no Razorpay
// keys are set; with keys, publishing goes through api/orders.js and a payment.
import { catalog, json, knownTemplate, liveUrl, nameProblem, readBody, saveSiteFile, sql } from './_lib.js';
import { paymentsOn } from './_pay.js';
import { googleOn, needUser } from './_auth.js';

export async function POST(request) {
  // once Razorpay keys are set, a link goes live only by paying (api/orders.js)
  if (paymentsOn()) return json(402, { error: 'Payment is needed to publish. Reload the studio and use Pay.' });
  // the signed-in Google account owns the invitation, so it can change it later
  let email = null;
  if (googleOn()) {
    const { user, error } = needUser(request, { write: true });
    if (error) return error;
    email = user.email;
  }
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
    insert into sites (name, template_id, plan, data, created_at, expires_at, email)
    values (${name}, ${body.template}, ${plan.id}, ${JSON.stringify(body.data)}, ${created.toISOString()}, ${expires.toISOString()}, ${email})
    on conflict (name) do nothing
    returning name`;
  if (!site) return json(409, { error: 'Someone took that link a moment ago. Try another.' });

  await saveSiteFile(name, { name, template: body.template, plan: plan.id, data: body.data, createdAt: created.toISOString(), expiresAt: expires.toISOString() });
  const live = liveUrl(name, request);
  return json(201, { name, expiresAt: expires.toISOString(), path: `/i/${name}/`, live, local: live });
}
