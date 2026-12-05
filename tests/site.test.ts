import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { escapeHtml, normalizePath, overlay, legacyDestination, serveSite } from '../src/lib/site.ts';

const id='page-0123456789abcdef0123';
const raw='<!doctype html><html><head><title>Old</title><meta content="Old" name="description"></head><body><h1><!--kd:b1:start-->Old<!--kd:b1:end--></h1></body></html>';
const entry={name:id,route:'/',title:'New & better',description:'New "description"',sections:[{id:'b1',text:'<script>alert(1)</script> & new $&'}]};
const req=(path:string)=>new Request('https://preview.example'+path);
async function fixture(fn:(root:string)=>Promise<void>) {
  const root=await mkdtemp(join(tmpdir(),'kd-test-'));
  try {
    await mkdir(join(root,'snapshots')); await mkdir(join(root,'content','pages'),{recursive:true});
    await writeFile(join(root,'snapshots','manifest.json'),JSON.stringify({schema:1,pages:{'/':{id,collection:'pages'}},redirects:{'/old/':'/'},scriptsEnabled:false}));
    await writeFile(join(root,'snapshots',id+'.html'),raw);
    await writeFile(join(root,'content','pages',id+'.json'),JSON.stringify(entry));
    await fn(root);
  } finally { await rm(root,{recursive:true,force:true}); }
}

test('normalization preserves case and trailing slash',()=>{assert.equal(normalizePath('/Blog'),'/Blog/'); assert.equal(normalizePath('/'),'/');});
test('reject encoded slash, backslash, traversal and control bytes',()=>{for(const p of ['//a','/a/%2f','/a/%5c','/a/../','/a/%2e%2e/','/a/%00','/a/%']) assert.throws(()=>normalizePath(p));});
test('HTML escapes text and attribute content',()=>assert.equal(escapeHtml(`<&>"'`),'&lt;&amp;&gt;&quot;&#39;'));
test('overlay renders editable blocks without executing markup or interpreting dollar tokens',()=>{const s=overlay(raw,entry); assert.match(s,/<title>New &amp; better<\/title>/); assert.match(s,/New &quot;description&quot;/); assert.match(s,/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; new \$&amp;/); assert.doesNotMatch(s,/<script>/);});
test('unknown edit IDs and missing edit blocks leave original untouched',()=>assert.equal(overlay(raw,{sections:[{id:'b99',text:'x'}]}),raw));
test('unknown routes return real 404',async()=>fixture(async root=>assert.equal((await serveSite(req('/missing'),{root})).status,404)));
test('homepage returns edited content and noindex plus script blocking by default',async()=>fixture(async root=>{const r=await serveSite(req('/'),{root}); assert.equal(r.status,200); assert.match(await r.text(),/New &amp; better/); assert.match(r.headers.get('content-security-policy')??'',/script-src 'none'/); assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');}));
test('indexing requires explicit flag',async()=>fixture(async root=>assert.equal((await serveSite(req('/'),{root,publicIndexing:true})).headers.get('x-robots-tag'),null)));
test('old paths redirect without dropping query string',async()=>fixture(async root=>{const r=await serveSite(req('/old?utm_source=x'),{root}); assert.equal(r.status,308); assert.equal(r.headers.get('location'),'/?utm_source=x');}));
test('without a legacy backend, old shop routes go to pricing and add-to-cart goes to Stripe',async()=>{for(const p of ['/cart/','/checkout/','/my-account/lost-password/','/shop/','/product/grand/']){const r=await serveSite(req(p),{legacy:''});assert.equal(r.status,301);assert.equal(r.headers.get('location'),'/wire/pricing/');} const r=await serveSite(req('/wire/pricing/?add-to-cart=9169'),{legacy:''});assert.equal(r.status,302);assert.match(r.headers.get('location')??'',/^https:\/\/buy\.stripe\.com\//);});
test('commerce handoff preserves original path and purchase parameters',async()=>{const r=await serveSite(req('/wire/pricing/?add-to-cart=9169'),{legacy:'https://legacy.example'}); assert.equal(r.status,302); assert.equal(r.headers.get('location'),'https://legacy.example/wire/pricing/?add-to-cart=9169');});
test('legacy config rejects insecure, credential-bearing and loop destinations',()=>{const u=new URL('https://preview.example/cart/'); for(const base of ['http://legacy.example','https://preview.example','https://keydifference.com','https://u:p@legacy.example','https://legacy.example/sub','javascript:alert(1)']) assert.equal(legacyDestination(u,base),null);});
test('private WordPress endpoints are not mirrored or proxied',async()=>{for(const p of ['/wp-admin/','/wp-json/','/wp-login.php','/?rest_route=/users']) assert.equal((await serveSite(req(p))).status,404);});
test('missing manifest returns honest unavailable status',async()=>{const root=await mkdtemp(join(tmpdir(),'kd-empty-')); try {assert.equal((await serveSite(req('/'),{root})).status,503);} finally {await rm(root,{recursive:true,force:true});}});
test('missing CMS entry returns 503 rather than silently serving stale data',async()=>fixture(async root=>{await rm(join(root,'content','pages',id+'.json')); assert.equal((await serveSite(req('/'),{root})).status,503);}));
test('manifest cannot read files outside snapshot directory',async()=>fixture(async root=>{await writeFile(join(root,'snapshots','manifest.json'),JSON.stringify({schema:1,pages:{'/':{id:'../../etc/passwd',collection:'pages'}},redirects:{}})); assert.equal((await serveSite(req('/'),{root})).status,503);}));
