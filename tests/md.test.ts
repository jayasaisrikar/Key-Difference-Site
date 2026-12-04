import test from 'node:test';
import assert from 'node:assert/strict';
import { md, htmlToMd } from '../src/lib/md.ts';
import { imgSrc } from '../src/lib/img.ts';

test('md formats bold, italic, highlight, links and line breaks', () => {
  assert.equal(md('a **b** *c* ==d=='), 'a <strong>b</strong> <i>c</i> <span style="color:#DEFF60;font-style: italic">d</span>');
  assert.equal(md('x\ny'), 'x<br>\ny');
  assert.equal(md('[Docs](https://ex.com)'), '<a href="https://ex.com" target="_blank" rel="noopener">Docs</a>');
  assert.equal(md('[Home](/wire/)'), '<a href="/wire/">Home</a>');
  assert.equal(md('one\n\ntwo', { paragraphs: true }), '<p>one</p><p>two</p>');
});
test('md escapes markup and neutralises script URLs', () => {
  assert.equal(md('<script>alert(1)</script> & "q"'), '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
  assert.equal(md('[x](javascript:alert(1))'), '<a href="#">x</a>)');
  assert.doesNotMatch(md('[x](javascript:alert(1))'), /javascript:/);
});
test('htmlToMd round-trips the formatting used on the imported site', () => {
  const html = 'That <i>Without</i> it – <strong>cheap.</strong><br>Next <span style="color:#DEFF60;font-style: italic">fast</span> <a href="/p/">go</a>';
  const m = htmlToMd(html);
  assert.equal(m, 'That *Without* it – **cheap.**\nNext ==fast== [go](/p/)');
  assert.equal(md(m), 'That <i>Without</i> it – <strong>cheap.</strong><br>\nNext <span style="color:#DEFF60;font-style: italic">fast</span> <a href="/p/">go</a>');
});
test('uploaded images override the URL', () => {
  assert.equal(imgSrc({ src: '/a.png', upload: '/uploads/b.png' }), '/uploads/b.png');
  assert.equal(imgSrc({ src: '/a.png', upload: null }), '/a.png');
  assert.equal(imgSrc(undefined), '');
});
