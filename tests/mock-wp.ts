// A stand-in for the keydifference.com WordPress REST API, for local testing when the real one is unreachable.
// Serves /wp-json/wp/v2/{newsroom,posts,case-studies,thjm_jobs} in WordPress's response format, using press releases
// and blog posts captured from the imported site (tests/fixtures/wp-*.json).
// Usage: node --experimental-strip-types tests/mock-wp.ts [port=4500]   then run the site with WP_URL=http://127.0.0.1:4500
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const root = process.cwd();
const port = Number(process.argv[2] ?? 4500);
const origin = `http://127.0.0.1:${port}`;
// Fixtures were captured from the imported site; links point at http://127.0.0.1:4500 and are rewritten to this port.
const read = (name: string) => JSON.parse(readFileSync(join(root, 'tests/fixtures', name), 'utf8').replaceAll('http://127.0.0.1:4500', origin));
const data: Record<string, any[]> = { newsroom: read('wp-newsroom.json'), posts: read('wp-posts.json'), 'case-studies': read('wp-case-studies.json'), thjm_jobs: read('wp-jobs.json') };
console.log(`mock WordPress on ${origin}: ${Object.entries(data).map(([k, v]) => `${v.length} ${k}`).join(', ')}`);

createServer((req, res) => {
  const url = new URL(req.url ?? '/', origin);
  const m = url.pathname.match(/^\/wp-json\/wp\/v2\/(newsroom|posts|case-studies|thjm_jobs)$/);
  if (!m) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"code":"rest_no_route"}'); }
  let list = data[m[1]];
  const slug = url.searchParams.get('slug');
  if (slug) list = list.filter(p => p.slug === slug);
  const per = Number(url.searchParams.get('per_page') ?? 10), page = Number(url.searchParams.get('page') ?? 1);
  const total = Math.max(1, Math.ceil(list.length / per));
  if (page > total && !slug) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"code":"rest_post_invalid_page_number"}'); }
  res.writeHead(200, { 'Content-Type': 'application/json', 'X-WP-Total': String(list.length), 'X-WP-TotalPages': String(total) });
  res.end(JSON.stringify(list.slice((page - 1) * per, page * per)));
}).listen(port);
