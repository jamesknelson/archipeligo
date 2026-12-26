// node --test test/*.test.js
import test from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import A from './load.js';
const make = (seed = 5, n = 2, R = 4) => A.newGame({ seed, R, players: Array.from({ length: n }, () => ({ kind: 'ai', level: 2 })) });
const rich = (st) => { st.players.forEach((p) => (p.res = [90, 90, 90, 90, 90])); return st; };
const harbor = (st, p) => A.harbors(st, p)[0];
const navOf = (G, tile) => G.tiles[tile].e.filter((e) => G.edges[e].nav);
const near = (st, ship, d = 1) => [...A.reach(st, ship, d)].find(([, r]) => r.stop && r.d === d)[0];
/** Put a ship or building straight onto the board, ready to act. */
const ship = (st, p, type, e) => { const S = A.SHIPS[type], s = { id: st.nextId++, p, type, e, hp: S.hp, mp: S.move, shots: S.shots, up: false }; st.ships.push(s); return s; };
const struct = (st, p, type, at, more) => { const s = { id: st.nextId++, p, type, [type === 'locks' ? 'v' : 'tile']: at, hp: A.STRUCTS[type].hp, ...more }; st.structs.push(s); return s; };
/** An edge of open water d edges from e, with a clear line. */
const away = (st, e, d) => { const G = A.G(st); return G.edges.find((f) => f.nav && f.i !== e && A.shotDist(G, { e }, { e: f.i }) === d && A.clear(G, { e }, { e: f.i }, true) && !st.ships.some((s) => s.e === f.i)).i; };
const end = (st) => A.apply(st, { t: 'end' });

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

