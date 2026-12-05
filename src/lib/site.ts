import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { legacyCheckout } from './checkout.ts';

const commerce = /^\/(?:cart|checkout|my-account|shop|product)(?:\/|$)/i;
const privateRoute = /^\/(?:wp-admin|wp-json|wp-login\.php|wp-cron\.php|xmlrpc\.php|wc-api|wp-comments-post\.php)(?:\/|$)/i;
const commerceKeys = ['add-to-cart', 'wc-ajax', 'remove_item'];
const collections = new Set(['pages', 'press-releases', 'events']);
const entryPattern = /^page-[a-f0-9]{20}$/;
const blockPattern = /^b[1-9][0-9]*$/;
const headers = { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'strict-origin-when-cross-origin' };

export function escapeHtml(value: unknown) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function normalizePath(path: string) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /%2f|%5c|%00/i.test(path)) throw new Error('Invalid route');
  const decoded = decodeURIComponent(path);
  if (decoded.split('/').some(x => x === '.' || x === '..') || /[\x00-\x1f]/.test(decoded)) throw new Error('Invalid route');
  return path === '/' || path.endsWith('/') ? path : `${path}/`;
}

export type ContentEntry = { title?: string; description?: string; sections?: { id: string; text: string }[]; images?: { id: string; src?: string; alt?: string; upload?: string | null }[]; links?: { id: string; href?: string }[]; route?: string };
const safeUrl = (v: unknown) => typeof v === 'string' && !/^\s*(?:javascript|vbscript|data:text)/i.test(v);
function setAttr(tag: string, name: string, value: string) {
  const re = new RegExp(`\\s${name}\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+)`, 'i');
  const attr = ` ${name}="${escapeHtml(value)}"`;
  return re.test(tag) ? tag.replace(re, () => attr) : tag.replace(/\s*\/?>$/, m => attr + m);
}
export function overlay(html: string, entry: ContentEntry) {
  const edits = new Map((Array.isArray(entry.sections) ? entry.sections : []).filter(x => x && blockPattern.test(x.id) && typeof x.text === 'string').map(x => [x.id, x.text]));
  let result = html.replace(/<!--kd:(b[1-9][0-9]*):start-->([\s\S]*?)<!--kd:\1:end-->/g, (all, id, old) => {
    if (!edits.has(id)) return all;
    const value = escapeHtml(edits.get(id));
    return `<!--kd:${id}:start-->${value}<!--kd:${id}:end-->`;
  });
  const imgs = new Map((Array.isArray(entry.images) ? entry.images : []).filter(x => x && /^i[1-9][0-9]*$/.test(x.id)).map(x => [x.id, x]));
  const links = new Map((Array.isArray(entry.links) ? entry.links : []).filter(x => x && /^l[1-9][0-9]*$/.test(x.id)).map(x => [x.id, x]));
  if (imgs.size) result = result.replace(/<img\b[^>]*\bdata-kd-img="(i[0-9]+)"[^>]*>/gi, (tag, id) => {
    const e = imgs.get(id); if (!e) return tag;
    const src = e.upload || e.src;
    if (safeUrl(src) && src !== (tag.match(/\ssrc="([^"]*)"/i)?.[1] ?? '')) { tag = setAttr(tag, 'src', src!); tag = tag.replace(/\s(?:srcset|sizes|data-src|data-srcset|data-lazy-src)="[^"]*"/gi, ''); }
    if (typeof e.alt === 'string') tag = setAttr(tag, 'alt', e.alt);
    return tag;
  });
  if (links.size) result = result.replace(/<a\b[^>]*\bdata-kd-link="(l[0-9]+)"[^>]*>/gi, (tag, id) => {
    const e = links.get(id); return e && safeUrl(e.href) ? setAttr(tag, 'href', e.href!) : tag;
  });
  if (typeof entry.title === 'string') result = result.replace(/<title(?:\s[^>]*)?>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(entry.title)}</title>`);
  if (typeof entry.description === 'string') {
    const meta = /<meta\b(?=[^>]*\bname\s*=\s*(?:"description"|'description'|description(?=\s|\/?>)))[^>]*>/i;
    const tag = `<meta name="description" content="${escapeHtml(entry.description)}">`;
    if (meta.test(result)) result = result.replace(meta, () => tag);
    else if (entry.description) result = result.replace(/<\/head>/i, () => `${tag}</head>`);
  }
  return result;
}

function page(status: number, title: string, detail: string) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head><body><main style="max-width:42rem;margin:12vh auto;padding:1.5rem;font:16px/1.6 system-ui"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(detail)}</p></main></body></html>`, { status, headers });
}

