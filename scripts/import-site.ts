import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, readdir, mkdtemp, rename, rm, rmdir, copyFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { normalizePath } from '../src/lib/site.ts';
import type { TransformResult } from './transform-html.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const dynamic = /^\/(?:cart|checkout|my-account|wp-admin|wp-json|wp-login\.php|wp-cron\.php|xmlrpc\.php|wc-api|wp-comments-post\.php)(?:\/|$)/i;
const assetPattern = /\.(?:css|js|mjs|jpg|jpeg|png|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|mp4|webm|pdf|zip|xml|json|txt|rss)$/i;
export const keyFor = (path: string) => 'page-' + hash(path).slice(0,20);
export const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export function route(value: string) {
  // Check raw path before WHATWG URL dot-segment normalization.
  const raw = value.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/,1)[0] || '/';
  return normalizePath(raw);
}
async function dump(path: string, value: unknown) {
  await mkdir(dirname(path), {recursive:true});
  await writeFile(path, JSON.stringify(value,null,2)+'\n');
}
export function httpUrl(value: string, base?: string) {
  const u = new URL(value,base);
  if (!['http:','https:'].includes(u.protocol) || u.username || u.password) throw new Error('Invalid or credential-bearing HTTP URL');
  return u;
}
export type PageRecord = { id:string; collection:string; source:string; title:string; sectionCount:number };
type ImportOptions = { assetOrigins?:string[]; includeScripts?:boolean; maxPages?:number; maxAssets?:number; delay?:number; timeoutMs?:number; maxSeconds?:number; progress?:(message:string)=>void; transform?:(html:string,base:string,path:string,importer:Importer)=>Promise<TransformResult>; sitemapParser?:(xml:string)=>Promise<{kind:string;locations:string[]}> };
export class Importer {
  source:string; root:string; allowed:Set<string>; includeScripts:boolean; maxPages:number; maxAssets:number; delay:number; timeoutMs:number; maxSeconds:number; deadline=Infinity; progress?:ImportOptions['progress'];
  assets = new Map<string,string|null>(); pages:Record<string,PageRecord> = Object.create(null); redirects:Record<string,string> = Object.create(null);
  errors: {kind:string;url?:string;error:string}[]=[]; external=new Set<string>(); scripts=new Set<string>(); forms:{route:string;action:string;method:string}[]=[];
  queued=new Set<string>(); queue:string[]=[]; attempted=new Set<string>(); truncated=false;
  transform?:ImportOptions['transform']; sitemapParser?:ImportOptions['sitemapParser'];
  constructor(source:string,root:string,options:ImportOptions={}) {
    this.source=httpUrl(source).origin; this.root=root; this.allowed=new Set([this.source,...(options.assetOrigins??[]).map(x=>httpUrl(x).origin)]);
    this.includeScripts=options.includeScripts??false; this.maxPages=options.maxPages??500; this.maxAssets=options.maxAssets??5000; this.delay=options.delay??0.15;
    this.timeoutMs=options.timeoutMs??30_000; this.maxSeconds=options.maxSeconds??0; this.progress=options.progress;
    if(!Number.isSafeInteger(this.timeoutMs)||this.timeoutMs<1||!Number.isFinite(this.maxSeconds)||this.maxSeconds<0) throw new Error('Invalid timeout or time budget');
    this.transform=options.transform; this.sitemapParser=options.sitemapParser;
    if(!Number.isSafeInteger(this.maxPages)||this.maxPages<1||!Number.isSafeInteger(this.maxAssets)||this.maxAssets<1||!Number.isFinite(this.delay)||this.delay<0) throw new Error('Invalid import limits');
  }
  remaining(){return this.deadline-Date.now();}
  expired(){return this.remaining()<=0;}
  log(message:string){this.progress?.(message);}
  async request(value:string,allowed:Set<string>,limit=50_000_000) {
    let url=value;
    for(let i=0;i<8;i++) {
      const u=httpUrl(url); if(!allowed.has(u.origin)) throw new Error(`Unapproved fetch origin: ${url}`);
      if(this.expired()) throw new Error('Import time budget reached');
      if(this.delay) await new Promise(r=>setTimeout(r,Math.min(this.delay*1000,this.remaining())));
      if(this.expired()) throw new Error('Import time budget reached');
      const timeout=Math.max(1,Math.floor(Math.min(this.timeoutMs,this.remaining())));
      this.log(`GET ${u.href} (timeout ${timeout}ms)`);
      const response=await fetch(u,{redirect:'manual',signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'KEYDifferenceMigration/0.2 (authorized site migration)'}});
      if([301,302,303,307,308].includes(response.status)) {
        await response.body?.cancel(); const location=response.headers.get('location'); if(!location) throw new Error('Redirect missing Location'); url=new URL(location,u).href; continue;
      }
      if(!response.ok){await response.body?.cancel();throw new Error(`HTTP ${response.status}`);}
      const chunks:Uint8Array[]=[]; let length=0;
      if(response.body){const reader=response.body.getReader(); try {while(true){const {done,value}=await reader.read(); if(done)break; length+=value.length;if(length>limit){await reader.cancel();throw new Error('Response exceeds configured size limit');}chunks.push(value);}}finally{reader.releaseLock();}}
      return {final:u.href,mime:response.headers.get('content-type')??'',data:Buffer.concat(chunks)};
    }
    throw new Error('Too many redirects');
  }
  enqueue(value:string){try{const u=httpUrl(value,this.source+'/');if(u.origin!==this.source||u.search||dynamic.test(u.pathname)||assetPattern.test(u.pathname))return;const p=route(u.href);if(!this.queued.has(p)){this.queued.add(p);this.queue.push(p);}}catch{/* invalid URL */}}
  async discoverSitemaps(){
    const pending=['/wp-sitemap.xml','/sitemap_index.xml','/sitemap.xml'].map(x=>this.source+x);const seen=new Set<string>();
    const parser=this.sitemapParser??(await import('./transform-html.ts')).parseSitemap;
    while(pending.length&&seen.size<100&&!this.expired()){const value=pending.shift()!;try{const u=httpUrl(value);if(u.origin!==this.source||seen.has(u.href))continue;seen.add(u.href);const {data}=await this.request(u.href,new Set([this.source]),8_000_000);const {kind,locations}=await parser(data.toString());if(!['sitemapindex','urlset'].includes(kind))throw new Error('Not a sitemap');for(const loc of locations){if(kind==='sitemapindex')pending.push(loc);else this.enqueue(loc);}}catch(e){this.errors.push({kind:'sitemap',url:value,error:String(e)});this.log(`Sitemap skipped: ${value}: ${String(e)}`);}}
    if(pending.length){this.truncated=true;this.errors.push({kind:'sitemap',error:'Sitemap discovery limit reached'});}
  }
  link(value:string,base:string,discover=false){if(!value||/^(?:#|mailto:|tel:)/i.test(value))return value;try{const u=httpUrl(value,base);if(u.origin===this.source){if(discover)this.enqueue(u.href);return u.pathname+u.search+u.hash;}return u.href;}catch{return '#';}}
  async css(text:string,base:string){
    text=await replaceAsync(text,/url\(\s*(["']?)(.*?)\1\s*\)/gi,async m=>'url("'+(await this.asset(m[2],base)).replaceAll('"','%22')+'")');
    return replaceAsync(text,/(@import\s+)(["'])(.*?)\2/gi,async m=>m[1]+'"'+(await this.asset(m[3],base)).replaceAll('"','%22')+'"');
  }
  async asset(value:string,base:string):Promise<string>{
    if(!value||/^(?:data:|#)/i.test(value))return value;let u:URL;try{u=httpUrl(value,base);}catch{return '';}
    const suffix=u.hash;u.hash='';const bare=u.href;
    if(!this.allowed.has(u.origin)){this.external.add(bare);return bare+suffix;}
    if(this.assets.has(bare))return (this.assets.get(bare)||bare)+suffix;
    if(this.expired()||this.assets.size>=this.maxAssets){this.truncated=true;this.external.add(bare);return bare+suffix;}
    this.assets.set(bare,null);
    try{let {final,mime,data}=await this.request(bare,this.allowed);mime=mime.split(';')[0].toLowerCase();if(['text/html','application/xhtml+xml'].includes(mime))throw new Error('HTML response for asset');let ext=extname(new URL(final).pathname).toLowerCase();if(mime==='text/css')ext='.css';else if(['text/javascript','application/javascript'].includes(mime))ext='.js';else if(!/^\.[a-z0-9]{1,8}$/i.test(ext))ext=({'image/png':'.png','image/jpeg':'.jpg','image/svg+xml':'.svg','font/woff2':'.woff2'} as Record<string,string>)[mime]??'.bin';const local='/_kd-assets/'+hash(bare).slice(0,32)+ext;this.assets.set(bare,local);if(ext==='.css')data=Buffer.from(await this.css(data.toString(),final));const target=join(this.root,'public',local.slice(1));await mkdir(dirname(target),{recursive:true});await writeFile(target,data);return local+suffix;}catch(e){this.assets.set(bare,null);this.errors.push({kind:'asset',url:bare,error:String(e)});this.log(`Asset skipped: ${bare}: ${String(e)}`);return bare+suffix;}
  }
  async snapshot(path:string){const {final,mime,data}=await this.request(this.source+path,new Set([this.source]));if(mime&&!mime.includes('html'))throw new Error('Page response is not HTML');const actual=route(final);if(dynamic.test(actual))throw new Error('Redirect to dynamic route');if(actual!==path){this.redirects[path]=actual;this.enqueue(actual);return;}
    const transform=this.transform??(await import('./transform-html.ts')).transformHtml;const result=await transform(data.toString(),final,path,this);
    const id=keyFor(path);const collection=path.startsWith('/newsroom/')&&path!=='/newsroom/'?'press-releases':path.startsWith('/wire/events/')&&path!=='/wire/events/'?'events':'pages';
    await mkdir(join(this.root,'snapshots'),{recursive:true});await writeFile(join(this.root,'snapshots',id+'.html'),result.html);await dump(join(this.root,'content',collection,id+'.json'),{name:id,route:path,title:result.title,description:result.description,sections:result.sections,images:result.images??[],links:result.links??[]});this.pages[path]={id,collection,source:final,title:result.title,sectionCount:result.sections.length};
  }
  async run(seeds:string[],sitemap=true){this.deadline=this.maxSeconds?Date.now()+this.maxSeconds*1000:Infinity;for(const p of seeds)this.enqueue(p);this.log(`Starting import: ${this.queue.length} seed routes, max ${this.maxPages} pages / ${this.maxAssets} assets`);if(sitemap){this.log('Discovering sitemaps');await this.discoverSitemaps();}while(this.queue.length&&this.attempted.size<this.maxPages&&!this.expired()){const p=this.queue.shift()!;this.attempted.add(p);this.log(`Page ${this.attempted.size}/${this.maxPages}: ${p} (${this.queue.length} queued)`);try{await this.snapshot(p);this.log(`Finished ${p}; ${Object.keys(this.pages).length} pages, ${[...this.assets.values()].filter(Boolean).length} assets`);}catch(e){this.errors.push({kind:'page',url:this.source+p,error:String(e)});this.log(`Page skipped: ${p}: ${String(e)}`);}}if(this.queue.length||this.expired())this.truncated=true;
    const manifest={schema:1,source:this.source,pages:this.pages,redirects:this.redirects,scriptsEnabled:this.includeScripts};const report={source:this.source,pages:Object.keys(this.pages).length,attempted:this.attempted.size,assets:[...this.assets.values()].filter(Boolean).length,redirects:this.redirects,errors:this.errors,externalAssets:[...this.external].sort(),scripts:[...this.scripts].sort(),forms:this.forms,truncated:this.truncated,unvisited:this.queue,assetMap:Object.fromEntries(this.assets)};await dump(join(this.root,'snapshots','manifest.json'),manifest);await dump(join(this.root,'reports','import-report.json'),report);return report;
  }
}
async function replaceAsync(input:string,regex:RegExp,fn:(m:RegExpMatchArray)=>Promise<string>){let output='',last=0;for(const m of input.matchAll(regex)){output+=input.slice(last,m.index)+await fn(m);last=m.index!+m[0].length;}return output+input.slice(last);}
export async function main(args=process.argv.slice(2)){
  const {values:v}=parseArgs({args,options:{source:{type:'string',default:'https://keydifference.com'},output:{type:'string',default:ROOT},'asset-origin':{type:'string',multiple:true},'include-scripts':{type:'boolean'},'max-pages':{type:'string',default:'500'},'max-assets':{type:'string',default:'5000'},delay:{type:'string',default:'0.15'},'timeout-ms':{type:'string',default:'12000'},'max-seconds':{type:'string',default:'0'},'no-sitemap':{type:'boolean'},routes:{type:'string',default:join(ROOT,'scripts/routes.json')},help:{type:'boolean'}}});
  if(v.help){console.log('npm run import:site -- [--source URL] [--output DIR] [--asset-origin URL] [--include-scripts] [--max-pages N] [--max-assets N] [--delay SECONDS] [--timeout-ms MS] [--max-seconds SECONDS] [--no-sitemap] [--routes FILE]');return 0;}
  const output=resolve(v.output!);await mkdir(output,{recursive:true});const destinations=['snapshots','content/pages','content/press-releases','content/events','public/_kd-assets'];
  for(const p of destinations){const entries=await readdir(join(output,p)).catch((e:NodeJS.ErrnoException)=>{if(e.code==='ENOENT')return [];throw e;});if(entries.length)throw new Error('Import destination is not empty. Back up and reconcile existing content or use --output.');}
  const seeds:unknown=JSON.parse(await readFile(v.routes!,'utf8'));if(!Array.isArray(seeds)||!seeds.every(x=>typeof x==='string'))throw new Error('Routes must be a JSON string array');
  const stage=await mkdtemp(join(output,'.kd-import-'));try{const importer=new Importer(v.source!,stage,{assetOrigins:v['asset-origin'],includeScripts:v['include-scripts'],maxPages:Number(v['max-pages']),maxAssets:Number(v['max-assets']),delay:Number(v.delay),timeoutMs:Number(v['timeout-ms']),maxSeconds:Number(v['max-seconds']),progress:message=>console.log(`[${new Date().toISOString().slice(11,19)}] ${message}`)});const report=await importer.run(seeds,!v['no-sitemap']);await mkdir(join(output,'reports'),{recursive:true});await copyFile(join(stage,'reports/import-report.json'),join(output,'reports/import-report.json'));if(!importer.pages['/'])throw new Error('Homepage was not imported; no snapshots installed. See reports/import-report.json.');for(const p of destinations){const from=join(stage,p),to=join(output,p);try{await readdir(from);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')continue;throw e;}await mkdir(dirname(to),{recursive:true});await rmdir(to).catch((e:NodeJS.ErrnoException)=>{if(e.code!=='ENOENT')throw e;});await rename(from,to);}console.log(JSON.stringify({pages:report.pages,attempted:report.attempted,assets:report.assets,truncated:report.truncated},null,2));console.log('Review reports/import-report.json before publishing.');return 0;}finally{await rm(stage,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().then(code=>{process.exitCode=code;}).catch(e=>{console.error(e);process.exitCode=1;});
