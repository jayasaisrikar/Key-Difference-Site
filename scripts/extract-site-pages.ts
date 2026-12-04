// Turns the main keydifference.com pages into components, the same way extract-wire-pages.ts does for /wire/.
// Each page is split into regions: its Elementor header template, the page itself and its footer template.
//   src/components/site/pages/<slug>.layout.json – page structure + "frame" (the original <body> with each region's
//                                                   contents replaced by a marker, keeping wrappers, popups, scripts)
//   src/components/site/templates/<id>.layout.json – structure of each shared header/footer template
//   src/layouts/site/<slug>.head.html              – the page's own <head>, minus title/description
//   content/site/pages/<slug>.json                 – Keystatic content for the page
//   content/site/templates/<id>.json               – Keystatic content for a header/footer (shared by its pages)
// Usage: node --experimental-strip-types scripts/extract-site-pages.ts [--force]   (content only overwritten with --force)
import { load } from 'cheerio';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { makeWalker, sectionContent, type Block } from './lib/elementor.ts';
import { stripMarkers } from './editable.ts';

export const ROUTES = ['/', '/labs/', '/media/', '/lisk/', '/ecosystem/', '/contact-us/', '/apply-now/', '/apply-for-acceleration/',
  '/apply-for-investment/', '/inquire-for-marketing/', '/jobs/', '/join-the-team/', '/blog/', '/privacy-policy/', '/start/'];
const root = process.cwd();
const force = process.argv.includes('--force');
const manifest = JSON.parse(await readFile(join(root, 'snapshots/manifest.json'), 'utf8'));
const metaPath = join(root, 'src/components/el/meta.json');
const meta: Record<string, Record<string, string>> = JSON.parse(await readFile(metaPath, 'utf8'));
const before = JSON.parse(JSON.stringify(meta));

const slugOf = (route: string) => route === '/' ? 'home' : route.replace(/^\/|\/$/g, '').replace(/\//g, '--');
const out = async (path: string, data: string, protect = false) => {
  const file = join(root, path);
  if (protect && existsSync(file) && !force) return;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
  console.log(`wrote ${path}`);
};

const index: { route: string; slug: string; title: string }[] = [];
const templates: Record<string, { type: string; pages: string[] }> = {};
for (const route of ROUTES) {
  const rec = manifest.pages[route];
  if (!rec) { console.log(`skip ${route} (not imported)`); continue; }
  const $ = load(stripMarkers(await readFile(join(root, 'snapshots', rec.id + '.html'), 'utf8')));
  const walk = makeWalker($, meta);
  const slug = slugOf(route);
  // Top-level Elementor regions (not nested inside another region, popups excluded).
  const regions = $('[data-elementor-type="header"], [data-elementor-type="footer"], [data-elementor-type="wp-page"]')
    .toArray().filter(e => !$(e).parents('[data-elementor-type]').length);
  let page: { sections: any[]; blocks: Block[][]; id: string } | undefined;
  const order: { type: string; id: string }[] = [];
  for (const [i, e] of regions.entries()) {
    const el = $(e), type = el.attr('data-elementor-type')!, id = el.attr('data-elementor-id')!;
    const blocks: Block[][] = [];
    const sections = el.children('[data-id]').toArray().map(c => { const b: Block[] = []; blocks.push(b); return walk($(c), b); });
    if (type === 'wp-page') page = { sections, blocks, id };
    else {
      (templates[id] ??= { type, pages: [] }).pages.push(route);
      await out(`src/components/site/templates/${id}.layout.json`, JSON.stringify({ type, id, sections }, null, 1) + '\n');
      await out(`content/site/templates/${id}.json`, JSON.stringify({ sections: sectionContent(sections, blocks) }, null, 2) + '\n', true);
    }
    order.push({ type, id });
    el.empty().append(`<!--kd-region:${i}-->`);
  }
  if (!page) { console.log(`skip ${route} (no page body)`); continue; }
  const head = $('head').clone();
  head.find('title, meta[name="description"]').remove();
  const frame = $('body').html()!;
  await out(`src/components/site/pages/${slug}.layout.json`, JSON.stringify({ route, pageId: page.id, bodyClass: $('body').attr('class') ?? '', regions: order, frame, sections: page.sections }, null, 1) + '\n');
  await out(`src/layouts/site/${slug}.head.html`, (head.html() ?? '').trim() + '\n');
  const content = { seo: { title: $('title').text(), description: $('meta[name="description"]').attr('content') ?? '' }, sections: sectionContent(page.sections, page.blocks) };
  await out(`content/site/pages/${slug}.json`, JSON.stringify(content, null, 2) + '\n', true);
  index.push({ route, slug, title: content.seo.title.replace(/ - KEY Difference$/, '') || slug });
}
const clashes = Object.keys(before).filter(id => before[id].class !== meta[id].class);
if (clashes.length) console.warn(`WARNING: ${clashes.length} element ids changed styling: ${clashes.slice(0, 10).join(', ')}`);
await writeFile(metaPath, JSON.stringify(meta, null, 1) + '\n');
await out('src/components/site/index.json', JSON.stringify({ pages: index, templates }, null, 1) + '\n');
