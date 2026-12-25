// Every phrase has both languages with the same placeholders, and every key used exists.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const A = require('./load.js');
const dir = path.join(__dirname, '..');
require('vm').runInThisContext(fs.readFileSync(path.join(dir, 'js/i18n.js'), 'utf8'));
test('both languages are complete', () => {
  const vars = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
  for (const [k, w] of Object.entries(A.WORDS)) {
    assert.equal(w.length, 2, k); assert(w[0] && w[1], k); assert.equal(vars(w[0]), vars(w[1]), k);
  }
});
test('every key in the page and scripts exists', () => {
  const src = fs.readFileSync(path.join(dir, 'js/main.js'), 'utf8'), html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const keys = [...src.matchAll(/\bT\('(\w+)'(?!\s*\+)/g), ...html.matchAll(/data-t="(\w+)"/g)].map((m) => m[1]);
  for (const k of keys) assert(A.WORDS[k], 'missing ' + k);
  for (const t of [...A.SHIP_TYPES, ...A.STRUCT_TYPES]) assert(A.WORDS[t] && A.WORDS['d_' + t], t);
});
