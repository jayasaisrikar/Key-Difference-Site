import { escapeHtml } from '../../../lib/site.ts';

export type LayoutNode = { id: string; c?: LayoutNode[]; kind?: string; raw?: string; extra?: Record<string, string> };
export type BlockContent = { discriminant: string; value: any };

/** Rebuilds an Elementor icon list from Keystatic items, reusing the original list/item classes and icon. */
export function iconList(extra: Record<string, string>, items: { text: string; href: string }[]) {
  const li = items.map(i => {
    const inner = `${extra.icon ?? ''}<span class="elementor-icon-list-text">${escapeHtml(i.text)}</span>`;
    return `<li class="${extra.li ?? ''}">${i.href ? `<a href="${escapeHtml(i.href)}">${inner}</a>` : inner}</li>`;
  });
  return `<ul class="${extra.ul ?? ''}">${li.join('')}</ul>`;
}
