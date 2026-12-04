// /newsroom/<slug>/: a Keystatic article if one exists, otherwise the press release from WordPress.
import type { APIRoute } from 'astro';
import { renderArticle } from '../../lib/articles.ts';
import { renderSingle } from '../../lib/render-wp.ts';
import { html, notFound } from '../../lib/respond.ts';
import { getNewsroom } from '../../lib/wp.ts';

export const prerender = false;
export const GET: APIRoute = async ({ params }) => {
  const slug = params.slug ?? '';
  const article = await renderArticle(slug);
  if (article) return html(article);
  const item = await getNewsroom(slug);
  return item ? html(renderSingle('newsroom', { ...item, source: 'KEY Difference Wire' })) : notFound('Press release');
};
