// Newsroom articles written in Keystatic (content/articles/*.mdoc).
// They reuse an imported press-release page as their template, so they look exactly like
// the existing /newsroom/ posts, and are listed first on /wire/newsroom/.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createReader } from '@keystatic/core/reader';
import Markdoc from '@markdoc/markdoc';
import * as cheerio from 'cheerio';
import keystaticConfig from '../../keystatic.config.ts';
import { escapeHtml } from './site.ts';

// Imported press release used as the article template, and the Elementor element IDs inside it.
const TEMPLATE_ROUTE = '/newsroom/after-2049-confirms-headliners-claptone-and-crusy-for-singapore-grand-prix-weekend-kickoff/';
const ARTICLE = { title: '54d6b8a', image: '6db2e62', location: '4ef7298', date: '3db1b09', source: '1160972', body: 'a555c9a' };
// Element IDs inside one card of the /wire/newsroom/ list.
const CARD = { image: 'e15bfc3', location: 'e91d593', date: '9450b32', source: 'd2315da', title: 'd899064' };

export type Article = { slug: string; title: string; date: string; location: string; source: string; image: string; description: string; draft: boolean };

const reader = () => createReader(process.cwd(), keystaticConfig);
const formatDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export async function listArticles(): Promise<Article[]> {
  const all = await reader().collections.articles.all();
  return all
    .map(({ slug, entry }) => ({ slug, title: entry.title, date: entry.date ?? '', location: entry.location, source: entry.source, image: entry.image ?? '', description: entry.description, draft: entry.draft }))
    .filter(a => !a.draft)
    .sort((a, b) => b.date.localeCompare(a.date));
}

async function snapshotFor(route: string) {
  const manifest = JSON.parse(await readFile(join(process.cwd(), 'snapshots', 'manifest.json'), 'utf8'));
  return readFile(join(process.cwd(), 'snapshots', `${manifest.pages[route].id}.html`), 'utf8');
}

const el = ($: cheerio.CheerioAPI, id: string) => $(`[data-id="${id}"]`).first();
function setImage($: cheerio.CheerioAPI, id: string, src: string, alt: string) {
  const box = el($, id);
  box.find('source').remove();
  box.find('img').attr({ src, alt }).removeAttr('srcset').removeAttr('sizes').removeAttr('width').removeAttr('height');
}

export async function renderArticle(slug: string): Promise<string | null> {
  const entry = await reader().collections.articles.read(slug);
  if (!entry || entry.draft) return null;
  const { node } = await entry.body();
  const body = Markdoc.renderers.html(Markdoc.transform(node));
  const $ = cheerio.load(await snapshotFor(TEMPLATE_ROUTE));
  const date = formatDate(entry.date ?? '');
  el($, ARTICLE.title).find('.elementor-heading-title').text(entry.title);
  setImage($, ARTICLE.image, entry.image ?? '', entry.title);
  el($, ARTICLE.location).find('.elementor-heading-title').text(entry.location);
  el($, ARTICLE.date).find('.elementor-heading-title').text(date);
  el($, ARTICLE.source).find('.elementor-heading-title').text(entry.source);
  el($, ARTICLE.body).find('.elementor-heading-title').first().html(body);
  $('title').text(`${entry.title} - KEY Difference`);
  $('meta[name="description"], meta[property="og:description"]').attr('content', entry.description);
  $('meta[property="og:title"]').attr('content', entry.title);
  $('meta[property="og:image"]').attr('content', entry.image ?? '');
  $('meta[property="og:url"], link[rel="canonical"]').each((_, n) => { $(n).attr($(n).is('link') ? 'href' : 'content', `/newsroom/${slug}/`); });
  return $.html();
}

// Adds Keystatic articles as the first cards of the /wire/newsroom/ list, cloned from an existing card.
export function injectIntoList(html: string, articles: Article[], fragment = false) {
  if (!articles.length) return html;
  const $ = fragment ? cheerio.load(html, null, false) : cheerio.load(html);
  const first = $('.e-loop-item').first();
  if (!first.length) return html;
  for (const a of [...articles].reverse()) {
    const card = first.clone();
    card.removeClass((_, c) => c.split(/\s+/).filter(x => /^(e-loop-item-|post-)\d+$/.test(x)).join(' '));
    const $c = (id: string) => card.find(`[data-id="${id}"]`).first();
    $c(CARD.image).find('img').attr({ src: a.image, alt: a.title, title: a.title }).removeAttr('srcset').removeAttr('sizes');
    $c(CARD.location).find('.elementor-heading-title').text(a.location);
    $c(CARD.date).find('.elementor-heading-title').text(formatDate(a.date));
    $c(CARD.source).find('.elementor-heading-title').text(a.source);
    $c(CARD.title).find('a').attr('href', `/newsroom/${a.slug}/`).html(escapeHtml(a.title));
    first.before(card);
  }
  return $.html();
}
