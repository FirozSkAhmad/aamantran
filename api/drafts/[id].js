// GET /api/drafts/:id gives a template the details to show on the phone.
// PUT /api/drafts/:id lets the studio that made the draft update it as the customer
// types, so the link behind the QR code stays the same.
import { json, load, readBody, save } from '../_drafts.js';

const idOf = (request) => decodeURIComponent(new URL(request.url).pathname.split('/').pop());
const gone = () => json(404, { error: 'This preview link has expired. Open the studio again.' });

export async function GET(request) {
  const record = await load(idOf(request));
  return record ? json(200, record.data) : gone();
}

export async function PUT(request) {
  const id = idOf(request);
  const [record, body] = await Promise.all([load(id), readBody(request)]);
  if (!record || !body || body.key !== record.key) {
    return json(404, { error: 'That draft is gone. The studio will start a new one.' });
  }
  await save(id, { ...record, data: body.data, updatedAt: new Date().toISOString() });
  return json(200, { id, path: `/${record.template}/?draft=${id}` });
}
