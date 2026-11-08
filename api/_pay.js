// Razorpay, server side. The secret key lives only in Vercel's environment settings
// (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET) and is never sent
// to a browser. Test keys (rzp_test_…) and live keys work the same way: going live
// is swapping the keys.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { catalog, coupleNames, saveSiteFile, sql, token } from './_lib.js';

export const keyId = () => process.env.RAZORPAY_KEY_ID || '';
const keySecret = () => process.env.RAZORPAY_KEY_SECRET || '';
export const paymentsOn = () => Boolean(keyId() && keySecret());

// A plain, plausible email: something@something.tld. (Razorpay and the mail service
// check it properly; this only catches typos.)
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// What a plan costs, in paise, from the catalogue: never from the browser.
export const amountFor = (plan) => Math.round(plan.price * 100);

const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// The checkout's signature: HMAC-SHA256 of "<order id>|<payment id>" with the key secret.
export const checkoutSignature = (orderId, paymentId, secret = keySecret()) => createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
export const checkoutValid = (orderId, paymentId, signature) => Boolean(orderId && paymentId && signature) && same(checkoutSignature(orderId, paymentId), signature);
// A webhook's signature: HMAC-SHA256 of the raw body with the webhook secret.
export const webhookValid = (raw, signature) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  return Boolean(secret && signature) && same(createHmac('sha256', secret).update(raw).digest('hex'), signature);
};

// Creates the order at Razorpay (Basic auth: key id and secret).
export async function createRazorpayOrder({ amount, receipt, notes }) {
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${keyId()}:${keySecret()}`).toString('base64')}` },
    body: JSON.stringify({ amount, currency: 'INR', receipt, notes }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.id) throw new Error(out?.error?.description || `Razorpay said ${res.status}`);
  return out;
}

// Makes an order's invitation live. Safe to call twice (the checkout and the webhook
// both do, whichever comes first): a paid order is never published again.
export async function publishPaid(orderId, paymentId, request) {
  const [order] = await sql`select * from orders where id = ${orderId}`;
  if (!order) return { error: 'We could not find that order.', status: 404 };
  const plan = catalog.plans.find((p) => p.id === order.plan);
  const live = (name) => {
    const domain = process.env.SITE_DOMAIN;
    return domain ? `https://${name}.${domain}/` : `${new URL(request.url).origin}/i/${name}/`;
  };
  if (order.status === 'paid') {
    const [site] = await sql`select expires_at from sites where name = ${order.name}`;
    return { name: order.name, expiresAt: site?.expires_at, path: `/i/${order.name}/`, live: live(order.name) };
  }
  // claim the order first: only one of two simultaneous calls gets past this
  const [claimed] = await sql`update orders set status = 'paid', payment_id = ${paymentId}, paid_at = now() where id = ${orderId} and status = 'created' returning id`;
  if (!claimed) {
    const [again] = await sql`select status from orders where id = ${orderId}`;
    if (again?.status === 'paid') return publishPaid(orderId, paymentId, request);
    return { error: 'This order cannot be completed. Write to us and we will sort it out.', status: 409 };
  }
  const created = new Date();
  const expires = new Date(created.getTime() + plan.days * 864e5);
  const [site] = await sql`
    insert into sites (name, template_id, plan, data, created_at, expires_at, payment_status, email)
    values (${order.name}, ${order.template_id}, ${order.plan}, ${JSON.stringify(order.data)}, ${created.toISOString()}, ${expires.toISOString()}, 'paid', ${order.email})
    on conflict (name) do nothing
    returning name`;
  if (!site) {
    // paid, but someone else's link went live in the meantime: this needs a refund
    await sql`update orders set status = 'needs_refund' where id = ${orderId}`;
    console.error(`NEEDS REFUND: order ${orderId}, payment ${paymentId}, link ${order.name} was taken`);
    return { error: 'That link was taken just before your payment came through. Your money will be returned, and we will write to you.', status: 409 };
  }
  await sql`insert into payments (id, site_name, provider_ref, amount, status) values (${token(9)}, ${order.name}, ${paymentId}, ${order.amount}, 'paid')`;
  await saveSiteFile(order.name, { name: order.name, template: order.template_id, plan: order.plan, data: order.data, createdAt: created.toISOString(), expiresAt: expires.toISOString() });
  return { name: order.name, expiresAt: expires.toISOString(), path: `/i/${order.name}/`, live: live(order.name), names: coupleNames(order.data) };
}
