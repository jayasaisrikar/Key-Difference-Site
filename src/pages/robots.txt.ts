import type { APIRoute } from 'astro';
export const prerender = false;
export const GET: APIRoute = () => new Response(process.env.KD_ENABLE_INDEXING === '1' ? 'User-agent: *\nDisallow: /keystatic\nDisallow: /api/keystatic\nDisallow: /cart\nDisallow: /checkout\nDisallow: /my-account\nSitemap: https://keydifference.com/sitemap.xml\n' : 'User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
