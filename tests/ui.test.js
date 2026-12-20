import { test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from '../app/js/ui.js';

test('h escaped Werte', () => {
  assert.equal(String(h`<p>${'<b>"x" & \'y\'</b>'}</p>`), '<p>&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;</p>');
  assert.equal(String(h`${null}|${0}`), '|0');
});
test('h verschachtelt: h-Ergebnisse roh, Strings escaped', () => {
  const inner = h`<i>${'<u>'}</i>`;
  assert.equal(String(h`<div>${inner}</div>`), '<div><i>&lt;u&gt;</i></div>');
  assert.equal(String(h`<ul>${['a', '<'].map(v => h`<li>${v}</li>`)}</ul>`), '<ul><li>a</li><li>&lt;</li></ul>');
  assert.equal(String(h`${['<b>']}`), '&lt;b&gt;');
});
