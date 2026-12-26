// Games against the computer are kept, and come back exactly as they were played.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import A from './load.js';

const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
vm.runInThisContext(fs.readFileSync(new URL('../public/js/recorder.js', import.meta.url), 'utf8'));
const R = A.recorder, copy = (o) => JSON.parse(JSON.stringify(o));
const game = (seed, kinds = ['human', 'ai']) => A.newGame({ seed, R: 4, players: kinds.map((kind, i) => ({ kind, level: 1, name: kind === 'human' ? 'Secret' + i : '' })) });
const codes = (n) => Arki.recordings(n).split('\n').filter(Boolean).map((l) => l.split(' ')[2]);
function play(st, turns, rnd = A.rng(1), each = () => {}) {
  const mem = A.ai.memory();
  for (let i = 0; i < turns && st.winner < 0;) { const a = A.ai.next(st, mem, rnd); A.apply(st, a); R.add(a); R.save(st); if (a.t === 'end') i++; each(st); }
  return st;
}

test('a game is kept move by move, without names, also through reloads and undo', () => {
  kept.clear();
  let st = game(5), n = 0;
  R.begin(st); R.save(st);
  play(st, 14, A.rng(2), (now) => {
    if (++n % 9) return;
    R.begin(copy(now));   // a reload
    const skiff = now.ships.find((s) => s.p === now.cur && s.mp > 0), to = skiff && [...A.reach(now, skiff)].find(([e, r]) => r.stop && e !== skiff.e);
    if (to) { const sim = copy(now), a = { t: 'move', ship: skiff.id, to: to[0] }; A.apply(sim, a); R.add(a); R.save(sim); R.undo(); R.save(now); }
  });
  assert.equal(codes().length, 1, 'still one recording');
  const g = A.link.unpack(codes()[0]);
  assert(!g.changed);
  assert.equal(g.base.round, 1);
  assert(g.base.players.every((p) => p.name === '') && !JSON.stringify([...kept]).includes('Secret'));
  st = copy(st); st.players.forEach((p) => { p.name = ''; });
  assert(A.link.same(g.final, st));
});

test('the latest ten are kept, and none that were given up at once', () => {
  kept.clear();
  const real = Date.prototype.toISOString; let clock = 0;
  Date.prototype.toISOString = () => 'day' + String(++clock).padStart(3, '0');
  try { for (let i = 0; i < 13; i++) { const st = game(20 + i); R.begin(st); play(st, i === 6 ? 1 : 6); } } finally { Date.prototype.toISOString = real; }
  const all = Arki.recordings().split('\n').map((l) => l.split(' ')[0]);
  assert.equal(all.length, 10);
  assert.equal(all[0], 'day013');
  assert(!all.includes('day007'));
  assert.equal(codes(1).length, 1);
});

test('games without a computer player are not kept', () => {
  kept.clear();
  const st = game(3, ['human', 'human']);
  R.begin(st); play(st, 4); R.begin(null); R.save(st);
  assert.equal(Arki.recordings(), '');
});
