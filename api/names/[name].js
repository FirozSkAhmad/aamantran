// GET /api/names/:name: is this link free? The studio asks while the customer types.
import { json, nameProblem } from '../_lib.js';

export async function GET(request) {
  const name = decodeURIComponent(new URL(request.url).pathname.split('/').pop());
  const problem = await nameProblem(name);
  return json(200, { available: !problem, reason: problem });
}
