// Turns every imported /wire/* page (except the /wire/ home, which has hand-built components) into:
//   src/components/wire/pages/<slug>.layout.json – the page's Elementor structure (container nesting, element ids,
//                                                   and the markup of non-editable widgets such as spacers and loops)
//   src/layouts/wire/pages/<slug>.head.html        – that page's <head> (its own Elementor CSS), minus title/description
//   src/layouts/wire/pages/<slug>.body-end.html    – that page's footer scripts
//   content/wire/pages/<slug>.json                 – Keystatic content: SEO + every heading, text, image, button and list
//   src/components/el/meta.json                    – classes/settings for every element id (merged)
// Usage: node --experimental-strip-types scripts/extract-wire-pages.ts [--force]
// Content files are only overwritten with --force, so Keystatic edits are kept.
import { load } from 'cheerio';
import type { Cheerio, CheerioAPI } from 'cheerio';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { makeWalker, sectionContent, type Block } from './lib/elementor.ts';
import { stripMarkers } from './editable.ts';

const root = process.cwd();
const force = process.argv.includes('--force');
const manifest = JSON.parse(await readFile(join(root, 'snapshots/manifest.json'), 'utf8'));
const metaPath = join(root, 'src/components/el/meta.json');
const meta: Record<string, Record<string, string>> = JSON.parse(await readFile(metaPath, 'utf8'));

export const slugOf = (route: string) => route.replace(/^\/wire\/|\/$/g, '').replace(/\//g, '--');
const out = async (path: string, data: string, protect = false) => {
  const file = join(root, path);
  if (protect && existsSync(file) && !force) { console.log(`kept ${path}`); return; }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
  console.log(`wrote ${path}`);
};

function extract(route: string, $: CheerioAPI) {
  const blocks: Block[][] = [];
  const walk = makeWalker($, meta);
  const page = $('[data-elementor-type="wp-page"]').first();
  // The exact wrapper chain from #content down to (and including) the page root, which differs per page template.
  const chain = [...page.parents().toArray().reverse().filter(e => $(e).closest('#content').length && !$(e).is('#content')), page.get(0)];
  const shell = chain.map(e => { const el = $(e).clone().empty(); const html = $.html(el); return { open: html.slice(0, html.lastIndexOf('</')), close: `</${(e as any).name}>` }; });
  const shellHtml = { open: shell.map(s => s.open).join(''), close: shell.map(s => s.close).reverse().join('') };
  const sections = page.children('[data-id]').toArray().map(e => { const b: Block[] = []; blocks.push(b); return walk($(e), b); });
  return { pageId: page.attr('data-elementor-id')!, sections, blocks, shell: shellHtml };
}

const routes = Object.keys(manifest.pages).filter(r => r.startsWith('/wire/') && r !== '/wire/').sort();
const index: { route: string; slug: string; title: string }[] = [];
for (const route of routes) {
  const $ = load(stripMarkers(await readFile(join(root, 'snapshots', manifest.pages[route].id + '.html'), 'utf8')));
  const slug = slugOf(route);
  const { pageId, sections, blocks, shell } = extract(route, $);
  const head = $('head').clone();
  head.find('title, meta[name="description"]').remove();
  const tail = $('body').children().toArray().filter(e => !$(e).is('#page, .elementor-location-popup, a.skip-link'));
  await out(`src/components/wire/pages/${slug}.layout.json`, JSON.stringify({ route, pageId, bodyClass: $('body').attr('class') ?? '', shell, sections }, null, 1) + '\n');
  await out(`src/layouts/wire/pages/${slug}.head.html`, (head.html() ?? '').trim() + '\n');
  await out(`src/layouts/wire/pages/${slug}.body-end.html`, tail.map(e => $.html(e)).join('\n') + '\n');
  const content = {
    seo: { title: $('title').text(), description: $('meta[name="description"]').attr('content') ?? '' },
    sections: sectionContent(sections, blocks),
  };
  await out(`content/wire/pages/${slug}.json`, JSON.stringify(content, null, 2) + '\n', true);
  index.push({ route, slug, title: content.seo.title.replace(/ - KEY Difference$/, '') });
}
await writeFile(metaPath, JSON.stringify(meta, null, 1) + '\n');
await out('src/components/wire/pages/index.json', JSON.stringify(index, null, 1) + '\n');
