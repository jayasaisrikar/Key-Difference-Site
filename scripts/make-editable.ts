// Re-marks existing snapshots so every text node, image and link is editable in Keystatic.
// Previously edited text blocks are kept when their original text still matches.
import { load } from 'cheerio';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { markEditable, stripMarkers } from './editable.ts';

const root = process.cwd();
const manifest = JSON.parse(await readFile(join(root, 'snapshots/manifest.json'), 'utf8'));
for (const [route, rec] of Object.entries<any>(manifest.pages)) {
  const htmlPath = join(root, 'snapshots', rec.id + '.html'), entryPath = join(root, 'content', rec.collection, rec.id + '.json');
  const original = await readFile(htmlPath, 'utf8');
  const entry = JSON.parse(await readFile(entryPath, 'utf8'));
  // Recover the original text of old blocks so prior edits can be carried over.
  const before = new Map([...original.matchAll(/<!--kd:(b[0-9]+):start-->([\s\S]*?)<!--kd:\1:end-->/g)].map(m => [load(m[2]).text(), (entry.sections ?? []).find((s: any) => s.id === m[1])?.text]));
  const $ = load(stripMarkers(original));
  const { sections, images, links } = markEditable($);
  for (const s of sections) { const old = before.get(s.text); if (old !== undefined && old !== s.text) s.text = old; }
  await writeFile(htmlPath, $.html());
  await writeFile(entryPath, JSON.stringify({ ...entry, sections, images, links }, null, 2) + '\n');
  rec.sectionCount = sections.length;
  console.log(`${route}: ${sections.length} text, ${images.length} images, ${links.length} links`);
}
await writeFile(join(root, 'snapshots/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
