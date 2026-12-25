// node --test test/*.test.js
import test from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import A from './load.js';
const make = (seed = 5, n = 2, R = 4) => A.newGame({ seed, R, players: Array.from({ length: n }, () => ({ kind: 'ai', level: 2 })) });
const rich = (st) => { st.players.forEach((p) => (p.res = [90, 90, 90, 90])); return st; };
const port = (st, p) => A.ports(st, p)[0];
const navOf = (G, tile) => G.tiles[tile].e.filter((e) => G.edges[e].nav);
const near = (st, ship, d = 1) => [...A.reach(st, ship, d)].find(([, r]) => r.stop && r.d === d)[0];

test('boards follow the water rules and keep open sea', () => {
  for (let seed = 1; seed <= 25; seed++) for (const R of [4, 5]) {
    const G = A.board(seed, R, 4), size = {};
    for (const t of G.tiles) if (t.ring === R) assert(!t.land, 'the outside ring is water');
    for (const e of G.edges) {
      const land = e.t.filter((t) => G.tiles[t].land).length;
      assert.equal(e.nav, land < 2 || (G.verts[e.a].water && G.verts[e.b].water));
      if (land === 2 && G.tiles[e.t[0]].isle !== G.tiles[e.t[1]].isle) assert(e.nav, 'different islands are always parted by water');
    }
    for (const t of G.tiles) if (t.land) size[t.isle] = (size[t.isle] || 0) + 1;
    assert(Math.max(...Object.values(size)) <= 3, 'islands stay small');
    assert(G.edges.filter((e) => e.nav && e.t.length === 2 && e.t.every((t) => G.tiles[t].land)).length >= 6, 'has channels');
    assert(G.tiles.some((t) => t.ring < R && !t.land), 'has inner sea');
  }
});

test('resources lie where they should, and everyone starts with the basics', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const G = A.board(seed, 4, 3);
    let mixed = 0, mount = 0;
    for (const t of G.tiles) {
      const [kelp, , iron, uranium] = t.res, sum = t.res.reduce((a, b) => a + b);
      if (t.land) assert(!kelp && !uranium); else assert(!iron);
      if (t.mount) { assert(t.land); mount++; }
      assert(sum <= 3); if (t.res.filter(Boolean).length > 1) mixed++;
    }
    assert(mixed && mount);
    assert(G.tiles.filter((t) => t.res[3]).length >= 4);
    assert(G.tiles.some((t) => !t.land && t.res[1]) && G.tiles.some((t) => t.land && t.res[1]), 'oil on land and at sea');
    for (const s of G.starts) for (const r of [0, 1, 2])
      assert(G.tiles.some((t) => t.i !== s && t.res[r] && A.tileDist(G, s, t.i) <= 2), 'basics near port');
  }
});

test('the same seed gives the same board', () => {
  const key = () => JSON.stringify(A.board(99, 4, 2).tiles), a = key();
  for (let i = 0; i < 6; i++) A.board(i + 200, 4, 2); // push it out of the cache
  assert.equal(key(), a);
});

// Devices share a seed, not a map. If this fails, saved games and links made
// before your change will open on a different map.
test('maps have not changed', () => {
  const print = (...a) => createHash('sha256').update(JSON.stringify([A.board(...a).starts, A.board(...a).tiles.map((t) => [t.land, t.mount, t.res])])).digest('hex').slice(0, 12);
  assert.deepEqual([print(1, 4, 2), print(22, 5, 3), print(333, 6, 4), print(4444, 7, 4)], ['31de2e242106', '38451245091d', '510330a6bfd9', 'a90aee974966']);
});

test('one ship per edge; enemy ships block all but Mantas; forts block all but their owner', () => {
  const st = rich(make()), G = A.G(st), mine = st.ships[0], foe = st.ships[1];
  A.apply(st, { t: 'launch', type: 'skiff', e: A.berths(st, 0)[0] });
  const fresh = st.ships.at(-1);
  assert.equal(fresh.mp, 0);
  assert.throws(() => A.apply(st, { t: 'move', ship: mine.id, to: fresh.e }));
  foe.e = near(st, mine);
  assert.equal(A.reach(st, mine, 1).has(foe.e), false);
  mine.type = 'manta';
  assert.equal(A.reach(st, mine, 1).get(foe.e).stop, false);
  st.ships = [mine];
  const { a, b } = G.edges[mine.e], all = A.reach(st, mine, 1).size;
  st.structs.push({ id: 900, p: 1, type: 'fort', v: a, hp: 9 });
  assert(A.reach(st, mine, 1).size < all, 'an enemy fort shuts its corner, even to a Manta');
  st.structs.at(-1).p = 0;
  assert.equal(A.reach(st, mine, 1).size, all);
  st.structs.at(-1).p = 1; st.structs.push({ id: 901, p: 1, type: 'fort', v: b, hp: 9 });
  assert.equal(A.reach(st, mine, 9).size, 1, 'two forts trap a ship');
});

