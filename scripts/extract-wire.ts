// One-off extraction: turns the imported /wire/ snapshot into
//   src/components/el/meta.json      – Elementor classes/settings per element id (styling only, not content)
//   src/layouts/wire/head.html       – original <head> (stylesheets, fonts) minus title/description
//   src/layouts/wire/body-end.html   – original footer scripts (Elementor runtime, carousels, popups)
//   content/wire/home.json           – Keystatic content for the /wire/ home page
//   content/wire/chrome.json         – Keystatic content for the Wire header, footer and popups
// Usage: node --experimental-strip-types scripts/extract-wire.ts [--force]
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
const rec = manifest.pages['/wire/'];
if (!rec) throw new Error('/wire/ has not been imported yet (npm run import:site).');
const $: CheerioAPI = load(stripMarkers(await readFile(join(root, 'snapshots', rec.id + '.html'), 'utf8')));

const out = async (path: string, data: string, protect = false) => {
  const file = join(root, path);
  if (protect && existsSync(file) && !force) { console.log(`kept ${path} (has edits? use --force to overwrite)`); return; }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, data);
  console.log(`wrote ${path}`);
};
const text = (el: Cheerio<any>) => el.text().replace(/\s+/g, ' ').trim();
const rich = (el: Cheerio<any>) => htmlToMd((el.html() ?? '').replace(/\s*\n\s*/g, ' ').replace(/<br>\s*/g, '<br>')).replace(/ *\n */g, '\n');
const w = (id: string) => $(`[data-id="${id}"]`).first();
const heading = (id: string) => rich(w(id).find('.elementor-heading-title').first());
const button = (id: string) => ({ label: text(w(id).find('.elementor-button-text')), href: w(id).find('a').attr('href') ?? '' });
const img = (el: Cheerio<any>) => ({ src: el.attr('src') ?? '', alt: el.attr('alt') ?? '' });
const image = (id: string) => img(w(id).find('img').first());
const carousel = (id: string) => w(id).find('.swiper-slide img').toArray().map(e => img($(e)));

// ---- styling metadata -------------------------------------------------------
const meta: Record<string, Record<string, string>> = {};
$('[data-id]').each((_, e) => {
  const el = $(e), id = el.attr('data-id')!;
  if (meta[id]) return;
  const m: Record<string, string> = { class: el.attr('class') ?? '', type: el.attr('data-element_type') ?? '' };
  for (const [k, a] of [['widget', 'data-widget_type'], ['settings', 'data-settings'], ['htmlId', 'id'], ['tag', '']] as const) {
    const v = a ? el.attr(a) : e.name !== 'div' ? e.name : undefined;
    if (v) m[k] = v;
  }
  meta[id] = m;
});
await out('src/components/el/meta.json', JSON.stringify(meta, null, 1) + '\n');

// ---- head and footer scripts -------------------------------------------------
const head = $('head').clone();
head.find('title, meta[name="description"]').remove();
await out('src/layouts/wire/head.html', (head.html() ?? '').trim() + '\n');
const tail = $('body').children().toArray().filter(e => !$(e).is('#page, .elementor-location-popup, a.skip-link'));
await out('src/layouts/wire/body-end.html', tail.map(e => $.html(e)).join('\n') + '\n');

