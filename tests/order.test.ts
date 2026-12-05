import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupOrder, markSubmitted, readSubmission, forward, SUBMITTED_KEY } from '../src/lib/order.ts';
import { sectors } from '../src/lib/checkout.ts';

const KEY = 'rk_test_abc';
const ours = sectors[0].packages[0];
const SID = 'cs_test_a1B2c3D4e5F6g7H8';
function stripeMock(session: any, calls: string[] = []) {
  return (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    if (url.includes('/payment_intents/')) return new Response('{}', { status: 200 });
    if (!session) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(session), { status: 200 });
  }) as typeof fetch;
}
const paid = (over: any = {}) => ({ status: 'complete', payment_status: 'paid', payment_link: ours.paymentLinkId, amount_total: ours.price * 100, currency: 'usd', livemode: false,
  customer_details: { email: 'buyer@example.com', name: 'Buyer' }, custom_fields: [{ key: 'company', text: { value: 'Acme' } }], payment_intent: { id: 'pi_1', metadata: {} }, ...over });

test('no Stripe key configured: form is closed', async () => {
  assert.deepEqual(await lookupOrder(SID, { key: '', f: stripeMock(paid()) }), { ok: false, status: 503, reason: 'config' });
});
test('missing, malformed or wrong-mode session ids never reach Stripe', async () => {
  const calls: string[] = [];
  for (const id of [null, '', 'abc', 'cs_test_x', 'cs_live_a1B2c3D4e5F6g7H8', 'cs_test_a1B2c3D4/../x']) {
    const r = await lookupOrder(id, { key: KEY, f: stripeMock(paid(), calls) });
    assert.equal(r.ok, false);
  }
  assert.equal(calls.length, 0);
});
test('unknown session id is rejected', async () => {
  assert.equal((await lookupOrder(SID, { key: KEY, f: stripeMock(null) })).ok, false);
});
test('unpaid or open sessions are rejected', async () => {
  for (const s of [paid({ payment_status: 'unpaid' }), paid({ status: 'open' }), paid({ payment_intent: null })]) {
    const r = await lookupOrder(SID, { key: KEY, f: stripeMock(s) });
    assert.equal(r.ok, false); if (!r.ok) assert.equal(r.reason, 'unpaid');
  }
});
test('a paid session from someone else’s payment link is rejected', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid({ payment_link: 'plink_notours' })) });
  assert.equal(r.ok, false); if (!r.ok) assert.equal(r.reason, 'unknown');
});
test('a new Payment Link not in the data file works if it carries kdw_key metadata (as Stripe returns it expanded)', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid({ payment_link: { id: 'plink_new', metadata: { kdw_key: 'SPC-1' } }, line_items: { data: [{ description: 'Space Starter' }] } })) });
  assert.ok(r.ok); if (r.ok) { assert.equal(r.order.packageId, 'SPC-1'); assert.equal(r.order.packageName, 'Space Starter'); }
});
test('an expanded Payment Link without kdw_key metadata and not in the data file is rejected', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid({ payment_link: { id: 'plink_other', metadata: {} } })) });
  assert.equal(r.ok, false); if (!r.ok) assert.equal(r.reason, 'unknown');
});
test('a known link still resolves when Stripe returns it expanded', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid({ payment_link: { id: ours.paymentLinkId, metadata: {} } })) });
  assert.ok(r.ok); if (r.ok) assert.equal(r.order.packageName, ours.name);
});
test('a paid order of ours is accepted; package and buyer come from Stripe', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid()) });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.order.packageId, ours.id); assert.equal(r.order.amount, ours.price); assert.equal(r.order.email, 'buyer@example.com'); assert.equal(r.order.company, 'Acme'); assert.equal(r.order.submittedAt, undefined); }
});
test('a payment that was already used shows as submitted', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid({ payment_intent: { id: 'pi_1', metadata: { [SUBMITTED_KEY]: '2026-12-06T10:00:00Z' } } })) });
  assert.ok(r.ok && r.order.submittedAt);
});
test('marking a submission writes metadata on the payment intent', async () => {
  const calls: string[] = [];
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid()) });
  assert.ok(r.ok);
  if (r.ok) assert.ok(await markSubmitted(r.order, { key: KEY, f: stripeMock(paid(), calls) }));
  assert.match(calls[0], /^POST https:\/\/api\.stripe\.com\/v1\/payment_intents\/pi_1$/);
});
const form = (over: Record<string, string> = {}) => { const f = new FormData(); for (const [k, v] of Object.entries({ first_name: 'A', email: 'a@b.co', title: 'T', press_release_content: 'Body', contact_person: 'C', business_email: 'c@d.co', country: 'US', city: 'NY', ...over })) f.set(k, v); return f; };
test('form validation: required fields, emails, image type', async () => {
  assert.ok((await readSubmission(form())).submission);
  assert.equal((await readSubmission(form({ title: '' }))).errors.title, 'Required');
  assert.ok((await readSubmission(form({ business_email: 'nope' }))).errors.business_email);
  const f = form(); f.set('featured_image', new File(['x'], 'x.gif', { type: 'image/gif' }));
  assert.ok((await readSubmission(f)).errors.featured_image);
});
test('forwarding needs the webhook secret and sends Stripe’s order data', async () => {
  const r = await lookupOrder(SID, { key: KEY, f: stripeMock(paid()) }); assert.ok(r.ok); if (!r.ok) return;
  const sub = (await readSubmission(form())).submission!;
  assert.equal(await forward(r.order, sub, { url: 'https://n8n.example/x', secret: '' }), false);
  let sent: any; let hdr = '';
  const ok = await forward(r.order, sub, { url: 'https://n8n.example/x', secret: 's3cret', f: (async (_u: string, init: any) => { sent = JSON.parse(init.body); hdr = init.headers['X-KDW-Order-Secret']; return new Response('{}', { status: 200 }); }) as any });
  assert.ok(ok); assert.equal(hdr, 's3cret'); assert.equal(sent.order.packageId, ours.id); assert.equal(sent.release.title, 'T');
});
