// GET /api/my: the invitations that belong to the signed-in Google account.
import { coupleNames, json, liveUrl, sql } from '../_lib.js';
import { needUser } from '../_auth.js';

export async function GET(request) {
  const { user, error } = needUser(request);
  if (error) return error;
  const rows = await sql`select name, template_id, plan, data, expires_at from sites where email = ${user.email} order by created_at desc`;
  return json(200, {
    invitations: rows.map((r) => ({ name: r.name, template: r.template_id, plan: r.plan, couple: coupleNames(r.data), expiresAt: r.expires_at, live: liveUrl(r.name, request), path: `/i/${r.name}/` })),
  });
}
