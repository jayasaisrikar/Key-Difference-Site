// /newsroom/<slug>/: a Keystatic article if one exists, otherwise the imported page.
import type { APIRoute } from 'astro';
import { renderArticle } from '../../lib/articles.ts';
import { serveSite } from '../../lib/site.ts';

export const prerender = false;
export const GET: APIRoute = async ({ params, request }) => {
  const html = params.slug ? await renderArticle(params.slug) : null;
  if (!html) return serveSite(request);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
};
