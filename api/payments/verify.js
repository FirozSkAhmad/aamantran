// POST /api/payments/verify: the studio reports that Razorpay's checkout succeeded.
// The signature proves it was Razorpay, not the browser, that said so; only then does
// the invitation go live.
import { json, sql } from '../_lib.js';
import { checkoutValid, publishPaid } from '../_pay.js';

export async function POST(request) {
  const b = await request.json().catch(() => null);
  if (!b || !b.orderId) return json(400, { error: 'Something went wrong with the payment details.' });
  const [order] = await sql`select rzp_order_id from orders where id = ${String(b.orderId)}`;
  if (!order || !checkoutValid(order.rzp_order_id, b.razorpay_payment_id, b.razorpay_signature)) {
    return json(400, { error: 'We could not confirm that payment. If money left your account, write to us and we will sort it out.' });
  }
  const out = await publishPaid(String(b.orderId), String(b.razorpay_payment_id), request);
  return out.error ? json(out.status, { error: out.error }) : json(201, out);
}