test('building: right ground, beside a port or ship, one to a tile', () => {
  const st = rich(make()), G = A.G(st), home = port(st, 0).tile;
  for (const type of ['port', 'tower', 'harvester']) for (const t of A.sites(st, 0, type)) {
    const T = G.tiles[t], beside = A.tileDist(G, t, home) === 1 || T.e.includes(st.ships[0].e);
    assert(beside && t !== home);
    if (type === 'harvester') assert(T.res.some(Boolean)); else assert(T.land && !T.mount);
  }
  const at = A.sites(st, 0, 'harvester')[0];
  A.apply(st, { t: 'build', type: 'harvester', at });
  assert.deepEqual(st.players[0].res, A.STRUCTS.harvester.cost.map((c) => 90 - c));
  assert(!A.sites(st, 0, 'harvester').includes(at));
  const v = A.sites(st, 0, 'fort')[0];
  A.apply(st, { t: 'build', type: 'fort', at: v });
  assert.equal(st.structs.at(-1).v, v);
  st.players[0].res = [0, 0, 0, 0];
  assert.throws(() => A.apply(st, { t: 'build', type: 'fort', at: A.sites(st, 0, 'fort')[0] }), 'has to be paid for');
});

test('uranium needs an upgraded harvester', () => {
  const st = rich(make()), G = A.G(st), t = G.tiles.find((t) => t.res[3]);
  st.structs.push({ id: 900, p: 0, type: 'harvester', tile: t.i, hp: 5 });
  assert.equal(A.income(st, 0)[3], 0);
  A.apply(st, { t: 'upgrade', id: 900 });
  assert.equal(A.income(st, 0)[3], t.res[3]);
  assert.throws(() => A.apply(st, { t: 'upgrade', id: 900 }), 'only once');
  assert.throws(() => A.apply(st, { t: 'trade', give: 1, get: 3 }), 'uranium cannot be bought');
  for (const type of ['spectre', 'leviathan']) assert(A.SHIPS[type].cost[3] > 0);
  assert(A.STRUCTS.fort.cost[3] > 0);
});

test('mountains stop every gun but the mortar; land stops torpedoes', () => {
  let rock = 0, dry = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const G = A.board(seed, 4, 2), nav = G.edges.filter((e) => e.nav);
    for (const a of nav) for (const b of nav) {
      if (a.i >= b.i) continue;
      const u = { e: b.i, type: 'skiff' };
      // Two opposite shores of the same tile: the line goes straight across it.
      const across = G.tiles.find((t) => t.e.includes(a.i) && t.e.includes(b.i) && (t.e.indexOf(a.i) + 3) % 6 === t.e.indexOf(b.i));
      if (!across) continue;
      const open = !across.mount, torp = !across.land;
      for (const type of ['spectre', 'leviathan']) assert.equal(A.inRange(G, type, a.i, u), open && A.shotDist(G, { e: a.i }, u) <= A.SHIPS[type].range);
      assert.equal(A.clear(G, { e: a.i }, u, true), torp);
      if (across.mount) { rock++; assert.equal(A.aimAt(G, 'bombard', a.i, u), 'ok'); assert.equal(A.aimAt(G, 'spectre', a.i, u), 'blocked'); }
      if (across.land) dry++;
    }
  }
  assert(rock > 5 && dry > rock);
});