test('resources lie where they should, and everyone starts in the ruins of a city', () => {
  for (let seed = 1; seed <= 25; seed++) for (const n of [2, 3, 4]) {
    const G = A.board(seed, n > 2 ? 5 : 4, n);
    for (const t of G.tiles) {
      const [kelp, scrap, oil, nanites, uranium] = t.res;
      assert(!nanites, 'nanites are only ever made');
      if (t.land) assert(!kelp && !uranium);
      if (t.mount) assert(t.land && !t.res.some(Boolean), 'mountains are bare');
      if (oil) for (const s of G.starts) assert(A.tileDist(G, s, t.i) >= 2, 'no oil on the doorstep');
      if (scrap && !t.land) assert(t.n.some((i) => i >= 0 && G.tiles[i].land), 'sunken scrap lies by land');
    }
    assert(G.tiles.some((t) => !t.land && t.res[2]) && G.tiles.some((t) => t.land && t.res[2]), 'oil on land and at sea');
    assert(G.tiles.filter((t) => t.res[4]).length > n, 'a uranium field each, and one to fight over');
    for (const s of G.starts) {
      const next = G.tiles[s].n.filter((i) => i >= 0).map((i) => G.tiles[i]);
      assert(next.filter((t) => t.res[1]).length >= 2 && next.some((t) => t.res[0]), 'scrap and kelp beside the harbor');
      assert(G.tiles.some((t) => t.res[2] && A.tileDist(G, s, t.i) <= 3), 'oil within reach');
    }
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
  assert.deepEqual([print(1, 4, 2), print(22, 5, 3), print(333, 6, 4), print(4444, 7, 4)], ['ca09d2b61ff5', 'a488ff05bee5', '9da8a4706a16', '430684fe6dee']);
});

test('one ship per edge; enemies block all but Mantas; locks block all but their owner', () => {
  const st = rich(make()), G = A.G(st), mine = st.ships[0], foe = st.ships[1];
  A.apply(st, { t: 'launch', type: 'skiff', e: A.berths(st, 0, 'skiff')[0] });
  const fresh = st.ships.at(-1);
  assert.equal(fresh.mp, 0);
  assert.throws(() => A.apply(st, { t: 'move', ship: mine.id, to: fresh.e }));
  foe.e = near(st, mine);
  assert.equal(A.reach(st, mine, 1).has(foe.e), false);
  mine.type = 'manta';
  assert.equal(A.reach(st, mine, 1).get(foe.e).stop, true, 'a Manta can lie right under a ship');
  A.apply(st, { t: 'move', ship: mine.id, to: foe.e });
  assert.equal(A.shipAt(st, foe.e), foe); assert.equal(A.shipAt(st, foe.e, true), mine);
  st.ships = [mine];
  const { a, b } = G.edges[mine.e], all = A.reach(st, mine, 1).size, gate = struct(st, 1, 'locks', a);
  assert(A.reach(st, mine, 1).size < all, 'enemy locks shut their corner, even to a Manta');
  gate.p = 0;
  assert.equal(A.reach(st, mine, 1).size, all);
  gate.p = 1; struct(st, 1, 'locks', b);
  assert.equal(A.reach(st, mine, 9).size, 1, 'two locks trap a ship');
});

test('Mantas stay hidden until they fire or sonar finds them', () => {
  const st = make(), G = A.G(st), [a] = st.ships, home = harbor(st, 1);
  st.ships = [a]; a.type = 'manta'; a.hp = 6;
  a.e = G.edges.find((e) => e.nav && A.shotDist(G, { e: e.i }, home) === 5 && A.shotDist(G, { e: e.i }, harbor(st, 0)) > 3).i;
  assert(!A.sees(st, 1, a) && A.sees(st, 0, a));
  const gun = ship(st, 1, 'gunboat', away(st, a.e, 2));
  assert.equal(A.aimAt(st, gun, a), 'never', 'nobody can aim at what they cannot see');
  assert.equal(A.preview(st, a, gun).take, 0, 'and no one answers it');
  const ear = ship(st, 1, 'sentinel', away(st, a.e, 3));
  assert(A.sees(st, 1, a)); assert.equal(A.aimAt(st, gun, a), 'ok'); assert(A.preview(st, a, gun).take > 0);
  st.ships.splice(st.ships.indexOf(ear), 1);
  A.apply(st, { t: 'attack', ship: a.id, target: gun.id });
  assert(A.sees(st, 1, a), 'firing gives it away');
  end(st); assert(A.sees(st, 1, a), 'for all of the next turn'); end(st);
  assert(!A.sees(st, 1, a), 'then it slips under again');
  a.e = navOf(G, home.tile)[0];
  assert(A.sees(st, 1, a), 'harbors listen too');
});

test('building: right ground, beside a harbor or Skiff, one to a tile', () => {
  const st = rich(make()), G = A.G(st), home = harbor(st, 0).tile;
  for (const type of ['harbor', 'tower', 'harvester', 'rig', 'factory']) for (const t of A.sites(st, 0, type)) {
    const T = G.tiles[t], beside = A.tileDist(G, t, home) === 1 || T.e.includes(st.ships[0].e);
    assert(beside && t !== home);
    if (type === 'harvester') assert(T.res[0] || T.res[1]); else if (type === 'rig') assert(T.res[2]); else assert(T.land && !T.mount);
  }
  const at = A.sites(st, 0, 'harvester')[0];
  A.apply(st, { t: 'build', type: 'harvester', at });
  assert.deepEqual(st.players[0].res, A.STRUCTS.harvester.cost.map((c) => 90 - c));
  assert(!A.sites(st, 0, 'harvester').includes(at));
  st.players[0].res = [0, 0, 0, 0, 0];
  assert.throws(() => A.apply(st, { t: 'build', type: 'harvester', at: A.sites(st, 0, 'harvester')[0] }), 'has to be paid for');
  st.ships[0].type = 'gunboat';
  st.ships[0].e = G.edges.find((e) => e.nav && e.t.every((t) => A.tileDist(G, t, home) > 1)).i;
  assert(A.sites(st, 0, 'tower').every((t) => A.tileDist(G, t, home) === 1), 'only Skiffs build away from home');
});

test('locks only stand in passages between land', () => {
  let some = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const G = A.board(seed, 5, 3);
    for (const v of G.verts) if (v.pass) { some++; assert(v.e.some((e) => G.edges[e].nav && G.edges[e].t.length === 2 && G.edges[e].t.every((t) => G.tiles[t].land)), 'water with land on both sides'); }
  }
  assert(some > 30);
});

