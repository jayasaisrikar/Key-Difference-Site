import { chromium } from 'playwright'; import { PNG } from 'pngjs'; import fs from 'node:fs';
const args = process.argv.slice(2).filter(a => a !== '--site' && !a.startsWith('--routes=')); const out = args[0]; const only = args[1];
const m = JSON.parse(fs.readFileSync('snapshots/manifest.json','utf8')).pages;
// --site compares the main-site pages (src/components/site/index.json) instead of the Wire pages.
const site = process.argv.includes('--site');
const list = site ? JSON.parse(fs.readFileSync('src/components/site/index.json','utf8')).pages : JSON.parse(fs.readFileSync('src/components/wire/pages/index.json','utf8'));
// --routes=/a/,/b/ compares exactly these routes.
const routesArg = process.argv.find(a => a.startsWith('--routes='));
const idx = routesArg ? routesArg.slice(9).split(',').map(route => ({ route, slug: route.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home' })) : list.filter(p => !only || p.route === only);
const b = await chromium.launch();
async function shot(url, html) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  if (html) await p.route(url, r => r.fulfill({ contentType: 'text/html', body: html }));
  await p.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await p.addStyleTag({ content: '*,*:before,*:after{animation:none!important;transition:none!important} .elementor-invisible{visibility:visible!important} astro-dev-toolbar{display:none!important} video{visibility:hidden!important} vite-error-overlay{display:none!important}' });
  for (let y = 0; y < 12000; y += 900) { await p.mouse.wheel(0, 900); await p.waitForTimeout(40); }
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(700);
  const buf = await p.screenshot({ fullPage: true }); await p.close(); return PNG.sync.read(buf);
}
for (const { route, slug } of idx) {
  const snap = fs.readFileSync(`snapshots/${m[route].id}.html`, 'utf8').replace(/<!--kd:b\d+:(start|end)-->/g, '');
  const a = await shot('http://127.0.0.1:4399/__snap' + route, snap), c = await shot('http://127.0.0.1:4399' + route);
  const w = Math.min(a.width, c.width), h = Math.min(a.height, c.height); let diff = 0; const rows = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * a.width + x) * 4, j = (y * c.width + x) * 4;
    if (Math.abs(a.data[i]-c.data[j]) + Math.abs(a.data[i+1]-c.data[j+1]) + Math.abs(a.data[i+2]-c.data[j+2]) > 60) { diff++; rows.add(Math.floor(y/100)*100); } }
  console.log(`${(diff/(w*h)*100).toFixed(2).padStart(6)}% ${route} heights ${a.height}/${c.height} rows ${[...rows].slice(0,12).join(',')}`);
  if (out) { fs.writeFileSync(`${out}/${slug}-snap.png`, PNG.sync.write(a)); fs.writeFileSync(`${out}/${slug}-comp.png`, PNG.sync.write(c)); }
}
await b.close();
