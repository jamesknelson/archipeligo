// The computer player.
import test from 'node:test';
import assert from 'node:assert';
import A from './load.js';
const make = (seed, levels, R = 4) => A.newGame({ seed, R, players: levels.map((level) => ({ kind: 'ai', level })) });
const plain = (o) => JSON.parse(JSON.stringify(o));

test('a game survives being saved mid-way', () => {
  const run = (hop) => {
    let st = make(8, [3, 1, 0]); const rnd = A.rng(3), mem = A.ai.memory();
    for (let i = 0; i < 160 && st.winner < 0; i++) { A.apply(st, A.ai.next(st, mem, rnd)); if (hop) st = plain(st); }
    return JSON.stringify(st);
  };
  assert.equal(run(true), run(false));
});

test('thinking changes nothing, and can be done in small pieces', () => {
  const st = make(12, [3, 3]), one = A.ai.memory(), two = A.ai.memory(), rnd = [A.rng(1), A.rng(1)];
  for (let i = 0; i < 60; i++) {
    const before = JSON.stringify(st);
    let n = 0; while (A.ai.ponder(st, one, rnd[0])) assert(++n < 50);
    const a = A.ai.next(st, one, rnd[0]);
    assert.equal(JSON.stringify(st), before);
    assert.deepEqual(a, A.ai.next(st, two, rnd[1]));
    A.apply(st, a);
  }
});

test('it can be told to stop thinking and play', () => {
  const st = make(12, [3, 3]), pieces = (hurry) => { const mem = A.ai.memory(), rnd = A.rng(1); let n = 1; while (A.ai.ponder(st, mem, rnd)) { n++; mem.enough = hurry; } return { n, mem, rnd }; };
  const all = pieces(false), few = pieces(true);
  assert(few.n * 6 <= all.n, `one plan, not all of them: ${few.n} of ${all.n}`);
  while (st.cur === 0) A.apply(st, A.ai.next(st, few.mem, few.rnd));
});

test('it does not know about a Manta it has not found', () => {
  const st = make(3, [3, 3]), G = A.G(st), far = (e) => [...A.harbors(st, 0), ...st.ships.filter((s) => s.p === 0)].every((u) => A.shotDist(G, u, { e }) > 8);
  const turn = (sub) => { const s = plain(st); if (sub) s.ships.push({ id: 99, p: 1, type: 'manta', e: G.edges.find((e) => e.nav && far(e.i)).i, hp: 6, mp: 0, shots: 0, up: false }); const mem = A.ai.memory(), rnd = A.rng(4), out = []; while (s.cur === 0) { const a = A.ai.next(s, mem, rnd); out.push(a); A.apply(s, a); } return out; };
  assert.deepEqual(turn(true), turn(false));
});

// Round 45 of a game it lost: 81 scrap, 277 oil, no factory, and every piece of land in reach taken.
const STUCK = 'dTJtAAAABBm2z04Wn_0STWPx5KCgYlrEIUgc8lgQDb8CcwwHfQgjFcCINIgSJbIgqGTiRAGKoMAOKsMAqjgKAMD6JUIAOJUEJ4Q0cLoO0YKwQ0EKyQ0ECqJVoQQWHFC2whGICIwwRGNFI2gZG7DI3ghGBDI1pBGCCIywRGJJpTuGRtRCMYEiEBaUnD0rCGpR0KFpR6VnBoiwYjBhEYAkjbkIiEgLLiIg8MjOGkZsREMCkaOgXOHSyNegRixWZNmhSNVcOlP9Q0RQfDJ7LQ7wJCMwz';
test('with no land left for a factory, it makes room for one', () => {
  const st = plain(A.link.unpack(STUCK).final), p = st.cur, mem = A.ai.memory(), rnd = A.rng(1), had = st.structs.length;
  assert(!st.structs.some((s) => s.p === p && s.type === 'factory'));
  while (st.cur === p) A.apply(st, A.ai.next(st, mem, rnd));
  assert(st.structs.some((s) => s.p === p && s.type === 'factory')); assert(st.structs.length <= had, 'in place of something else');
});

test('it scraps a ship or two in harbor rather than starve the whole fleet', () => {
  const st = make(5, [2, 2]), G = A.G(st), P = st.players[0], home = A.harbors(st, 0)[0]; P.res = [0, 0, 0, 0, 0];
  const far = G.edges.filter((e) => e.nav && A.shotDist(G, home, { e: e.i }) > 3), add = (e) => st.ships.push({ id: st.nextId++, p: 0, type: 'gunboat', e, hp: 3, mp: 0, shots: 1, up: false });
  G.tiles[home.tile].e.filter((e) => G.edges[e].nav && !A.shipAt(st, e)).slice(0, 2).forEach(add); far.slice(0, 1).forEach((e) => add(e.i));
  const mem = A.ai.memory(), rnd = A.rng(1), acts = []; st.round = 9;
  assert(A.forecast(st, 0)[0] < 0);
  while (st.cur === 0) { const a = A.ai.next(st, mem, rnd); acts.push(a.t); if (a.t === 'end') assert(A.forecast(st, 0)[0] >= 0, 'nobody goes hungry'); A.apply(st, a); }
  assert(acts.includes('scrap'));
});

test('it copes with being knocked out while it thinks ahead', () => {
  const st = make(5, [3, 3, 3]), G = A.G(st), home = A.harbors(st, 0)[0];
  st.structs = st.structs.filter((s) => s.p !== 0 || s === home); home.hp = 1;
  for (const e of G.tiles[home.tile].e) if (G.edges[e].nav && !A.shipAt(st, e)) st.ships.push({ id: st.nextId++, p: 1, type: 'gunboat', e, hp: 8, mp: 3, shots: 1, up: false });
  const mem = A.ai.memory(); let n = 0;
  while (st.cur === 0 && st.winner < 0) { assert(++n < 100); A.apply(st, A.ai.next(st, mem, A.rng(2))); }
});

// Each level wins at least nine games in ten against the one below. With so few games, this only notices when
// it has become much worse: for anything finer there is npm run duel.
for (const [high, low, games, share] of [[1, 0, 10, 0.7], [2, 1, 10, 0.7], [3, 2, 10, 0.6]]) test(`level ${high} beats level ${low}`, () => {
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const st = make(300 + g, g % 2 ? [high, low] : [low, high]), mem = A.ai.memory(), rnd = A.rng(g);
    while (st.winner < 0 && st.round < 100) A.apply(st, A.ai.next(st, mem, rnd));
    if (st.winner >= 0 && st.players[st.winner].level === high) wins++;
  }
  console.log(`level ${high} won ${wins} of ${games}`);
  assert(wins >= games * share);
});