test('a Skiff alongside can take a building apart or turn it into another', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], t = G.tiles.find((t) => t.land && t.res[1] && navOf(G, t.i).length && !A.buildingAt(st, t.i)).i;
  const old = struct(st, 0, 'harvester', t);
  s.e = navOf(G, t)[0];
  assert(A.sites(st, 0, 'tower').includes(t));
  A.apply(st, { t: 'build', type: 'tower', at: t });
  assert(!A.find(st, old.id)); assert.equal(A.buildingAt(st, t).type, 'tower');
  assert.equal(st.players[0].res[1], 90 - A.STRUCTS.tower.cost[1] + Math.floor(A.STRUCTS.harvester.cost[1] / 2), 'half of the old one comes back');
  s.e = G.edges.find((e) => e.nav && !e.t.includes(t)).i;
  assert.throws(() => A.apply(st, { t: 'scrap', id: A.buildingAt(st, t).id }), 'the Skiff has left');
  assert.throws(() => A.apply(st, { t: 'scrap', id: harbor(st, 0).id }), 'never a harbor');
});

test('each step of the climb needs the one before', () => {
  const needs = (cost) => cost.reduce((top, n, r) => (n ? r : top), 0);
  assert.equal(needs(A.STRUCTS.rig.cost), 1); assert.equal(needs(A.STRUCTS.factory.cost), 2); assert.equal(needs(A.STRUCTS.concentrator.cost), 3);
  assert.equal(needs(A.STRUCTS.laser.cost), 4);
  for (const [type, r] of [['skiff', 1], ['gunboat', 1], ['support', 3], ['manta', 3], ['sentinel', 3], ['disrupter', 3], ['mothership', 4], ['leviathan', 4]]) assert.equal(needs(A.SHIPS[type].cost), r, type);
});

test('works speed up while they run, and a hit sets them back', () => {
  const st = make(), G = A.G(st), me = st.players[0], land = G.tiles.filter((t) => t.land && !A.buildingAt(st, t.i));
  st.ships = [];
  const mill = struct(st, 0, 'factory', land[0].i, { on: true, run: 0 });
  const turn = () => { me.res = [50, 10, 10, 0, 0]; const next = A.forecast(st, 0); end(st); end(st); assert.deepEqual(me.res, [50, 10, 10, 0, 0].map((n, i) => n + next[i]), 'the forecast is right'); return me.res[3]; };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(turn), [1, 1, 1, 2, 2, 2, 3, 3]);
  const foe = ship(st, 1, 'disrupter', navOf(G, land[0].i)[0]);
  st.cur = 1; A.apply(st, { t: 'attack', ship: foe.id, target: mill.id }); st.ships = []; st.cur = 0;
  assert.equal(A.level(mill), 2);
  A.apply(st, { t: 'mode', id: mill.id });
  assert.equal(turn(), 0, 'switched off'); assert.equal(me.res[2], 10, 'and saving its oil');
  A.apply(st, { t: 'mode', id: mill.id });
  me.res = [50, 0, 10, 0, 0]; end(st); assert.equal(me.res[3], 0, 'nothing without scrap'); assert.equal(A.level(mill), 2, 'but it keeps its level');
});

test('towers fire by themselves, or when told to', () => {
  const st = make(), G = A.G(st), t = G.tiles.find((t) => t.land && !t.mount && !A.buildingAt(st, t.i) && navOf(G, t.i).length);
  st.ships = [];
  const gun = struct(st, 0, 'tower', t.i, { auto: true, fired: false }), foe = ship(st, 1, 'leviathan', navOf(G, t.i)[0]);
  assert.equal(A.targets(st, gun).length, 0, 'automatic ones are not for aiming');
  assert(end(st).some((e) => e.t === 'shot' && e.from === gun.id)); assert.equal(foe.hp, 17);
  end(st);
  A.apply(st, { t: 'mode', id: gun.id });
  A.apply(st, { t: 'attack', ship: gun.id, target: foe.id });
  assert.throws(() => A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }), 'one shot a turn');
  A.apply(st, { t: 'mode', id: gun.id });
  const hp = foe.hp; end(st); assert.equal(foe.hp, hp, 'no second shot by switching back');
});

