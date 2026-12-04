// Fills the theme templates (src/templates/*.html) with WordPress posts/press releases (src/lib/wp.ts)
// or Keystatic articles. Elements are addressed by their Elementor element id, like the rest of the site.
import * as cheerio from 'cheerio';
import newsroomSingle from '../templates/newsroom-single.html?raw';
import postSingle from '../templates/post-single.html?raw';
import newsroomArchive from '../templates/newsroom-archive.html?raw';
import caseStudySingle from '../templates/case-study-single.html?raw';
import jobSingle from '../templates/job-single.html?raw';
import { escapeHtml } from './site.ts';
import { formatDate, term, type WpItem } from './wp.ts';

export type Entry = Pick<WpItem, 'path' | 'title' | 'date' | 'image' | 'imageAlt' | 'location' | 'content' | 'excerpt'> & { source?: string; author?: string };

const SINGLE = {
  newsroom: { html: newsroomSingle, title: '54d6b8a', image: '6db2e62', location: '4ef7298', comma: 'dde1df5', date: '3db1b09', source: '1160972', body: 'a555c9a' },
  post: { html: postSingle, title: '43d12d9', image: 'b968825', location: '511dc6f', comma: 'c96f181', date: '2d14a56', source: 'a8ecfc0', body: '9dbd98f' },
};

const byId = ($: cheerio.CheerioAPI, id: string) => $(`[data-id="${id}"]`).first();
function setText(el: cheerio.Cheerio<any>, value: string) { el.find('.elementor-heading-title').first().text(value); }
function setImage(box: cheerio.Cheerio<any>, src: string, alt: string) {
  box.find('source').remove();
  box.find('img').first().attr({ src, alt }).removeAttr('srcset').removeAttr('sizes');
}
function seo($: cheerio.CheerioAPI, e: Entry) {
  $('title').text(`${e.title} - KEY Difference`);
  const desc = e.excerpt.slice(0, 160);
  $('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]').attr('content', desc);
  $('meta[property="og:title"], meta[name="twitter:title"]').attr('content', e.title);
  $('meta[property="og:image"], meta[name="twitter:image"]').attr('content', e.image);
  $('link[rel="canonical"]').attr('href', e.path);
  $('meta[property="og:url"]').attr('content', e.path);
  $('script[type="application/ld+json"].yoast-schema-graph').remove();
}

/** A full press release or blog post page. */
export function renderSingle(kind: 'newsroom' | 'post', e: Entry) {
  const t = SINGLE[kind];
  const $ = cheerio.load(t.html);
  setText(byId($, t.title), e.title);
  if (e.image) setImage(byId($, t.image), e.image, e.imageAlt || e.title); else byId($, t.image).remove();
  if (e.location) setText(byId($, t.location), e.location); else { byId($, t.location).remove(); byId($, t.comma).remove(); }
  setText(byId($, t.date), formatDate(e.date));
  if (e.source) setText(byId($, t.source), e.source);
  const body = byId($, t.body);
  (kind === 'newsroom' ? body.find('.elementor-heading-title').first() : body).html(e.content);
  seo($, e);
  return $.html();
}

const fragment = (html: string) => cheerio.load(html, null, false);

/** Replaces the cards of an Elementor loop grid (e.g. /wire/newsroom/) with entries, reusing the first card's markup. */
export function fillLoopGrid(html: string, entries: Entry[], paging?: { page: number; maxPage: number; base: string }) {
  const $ = fragment(html);
  // Elementor's "Show More" button fetches data-next-page and appends that page's cards.
  if (paging) {
    const anchor = $('.e-load-more-anchor');
    anchor.attr({ 'data-page': String(paging.page), 'data-max-page': String(paging.maxPage), 'data-next-page': `${paging.base}${paging.page + 1}/` });
    if (paging.page >= paging.maxPage) $('.e-loop__load-more').remove();
  }
  const items = $('.e-loop-item');
  if (!items.length || !entries.length) return html;
  const first = items.first();
  const cards = entries.map(e => {
    const c = first.clone();
    c.removeClass((_, cls) => cls.split(/\s+/).filter(x => /^(e-loop-item-|post-)\d+$/.test(x)).join(' '));
    const at = (id: string) => c.find(`[data-id="${id}"]`).first();
    at('e15bfc3').find('img').attr({ src: e.image, alt: e.imageAlt || e.title, title: e.title }).removeAttr('srcset').removeAttr('sizes');
    if (e.location) at('e91d593').find('.elementor-heading-title').text(e.location); else { at('e91d593').remove(); at('e90b154').remove(); }
    at('9450b32').find('.elementor-heading-title').text(formatDate(e.date));
    if (e.source) at('d2315da').find('.elementor-heading-title').text(e.source);
    at('d899064').find('a').attr('href', e.path).html(escapeHtml(e.title));
    return $.html(c);
  });
  items.slice(1).remove();
  first.replaceWith(cards.join(''));
  return $.html();
}

