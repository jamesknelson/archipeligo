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

test('every player in every mix of seats has a page', () => {
  const all = pages();
  for (let mix = 0; mix < 16; mix++) {
    const seats = [0, 1, 2, 3].filter((i) => mix & (1 << i));
    if (seats.length < 2) continue;
    seats.forEach((color, i) => { for (const lang of ['en', 'ja']) assert(all[A.link.page({ n: i + 1, color, lang })].includes(lang === 'en' ? `Player ${i + 1}\u2019s turn` : `プレイヤー${i + 1}`)); });
  }
});
