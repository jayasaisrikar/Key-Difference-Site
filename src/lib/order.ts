// KD Wire order intake after Stripe payment. The form is only shown and only accepted for a real, paid
// Stripe Checkout Session bought through one of our Payment Links, and only once per payment.
// Env: STRIPE_SECRET_KEY (restricted key: Checkout Sessions read, Payment Links read, Payment Intents write),
//      KDW_ORDER_WEBHOOK_URL + KDW_ORDER_WEBHOOK_SECRET (n8n workflow that emails wire@ and logs the order).
import { packagesByPaymentLink } from './checkout.ts';

export type Order = {
  sessionId: string; paymentIntentId: string; packageId: string; packageName: string;
  amount: number; currency: string; email: string; name: string; company: string; livemode: boolean; submittedAt?: string;
};
export type Lookup = { ok: true; order: Order } | { ok: false; status: number; reason: 'config' | 'invalid' | 'unpaid' | 'unknown' | 'stripe' };
type Fetch = typeof fetch;
const SESSION_ID = /^cs_(?:live|test)_[A-Za-z0-9]{10,200}$/;
export const SUBMITTED_KEY = 'kdw_intake_submitted';

async function stripe(path: string, key: string, f: Fetch, body?: URLSearchParams) {
  const r = await f(`https://api.stripe.com/v1/${path}`, { method: body ? 'POST' : 'GET', body, headers: { Authorization: `Bearer ${key}` } });
  return { status: r.status, json: await r.json().catch(() => ({})) as any };
}

/** Looks the session up with Stripe; never trusts anything the browser sends except the session id. */
export async function lookupOrder(sessionId: string | null, { key = process.env.STRIPE_SECRET_KEY, f = fetch }: { key?: string; f?: Fetch } = {}): Promise<Lookup> {
  if (!key) return { ok: false, status: 503, reason: 'config' };
  if (!sessionId || !SESSION_ID.test(sessionId)) return { ok: false, status: 404, reason: 'invalid' };
  if (sessionId.startsWith('cs_test_') !== key.includes('_test_')) return { ok: false, status: 404, reason: 'invalid' };
  const { status, json: s } = await stripe(`checkout/sessions/${sessionId}?expand[]=payment_intent&expand[]=payment_link&expand[]=line_items`, key, f);
  if (status === 404) return { ok: false, status: 404, reason: 'invalid' };
  if (status !== 200) return { ok: false, status: 502, reason: 'stripe' };
  if (s.status !== 'complete' || s.payment_status !== 'paid' || !s.payment_intent?.id) return { ok: false, status: 402, reason: 'unpaid' };
  // A link is ours if it is in kdw-packages.json or carries the `kdw_key` metadata every KD Wire link is created with,
  // so a new or replaced Payment Link works without a code change as long as it has that metadata.
  const link = typeof s.payment_link === 'object' && s.payment_link ? s.payment_link : { id: s.payment_link };
  const known = packagesByPaymentLink.get(link.id);
  const kdwKey = link.metadata?.kdw_key;
  const pkg = known ?? (kdwKey ? { id: String(kdwKey), name: s.line_items?.data?.[0]?.description || String(kdwKey) } : null);
  if (!pkg) return { ok: false, status: 404, reason: 'unknown' };
  const company = (s.custom_fields ?? []).find((c: any) => c.key === 'company')?.text?.value ?? '';
  return { ok: true, order: {
    sessionId, paymentIntentId: s.payment_intent.id, packageId: pkg.id, packageName: pkg.name,
    amount: (s.amount_total ?? 0) / 100, currency: String(s.currency ?? 'usd').toUpperCase(),
    email: s.customer_details?.email ?? '', name: s.customer_details?.name ?? '', company, livemode: !!s.livemode,
    submittedAt: s.payment_intent.metadata?.[SUBMITTED_KEY] || undefined,
  } };
}

/** Records the submission on the payment itself, so the same payment can't be used twice. */
export async function markSubmitted(order: Order, { key = process.env.STRIPE_SECRET_KEY, f = fetch }: { key?: string; f?: Fetch } = {}) {
  const at = new Date().toISOString();
  const { status } = await stripe(`payment_intents/${order.paymentIntentId}`, key!, f, new URLSearchParams({ [`metadata[${SUBMITTED_KEY}]`]: at }));
  return status === 200 ? at : null;
}

export const FIELDS = {
  first_name: { label: 'Your name', max: 120, required: true },
  email: { label: 'Your email', max: 200, required: true, type: 'email' },
  title: { label: 'Press release title', max: 250, required: true },
  press_release_content: { label: 'Press release text', max: 60000, required: true, area: 16 },
  publishing_date: { label: 'Preferred publishing date', max: 10, required: false, type: 'date' },
  publishing_time: { label: 'Preferred time (and time zone)', max: 60, required: false },
  contact_person: { label: 'Media contact: name', max: 120, required: true },
  business_email: { label: 'Media contact: business email', max: 200, required: true, type: 'email' },
  country: { label: 'Country', max: 80, required: true },
  city: { label: 'City', max: 80, required: true },
  specific_requests: { label: 'Anything else we should know', max: 3000, required: false, area: 4 },
} as const;
export type FieldName = keyof typeof FIELDS;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
// Vercel functions accept request bodies up to 4.5 MB, so the image must stay well under that.
export const MAX_IMAGE = 3 * 1024 * 1024;

export type Submission = { values: Record<FieldName, string>; postImmediately: boolean; image?: { name: string; type: string; base64: string } };
/** Validates the posted form. Returns field errors, or the clean submission. */
export async function readSubmission(form: FormData): Promise<{ errors: Partial<Record<FieldName | 'featured_image', string>>; submission?: Submission; values: Record<string, string> }> {
  const values = {} as Record<FieldName, string>;
  const errors: Partial<Record<FieldName | 'featured_image', string>> = {};
  for (const [name, f] of Object.entries(FIELDS) as [FieldName, (typeof FIELDS)[FieldName]][]) {
    const v = String(form.get(name) ?? '').trim();
    values[name] = v;
    if (f.required && !v) errors[name] = 'Required';
    else if (v.length > f.max) errors[name] = `At most ${f.max} characters`;
    else if (v && 'type' in f && f.type === 'email' && !EMAIL.test(v)) errors[name] = 'Enter a valid email';
    else if (v && 'type' in f && f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[name] = 'Use the date picker';
  }
  let image: Submission['image'];
  const file = form.get('featured_image');
  if (file && typeof file !== 'string' && file.size > 0) {
    if (!IMAGE_TYPES.has(file.type)) errors.featured_image = 'JPG, PNG or WebP only';
    else if (file.size > MAX_IMAGE) errors.featured_image = "At most 3 MB";
    else image = { name: file.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120), type: file.type, base64: Buffer.from(await file.arrayBuffer()).toString('base64') };
  }
  if (Object.keys(errors).length) return { errors, values };
  return { errors, values, submission: { values, postImmediately: form.get('post_immediately') === 'on', image } };
}

/** Sends the order to the n8n intake workflow. Order details come from Stripe, never from the form. */
export async function forward(order: Order, sub: Submission, { url = process.env.KDW_ORDER_WEBHOOK_URL, secret = process.env.KDW_ORDER_WEBHOOK_SECRET, f = fetch }: { url?: string; secret?: string; f?: Fetch } = {}) {
  if (!url || !secret) return false;
  const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KDW-Order-Secret': secret }, body: JSON.stringify({ order, release: { ...sub.values, post_immediately: sub.postImmediately }, image: sub.image ?? null }) });
  return r.ok;
}