/** Replaces the cards of an Elementor "Posts" widget (e.g. /blog/) with entries. */
export function fillPostsWidget(html: string, entries: Entry[]) {
  const $ = fragment(html);
  const items = $('article.elementor-post');
  if (!items.length || !entries.length) return html;
  const first = items.first();
  const cards = entries.map(e => {
    const c = first.clone();
    c.find('a').attr('href', e.path);
    const img = c.find('.elementor-post__thumbnail img').first();
    c.find('.elementor-post__thumbnail source').remove();
    img.attr({ src: e.image, alt: e.imageAlt || e.title }).removeAttr('srcset').removeAttr('sizes');
    c.find('.elementor-post__title a').text(e.title);
    c.find('.elementor-post__excerpt').html(`<p>${escapeHtml(e.excerpt)}</p>`);
    c.find('.elementor-post__date').text(formatDate(e.date));
    return $.html(c);
  });
  items.slice(1).remove();
  first.replaceWith(cards.join(''));
  return $.html();
}

/** The /newsroom/ archive page (page `page` of `totalPages`). */
export function renderNewsroomArchive(entries: Entry[], page: number, totalPages: number) {
  const $ = cheerio.load(newsroomArchive);
  const articles = $('article.ast-article-post');
  const first = articles.first();
  const cards = entries.map(e => {
    const c = first.clone();
    c.removeAttr('id').removeClass((_, cls) => cls.split(/\s+/).filter(x => /^post-\d+$/.test(x)).join(' '));
    c.find('.post-thumb a, h2.entry-title a').attr('href', e.path);
    c.find('.post-thumb a').attr('aria-label', `Read: ${e.title}`);
    c.find('.post-thumb source').remove();
    c.find('.post-thumb img').attr({ src: e.image, alt: e.imageAlt || e.title, title: e.title }).removeAttr('srcset').removeAttr('sizes');
    c.find('h2.entry-title a').text(e.title);
    if (e.author) { c.find('.entry-meta .author-name').text(e.author); c.find('.entry-meta a[rel="author"]').attr('title', `View all posts by ${e.author}`); }
    else c.find('.entry-meta').remove();
    return $.html(c);
  });
  articles.slice(1).remove();
  first.replaceWith(cards.join(''));
  const link = (n: number) => (n === 1 ? '/newsroom/' : `/newsroom/page/${n}/`);
  const nums = [...new Set([1, page - 1, page, page + 1, totalPages])].filter(n => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const parts: string[] = [];
  if (page > 1) parts.push(`<a class="prev page-numbers" href="${link(page - 1)}"><span class="ast-left-arrow" aria-hidden="true">←</span> Previous</a>`);
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) parts.push('<span class="page-numbers dots">…</span>');
    parts.push(n === page ? `<span aria-label="Page ${n}" aria-current="page" class="page-numbers current">${n}</span>` : `<a aria-label="Page ${n}" class="page-numbers" href="${link(n)}">${n}</a>`);
  });
  if (page < totalPages) parts.push(`<a class="next page-numbers" href="${link(page + 1)}">Next <span class="ast-right-arrow" aria-hidden="true">→</span></a>`);
  $('.ast-pagination .nav-links').html(parts.join('\n'));
  $('title').text(page > 1 ? `News Archive - Page ${page} of ${totalPages} - KEY Difference` : 'News Archive - KEY Difference');
  return $.html();
}

// ---- case studies -------------------------------------------------------------------------------

/** A case study page. The "Crypto Publications" block is filled from an ACF field `publications` if WordPress has one. */
export function renderCaseStudy(e: WpItem) {
  const $ = cheerio.load(caseStudySingle);
  byId($, 'e468fea').find('.elementor-heading-title').first().text(e.title);
  if (e.image) setImage(byId($, '8fb945c'), e.image, e.imageAlt || e.title); else byId($, '8fb945c').remove();
  byId($, 'e485efc').find('.elementor-heading-title').first().html(e.content);
  const pubs = e.acf.publications;
  if (typeof pubs === 'string' && pubs.trim()) byId($, '21e47df').find('.elementor-heading-title').first().html(pubs);
  else { byId($, '6756c07').remove(); byId($, '21e47df').remove(); }
  seo($, e);
  return $.html();
}

