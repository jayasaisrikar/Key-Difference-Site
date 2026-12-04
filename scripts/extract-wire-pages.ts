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
import { htmlToMd } from '../src/lib/md.ts';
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

type LayoutNode = { id: string; c?: LayoutNode[]; kind?: string; raw?: string; tag?: string; extra?: Record<string, string> };
type Block =
  | { id: string; kind: 'heading'; text: string; tag: string; href: string }
  | { id: string; kind: 'html'; html: string }
  | { id: string; kind: 'image'; src: string; alt: string; href: string }
  | { id: string; kind: 'button'; label: string; href: string }
  | { id: string; kind: 'list'; items: { text: string; href: string }[] };

// Text that round-trips through the Keystatic text format without losing styling: plain links (href/target/rel
// only, plain label), bold, italic, line breaks and the yellow highlight span. Anything richer stays HTML.
const SIMPLE_INLINE = (html: string) =>
  /^(?:[^<]|<\/?(?:b|strong|i|em)>|<br\s*\/?>|<a(?:\s+(?:href|target|rel)="[^"]*")*>|<\/a>|<span style="color: ?#DEFF60;? ?(?:font-style: ?italic;?)?">|<\/span>)*$/i.test(html)
  && !/<a[^>]*>[^<]*</i.test(html.replace(/<a[^>]*>[^<]*<\/a>/gi, ''));
const squash = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

function extract(route: string, $: CheerioAPI) {
  const blocks: Block[][] = [];
  const recordMeta = (el: Cheerio<any>) => {
    const id = el.attr('data-id')!;
    const m: Record<string, string> = { class: el.attr('class') ?? '', type: el.attr('data-element_type') ?? '' };
    const name = (el.get(0) as any).name;
    for (const [k, v] of [['widget', el.attr('data-widget_type')], ['settings', el.attr('data-settings')], ['htmlId', el.attr('id')], ['tag', name !== 'div' ? name : undefined]] as const) if (v) m[k] = v;
    meta[id] = m;
  };
  const walk = (el: Cheerio<any>, out: Block[]): LayoutNode => {
    recordMeta(el);
    const id = el.attr('data-id')!;
    const type = el.attr('data-element_type');
    if (type !== 'widget') {
      const inner = el.children('.e-con-inner, .elementor-container, .elementor-widget-wrap').first();
      const holder = inner.length ? inner : el;
      // Old-style sections/columns have wrappers we keep as-is around the children.
      const wrap = inner.length && !inner.hasClass('e-con-inner') ? (inner.get(0) as any).name + '.' + (inner.attr('class') ?? '') : undefined;
      const node: LayoutNode = { id, c: holder.children('[data-id]').toArray().map(e => walk($(e), out)) };
      // Decorative children without an element id (background overlays, shape dividers) are kept verbatim.
      const pre = holder.children().not('[data-id]').toArray().map(e => $.html(e)).join('');
      const href = el.attr('href'), target = el.attr('target');
      if (wrap || pre || href) node.extra = { ...(wrap ? { wrap } : {}), ...(pre ? { pre } : {}), ...(href ? { href } : {}), ...(target ? { target } : {}) };
      return node;
    }
    const widget = el.attr('data-widget_type') ?? '';
    const title = el.find('.elementor-heading-title').first();
    if (widget === 'heading.default' && title.length) {
      const inner = squash(title.html() ?? '');
      const a = title.children('a').first();
      const onlyLink = a.length && title.children().length === 1 && squash(title.text()) === squash(a.text());
      const body = onlyLink ? squash(a.html() ?? '') : inner;
      if (SIMPLE_INLINE(body)) {
        out.push({ id, kind: 'heading', text: htmlToMd(body), tag: (title.get(0) as any).name, href: onlyLink ? a.attr('href') ?? '' : '' });
      } else out.push({ id, kind: 'html', html: el.html()!.trim() });
      return { id, kind: 'heading' };
    }
    if (widget === 'text-editor.default') { out.push({ id, kind: 'html', html: el.html()!.trim() }); return { id, kind: 'html' }; }
    if (widget === 'image.default' && el.find('img').length === 1 && !el.find('figcaption').length) {
      const img = el.find('img');
      out.push({ id, kind: 'image', src: img.attr('src') ?? '', alt: img.attr('alt') ?? '', href: el.find('a').attr('href') ?? '' });
      return { id, kind: 'image', extra: { class: img.attr('class') ?? 'attachment-full size-full', ...(img.attr('width') ? { width: img.attr('width')!, height: img.attr('height') ?? '' } : {}) } };
    }
    if (widget === 'button.default' && !el.find('.elementor-button-icon').length && el.find('a.elementor-button').length === 1) {
      const a = el.find('a.elementor-button');
      out.push({ id, kind: 'button', label: squash(a.find('.elementor-button-text').text()), href: a.attr('href') ?? '' });
      return { id, kind: 'button', extra: { linkId: a.attr('id') ?? '' } };
    }
    if (widget === 'icon-list.default') {
      const ul = el.find('ul.elementor-icon-list-items').first();
      const lis = ul.children('li').toArray().map(e => $(e));
      if (lis.length && !el.find('img, svg:not(.elementor-icon-list-icon svg)').length && lis.every(li => li.children().length <= 1 && li.find('.elementor-icon-list-text').children().length === 0)) {
        out.push({ id, kind: 'list', items: lis.map(li => ({ text: squash(li.find('.elementor-icon-list-text').text()), href: li.find('a').attr('href') ?? '' })) });
        const li0 = lis[0];
        return { id, kind: 'list', extra: { ul: ul.attr('class') ?? '', li: li0.attr('class') ?? '', icon: li0.find('.elementor-icon-list-icon').prop('outerHTML') ?? '' } };
      }
    }
    // Everything else (spacers, dividers, carousels, loops, cart buttons, embeds) keeps its original markup.
    return { id, kind: 'raw', raw: el.html()!.trim() };
  };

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
  const label = (b: Block[], i: number) => {
    const h = b.find(x => x.kind === 'heading') as Extract<Block, { kind: 'heading' }> | undefined;
    return h ? h.text.replace(/[*=\[\]]|\(.*?\)/g, '').replace(/\s+/g, ' ').slice(0, 60) : `Section ${i + 1}`;
  };
  await out(`src/components/wire/pages/${slug}.layout.json`, JSON.stringify({ route, pageId, bodyClass: $('body').attr('class') ?? '', shell, sections }, null, 1) + '\n');
  await out(`src/layouts/wire/pages/${slug}.head.html`, (head.html() ?? '').trim() + '\n');
  await out(`src/layouts/wire/pages/${slug}.body-end.html`, tail.map(e => $.html(e)).join('\n') + '\n');
  const content = {
    seo: { title: $('title').text(), description: $('meta[name="description"]').attr('content') ?? '' },
    sections: sections.map((s, i) => ({ id: s.id, label: label(blocks[i], i), hidden: false, blocks: blocks[i].map(({ id, kind, ...value }) => ({ id, content: { discriminant: kind, value } })) })),
  };
  await out(`content/wire/pages/${slug}.json`, JSON.stringify(content, null, 2) + '\n', true);
  index.push({ route, slug, title: content.seo.title.replace(/ - KEY Difference$/, '') });
}
await writeFile(metaPath, JSON.stringify(meta, null, 1) + '\n');
await out('src/components/wire/pages/index.json', JSON.stringify(index, null, 1) + '\n');
