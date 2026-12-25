// Every phrase has both languages with the same placeholders, and every key used exists.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import A from './load.js';
const read = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
vm.runInThisContext(read('js/i18n.js'));
test('both languages are complete', () => {
  const vars = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  for (const [k, w] of Object.entries(A.WORDS)) {
    assert.equal(w.length, 2, k); assert(w[0] && w[1], k); assert.equal(vars(w[0]), vars(w[1]), k);
  }
});
test('every key in the page and scripts exists', () => {
  const src = read('js/main.js'), html = read('index.html');
  const keys = [...src.matchAll(/\bT\('(\w+)'(?!\s*\+)/g), ...html.matchAll(/data-t="(\w+)"/g)].map((m) => m[1]);
  for (const k of keys) assert(A.WORDS[k], 'missing ' + k);
  for (const t of [...A.SHIP_TYPES, ...A.STRUCT_TYPES]) assert(A.WORDS[t] && A.WORDS['d_' + t], t);
});
