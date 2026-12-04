import type { APIRoute } from 'astro';
import { readFile } from 'node:fs/promises';
import { escapeHtml } from '../lib/site.ts';
import { listNewsroom, listPosts } from '../lib/wp.ts';
import { listArticles } from '../lib/articles.ts';
export const prerender = false;

// Pages (components + remaining snapshots), Keystatic articles and live WordPress posts/press releases.
async function allWp(list: (page: number, per: number) => Promise<{ items: { path: string }[]; totalPages: number } | null>) {
  const first = await list(1, 100);
  if (!first) return [];
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => list(i + 2, 100)));
  return [first, ...rest].flatMap(r => r?.items.map(i => i.path) ?? []);
}

export const GET: APIRoute = async () => {
  if (process.env.KD_ENABLE_INDEXING !== '1') return new Response('Not available in preview', { status: 404 });
  const manifest = JSON.parse(await readFile('snapshots/manifest.json', 'utf8'));
  const [newsroom, posts, articles] = await Promise.all([allWp(listNewsroom), allWp(listPosts), listArticles()]);
  const paths = [...new Set([...Object.keys(manifest.pages), '/newsroom/', ...articles.map(a => a.path), ...newsroom, ...posts])];
  const urls = paths.map(path => `<url><loc>${escapeHtml(new URL(path, 'https://keydifference.com').href)}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