export function legacyDestination(url: URL, configured?: string) {
  if (!configured) return null;
  try {
    const base = new URL(configured);
    if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash || base.host === url.host || base.hostname === 'keydifference.com' || base.hostname === 'www.keydifference.com') return null;
    const destination = new URL(base.origin);
    destination.pathname = url.pathname;
    destination.search = url.search;
    return destination.href;
  } catch { return null; }
}

export async function serveSite(request: Request, { root = process.cwd(), legacy = process.env.LEGACY_ORIGIN, publicIndexing = process.env.KD_ENABLE_INDEXING === '1' } = {}) {
  const url = new URL(request.url);
  let path;
  try { path = normalizePath(url.pathname); } catch { return page(400, 'Invalid URL', 'The requested path is not valid.'); }
  if (privateRoute.test(path) || url.searchParams.has('rest_route')) return page(404, 'Not found', 'This WordPress endpoint is not exposed by the migration.');
  if (commerce.test(path) || commerceKeys.some(k => url.searchParams.has(k))) {
    const dest = legacyDestination(url, legacy);
    if (!dest) {
      // WooCommerce is retired: ?add-to-cart=<id> goes to that package's Stripe Payment Link, cart/checkout/account/shop pages to pricing.
      const stripe = legacyCheckout(url.searchParams.get('add-to-cart') ?? '');
      if (stripe) return new Response(null, { status: 302, headers: { Location: stripe, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
      if (url.searchParams.has('wc-ajax') || url.searchParams.has('remove_item')) return page(410, 'Gone', 'The old shop has been replaced. See /wire/pricing/.');
      return new Response(null, { status: 301, headers: { Location: '/wire/pricing/', 'Cache-Control': 'no-store' } });
    }
    return new Response(null, { status: 302, headers: { Location: dest, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }
  let manifest;
  try { manifest = JSON.parse(await readFile(join(root, 'snapshots', 'manifest.json'), 'utf8')); }
  catch { return page(503, 'Website import required', 'Run the documented site import before starting the migration preview. No original website assets have been bundled.'); }
  if (manifest.schema !== 1 || !manifest.pages || !manifest.redirects) return page(503, 'Invalid import', 'The snapshot manifest is not supported.');
  const redirect = Object.hasOwn(manifest.redirects, path) ? manifest.redirects[path] : null;
  if (redirect) {
    try {
      const target = normalizePath(redirect);
      if (target === path || !Object.hasOwn(manifest.pages, target)) throw new Error('Invalid redirect');
      return new Response(null, { status: 308, headers: { Location: target + url.search, 'Cache-Control': 'no-store' } });
    } catch { return page(503, 'Redirect not verified', 'Review the migration report.'); }
  }
  const record = Object.hasOwn(manifest.pages, path) ? manifest.pages[path] : null;
  if (!record) return page(404, 'Page not found', 'This route has not been imported.');
  if (!entryPattern.test(record.id) || !collections.has(record.collection)) return page(503, 'Invalid import', 'The page record could not be validated.');
  try {
    const [html, raw] = await Promise.all([
      readFile(join(root, 'snapshots', `${record.id}.html`), 'utf8'),
      readFile(join(root, 'content', record.collection, `${record.id}.json`), 'utf8'),
    ]);
    const entry = JSON.parse(raw);
    if (entry.route !== path) throw new Error('Route mismatch');
    const result = overlay(html, entry);
    const responseHeaders: Record<string,string> = { ...headers, 'Content-Security-Policy': "form-action 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" + (manifest.scriptsEnabled ? '' : "; script-src 'none'") };
    if (publicIndexing) delete responseHeaders['X-Robots-Tag'];
    return new Response(result, { status: 200, headers: responseHeaders });
  } catch { return page(503, 'Page import incomplete', 'The snapshot or its CMS entry is missing or invalid.'); }
}
