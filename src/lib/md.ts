// Tiny inline formatter for Keystatic text fields.
//   **bold**   *italic*   ==highlight==   [label](https://url)   newline → <br>   blank line → new paragraph (with { paragraphs: true })
// Everything else is escaped, so editors cannot inject markup.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeHref = (u: string) => (/^\s*(?:javascript|vbscript|data):/i.test(u) ? '#' : u);

function inline(text: string) {
  let s = esc(text);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const external = /^https?:\/\//i.test(url);
    return `<a href="${safeHref(url)}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*(?!\s)(.+?)\*/gs, '$1<i>$2</i>');
  s = s.replace(/==(.+?)==/gs, '<span style="color:#DEFF60;font-style: italic">$1</span>');
  return s.replace(/\n/g, '<br>\n');
}

export function md(text: string | undefined | null, opts: { paragraphs?: boolean } = {}) {
  if (!text) return '';
  if (!opts.paragraphs) return inline(text);
  return text.split(/\n\s*\n/).map(p => `<p>${inline(p.trim())}</p>`).join('');
}

/** Converts the small subset of HTML used on the imported site into the format above. */
export function htmlToMd(html: string): string {
  return html
    .replace(/<br\s*\/?>\s*/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => `[${label.replace(/<[^>]+>/g, '').trim()}](${href})`)
    .replace(/<span[^>]*color:\s*#DEFF60[^>]*>([\s\S]*?)<\/span>/gi, '==$1==')
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(i|em)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+\n/g, '\n').replace(/\*\*\s*\*\*/g, '')
    .trim();
}
