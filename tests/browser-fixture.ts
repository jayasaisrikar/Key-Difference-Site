import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { Importer,keyFor } from '../scripts/import-site.ts';
import { compare,passed } from '../scripts/visual-check.ts';
import { sourceFixture,targetFixture } from './fixtures.ts';
const root=await mkdtemp(join(tmpdir(),'kd-browser-'));const source=await sourceFixture();try{const imp=new Importer(source.url,root,{delay:0});await imp.run(['/visual/','/wire/'],false);const target=await targetFixture(root);try{const rows=await compare(source.url,target.url,['/visual/','/wire/'],'reports/fixture-visual',process.env.CHROMIUM_PATH);assert(rows.every(r=>passed(r,0)));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});try{const page=await browser.newPage();await page.goto(target.url+'/visual/');await page.getByRole('link',{name:'Read more'}).click();assert(page.url().endsWith('/wire/'));assert.equal(await page.getByRole('heading',{name:'Wire'}).count(),1);const entry=join(root,'content/pages',keyFor('/visual/')+'.json');const content=JSON.parse(await readFile(entry,'utf8'));content.sections[0].text='Edited safely';await writeFile(entry,JSON.stringify(content));await page.goto(target.url+'/visual/');assert.equal(await page.getByRole('heading',{name:'Edited safely'}).count(),1);assert.equal((await page.goto(target.url+'/cart/'))?.status(),503);}finally{await browser.close();}console.log(`${rows.length} exact visual comparisons and browser interactions passed`);}finally{await target.close();}}finally{await source.close();await rm(root,{recursive:true,force:true});}