test('a Mothership shoots further with a spotter, and Leviathans shoot twice', () => {
  const st = make(), G = A.G(st);
  st.ships = [];
  const at = G.edges.find((e) => e.nav && G.edges.some((f) => f.nav && A.shotDist(G, { e: e.i }, { e: f.i }) === 6)).i;
  const big = ship(st, 0, 'mothership', at), foe = ship(st, 1, 'leviathan', G.edges.find((f) => f.nav && A.shotDist(G, { e: at }, { e: f.i }) === 6).i);
  assert.equal(A.aimAt(st, big, foe), 'far');
  const eye = ship(st, 0, 'sentinel', near(st, foe, 2));
  assert.equal(A.aimAt(st, big, foe), 'ok');
  eye.type = 'leviathan'; assert.equal(A.aimAt(st, big, foe), 'ok');
  eye.type = 'gunboat'; assert.equal(A.aimAt(st, big, foe), 'far');
  eye.type = 'leviathan'; eye.hp = 20; eye.shots = 2;
  for (const left of [1, 0]) { A.apply(st, { t: 'attack', ship: eye.id, target: foe.id }); assert.equal(eye.shots, left); }
  assert.equal(foe.hp, 20 - 2 * A.SHIPS.leviathan.dmg.leviathan);
  assert.throws(() => A.apply(st, { t: 'attack', ship: eye.id, target: foe.id }));
});

test('Mantas and Sentinels cannot shell the land, except for harbors', () => {
  const st = make(), G = A.G(st);
  const dry = { p: 1, type: 'factory', tile: G.tiles.find((t) => t.land).i }, wet = { p: 1, type: 'harvester', tile: G.tiles.find((t) => !t.land).i };
  for (const type of ['manta', 'sentinel']) {
    const u = { type, e: 0 };
    assert.equal(A.damage(G, u, dry), 0); assert(A.damage(G, u, wet) > 0); assert(A.damage(G, u, harbor(st, 1)) > 0);
  }
});

test('Support ships mend what is near them', () => {
  const st = make(), [a] = st.ships;
  a.type = 'leviathan'; a.hp = 5; a.e = near(st, a, 5);
  ship(st, 0, 'support', near(st, a, 1));
  const round = () => { st.players[0].res[0] = 50; end(st); end(st); };
  round(); assert.equal(a.hp, 7);
});

test('mountains stop everything but missiles; land stops torpedoes', () => {
  let rock = 0, dry = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const st = make(seed), G = A.G(st);
    st.ships = [];
    for (const across of G.tiles) for (const k of [0, 1, 2]) {
      // Two opposite shores of the same tile: the line goes straight across it.
      const [a, b] = [across.e[k], across.e[k + 3]];
      if (!G.edges[a].nav || !G.edges[b].nav) continue;
      const foe = { id: 900, p: 1, type: 'gunboat', e: b }, aim = (type) => A.aimAt(st, { id: 901, p: 0, type, e: a }, foe);
      assert.equal(A.clear(G, { e: a }, foe), !across.mount);
      assert.equal(A.clear(G, { e: a }, foe, true), !across.land);
      if (across.mount) { rock++; assert.equal(aim('mothership'), 'ok'); assert.equal(aim('leviathan'), 'blocked'); }
      if (across.land) dry++;
    }
  }
  assert(rock > 5 && dry > rock);
});

