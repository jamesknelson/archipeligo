// Every link the game can share has a preview page, and the pages are up to date.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { pages } from '../tools/turn-pages.js';
import A from './load.js';

const pub = new URL('../public/', import.meta.url);

test('preview pages are up to date', () => {
  const all = pages();
  assert.deepEqual(fs.readdirSync(new URL('turn/', pub)).filter((f) => f[0] !== '.').sort(), Object.keys(all).sort(), 'run: npm run pages');
  for (const [name, html] of Object.entries(all)) {
    assert.equal(fs.readFileSync(new URL(`turn/${name}/index.html`, pub), 'utf8'), html, `${name}: run npm run pages`);
    assert(fs.existsSync(new URL('icons/' + html.match(/icons\/([\w-]+\.jpg)/)[1], pub)), 'picture for ' + name);
  }
});

test('every player has a page in every colour, for their turn and their invitation', () => {
  const all = pages();
  for (const n of [1, 2, 3, 4]) for (const color of [0, 1, 2, 3]) for (const lang of ['en', 'ja']) {
    assert(all[A.link.page({ n, color, lang })].includes(lang === 'en' ? `Player ${n}\u2019s turn` : `プレイヤー${n}`));
    assert(all[A.link.page({ n, color, lang, join: true })].includes(lang === 'en' ? `Player ${n} has been invited` : '招待'));
  }
});
