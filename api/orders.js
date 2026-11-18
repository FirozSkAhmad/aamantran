// POST /api/orders: the studio asks to pay for a link. We check the name, plan and
// email, work out the price ourselves from the catalogue, create the order at Razorpay
// and keep the invitation until the payment is verified (api/payments/verify.js).
// With no Razorpay keys set (early access) it says so, and the studio publishes free.
import { catalog, json, knownTemplate, nameProblem, readBody, sql, token } from './_lib.js';
import { amountFor, createRazorpayOrder, EMAIL, keyId, paymentsOn } from './_pay.js';
import { googleOn, needUser } from './_auth.js';

// Whether payments are on, so the studio knows to ask for an email and show a price.
export const GET = () => json(200, { payments: paymentsOn() });

export async function POST(request) {
  if (!paymentsOn()) return json(200, { free: true });
  const body = await readBody(request);
  if (!body || !knownTemplate(body.template)) {
    return json(400, { error: "Something in the details didn't come through. Reload the studio and try again." });
  }
  const name = String(body.name || '').toLowerCase();
  // With Google sign-in on, the owner is the Google account that is paying: never an email typed in
  let email = String(body.email || '').trim().toLowerCase();
  if (googleOn()) {
    const { user, error } = needUser(request, { write: true });
    if (error) return error;
    email = user.email;
  }
  const plan = catalog.plans.find((p) => p.id === body.plan);
  const problem =
    (await nameProblem(name)) ||
    (plan ? null : 'Choose how long your link should stay live.') ||
    (EMAIL.test(email) && email.length <= 120 ? null : 'Enter your email, so we can send you your link and a way back in to edit it.');
  if (problem) return json(409, { error: problem });
  // someone else is paying for this name right now: hold it for them for 15 minutes
  const [held] = await sql`select 1 from orders where name = ${name} and status = 'created' and email <> ${email} and created_at > now() - interval '15 minutes'`;
  if (held) return json(409, { error: 'Someone is paying for that link right now. Try another, or try again in a few minutes.' });

  const id = token(9);
  const amount = amountFor(plan);
  try {
    const rzp = await createRazorpayOrder({ amount, receipt: id, notes: { link: name, plan: plan.id, email } });
    await sql`
      insert into orders (id, rzp_order_id, name, template_id, plan, email, amount, data)
      values (${id}, ${rzp.id}, ${name}, ${body.template}, ${plan.id}, ${email}, ${amount}, ${JSON.stringify(body.data)})`;
    return json(201, { orderId: id, razorpayOrderId: rzp.id, key: keyId(), amount, currency: 'INR', description: `${plan.label} · ${name}`, email });
  } catch (err) {
    console.error('Could not create the order:', err.message);
    return json(502, { error: 'We could not start the payment. Please try again in a moment.' });
  }
}
