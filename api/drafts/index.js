// POST /api/drafts: the studio starts a draft and gets back its id, the secret key
// that lets only that studio change it, and the link behind the QR code.
import { json, knownTemplate, readBody, sql, token } from '../_lib.js';

export async function POST(request) {
  const body = await readBody(request);
  if (!body || !knownTemplate(body.template)) {
    return json(400, { error: "Something in the details didn't come through. Reload the studio and try again." });
  }
  const id = token(6);
  const key = token(12);
  await sql`insert into drafts (id, key, template_id, data) values (${id}, ${key}, ${body.template}, ${JSON.stringify(body.data)})`;
  return json(201, { id, key, path: `/${body.template}/?draft=${id}` });
}