// ---- page content ------------------------------------------------------------
const checkSrc = $('#tablepress-1 tbody img').filter((_, e) => /^SVG$/.test($(e).attr('alt') ?? '')).first().attr('src');
const cell = (td: Cheerio<any>) => {
  const i = td.find('img');
  if (i.length) return i.attr('src') === checkSrc ? 'yes' : 'no';
  const red = td.find('span[style*="FF0000"]');
  return (red.length ? '!' : '') + text(td);
};
const headCells = $('#tablepress-1 thead th').toArray().map(e => $(e));
const home = {
  seo: { title: $('title').text(), description: $('meta[name="description"]').attr('content') ?? '' },
  hero: { title: heading('de26c11'), subtitle: heading('08c417e'), body: heading('dcf1b2b'), button: button('45f71db') },
  topSites: { title: heading('73ccddc'), body: heading('5cb849b') },
  publishers: { rows: w('3c5ba13').find('[data-widget_type="image-carousel.default"]').toArray().map(e => ({ logos: carousel($(e).attr('data-id')!) })), viewAllLabel: text(w('fa7f1e5')).replace(/\s*➤$/, '') },
  trustedBy: { title: heading('768ad32'), rows: w('1e331f5').find('[data-widget_type="image-carousel.default"]').toArray().map(e => ({ logos: carousel($(e).attr('data-id')!) })) },
  about: { image: image('55cf7ce'), titleBefore: heading('0765802'), logo: image('0f14a72'), titleAfter: heading('f6ce1fa'), body: heading('3f740a5') },
  features: {
    title: heading('f080403'),
    items: w('729487b').children().toArray().map(e => {
      const c = $(e), hs = c.find('.elementor-widget-heading .elementor-heading-title');
      return { title: rich(hs.eq(0)), body: rich(hs.eq(1)), video: c.find('video').attr('src') ?? '' };
    }),
  },
  comparison: {
    title: heading('e22a7a8'), body: heading('f47da87'),
    highlight: { logo: img(headCells[0].find('img')), price: text(headCells[0]) },
    competitors: headCells.slice(1).map(th => { const [name, price] = (th.html() ?? '').split(/<br\s*\/?>/i).map(s => load(s).text().trim()); return { name, price }; }),
    rows: $('#tablepress-1 tbody tr').toArray().map(tr => { const tds = $(tr).find('td').toArray().map(e => $(e)); if (tds.length === 1) return { label: text(tds[0]), heading: true, highlight: '', values: [] }; return { heading: false, label: text(tds[0]), highlight: cell(tds[1]), values: tds.filter((_, i) => i >= 3 && i % 2 === 1).map(cell) }; }),
    viewMoreLabel: text(w('6f72385')),
  },
  steps: {
    title: heading('dd5f5d4'), image: image('020162f'), button: button('3294225'),
    items: w('2c31def').children().toArray().map(e => { const hs = $(e).find('.elementor-heading-title'); return { title: rich(hs.eq(1)), body: rich(hs.eq(2)) }; }),
  },
  successStories: {
    title: heading('9384d40'),
    items: w('955beaf').find('.e-loop-item').toArray().map(e => { const c = $(e); return { title: text(c.find('[data-id="54521bd"]')), body: text(c.find('[data-id="56c1bd1"]')), buttonLabel: text(c.find('.elementor-button-text')), href: c.find('[data-id="1dcc1b6"] a').attr('href') ?? '', image: img(c.find('[data-id="04b2695"] img')) }; }),
    showMore: button('04b44d1'),
  },
  testimonials: {
    title: heading('afe2907'),
    items: w('0511525').find('.swiper-slide:not(.swiper-slide-duplicate)').toArray().map(e => { const c = $(e); return { text: text(c.find('.elementor-testimonial__text')), name: text(c.find('.elementor-testimonial__name')), role: text(c.find('.elementor-testimonial__title')), image: img(c.find('img')) }; }),
  },
  faq: {
    title: heading('fd2e52c'),
    items: w('b8d816d').find('details.e-n-accordion-item').toArray().map(e => { const c = $(e); const body = c.find('[role="region"] .elementor-widget-container, [role="region"] .elementor-heading-title, [role="region"] .elementor-widget-text-editor').first(); return { question: text(c.find('.e-n-accordion-item-title-text')), answer: rich(body) }; }),
    viewMoreLabel: text(w('34f6d55').find('.elementor-button-text')),
  },
};
await out('content/wire/home.json', JSON.stringify(home, null, 2) + '\n', true);

// Cloudflare hides e-mail addresses behind /cdn-cgi/l/email-protection#<hex>; decode to a real mailto: link.
const decodeEmail = (href: string) => {
  const hex = href.split('#')[1]; if (!hex) return href;
  const key = parseInt(hex.slice(0, 2), 16); let s = '';
  for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return 'mailto:' + s;
};
const chrome = {
  logo: image('f6b5b92'), mainSiteLogo: image('b581a31'), mobileMainSiteLogo: image('a6d7456'), menuIcon: image('1bf0aa9'),
  nav: $('#menu-1-dd49f21 > li > a').toArray().map(e => ({ label: text($(e)), href: $(e).attr('href') ?? '' })),
  cta: button('68ac6bb'),
  backToMainLabel: heading('7739a1c'),
  socials: w('45b0511').find('a.elementor-social-icon').toArray().map(e => {
    const a = $(e); const cls = a.attr('class') ?? ''; const href = a.attr('href') ?? '';
    const icon = /x-twitter/.test(cls) ? 'x' : /telegram/.test(cls) ? 'telegram' : /envelope/.test(cls) ? 'email' : /linkedin/.test(href) ? 'linkedin' : /instagram/.test(href) ? 'instagram' : 'link';
    return { icon, href: href.includes('email-protection') ? decodeEmail(href) : href };
  }),
  address: { text: rich(w('ddf51d6').find('a')), href: w('ddf51d6').find('a').attr('href') ?? '' },
  copyright: heading('9b9f63e'),
  legal: [w('813f940'), w('c47fdee')].map(c => ({ label: text(c), href: c.find('a').attr('href') ?? '' })),
  sitesPopup: { title: heading('f5c1b87'), sites: w('a4d9dbb').find('li a').toArray().map(e => ({ name: text($(e)), url: $(e).attr('href') ?? '' })) },
  aboutPopup: { title: heading('004aa2a'), body: rich(w('f9a2796')) },
};
await out('content/wire/chrome.json', JSON.stringify(chrome, null, 2) + '\n', true);
