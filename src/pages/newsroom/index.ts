// /newsroom/: the press release archive, live from WordPress.
import type { APIRoute } from 'astro';
import { renderNewsroomArchive } from '../../lib/render-wp.ts';
import { html, unavailable } from '../../lib/respond.ts';
import { listNewsroom } from '../../lib/wp.ts';

export const prerender = false;
export const GET: APIRoute = async () => {
  const list = await listNewsroom(1, 10);
  return list ? html(renderNewsroomArchive(list.items, 1, list.totalPages)) : unavailable();
};