test('hungry fleets take growing damage, fed ones recover', () => {
  const st = make(), me = st.players[0], s = st.ships[0];
  s.type = 'leviathan'; s.hp = 18; me.res[0] = 0; ship(st, 0, 'gunboat', near(st, s, 3)).hp = 99;
  const G = A.G(st); s.e = near(st, s, 5);
  const round = () => { me.res[0] = 0; A.apply(st, { t: 'end' }); return A.apply(st, { t: 'end' }); };
  assert(A.appetite(st, 0) > A.income(st, 0)[0]);
  assert(round().some((e) => e.t === 'hunger')); assert.equal(s.hp, 17);
  round(); assert.equal(s.hp, 15);
  round(); assert.equal(s.hp, 12);
  s.e = navOf(G, harbor(st, 0).tile).find((e) => !A.shipAt(st, e));
  me.res[0] = 50; A.apply(st, { t: 'end' }); me.res[0] = 50; A.apply(st, { t: 'end' });
  assert.equal(me.hunger, 0); assert.equal(s.hp, 15, 'repaired at a harbor');
  s.hp = 1; assert(round().some((e) => e.t === 'destroy' && e.by === -1)); assert(!st.ships.includes(s));
});

test('combat matches its preview, with return fire and salvage', () => {
  const st = make(), [a, b] = st.ships;
  a.type = 'sentinel'; a.hp = 10; a.shots = 1; b.type = 'manta'; b.hp = 7; b.e = away(st, a.e, 1);
  assert.deepEqual(A.preview(st, a, b), { deal: 6, kill: false, take: 1 });
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert.equal(b.hp, 1); assert.equal(a.hp, 9);
  assert.throws(() => A.apply(st, { t: 'attack', ship: a.id, target: b.id }), 'one shot a turn');
  a.shots = 1;
  const before = st.players[0].res.slice();
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert(!st.ships.includes(b));
  assert.deepEqual(st.players[0].res, before.map((n, i) => n + Math.floor(A.SHIPS.manta.cost[i] / 2)));
});

test('every big ship has something cheaper that beats it', () => {
  const share = (x, y) => (A.SHIPS[x].dmg[y] * A.SHIPS[x].shots) / A.SHIPS[y].hp / A.price(A.SHIPS[x].cost) * A.price(A.SHIPS[y].cost);
  for (const [x, y] of [['sentinel', 'manta'], ['manta', 'leviathan'], ['manta', 'mothership'], ['disrupter', 'leviathan'], ['disrupter', 'mothership'], ['disrupter', 'sentinel'], ['gunboat', 'disrupter']])
    assert(share(x, y) > share(y, x) * 1.3, `${x} beats ${y}: ${share(x, y).toFixed(2)} to ${share(y, x).toFixed(2)}`);
});

test('losing your last harbor puts you out, and the last one standing wins', () => {
  const st = make(5, 3), G = A.G(st);
  const shell = (w) => { const me = st.ships.find((s) => s.p === 0); me.type = 'leviathan'; me.hp = 18; me.shots = 1; w.hp = 1; me.e = navOf(G, w.tile).find((e) => !st.ships.some((s) => s !== me && s.e === e)); return A.apply(st, { t: 'attack', ship: me.id, target: w.id }); };
  const spare = G.tiles.find((t) => A.fits(G, 'harbor', t.i) && !A.buildingAt(st, t.i));
  st.structs.push({ id: 900, p: 1, type: 'harbor', tile: spare.i, hp: 20 });
  assert(shell(harbor(st, 1)).some((e) => e.t === 'harborLost' && e.left === 1));
  assert(st.players[1].alive);
  assert(shell(harbor(st, 1)).some((e) => e.t === 'out'));
  assert(!st.ships.some((s) => s.p === 1) && st.winner === -1);
  A.apply(st, { t: 'end' });
  assert.equal(st.cur, 2, 'skips the player who is out');
  A.apply(st, { t: 'end' });
  shell(harbor(st, 2));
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
    while (st.winner < 0 && st.round < 150) A.apply(st, A.ai.next(st, mem, rnd));
    if (st.winner >= 0 && st.players[st.winner].level === 2) wins++;
  }
  console.log('fierce beat calm', wins, 'of', games);
  assert(wins >= games * 0.75);
});
