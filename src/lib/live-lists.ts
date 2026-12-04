// Fills post lists inside component pages with live WordPress content:
//   Elementor loop grids of press releases (/wire/newsroom/)  → Keystatic articles + WordPress newsroom
//   Elementor "Posts" widgets (/blog/)                        → WordPress blog posts
// Lists are detected in the page layout, fetched once, and swapped in while rendering.
import type { LayoutNode } from '../components/wire/pages/node.ts';
import { listArticles } from './articles.ts';
import { fillLoopGrid, fillPostsWidget } from './render-wp.ts';
import { listNewsroom, listPosts } from './wp.ts';

const isLoop = (raw: string) => raw.includes('e-loop-item') && raw.includes('/newsroom/');
const isPosts = (raw: string) => raw.includes('elementor-post ') || raw.includes('elementor-posts-container');

function raws(nodes: LayoutNode[], out: string[] = []) {
  for (const n of nodes) { if (n.c) raws(n.c, out); else if (n.raw) out.push(n.raw); }
  return out;
}

/** Returns a transform for WireNode, or undefined when the page has no live lists. `page` is the list page (1-based). */
export async function liveTransform(nodes: LayoutNode[], opts: { page?: number; loopBase?: string } = {}) {
  const all = raws(nodes);
  const page = opts.page ?? 1;
  const [newsroom, articles, posts] = await Promise.all([
    all.some(isLoop) ? listNewsroom(page, 12) : null,
    all.some(isLoop) && page === 1 ? listArticles() : [],
    all.some(isPosts) ? listPosts(1, 10) : null,
  ]);
  if (!newsroom && !posts && !articles.length) return undefined;
  return (_id: string, html: string) => {
    if (isLoop(html)) {
      const entries = [...articles, ...(newsroom?.items ?? [])];
      return fillLoopGrid(html, entries, opts.loopBase ? { page, maxPage: newsroom?.totalPages ?? 1, base: opts.loopBase } : undefined);
    }
    if (posts && isPosts(html)) return fillPostsWidget(html, posts.items);
    return html;
  };
}
