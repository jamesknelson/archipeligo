// The script that puts names in link previews, run against the real pages.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import worker from '../worker.js';
import '../tools/turn-pages.js';   // loads the words
import A from './load.js';

const site = 'https://arkiperago.com';
const ASSETS = {
  async fetch(req) {
    const path = new URL(req.url || req).pathname, file = new URL('../public' + path + (path.endsWith('/') ? 'index.html' : ''), import.meta.url);
    return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 });
  },
};
const get = async (path) => { const res = await worker.fetch(new Request(site + path), { ASSETS }); return { status: res.status, headers: res.headers, html: await res.text() }; };
/** What the game shares, and the title a chat app then finds. */
const shared = (name, page = { n: 2, color: 3, lang: 'en' }) => new URL(`turn/${A.link.page(page)}/${A.link.named(name)}`, site).pathname;
const titleOf = (html) => { const all = [html.match(/<title>(.*?)<\/title>/)[1], html.match(/og:title" content="(.*?)"/)[1], html.match(/<noscript>(.*?)<\/noscript>/)[1]]; assert.equal(new Set(all).size, 1); return all[0]; };
const plain = 'Player 2\u2019s turn (Bone)';

test('the name is in the title', async () => {
  const { status, html, headers } = await get(shared('Yuki'));
  assert.equal(status, 200);
  assert.equal(titleOf(html), 'Yuki\u2019s turn');
  assert.match(headers.get('content-type'), /^text\/html/);
  assert.match(html, /location\.replace\('\/' \+ location\.hash\)/, 'goes on to the game');
  assert(!html.includes('../'), 'nothing relative: the page is one folder deeper');
  assert.equal(titleOf((await get(shared('ゆき', { n: 1, color: 0, lang: 'ja' }))).html), 'ゆきの番です');
  assert.equal(titleOf((await get(shared('ゆき', { n: 1, color: 0, lang: 'ja', join: true }))).html), 'ゆきがarkiperagoに招待されました');
  assert.equal(titleOf((await get(shared('Yuki', { n: 4, color: 1, lang: 'en', join: true }))).html), 'Yuki has been invited to play arkiperago');
});

test('any name somebody may type survives', async () => {
  for (const name of ["O'Neil (2)", 'a/b?c#d%e', '$& $1', '100%', 'J.', '...a', '👩‍🚀🚢', 'a b', '{name}', 'données', '１４文字まで入る名前なのです']) {
    const { html } = await get(shared(name)), text = titleOf(html).replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
    assert.equal(text, name + '\u2019s turn');
  }
  assert.equal(titleOf((await get(shared('a\ud83d'))).html), 'a\u2019s turn', 'half an emoji');
});

test('nothing in a name can become part of the page', async () => {
  const { html } = await get(shared('"><b x=\'&'));
  assert(!html.includes('<b x'));
  assert.equal(titleOf(html), '&#34;&#62;&#60;b x=&#39;&#38;\u2019s turn');
});

test('without a usable name it is the ordinary page', async () => {
  for (const name of ['', '.', '..']) assert.equal(shared(name), '/turn/2-bone-en/');
  for (const part of ['%E3%82', '%20', '%0A', 'x'.repeat(15), '%E2%80%AE']) assert.equal(titleOf((await get(`/turn/2-bone-en/${part}/`)).html), plain, part);
  assert.equal(titleOf((await get('/turn/over-en/Yuki/')).html), 'The game is over');
});

test('other addresses are not found, as before', async () => {
  for (const path of ['/nothing', '/turn/9-bone-en/Yuki/', '/turn/2-bone-en/a/b/', '/turn/']) assert.equal((await get(path)).status, 404, path);
});
