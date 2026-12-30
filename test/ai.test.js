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
  const st = make(12, [3, 3]), mem = A.ai.memory(), rnd = A.rng(1);
  A.ai.ponder(st, mem, rnd); mem.enough = true;
  assert.equal(A.ai.ponder(st, mem, rnd), false);
  while (st.cur === 0) A.apply(st, A.ai.next(st, mem, rnd));
});

test('it does not know about a Manta it has not found', () => {
  const st = make(3, [3, 3]), G = A.G(st), far = (e) => [...A.harbors(st, 0), ...st.ships.filter((s) => s.p === 0)].every((u) => A.shotDist(G, u, { e }) > 8);
  const turn = (sub) => { const s = plain(st); if (sub) s.ships.push({ id: 99, p: 1, type: 'manta', e: G.edges.find((e) => e.nav && far(e.i)).i, hp: 6, mp: 0, shots: 0, up: false }); const mem = A.ai.memory(), rnd = A.rng(4), out = []; while (s.cur === 0) { const a = A.ai.next(s, mem, rnd); out.push(a); A.apply(s, a); } return out; };
  assert.deepEqual(turn(true), turn(false));
});

test('it copes with being knocked out while it thinks ahead', () => {
  const st = make(5, [3, 3, 3]), G = A.G(st), home = A.harbors(st, 0)[0];
  st.structs = st.structs.filter((s) => s.p !== 0 || s === home); home.hp = 1;
  for (const e of G.tiles[home.tile].e) if (G.edges[e].nav && !A.shipAt(st, e)) st.ships.push({ id: st.nextId++, p: 1, type: 'gunboat', e, hp: 8, mp: 3, shots: 1, up: false });
  const mem = A.ai.memory(); let n = 0;
  while (st.cur === 0 && st.winner < 0) { assert(++n < 100); A.apply(st, A.ai.next(st, mem, A.rng(2))); }
});

// Level 3 wins about three games in four against level 2, so few games cannot ask for much more than half.
for (const [high, low, games, share] of [[1, 0, 10, 0.7], [2, 1, 10, 0.7], [3, 2, 8, 0.6]]) test(`level ${high} beats level ${low}`, () => {
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const st = make(300 + g, g % 2 ? [high, low] : [low, high]), mem = A.ai.memory(), rnd = A.rng(g);
    while (st.winner < 0 && st.round < 100) A.apply(st, A.ai.next(st, mem, rnd));
    if (st.winner >= 0 && st.players[st.winner].level === high) wins++;
  }
  console.log(`level ${high} won ${wins} of ${games}`);
  assert(wins >= games * share);
});
