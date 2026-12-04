import { load } from 'cheerio';
import type { Element } from 'domhandler';
import { hash } from './import-site.ts';
import { markEditable } from './editable.ts';
import type { ImageEdit, LinkEdit } from './editable.ts';
import type { Importer } from './import-site.ts';
export type TransformResult={html:string;title:string;description:string;sections:{id:string;text:string}[];images?:ImageEdit[];links?:LinkEdit[]};
export async function parseSitemap(xml:string){const $=load(xml,{xmlMode:true});const root=$.root().children().first();return {kind:root.get(0)?.name.toLowerCase().split(':').pop()??'',locations:root.children().toArray().flatMap(el=>$(el).children().toArray().filter(c=>c.name.split(':').pop()==='loc').map(c=>$(c).text().trim()).filter(Boolean))};}
export async function transformHtml(html:string,base:string,path:string,imp:Importer):Promise<TransformResult>{
  const $=load(html);if(!$('html').length||!$('head').length||!$('body').length)throw new Error('Incomplete HTML document');
  $('base, meta[http-equiv="refresh" i]').remove();
  for(const el of $('script').toArray()){const tag=$(el);if((tag.attr('type')??'').toLowerCase()==='application/ld+json')continue;const src=tag.attr('src');if(src){try{imp.scripts.add(new URL(src,base).href);}catch{imp.scripts.add(src);}}else imp.scripts.add('inline:'+hash(tag.html()??'').slice(0,20));if(!imp.includeScripts){tag.remove();continue;}if(src){try{const u=new URL(src,base);if(!imp.allowed.has(u.origin)){tag.remove();continue;}const local=await imp.asset(src,base);if(!local.startsWith('/_kd-assets/')){tag.remove();continue;}tag.attr('src',local).removeAttr('integrity');}catch{tag.remove();}}}
  for(const el of $('iframe,object,embed').toArray()){const tag=$(el);const src=tag.attr('src')??tag.attr('data');if(src)try{imp.external.add(new URL(src,base).href);}catch{/* invalid URL */}tag.remove();}
  for(const el of $('form').toArray()){const tag=$(el);imp.forms.push({route:path,action:tag.attr('action')??'',method:tag.attr('method')??'get'});tag.removeAttr('action').attr('data-kd-disabled-form','true');tag.find('input,button,textarea,select').attr('disabled','disabled');tag.prepend('<p class="kd-migration-notice">This form is disabled in the migration preview.</p>');}
  for(const el of $('*').toArray() as Element[]){const tag=$(el);for(const attr of Object.keys(el.attribs)){if(/^on/i.test(attr)&&!imp.includeScripts)tag.removeAttr(attr);if(['href','xlink:href','src','action','formaction'].includes(attr.toLowerCase())&&/^\s*(?:javascript|vbscript):/i.test(tag.attr(attr)??''))tag.removeAttr(attr);}
    const href=tag.attr('href');if(el.name==='a'&&href)tag.attr('href',imp.link(href,base,true));
    if(el.name==='link'&&href){const rel=(tag.attr('rel')??'').toLowerCase().split(/\s+/);if(rel.some(x=>['stylesheet','icon','apple-touch-icon','preload','prefetch','modulepreload'].includes(x))&&!rel.some(x=>['canonical','alternate','shortlink'].includes(x))){if(!imp.includeScripts&&(tag.attr('as')==='script'||rel.includes('modulepreload'))){tag.remove();continue;}const local=await imp.asset(href,base);tag.attr('href',local);if(local!==href)tag.removeAttr('integrity');}}
    for(const attr of ['src','poster','data-src','data-lazy-src','data-background','data-bg']){const value=tag.attr(attr);if(value&&el.name!=='script')tag.attr(attr,await imp.asset(value,base));}
    for(const attr of ['srcset','data-srcset','data-lazy-srcset']){const value=tag.attr(attr);if(value&&!value.includes('data:')){const parts:string[]=[];for(const part of value.split(',')){const [url,...rest]=part.trim().split(/\s+/);if(url)parts.push([await imp.asset(url,base),...rest].join(' '));}tag.attr(attr,parts.join(', '));}}
    const style=tag.attr('style');if(style)tag.attr('style',await imp.css(style,base));
  }
  // Elementor hides animated widgets until its JS runs; reveal them so the static snapshot is never blank.
  $('.elementor-invisible').removeClass('elementor-invisible');
  for(const el of $('img[data-src],img[data-lazy-src]').toArray()){const tag=$(el);const real=tag.attr('data-lazy-src')??tag.attr('data-src');if(real&&(!tag.attr('src')||(tag.attr('src')??'').startsWith('data:')))tag.attr('src',real);}
  for(const el of $('style').toArray()){const tag=$(el);tag.html(await imp.css(tag.html()??'',base));}
  const title=$('title').first().text();const description=$('meta[name="description" i]').first().attr('content')??'';if(!$('title').length)$('head').append('<title></title>');
  const {sections,images,links}=markEditable($);
  return {html:$.html(),title,description,sections,images,links};
}
