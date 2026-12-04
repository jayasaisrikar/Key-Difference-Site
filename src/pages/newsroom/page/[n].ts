// /newsroom/page/<n>/: further pages of the press release archive, live from WordPress.
import type { APIRoute } from 'astro';
import { renderNewsroomArchive } from '../../../lib/render-wp.ts';
import { html, notFound, unavailable } from '../../../lib/respond.ts';
import { listNewsroom } from '../../../lib/wp.ts';

export const prerender = false;
export const GET: APIRoute = async ({ params, redirect }) => {
  const n = Number(params.n);
  if (!Number.isInteger(n) || n < 1) return notFound();
  if (n === 1) return redirect('/newsroom/', 301);
  const list = await listNewsroom(n, 10);
  if (!list) return unavailable();
  return list.items.length ? html(renderNewsroomArchive(list.items, n, list.totalPages)) : notFound();
};
