// /case-studies/<slug>/: a case study, live from WordPress.
import type { APIRoute } from 'astro';
import { renderCaseStudy } from '../../lib/render-wp.ts';
import { html, notFound } from '../../lib/respond.ts';
import { getCaseStudy } from '../../lib/wp.ts';

export const prerender = false;
export const GET: APIRoute = async ({ params }) => {
  const item = await getCaseStudy(params.slug ?? '');
  return item ? html(renderCaseStudy(item)) : notFound('Case study');
};
