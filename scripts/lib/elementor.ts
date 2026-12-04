// Shared Elementor → component conversion used by extract-wire-pages.ts and extract-site-pages.ts.
// walk() turns one Elementor element into a layout node (structure) and pushes its editable content into `out`.
import type { Cheerio, CheerioAPI } from 'cheerio';
import { htmlToMd } from '../../src/lib/md.ts';

export type LayoutNode = { id: string; c?: LayoutNode[]; kind?: string; raw?: string; tag?: string; extra?: Record<string, string> };
export type Block =
  | { id: string; kind: 'heading'; text: string; tag: string; href: string }
  | { id: string; kind: 'html'; html: string }
  | { id: string; kind: 'image'; src: string; alt: string; href: string }
  | { id: string; kind: 'button'; label: string; href: string }
  | { id: string; kind: 'list'; items: { text: string; href: string }[] };

// Text that round-trips through the Keystatic text format without losing styling: plain links (href/target/rel
// only, plain label), bold, italic, line breaks and the yellow highlight span. Anything richer stays HTML.
export const SIMPLE_INLINE = (html: string) =>
  /^(?:[^<]|<\/?(?:b|strong|i|em)>|<br\s*\/?>|<a(?:\s+(?:href|target|rel)="[^"]*")*>|<\/a>|<span style="color: ?#DEFF60;? ?(?:font-style: ?italic;?)?">|<\/span>)*$/i.test(html)
  && !/<a[^>]*>[^<]*</i.test(html.replace(/<a[^>]*>[^<]*<\/a>/gi, ''));
const squash = (s: string) => s.replace(/\s*\n\s*/g, ' ').trim();

export function makeWalker($: CheerioAPI, meta: Record<string, Record<string, string>>) {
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
  return walk;
}

/** Section label for Keystatic lists: the first heading's text, else "Section N". */
export const sectionLabel = (b: Block[], i: number) => {
  const h = b.find(x => x.kind === 'heading') as Extract<Block, { kind: 'heading' }> | undefined;
  return h ? h.text.replace(/[*=\[\]]|\(.*?\)/g, '').replace(/\s+/g, ' ').slice(0, 60) : `Section ${i + 1}`;
};

/** Keystatic content shape for a list of sections. */
export const sectionContent = (sections: LayoutNode[], blocks: Block[][]) => sections.map((s, i) => ({ id: s.id, label: sectionLabel(blocks[i], i), hidden: false, blocks: blocks[i].map(({ id, kind, ...value }) => ({ id, content: { discriminant: kind, value } })) }));
