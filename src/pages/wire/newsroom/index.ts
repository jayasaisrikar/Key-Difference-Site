// /wire/newsroom/: the imported page, with Keystatic articles added as the first cards.
import type { APIRoute } from 'astro';
import { injectIntoList, listArticles } from '../../../lib/articles.ts';
import { serveSite } from '../../../lib/site.ts';

export const prerender = false;
export const GET: APIRoute = async ({ request }) => {
  const res = await serveSite(request);
  if (res.status !== 200) return res;
  const html = injectIntoList(await res.text(), await listArticles());
  return new Response(html, { status: 200, headers: res.headers });
};