test('hungry fleets take growing damage, fed ones recover', () => {
  const st = make(), me = st.players[0], s = st.ships[0];
  s.type = 'leviathan'; s.hp = 18; me.res[0] = 0;
  const G = A.G(st); s.e = near(st, s, 5);
  const round = () => { me.res[0] = 0; A.apply(st, { t: 'end' }); return A.apply(st, { t: 'end' }); };
  assert(A.appetite(st, 0) > A.income(st, 0)[0]);
  assert(round().some((e) => e.t === 'hunger')); assert.equal(s.hp, 17);
  round(); assert.equal(s.hp, 15);
  round(); assert.equal(s.hp, 12);
  s.e = navOf(G, port(st, 0).tile).find((e) => !A.shipAt(st, e));
  me.res[0] = 50; A.apply(st, { t: 'end' }); me.res[0] = 50; A.apply(st, { t: 'end' });
  assert.equal(me.hunger, 0); assert.equal(s.hp, 14, 'repaired at port');
  s.hp = 1; assert(round().some((e) => e.t === 'destroy' && e.by === -1)); assert(!st.ships.includes(s));
});

test('combat matches its preview, with return fire and salvage', () => {
  const st = make(), [a, b] = st.ships;
  a.type = 'lancer'; a.hp = 8; b.type = 'manta'; b.hp = 6; b.e = near(st, a);
  assert.deepEqual(A.preview(st, a, b), { deal: 5, kill: false, take: 1 });
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert.equal(b.hp, 1); assert.equal(a.hp, 7);
  assert.throws(() => A.apply(st, { t: 'attack', ship: a.id, target: b.id }), 'one shot a turn');
  a.fired = false;
  const before = st.players[0].res.slice();
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert(!st.ships.includes(b));
  assert.deepEqual(st.players[0].res, before.map((n, i) => n + Math.floor(A.SHIPS.manta.cost[i] / 2)));
});

test('the triangle holds', () => {
  const share = (x, y) => A.SHIPS[x].dmg[y] / A.SHIPS[y].hp;
  for (const [x, y] of [['lancer', 'manta'], ['leviathan', 'lancer']]) assert(share(x, y) > share(y, x) * 1.4, x + ' beats ' + y);
  // Mantas are a third of the price, so compare per unit of cost.
  const cost = (t) => A.SHIPS[t].cost.reduce((n, c, i) => n + c * [0.8, 1, 1, 2.5][i], 0);
  assert(share('manta', 'leviathan') * cost('leviathan') > share('leviathan', 'manta') * cost('manta') * 1.4);
});

test('losing your last port puts you out, and the last port standing wins', () => {
  const st = make(5, 3), G = A.G(st);
  const shell = (w) => { const me = st.ships.find((s) => s.p === 0); me.type = 'leviathan'; me.hp = 18; me.fired = false; w.hp = 1; me.e = navOf(G, w.tile).find((e) => !st.ships.some((s) => s !== me && s.e === e)); return A.apply(st, { t: 'attack', ship: me.id, target: w.id }); };
  const spare = G.tiles.find((t) => A.fits(G, 'port', t.i) && !A.buildingAt(st, t.i));
  st.structs.push({ id: 900, p: 1, type: 'port', tile: spare.i, hp: 20 });
  assert(shell(port(st, 1)).some((e) => e.t === 'portLost' && e.left === 1));
  assert(st.players[1].alive);
  assert(shell(port(st, 1)).some((e) => e.t === 'out'));
  assert(!st.ships.some((s) => s.p === 1) && st.winner === -1);
  A.apply(st, { t: 'end' });
  assert.equal(st.cur, 2, 'skips the player who is out');
  A.apply(st, { t: 'end' });
  shell(port(st, 2));
  assert.equal(st.winner, 0);
});

test('a game survives being saved mid-way', () => {
  const run = (hop) => {
    let st = make(8, 3); const rnd = A.rng(3), mem = A.ai.memory();
    for (let i = 0; i < 200 && st.winner < 0; i++) { A.apply(st, A.ai.next(st, mem, rnd)); if (hop) st = JSON.parse(JSON.stringify(st)); }
    return JSON.stringify(st);
  };
  assert.equal(run(true), run(false));
});

test('stronger computer levels win more', () => {
  let wins = 0; const games = 20;
  for (let g = 0; g < games; g++) {
    const st = A.newGame({ seed: 300 + g, R: 4, players: [0, 1].map((i) => ({ kind: 'ai', level: (g + i) % 2 ? 2 : 0 })) });
    const mem = A.ai.memory(), rnd = A.rng(g);
    while (st.winner < 0 && st.round < 120) A.apply(st, A.ai.next(st, mem, rnd));
    if (st.winner >= 0 && st.players[st.winner].level === 2) wins++;
  }
  console.log('fierce beat calm', wins, 'of', games);
  assert(wins >= games * 0.75);
});