/** Replaces the cards of a case-study loop grid (/wire/success-stories/) with entries. */
export function fillCaseStudyGrid(html: string, entries: WpItem[]) {
  const $ = fragment(html);
  const items = $('.e-loop-item');
  if (!items.length || !entries.length) return html;
  const first = items.first();
  const cards = entries.map(e => {
    const c = first.clone();
    c.removeClass((_, cls) => cls.split(/\s+/).filter(x => /^(e-loop-item-|post-)\d+$/.test(x)).join(' '));
    c.find('[data-id="54521bd"] .elementor-heading-title').text(e.title);
    c.find('[data-id="56c1bd1"] .elementor-heading-title').text(e.excerpt);
    c.find('[data-id="1dcc1b6"] a').attr('href', e.path);
    const img = c.find('[data-id="04b2695"]');
    img.find('source').remove();
    img.find('img').attr({ src: e.image, alt: e.imageAlt || e.title }).removeAttr('srcset').removeAttr('sizes');
    img.find('a').attr('href', e.path);
    return $.html(c);
  });
  items.slice(1).remove();
  first.replaceWith(cards.join(''));
  $('.e-load-more-anchor, .e-loop__load-more').remove(); // all case studies are shown
  return $.html();
}

// ---- jobs (ThemeHigh Job Manager markup) ---------------------------------------------------------

const shareLinks = (title: string, path: string) =>
  `https://wa.me/?text=${encodeURIComponent(`Check out this job opening at KEY Difference for ${title}. <a href="https://keydifference.com${path}">View Job</a>`).replace(/%20/g, '+')}`;
function fillJobTags(tags: cheerio.Cheerio<any>, e: WpItem) {
  const set = (alt: string, value: string) => {
    const tag = tags.find(`img[alt="${alt}"]`).parent();
    if (!value) return tag.remove();
    const name = tag.find('.thjmf-job-tag-name');
    if (name.length) return name.text(value);
    const icon = tag.find('img').first().clone();
    tag.empty().append(icon).append(` ${escapeHtml(value)} `);
  };
  set('Posted time', formatDate(e.date));
  set('Location', term(e, 'location'));
  set('Job type', term(e, 'type'));
}

/** A job page. The apply form is the plugin's and does not work outside WordPress; it links back there. */
export function renderJob(e: WpItem) {
  const $ = cheerio.load(jobSingle);
  $('.thjmf-job-title a').attr('href', e.path).text(e.title);
  fillJobTags($('.thjmf-single-job-tags'), e);
  $('.thjmf-single-job-content').html(e.content);
  $('.thjmf-social-share-icons a[href^="/cdn-cgi/"]').remove();
  $('.thjmf-social-share-icons a[href^="https://wa.me/"]').attr('href', shareLinks(e.title, e.path));
  $('.thjmf-social-share-icons a[href*="facebook.com/sharer"]').attr('href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://keydifference.com' + e.path)}`);
  seo($, e);
  return $.html();
}

/** Replaces the job list on /jobs/ with entries. */
export function fillJobsList(html: string, entries: WpItem[]) {
  const $ = fragment(html);
  const items = $('.thjmf-loop-job');
  if (!items.length || !entries.length) return html;
  const first = items.first();
  const cards = entries.map(e => {
    const c = first.clone();
    c.find('.thjmf-loop-job-title a, a.thjmf-loop-job-details-button').attr('href', e.path);
    c.find('.thjmf-loop-job-title a').text(e.title);
    c.find('.thjmf-social-share-icons a[href^="/cdn-cgi/"]').remove();
    c.find('.thjmf-social-share-icons a[href^="https://wa.me/"]').attr('href', shareLinks(e.title, e.path));
    fillJobTags(c.find('.thjmf-job-tags'), e);
    c.find('.thjmf-loop-job-excerpt').html(`<p>${escapeHtml(e.excerpt)}</p>`);
    return $.html(c);
  });
  items.slice(1).remove();
  first.replaceWith(cards.join(''));
  return $.html();
}
