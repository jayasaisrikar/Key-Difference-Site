import type { APIRoute } from 'astro';
import { readFile } from 'node:fs/promises';
import { escapeHtml } from '../lib/site.ts';
export const prerender = false;
export const GET: APIRoute = async () => {
  if (process.env.KD_ENABLE_INDEXING !== '1') return new Response('Not available in preview', { status: 404 });
  try {
    const manifest = JSON.parse(await readFile('snapshots/manifest.json', 'utf8'));
    const urls = Object.keys(manifest.pages).map(path => `<url><loc>${escapeHtml(new URL(path, 'https://keydifference.com').href)}</loc></url>`).join('');
    return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  } catch { return new Response('Import unavailable', { status: 503 }); }
};
