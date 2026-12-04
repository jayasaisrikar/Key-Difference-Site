import type { CheerioAPI } from 'cheerio';
import { Comment } from 'domhandler';
import { prepend, append } from 'domutils';

export type Section = { id: string; text: string };
export type ImageEdit = { id: string; src: string; alt: string; upload?: string | null };
export type LinkEdit = { id: string; label: string; href: string };
export type Editables = { sections: Section[]; images: ImageEdit[]; links: LinkEdit[] };

const SKIP = new Set(['script', 'style', 'noscript', 'textarea', 'option', 'title', 'svg', 'template']);

/** Marks every visible text node, image and link in <body> so Keystatic can edit them. */
export function markEditable($: CheerioAPI): Editables {
  const sections: Section[] = [], images: ImageEdit[] = [], links: LinkEdit[] = [];
  const body = $('body').get(0);
  if (!body) return { sections, images, links };
  const walk = (node: any) => {
    for (const child of [...(node.children ?? [])]) {
      if (child.type === 'text') {
        if (!child.data || !child.data.trim()) continue;
        const id = 'b' + (sections.length + 1);
        sections.push({ id, text: child.data });
        prepend(child, new Comment(`kd:${id}:start`));
        append(child, new Comment(`kd:${id}:end`));
      } else if (child.type === 'tag' || child.type === 'script' || child.type === 'style') {
        if (SKIP.has(child.name)) continue;
        const tag = $(child);
        if (child.name === 'img') {
          const id = 'i' + (images.length + 1);
          tag.attr('data-kd-img', id);
          images.push({ id, src: tag.attr('src') ?? '', alt: tag.attr('alt') ?? '', upload: null });
        }
        if (child.name === 'a' && tag.attr('href') !== undefined) {
          const id = 'l' + (links.length + 1);
          tag.attr('data-kd-link', id);
          links.push({ id, label: tag.text().replace(/\s+/g, ' ').trim().slice(0, 80) || tag.find('img').attr('alt') || '(image link)', href: tag.attr('href') ?? '' });
        }
        walk(child);
      }
    }
  };
  walk(body);
  return { sections, images, links };
}

/** Removes markers from an older import so a snapshot can be re-marked. */
export function stripMarkers(html: string) {
  return html.replace(/<!--kd:[bil][0-9]+:(?:start|end)-->/g, '').replace(/\sdata-kd-(?:img|link)="[^"]*"/g, '');
}
