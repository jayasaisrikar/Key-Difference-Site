// /jobs/<slug>/: a job opening, live from WordPress.
import type { APIRoute } from 'astro';
import { renderJob } from '../../lib/render-wp.ts';
import { html, notFound } from '../../lib/respond.ts';
import { getJob } from '../../lib/wp.ts';

export const prerender = false;
export const GET: APIRoute = async ({ params }) => {
  const item = await getJob(params.slug ?? '');
  return item ? html(renderJob(item)) : notFound('Job');
};
