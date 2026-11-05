// GET /api/drafts/:id gives a template the details to show on the phone.
// PUT /api/drafts/:id lets the studio that made the draft update it as the customer
// types, so the link behind the QR code stays the same.
import { DRAFT_ID, json, readBody, sql } from '../_lib.js';

const idOf = (request) => decodeURIComponent(new URL(request.url).pathname.split('/').pop());

export async function GET(request) {
  const id = idOf(request);
  const [draft] = DRAFT_ID.test(id) ? await sql`select data from drafts where id = ${id}` : [];
  return draft ? json(200, draft.data) : json(404, { error: 'This preview link has expired. Open the studio again.' });
}

export async function PUT(request) {
  const id = idOf(request);
  const body = await readBody(request);
  // the key check is part of the update, so a wrong key simply changes nothing
  const [draft] =
    body && DRAFT_ID.test(id)
      ? await sql`update drafts set data = ${JSON.stringify(body.data)}, updated_at = now() where id = ${id} and key = ${String(body.key)} returning template_id`
      : [];
  if (!draft) return json(404, { error: 'That draft is gone. The studio will start a new one.' });
  return json(200, { id, path: `/${draft.template_id}/?draft=${id}` });
}
