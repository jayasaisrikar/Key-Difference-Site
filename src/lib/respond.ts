// HTML response helpers for pages rendered outside Astro components (WordPress content).
import { escapeHtml } from './site.ts';
const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300', 'X-Content-Type-Options': 'nosniff' };
export const html = (body: string) => new Response(body, { headers });
export const notFound = (what = 'Page') => new Response(`<!doctype html><title>${escapeHtml(what)} not found</title><main style="max-width:40rem;margin:12vh auto;font:16px/1.6 system-ui"><h1>${escapeHtml(what)} not found</h1><p><a href="/">Back to KEY Difference</a></p></main>`, { status: 404, headers: { ...headers, 'Cache-Control': 'no-store' } });
export const unavailable = () => new Response('<!doctype html><title>Temporarily unavailable</title><main style="max-width:40rem;margin:12vh auto;font:16px/1.6 system-ui"><h1>Temporarily unavailable</h1><p>The news feed could not be reached. Please try again shortly.</p></main>', { status: 503, headers: { ...headers, 'Cache-Control': 'no-store', 'Retry-After': '60' } });
