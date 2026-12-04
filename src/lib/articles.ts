// Newsroom articles written in Keystatic (content/articles/*.mdoc). They render with the same press-release
// template as the WordPress newsroom (src/lib/render-wp.ts) and are listed before the WordPress ones.
import { createReader } from '@keystatic/core/reader';
import Markdoc from '@markdoc/markdoc';
import keystaticConfig from '../../keystatic.config.ts';
import { renderSingle, type Entry } from './render-wp.ts';

const reader = () => createReader(process.cwd(), keystaticConfig);
const toEntry = (slug: string, e: any, content = ''): Entry & { slug: string } => ({
  slug, path: `/newsroom/${slug}/`, title: e.title, date: e.date ?? '', image: e.image ?? '', imageAlt: e.title,
  location: e.location ?? '', source: e.source ?? '', content, excerpt: e.description ?? '',
});

export async function listArticles() {
  const all = await reader().collections.articles.all();
  return all.filter(a => !a.entry.draft).map(a => toEntry(a.slug, a.entry)).sort((a, b) => b.date.localeCompare(a.date));
}

export async function renderArticle(slug: string): Promise<string | null> {
  const entry = await reader().collections.articles.read(slug);
  if (!entry || entry.draft) return null;
  const { node } = await entry.body();
  return renderSingle('newsroom', toEntry(slug, entry, Markdoc.renderers.html(Markdoc.transform(node))));
}
