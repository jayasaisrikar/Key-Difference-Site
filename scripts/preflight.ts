import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
type RecordEntry = {id:string;collection:string};
const manifest: {schema:number;pages:Record<string,RecordEntry>;redirects:Record<string,string>} = JSON.parse(await readFile('snapshots/manifest.json', 'utf8').catch(() => { throw new Error('Import required: npm run import:site'); }));
if (manifest.schema !== 1 || !manifest.pages['/']) throw new Error('Missing homepage or unsupported manifest');
// Routes rebuilt as components keep their snapshot only as a source for the extract/diff scripts.
const indexes = [['src/components/site/index.json', (d: any) => d.pages], ['src/components/wire/pages/index.json', (d: any) => d]] as const;
const components = new Set<string>(['/wire/']);
for (const [file, pick] of indexes) for (const p of pick(JSON.parse(await readFile(file, 'utf8')))) components.add(p.route);
for (const [route, entry] of Object.entries(manifest.pages)) {
  if (!/^page-[a-f0-9]{20}$/.test(entry.id) || !['pages','press-releases','events'].includes(entry.collection)) throw new Error(`Invalid entry: ${route}`);
  await access(join('snapshots', `${entry.id}.html`));
  if (components.has(route)) continue;
  const content = JSON.parse(await readFile(join('content', entry.collection, `${entry.id}.json`), 'utf8'));
  if (content.route !== route) throw new Error(`CMS route mismatch: ${route}`);
}
for (const [route, target] of Object.entries(manifest.redirects)) if (!Object.hasOwn(manifest.pages, target)) throw new Error(`Unresolved redirect: ${route} -> ${target}`);
console.log(`Preflight: ${Object.keys(manifest.pages).length} snapshots present. This is not a production-parity certification.`);
