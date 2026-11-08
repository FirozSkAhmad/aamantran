// POST /api/razorpay-webhook: Razorpay tells us a payment succeeded, even if the
// customer closed the page before the studio could say so. Set it up in Razorpay's
// dashboard (Settings, Webhooks) with the event payment.captured (or order.paid) and
// the same secret as RAZORPAY_WEBHOOK_SECRET.
import { json, sql } from './_lib.js';
import { publishPaid, webhookValid } from './_pay.js';

export async function POST(request) {
  const raw = await request.text();
  if (!webhookValid(raw, request.headers.get('x-razorpay-signature'))) return json(400, { error: 'bad signature' });
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json(400, { error: 'bad body' });
  }
  if (event.event !== 'payment.captured' && event.event !== 'order.paid') return json(200, { ignored: event.event });
  const payment = event.payload?.payment?.entity;
  const rzpOrderId = payment?.order_id || event.payload?.order?.entity?.id;
  if (!rzpOrderId) return json(200, { ignored: 'no order' });
  const [order] = await sql`select id from orders where rzp_order_id = ${rzpOrderId}`;
  if (!order) return json(200, { ignored: 'not ours' });
  const out = await publishPaid(order.id, payment?.id || 'webhook', request);
  if (out.error) console.error('Webhook could not publish:', out.error);
  return json(200, { ok: !out.error });
}
