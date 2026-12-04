// Live content from the keydifference.com WordPress REST API: blog posts and newsroom press releases.
// Pages are not read from here (they are Astro components edited in Keystatic).
//   WP_URL            WordPress origin (default https://keydifference.com)
//   WP_NEWSROOM_TYPE  REST base of the newsroom post type (default "newsroom")
//   WP_CASE_STUDIES_TYPE / WP_JOBS_TYPE  REST bases of case studies and jobs (defaults "case-studies", "thjm_jobs")
//   WP_CACHE_SECONDS  how long responses are cached in memory (default 300)
import * as cheerio from 'cheerio';

export type WpItem = {
  slug: string; path: string; date: string; title: string; excerpt: string; content: string;
  image: string; imageAlt: string; location: string; author: string;
  /** Term names by taxonomy (e.g. job location and type), from _embedded['wp:term']. */
  terms: Record<string, string[]>;
  acf: Record<string, any>;
};

const WP = (process.env.WP_URL ?? 'https://keydifference.com').replace(/\/$/, '');
const NEWSROOM = process.env.WP_NEWSROOM_TYPE ?? 'newsroom';
const CASE_STUDIES = process.env.WP_CASE_STUDIES_TYPE ?? 'case-studies';
const JOBS = process.env.WP_JOBS_TYPE ?? 'thjm_jobs';
const TTL = Number(process.env.WP_CACHE_SECONDS ?? 300) * 1000;
const cache = new Map<string, { at: number; value: Promise<{ data: any; totalPages: number } | null> }>();

async function get(path: string) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = fetch(`${WP}/wp-json/wp/v2/${path}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) })
    .then(async r => {
      if (r.ok) return { data: await r.json(), totalPages: Number(r.headers.get('x-wp-totalpages') ?? 1) };
      // WordPress answers a page number past the end with 400 rest_post_invalid_page_number: that is "no items", not an outage.
      if (r.status === 400 && (await r.json().catch(() => ({})))?.code === 'rest_post_invalid_page_number') return { data: [], totalPages: 0 };
      return null;
    })
    .catch(() => null);
  cache.set(path, { at: Date.now(), value });
  const result = await value;
  if (!result) cache.delete(path); // do not cache failures
  return result;
}

const text = (html: string) => cheerio.load(html ?? '', null, false).text().replace(/\s+/g, ' ').trim();
// Links into the WordPress site become site-relative, so they stay on this site.
const localize = (html: string) => (html ?? '').replaceAll(`${WP}/`, '/').replace(/href="\/wp-content\//g, `href="${WP}/wp-content/`);

function normalize(p: any): WpItem {
  const media = p._embedded?.['wp:featuredmedia']?.[0];
  const path = new URL(p.link ?? `${WP}/${p.slug}/`).pathname;
  return {
    slug: p.slug, path, date: p.date ?? '', title: text(p.title?.rendered ?? ''), excerpt: text(p.excerpt?.rendered ?? ''),
    content: localize(p.content?.rendered ?? ''), image: media?.source_url ?? '', imageAlt: media?.alt_text ?? '',
    location: p.acf?.location ?? p.meta?.location ?? '', author: p._embedded?.author?.[0]?.name ?? '',
    terms: Object.fromEntries((p._embedded?.['wp:term'] ?? []).flat().reduce((m: Map<string, string[]>, t: any) => m.set(t.taxonomy, [...(m.get(t.taxonomy) ?? []), text(t.name)]), new Map())),
    acf: p.acf && typeof p.acf === 'object' && !Array.isArray(p.acf) ? p.acf : {},
  };
}

const FIELDS = '_embed=wp:featuredmedia,author,wp:term';
async function list(type: string, page: number, perPage: number) {
  const r = await get(`${type}?${FIELDS}&per_page=${perPage}&page=${page}&orderby=date&order=desc`);
  return r && Array.isArray(r.data) ? { items: r.data.map(normalize), totalPages: r.totalPages } : null;
}
async function one(type: string, slug: string) {
  const r = await get(`${type}?${FIELDS}&slug=${encodeURIComponent(slug)}`);
  return r && Array.isArray(r.data) && r.data[0] ? normalize(r.data[0]) : null;
}

export const listNewsroom = (page = 1, perPage = 12) => list(NEWSROOM, page, perPage);
export const getNewsroom = (slug: string) => one(NEWSROOM, slug);
export const listPosts = (page = 1, perPage = 9) => list('posts', page, perPage);
export const getPost = (slug: string) => one('posts', slug);
export const listCaseStudies = (page = 1, perPage = 9) => list(CASE_STUDIES, page, perPage);
export const getCaseStudy = (slug: string) => one(CASE_STUDIES, slug);
export const listJobs = (page = 1, perPage = 20) => list(JOBS, page, perPage);
export const getJob = (slug: string) => one(JOBS, slug);

/** First term of the first taxonomy whose name contains `word` (e.g. "location", "type"). */
export const term = (item: Pick<WpItem, 'terms'>, word: string) => Object.entries(item.terms).find(([tax]) => tax.includes(word))?.[1]?.[0] ?? '';

// WordPress `date` is the site's local time without a timezone; format its calendar date as-is (never shift it).
export const formatDate = (iso: string) => {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return d ? new Date(Date.UTC(+d[1], +d[2] - 1, +d[3])).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '';
};
