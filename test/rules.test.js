// node --test test/*.test.js
import test from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import A from './load.js';
const make = (seed = 5, n = 2, R = 4) => A.newGame({ seed, R, players: Array.from({ length: n }, () => ({ kind: 'ai', level: 2 })) });
const rich = (st) => { st.players.forEach((p) => (p.res = [90, 90, 90, 90, 90])); return st; };
const plain = (o) => JSON.parse(JSON.stringify(o));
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
  for (let k = 1; k <= 50; k++) for (const R of [4, 5]) {
    const G = A.board(k, R, 4, k % 4), size = {};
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
  for (let k = 1; k <= 50; k++) for (const n of [2, 3, 4]) {
    const G = A.board(k, n > 2 ? 5 : 4, n);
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

test('new maps are fair', () => {
  for (const R of Object.values(A.SIZES)) for (const n of [2, 3, 4]) {
    let gap = 0, rich = 0, near = 0;
    for (let k = 1; k <= 25; k++) {
      const st = make(k * 101, n, R), G = A.G(st), own = Array(n).fill(0), best = Array(n).fill(0);
      for (const s of st.ships) for (const e of A.reach(st, s).keys()) for (const t of G.edges[e].t) assert(G.tiles[t].res[1] < 3, 'the best scrap is out of reach in the first turn');
      for (const t of G.tiles) {
        const far = G.starts.map((s) => A.tileDist(G, s, t.i)), least = Math.min(...far), who = far.flatMap((d, p) => (d === least ? [p] : []));
        for (const p of who) { own[p] += t.res[1] / who.length; if (t.res[1] >= 3) best[p] += 1 / who.length; }
        rich += t.res[1] >= 3;
      }
      near += Math.max(...best) - Math.min(...best);
      gap += (Math.max(...own) - Math.min(...own)) / 25;
    }
    assert(gap < 6, `every side has about as much scrap: ${R} ${n} ${gap}`);
    assert(near <= 2, `as many of the best sites on every side, never one to spare: ${R} ${n} ${near}`);
    if (n === 2) assert(rich >= 45, 'and with two players there nearly always are some');
  }
});

test('the map looks the same from every seat', () => {
  for (const R of Object.values(A.SIZES)) for (const n of [2, 3, 4]) for (let k = 1; k <= 12; k++) {
    const G = A.board(k * 101, R, n), edge = new Map(G.edges.map((e) => [Math.min(e.a, e.b) + ',' + Math.max(e.a, e.b), e]));
    assert.equal(G.twists.length, n);
    assert.deepEqual([...G.twists.map((g) => g.tiles[G.starts[0]])].sort(), [...G.starts].sort(), 'every harbor is the same place');
    for (const { tiles, verts } of G.twists) {
      assert.equal(new Set(tiles).size, G.tiles.length); assert.equal(new Set(verts).size, G.verts.length);
      for (const t of G.tiles) { const o = G.tiles[tiles[t.i]]; assert.deepEqual([o.land, o.mount, ...o.res], [t.land, t.mount, ...t.res]); }
      assert(G.slips.includes(edge.get([verts[G.edges[G.slips[0]].a], verts[G.edges[G.slips[0]].b]].sort((x, y) => x - y).join(',')).i), 'every Skiff lies in the same place');
      for (const e of G.edges) { const [a, b] = [verts[e.a], verts[e.b]], o = edge.get(Math.min(a, b) + ',' + Math.max(a, b)); assert.equal(o.nav, e.nav, 'the same water'); }
    }
  }
});

test('everybody starts with the same', () => {
  const st = make(5, 4, 5), G = A.G(st);
  assert.deepEqual(st.players.map((_, p) => st.ships.filter((s) => s.p === p && s.type === 'skiff').length), [1, 1, 1, 1]);
  for (const p of st.players) assert.deepEqual(p.res, [5, 10, 0, 0, 0]);
  // And still when their own first turn comes. From the second round on, everybody gets their income.
  const go = plain(st), before = plain(st); before.rules = 2;
  for (const p of [0, 1, 2, 3]) { assert.equal(go.cur, p); assert.deepEqual(go.players[p].res, [5, 10, 0, 0, 0]); assert.equal(go.ships.find((s) => s.p === p).mp, A.SHIPS.skiff.move); end(go); }
  for (const p of [0, 1, 2, 3]) { assert.equal(go.round, 2); assert.deepEqual(go.players[p].res, [7, 11, 0, 0, 0]); assert.equal(go.players[p].hunger, 0); end(go); }
  end(before); assert.deepEqual(before.players[1].res, [7, 11, 0, 0, 0], 'games from before go on as they were');
  assert.equal(new Set(st.ships.map((s) => s.e)).size, st.ships.length, 'nobody shares an edge');
  for (const s of st.ships) assert(G.edges[s.e].nav && G.tiles[G.starts[s.p]].e.includes(s.e) && s.mp === A.SHIPS.skiff.move && s.shots, 'ready beside its harbor');
});

test('the same seed gives the same board', () => {
  const key = () => JSON.stringify(A.board(99, 4, 2).tiles), a = key();
  for (let i = 0; i < 6; i++) A.board(i + 200, 4, 2); // push it out of the cache
  assert.equal(key(), a);
});

// Devices share a seed, not a map. If this fails, saved games and links made
// before your change will open on a different map: add an edition instead (A.MAPS).
test('maps have not changed', () => {
  const print = (...a) => createHash('sha256').update(JSON.stringify([A.board(...a).starts, A.board(...a).tiles.map((t) => [t.land, t.mount, t.res])])).digest('hex').slice(0, 12);
  assert.deepEqual([print(1, 4, 2, 0), print(22, 5, 3, 0), print(333, 6, 4, 0), print(4444, 7, 4, 0)], ['ca09d2b61ff5', 'a488ff05bee5', '9da8a4706a16', '430684fe6dee']);
  assert.deepEqual([print(1e9 + 1, 4, 2, 1), print(1e9 + 22, 5, 3, 1), print(1e9 + 333, 6, 4, 1), print(2 ** 30 - 1, 7, 4, 1)], ['7ae309f4925b', '2df492a50719', 'dbe4ac3bf4d3', '5024d622cb9a']);
  assert.deepEqual([print(1, 4, 2, 2), print(22, 5, 3, 2), print(333, 6, 4, 2), print(4444, 7, 4, 2)], ['527fba8167a1', 'd88960d4f8f5', '83d15250ce31', '50cfbe54298f']);
  assert.deepEqual([print(1, 4, 2, 3), print(22, 5, 3, 3), print(333, 6, 4, 3), print(4444, 7, 4, 3)], ['c40096ca94c5', '3cfdcdc9d6c5', '288a80b7db8f', '4efde7c1b15c']);
  assert.equal(A.MAPS, 3, 'a new edition needs a line here');
  // Games from before they remembered their edition.
  assert.deepEqual([{ seed: 5 }, { seed: 1e9 + 5 }, { seed: 5, maps: 2 }].map(A.mapsOf), [0, 1, 2]);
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
  const gun = ship(st, 0, 'gunboat', mine.e);
  assert.equal(A.aimAt(st, gun, gate), 'ok'); assert.equal(A.preview(st, gun, gate).take, 0, 'locks have nothing to fire back with');
});

test('the computer sails the same waters as everybody else', () => {
  const st = make(21, 2, 5), rnd = A.rng(3), mem = A.ai.memory(); let ships = 0;
  while (st.round < 26 && st.winner < 0) {
    if (st.round % 5 === 0 && st.cur === 0) for (const s of st.ships) for (const type of [s.type, 'manta']) for (const limit of [A.SHIPS[s.type].move, 80]) {
      const u = { ...s, type }, sea = A.waters(st, u, limit), way = A.reach(st, u, limit); ships++;
      assert.deepEqual(sea.list, [...way.keys()]);
      for (const [e, r] of way) if (e !== s.e) { assert.equal(sea.d[e], r.d); assert.equal(!!sea.stop[e], r.stop); }
    }
    A.apply(st, A.ai.next(st, mem, rnd));
  }
  assert(ships > 50);
});

test('distances are kept apart for the two ways of measuring', () => {
  const now = make(9), then = { ...make(9), rules: 1 }, G = A.G(now), t = G.tiles.find((t) => !t.land && t.e.length === 6 && t.e.every((e) => G.edges[e].nav));
  const across = (st) => Math.max(...t.e.map((e) => A.shotDist(A.G(st), { e: t.e[0] }, { e })));
  for (let k = 0; k < 2; k++) { assert.equal(across(now), 2); assert.equal(across(then), 3); }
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

test('concentrators and lasers take an Engineer, made from a Skiff in harbor', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], home = harbor(st, 0).tile, spring = G.tiles.find((t) => A.fits(G, 'concentrator', t.i));
  for (const type of ['concentrator', 'laser']) assert.deepEqual(A.sites(st, 0, type), [], 'not even beside a harbor');
  const refit = { t: 'launch', type: 'engineer', e: s.e };
  assert.deepEqual(A.berths(st, 0, 'engineer'), [s.e]);
  s.shots = 0; assert.throws(() => A.apply(st, refit), 'not after it has done something else'); s.shots = 1;
  s.hp = 2; s.e = navOf(G, spring.i)[0]; assert.throws(() => A.apply(st, { ...refit, e: s.e }), 'only in harbor'); s.e = refit.e;
  A.apply(st, refit);
  assert.equal(st.ships.length, 2, 'no new ship'); assert.equal(s.type, 'engineer'); assert.equal(s.hp, 3, 'the damage stays');
  assert.deepEqual(st.players[0].res, A.SHIPS.engineer.cost.map((c) => 90 - c));
  assert.deepEqual(A.sites(st, 0, 'laser'), [], 'the work takes the rest of the turn'); end(st); end(st);
  assert.deepEqual(A.targets(st, s), []); assert.equal(s.shots, 2);
  s.e = navOf(G, spring.i)[0];
  const other = G.edges[s.e].t.find((t) => t !== spring.i);
  if (other !== undefined && other !== home) struct(st, 0, 'tower', other, { auto: true, fired: true });
  A.apply(st, { t: 'build', type: 'concentrator', at: spring.i }); assert.equal(s.mp, 0); assert.equal(s.shots, 1, 'one more job to do');
  A.apply(st, { t: 'scrap', id: A.buildingAt(st, spring.i).id }); assert.equal(s.shots, 0);
  assert.deepEqual(A.sites(st, 0, 'concentrator'), [], 'two jobs a turn');
});

test('a Gunboat in harbor can be plated over into an Ironclad', () => {
  const st = rich(make()), G = A.G(st), s = ship(st, 0, 'gunboat', A.berths(st, 0)[0]), up = { t: 'launch', type: 'ironclad', e: s.e };
  s.hp = 3; A.apply(st, up);
  assert.equal(s.type, 'ironclad'); assert.equal(s.hp, 3 + A.SHIPS.ironclad.hp - A.SHIPS.gunboat.hp); assert.equal(s.mp + s.shots, 0);
  assert.deepEqual(A.salvage(s), [0, 6, 0, 0, 0], 'the Gunboat inside counts too');
  assert.throws(() => A.apply(st, up), 'once is enough');
  for (const o of A.SHIP_TYPES) assert.equal(A.SHIPS[o].dmg.ironclad, A.SHIPS[o].dmg.gunboat, 'it is hit like a Gunboat');
  assert.equal(A.damage(G, s, { e: 0, type: 'manta' }), A.SHIPS.gunboat.dmg.manta, 'and hits like one');
});

test('uranium is always within reach of an Engineer', () => {
  for (let seed = 1; seed <= 40; seed++) for (const [R, n] of [[4, 2], [5, 3], [7, 4]]) {
    const G = A.board(seed, R, n);
    assert(G.tiles.every((t) => !t.res[4] || navOf(G, t.i).length), `seed ${seed}`);
  }
});

test('harbors of one player keep their distance', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], home = harbor(st, 0).tile, theirs = harbor(st, 1).tile;
  let near = 0, far = 0;
  for (const t of G.tiles) if (A.fits(G, 'harbor', t.i) && !A.buildingAt(st, t.i)) {
    s.e = navOf(G, t.i)[0];
    const ok = A.tileDist(G, t.i, home) > A.STRUCTS.harbor.gap;
    assert.equal(A.sites(st, 0, 'harbor').includes(t.i), ok, 'only your own harbors count');
    if (ok) far++; else near++;
  }
  assert(near && far);
  const at = G.tiles.find((t) => A.fits(G, 'harbor', t.i) && A.tileDist(G, t.i, home) === 3 && t.i !== theirs).i;
  s.e = navOf(G, at)[0]; A.apply(st, { t: 'build', type: 'harbor', at });
  assert.equal(A.harbors(st, 0).length, 2);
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

/** A tower on the coast, and an edge beside it. */
const battery = (st, type, more) => {
  const G = A.G(st), t = G.tiles.find((t) => A.fits(G, 'tower', t.i) && !A.buildingAt(st, t.i) && t.n.every((n) => n < 0 || !A.buildingAt(st, n)));
  st.ships = [];
  return { G, t, gun: struct(st, 0, type, t.i, { auto: true, fired: false, ...more }), by: navOf(G, t.i)[0] };
};

test('towers fire once a round: by themselves at whoever comes close, or when told to', () => {
  const st = make(), { gun, by } = battery(st, 'tower'), foe = ship(st, 1, 'leviathan', by);
  foe.e = near(st, foe, 7); foe.mp = 9; st.cur = 1;
  const shots = (ev) => ev.filter((e) => e.t === 'shot' && e.from === gun.id).length;
  assert.deepEqual(A.watching(st, foe, by).map((w) => w.id), [gun.id]);
  assert.equal(shots(A.apply(st, { t: 'move', ship: foe.id, to: by })), 1, 'fires during the enemy turn'); assert.equal(foe.hp, 17); assert(gun.fired);
  foe.mp = 9; const next = near(st, foe, 1);
  assert.equal(shots(A.apply(st, { t: 'move', ship: foe.id, to: next })), 0, 'only once');
  A.apply(st, { t: 'move', ship: foe.id, to: by });
  end(st); assert(!gun.fired, 'loaded again when its own turn starts');
  A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }); assert.equal(foe.hp, 14, 'automatic towers can be aimed too');
  assert.equal(gun.hp, A.STRUCTS.tower.hp, 'and nobody answers them');
  assert.throws(() => A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }), 'one shot');
  assert.equal(shots(end(st)), 0); assert(gun.fired, 'a shot used is one less for their turn');
  foe.mp = 9; A.apply(st, { t: 'move', ship: foe.id, to: next }); foe.mp = 9;
  assert.equal(shots(A.apply(st, { t: 'move', ship: foe.id, to: by })), 0); end(st);
  assert.equal(shots(end(st)), 0, 'a shot not used is kept for it'); assert(!gun.fired);
});

test('firing back takes the one shot a tower has', () => {
  const st = make(), G = A.G(st), { gun, by } = battery(st, 'tower'), shots = (ev) => ev.filter((e) => e.t === 'shot' && e.from === gun.id).length;
  const foe = ship(st, 1, 'leviathan', by);
  st.cur = 1;
  assert.equal(A.preview(st, foe, gun).take, A.STRUCTS.tower.hit, 'the player is told');
  assert.equal(shots(A.apply(st, { t: 'attack', ship: foe.id, target: gun.id })), 1); assert.equal(foe.hp, 17); assert(gun.fired);
  gun.hp = 10; assert.equal(A.preview(st, foe, gun).take, 0);
  assert.equal(shots(A.apply(st, { t: 'attack', ship: foe.id, target: gun.id })), 0, 'the second attack goes unanswered'); assert.equal(foe.hp, 17);
  // Shooting at something else in range counts too; a tower that waits for orders keeps its shot; a dead one says nothing.
  const other = struct(st, 0, 'harvester', G.tiles.find((t) => t.i !== gun.tile && !A.buildingAt(st, t.i) && A.shotDist(G, foe, { tile: t.i }) === 1).i);
  foe.shots = 2; gun.fired = false; assert.equal(shots(A.apply(st, { t: 'attack', ship: foe.id, target: other.id })), 1); assert.equal(foe.hp, 14);
  gun.fired = false; gun.auto = false; gun.hp = 10; assert.equal(shots(A.apply(st, { t: 'attack', ship: foe.id, target: gun.id })), 0); assert(!gun.fired);
  gun.auto = true; gun.hp = 1; foe.shots = 1; assert.equal(A.preview(st, foe, gun).take, 0); assert.equal(shots(A.apply(st, { t: 'attack', ship: foe.id, target: gun.id })), 0); assert.equal(foe.hp, 14);
});

test('no tower fires twice between one turn of its owner and the next', () => {
  let some = 0;
  for (let g = 0; g < 4; g++) {
    const st = A.newGame({ seed: 40 + g, R: 4, players: [1, 2, 2].slice(g % 2).map((level) => ({ kind: 'ai', level })) }), mem = A.ai.memory(), rnd = A.rng(g), spent = new Map();
    while (st.winner < 0 && st.round < 30) {
      const a = A.ai.next(st, mem, rnd), guns = new Map(st.structs.filter((s) => s.auto !== undefined).map((s) => [s.id, s.p]));
      for (const e of A.apply(st, a)) {
        if (e.t === 'shot' && guns.has(e.from)) { assert(!spent.has(e.from), `seed ${40 + g}, round ${st.round}`); spent.set(e.from, guns.get(e.from)); some++; }
        if (e.t === 'turn') for (const [id, p] of spent) if (p === e.p) spent.delete(id);
      }
    }
  }
  assert(some > 20);
});

test('towers under manual control wait for an order', () => {
  const st = make(), { gun, by } = battery(st, 'tower', { auto: false }), foe = ship(st, 1, 'leviathan', by);
  st.cur = 1; foe.mp = 3; A.apply(st, { t: 'move', ship: foe.id, to: near(st, foe, 1) }); foe.mp = 3; A.apply(st, { t: 'move', ship: foe.id, to: by });
  end(st); end(st); end(st);
  assert.equal(foe.hp, 20); assert(!gun.fired);
  A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }); assert.equal(foe.hp, 17);
  assert.throws(() => A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }), 'one shot');
  A.apply(st, { t: 'mode', id: gun.id }); end(st); assert.equal(foe.hp, 17, 'no second one by switching to automatic');
});

test('a new tower is not loaded until the next turn of its owner', () => {
  const st = rich(make()), G = A.G(st), at = A.sites(st, 0, 'tower')[0];
  A.apply(st, { t: 'build', type: 'tower', at });
  const gun = A.buildingAt(st, at), foe = ship(st, 1, 'gunboat', navOf(G, at).find((e) => !A.shipAt(st, e))); assert(gun.fired);
  assert.equal(A.targets(st, gun).length, 0, 'it cannot be aimed on the turn it was built');
  end(st); assert.equal(A.watching(st, foe).length, 0, 'nor does it guard anything in the turn after');
  end(st); assert(!gun.fired); assert.equal(A.targets(st, gun).length, 1);
});

test('what is built does nothing until it is finished', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], home = harbor(st, 0), build = (type, at) => { A.apply(st, { t: 'build', type, at }); return st.structs.at(-1); };
  assert(st.structs.every((w) => !w.fresh), 'the first harbors are finished');
  // A new harbor: no ships, no buildings around it, no gun.
  const e = G.edges.find((f) => f.nav && f.t.some((t) => A.fits(G, 'harbor', t) && !A.crowded(st, 0, t) && A.tileDist(G, t, home.tile) > 3)); s.e = e.i;
  const at = e.t.find((t) => A.sites(st, 0, 'harbor').includes(t)), berths = A.berths(st, 0), sites = () => A.STRUCT_TYPES.flatMap((type) => (type === 'locks' ? [] : A.sites(st, 0, type))).filter((t) => A.tileDist(G, t, at) === 1);
  const port = build('harbor', at); st.ships = st.ships.filter((k) => k !== s);
  assert(port.fresh); assert.deepEqual(A.berths(st, 0), berths); assert.deepEqual(sites(), []); assert.equal(A.nextGun(port), null);
  assert.throws(() => A.apply(st, { t: 'arm', id: port.id }), /illegal/);
  assert.equal(A.harbors(st, 0).length, 2, 'though it counts as one');
  // A factory stands still, and a tower cannot be turned into anything yet.
  const near = (type) => A.sites(st, 0, type).find((t) => !A.buildingAt(st, t)), made = (ev) => ev.some((x) => x.t === 'works' && x.list.some((l) => l.id === mill.id));
  const mill = build('factory', near('factory')), tower = build('tower', near('tower'));
  const worker = ship(st, 0, 'engineer', navOf(G, tower.tile).find((f) => !A.shipAt(st, f)));
  assert(!A.sites(st, 0, 'laser').includes(tower.tile));
  const turns = { harbor: 3, factory: 2 }, round = () => { const ev = end(st); return [ev, end(st)]; };
  assert.deepEqual([port, mill, tower].map((w) => w.fresh), [turns.harbor, turns.factory, 1]);
  const pay = A.income(st, 0);
  assert.equal(A.forecast(st, 0)[3], 0); let [mine, ev] = round(); assert(!made(mine));
  assert.deepEqual(ev.find((x) => x.t === 'income').gain, pay, 'a harbor pays nothing yet');
  assert.deepEqual([port, mill, tower].map((w) => w.fresh), [2, 1, undefined]);
  assert(A.sites(st, 0, 'laser').includes(tower.tile)); assert(worker.shots);
  assert.equal(A.forecast(st, 0)[3], 0); [mine] = round(); assert(!made(mine)); assert.equal(mill.fresh, undefined);
  assert.equal(port.fresh, 1); assert(!A.berths(st, 0).some((f) => navOf(G, at).includes(f))); assert.deepEqual(sites(), []); assert.equal(A.nextGun(port), null);
  // What comes in next turn counts what will be finished by then.
  const soon = A.income(st, 0); assert(soon[0] >= pay[0] + 3); [mine, ev] = round(); assert(made(mine)); assert.deepEqual(ev.find((x) => x.t === 'income').gain, soon);
  assert(st.structs.every((w) => !w.fresh));
  assert(A.berths(st, 0).length > berths.length); assert(sites().length > 0); assert(A.nextGun(port));
});

test('the hull of a big building grows with the work, and damage stays', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], home = harbor(st, 0), round = () => { end(st); end(st); };
  const e = G.edges.find((f) => f.nav && f.t.some((t) => A.fits(G, 'harbor', t) && !A.crowded(st, 0, t) && A.tileDist(G, t, home.tile) > 3)); s.e = e.i;
  A.apply(st, { t: 'build', type: 'harbor', at: e.t.find((t) => A.sites(st, 0, 'harbor').includes(t)) });
  const port = st.structs.at(-1), seen = [[port.hp, A.maxHp(port)]];
  for (let i = 0; i < 3; i++) { round(); seen.push([port.hp, A.maxHp(port)]); }
  assert.deepEqual(seen, [[7, 7], [15, 15], [22, 22], [22, 22]]);
  // Shelled while it is small: what was lost is not made good by the next part, only by repairs.
  Object.assign(port, { fresh: 3, hp: 3 }); round(); assert.deepEqual([port.hp, port.fresh], [12, 2]);
  // Ships are not repaired beside it until it is finished.
  const k = ship(st, 0, 'gunboat', navOf(G, port.tile).find((f) => !A.shipAt(st, f))); k.hp = 1; st.structs = st.structs.filter((w) => w === port || w.p === 1);
  port.fresh = 3; st.players[0].res[0] = 90; round(); assert.equal(k.hp, 1); round(); assert.equal(k.hp, 1); round(); assert.equal(k.hp, 4);
  assert(st.winner < 0, 'and an unfinished harbor keeps its owner in the game');
  // Small things are up to their full hull at once.
  for (const type of A.STRUCT_TYPES) { const u = struct(st, 0, type, 0, { fresh: A.turnsOf(st, type) }); assert.equal(A.maxHp(u), Math.round(A.STRUCTS[type].hp / A.turnsOf(st, type)), type); }
});

test('a ship can be scrapped beside a finished harbor, for half of all that went into it', () => {
  const st = make(), G = A.G(st), home = harbor(st, 0), dock = navOf(G, home.tile).filter((e) => !A.shipAt(st, e)), P = st.players[0]; st.ships = []; P.res = [0, 0, 0, 0, 0];
  const s = ship(st, 0, 'ironclad', dock[0]); s.hp = 1; assert(A.canScrap(st, s));
  const ev = A.apply(st, { t: 'scrap', id: s.id }); assert.equal(st.ships.length, 0); assert.deepEqual(P.res, [0, 6, 0, 0, 0]); assert.deepEqual(ev, [{ t: 'scrapped', id: s.id, back: [0, 6, 0, 0, 0] }]);
  // It may have sailed in this turn, but not fired, and it has to be in harbor.
  const refused = (u) => { assert(!A.canScrap(st, u)); assert.throws(() => A.apply(st, { t: 'scrap', id: u.id }), /illegal/); };
  const g = ship(st, 0, 'gunboat', dock[0]); g.mp = 0; assert(A.canScrap(st, g)); g.shots = 0; refused(g); g.shots = 1;
  g.e = away(st, dock[0], 5); refused(g); g.e = dock[0]; home.fresh = 1; refused(g); delete home.fresh;
  st.cur = 1; assert.throws(() => A.apply(st, { t: 'scrap', id: g.id }), /illegal/, 'not somebody else\u2019s'); st.cur = 0;
  // Support ships never fire. And no more food for whoever is gone.
  const h = ship(st, 0, 'support', dock[1] ?? away(st, dock[0], 1)); if (dock[1] !== undefined) assert(A.canScrap(st, h));
  const ate = A.appetite(st, 0); A.apply(st, { t: 'scrap', id: g.id }); assert.equal(A.appetite(st, 0), ate - 2);
});

test('under the earlier rules every building takes one turn', () => {
  const st = rich(make()); st.rules = 2;
  A.apply(st, { t: 'build', type: 'factory', at: A.sites(st, 0, 'factory')[0] });
  const mill = st.structs.at(-1); assert.equal(mill.fresh, true); assert.equal(mill.hp, 12); assert.equal(A.maxHp(mill), 12);
  end(st); end(st); assert.equal(mill.fresh, undefined); assert.equal(A.forecast(st, 0)[3], 1);
});

test('locks do not close, and sonar does not hear, until they are finished', () => {
  const st = rich(make()), G = A.G(st), v = G.verts.find((x) => x.pass && x.e.filter((e) => G.edges[e].nav).length > 1), [from, to] = v.e.filter((e) => G.edges[e].nav);
  st.ships = []; const foe = ship(st, 1, 'skiff', from), gate = struct(st, 0, 'locks', v.i, { fresh: true });
  assert.equal(A.reach(st, foe).get(to).d, 1); delete gate.fresh; assert.notEqual(A.reach(st, foe).get(to)?.d, 1);
  const sub = ship(st, 1, 'manta', navOf(G, harbor(st, 0).tile)[0]);
  assert(A.sees(st, 0, sub)); harbor(st, 0).fresh = true; assert(!A.sees(st, 0, sub));
});

test('harbors cannot defend themselves until they are armed, and then like a tower', () => {
  const st = rich(make()), G = A.G(st), home = harbor(st, 0), by = navOf(G, home.tile).find((e) => !A.shipAt(st, e)), foe = ship(st, 1, 'leviathan', by), mate = ship(st, 1, 'leviathan', navOf(G, home.tile).find((e) => !A.shipAt(st, e)));
  const shots = (ev) => ev.filter((e) => e.t === 'shot' && e.from === home.id), attack = (s) => { s.shots = 1; s.hp = 20; home.hp = 22; return A.apply(st, { t: 'attack', ship: s.id, target: home.id }); };
  assert.equal(home.gun, 0); assert.deepEqual(A.targets(st, home), []);
  st.cur = 1; assert.equal(A.preview(st, foe, home).take, 0); assert.equal(shots(attack(foe)).length, 0);
  st.cur = 0; const [, cannon, laser] = A.GUNS, arm = () => A.apply(st, { t: 'arm', id: home.id });
  arm(); assert.deepEqual(st.players[0].res, cannon.cost.map((c) => 90 - c)); assert(home.fit && home.fired);
  assert.throws(arm, /illegal/, 'one gun at a time'); assert.deepEqual(A.targets(st, home), [], 'it is not ready yet');
  assert.deepEqual(A.berths(st, 0).length > 0, true, 'the harbor goes on working');
  end(st); assert.equal(shots(attack(foe)).length, 0); assert.equal(foe.hp, 20); end(st);
  // Loaded: the first to shoot is hit, and only the first.
  assert(!home.fit && !home.fired); assert.deepEqual(A.targets(st, home).map((t) => t.id).sort(), [foe.id, mate.id]);
  end(st); assert.equal(A.preview(st, foe, home).take, cannon.hit);
  assert.deepEqual(shots(attack(foe)).map((e) => [e.dmg, e.weapon]), [[cannon.hit, 'cannon']]);
  assert.equal(shots(attack(mate)).length, 0, 'it cannot fight everybody'); end(st);
  A.apply(st, { t: 'attack', ship: home.id, target: mate.id }); assert.equal(mate.hp, A.SHIPS.leviathan.hp - cannon.hit, 'its owner can aim it');
  // A laser in its place reaches further, and burns buildings.
  const before = st.players[0].res.slice(); arm(); assert.deepEqual(st.players[0].res, before.map((n, r) => n - laser.cost[r])); assert.equal(home.gun, 2);
  end(st); end(st);
  const mill = struct(st, 1, 'factory', G.tiles.find((t) => A.shotDist(G, home, { tile: t.i }) === laser.range && A.clear(G, home, { tile: t.i })).i, { on: true, run: 0 });
  A.apply(st, { t: 'attack', ship: home.id, target: mill.id }); assert.equal(mill.hp, A.STRUCTS.factory.hp - laser.land);
  end(st); end(st); assert.throws(arm, /illegal/, 'there is nothing better');
  // Whoever destroys it gets half of the guns as well.
  assert.deepEqual(A.salvage(home), A.STRUCTS.harbor.cost.map((c, r) => Math.floor((c + cannon.cost[r] + laser.cost[r]) / 2)));
  home.auto = false; A.apply(st, { t: 'mode', id: home.id }); assert(home.auto);
});

test('lasers burn buildings as well, launchers only reach ships and only over water', () => {
  const st = make(), G = A.G(st), { gun, t } = battery(st, 'laser'), old = struct(st, 1, 'factory', t.n.find((n) => n >= 0 && G.tiles[n].land) ?? t.n[0], { on: true, run: 0 });
  A.apply(st, { t: 'attack', ship: gun.id, target: old.id }); assert.equal(old.hp, A.STRUCTS.factory.hp - A.STRUCTS.laser.land);
  const hp = old.hp; end(st); assert.equal(old.hp, hp + 1, 'but only when told to, so it just mends');
  gun.type = 'tower'; assert.equal(A.aimAt(st, gun, old), 'never');
  // The far side of a neighbouring piece of land.
  let some = 0;
  for (const a of G.tiles) if (A.fits(G, 'tower', a.i)) for (const e of G.edges) {
    const foe = { id: 901, p: 1, type: 'gunboat', e: e.i }, u = { p: 0, type: 'tower', tile: a.i };
    if (!e.nav || A.shotDist(G, u, foe) > 2) continue;
    const dry = A.shotDist(G, u, foe, true) > 2; some += dry;
    assert.equal(A.aimAt(st, u, foe), dry ? 'blocked' : 'ok');
  }
  assert(some > 0);
  assert(G.tiles.filter((x) => A.fits(G, 'tower', x.i)).every((x) => x.land && navOf(G, x.i).length), 'launchers stand on the coast');
});

test('a laser can bring down the last harbor and end the game', () => {
  const st = make(), G = A.G(st), foe = harbor(st, 1); st.ships = []; foe.hp = 2;
  const gun = struct(st, 0, 'laser', G.tiles[foe.tile].n.find((n) => n >= 0), { auto: true, fired: false });
  const ev = A.apply(st, { t: 'attack', ship: gun.id, target: foe.id }); assert.equal(st.winner, 0); assert.equal(ev.at(-1).t, 'win');
});

test('a Skiff does one job a turn, and is done sailing then, unless a harbor does the work', () => {
  const st = rich(make()), G = A.G(st), s = st.ships[0], home = harbor(st, 0).tile;
  s.e = navOf(G, home).find((e) => G.edges[e].t.some((t) => t !== home && !G.tiles[t].mount)); s.mp = 5;
  const by = G.tiles[home].n.find((n) => A.sites(st, 0, 'harvester').includes(n));
  A.apply(st, { t: 'build', type: 'harvester', at: by }); assert.equal(s.mp, 5, 'the harbor builds next door');
  const far = G.tiles.find((t) => (t.res[0] || t.res[1]) && navOf(G, t.i).length && A.tileDist(G, t.i, home) > 1 && !A.buildingAt(st, t.i));
  s.e = navOf(G, far.i)[0];
  const spare = ship(st, 0, 'skiff', navOf(G, far.i)[1]); spare.mp = 2;
  assert.equal(A.crew(st, 0, far.i, 'harvester'), spare, 'the one with least left to lose');
  A.apply(st, { t: 'build', type: 'harvester', at: far.i }); assert.equal(spare.mp, 0); assert.equal(s.mp, 5); assert.equal(s.shots, 1);
  assert.throws(() => A.apply(st, { t: 'move', ship: spare.id, to: near(st, s, 1) }));
  st.ships.splice(st.ships.indexOf(spare), 1);
  A.apply(st, { t: 'scrap', id: A.buildingAt(st, far.i).id }); assert.equal(s.mp, 0, 'taking apart is work too');
  assert.equal(s.shots, 0); assert(!A.sites(st, 0, 'harvester').includes(far.i), 'and that was it for this turn');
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

test('mountains stop everything but drones; the far side of a water tile is closer than that of land', () => {
  let rock = 0, dry = 0, wet = 0;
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
      // The way round takes 3 edges. Only over water is there a shorter one.
      assert.equal(A.shotDist(G, { e: a }, foe), across.land ? 3 : 2);
      for (const type of ['gunboat', 'sentinel', 'manta']) assert.equal(aim(type), across.land ? 'far' : 'ok', type);
      if (across.land) dry++; else wet++;
      // The same from a building on one side to the other, which is what a harbor's cannon needs.
      const [port, shore] = [a, b].map((e) => G.edges[e].t.find((t) => t !== across.i));
      if (!across.land && port !== undefined && shore !== undefined) {
        assert.equal(A.shotDist(G, { tile: port }, foe), 2);
        assert.equal(A.aimAt(st, { p: 0, type: 'harbor', gun: 1, tile: port }, foe), 'ok');
        assert.equal(A.shotDist(G, { tile: port }, { tile: shore }), 2);
      }
    }
  }
  assert(rock > 5 && dry > rock && wet > dry);
});

test('torpedoes go through water only: round land, never over it', () => {
  let over = 0, round = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const st = make(seed), G = A.G(st), nav = G.edges.filter((e) => e.nav);
    st.ships = [];
    for (const a of nav) for (const b of nav) {
      if (a === b || A.shotDist(G, { e: a.i }, { e: b.i }) !== 2) continue;
      const aim = (type) => A.aimAt(st, { id: 901, p: 0, type, e: a.i }, { id: 900, p: 1, type: 'gunboat', e: b.i });
      // Is there an edge of water, or a tile of it, between the two?
      const link = G.edges.filter((e) => [[e.a, e.b], [e.b, e.a]].some(([x, y]) => [a.a, a.b].includes(x) && [b.a, b.b].includes(y)));
      const swims = link.some((e) => e.nav) || G.across[a.i].includes(b.i);
      for (const type of ['sentinel', 'manta']) assert.equal(aim(type), swims ? 'ok' : 'blocked', type);
      if (!swims) { over++; if (link.some((e) => e.t.every((t) => !G.tiles[t].mount))) assert.notEqual(aim('gunboat'), 'far', 'a cannon shoots over it'); }
      // What is drawn follows the water too.
      const way = swims && A.course(G, { e: a.i }, { e: b.i });
      if (way && way.length) {
        round++;
        assert([a.a, a.b].includes(way[0]) && [b.a, b.b].includes(way.at(-1)));
        for (let i = 1; i < way.length; i++) assert(nav.some((e) => way.includes(e.a) && way.includes(e.b) && [e.a, e.b].includes(way[i - 1]) && [e.a, e.b].includes(way[i])));
      }
    }
  }
  assert(over > 20 && round > 20, `${over} ${round}`);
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

test('combat matches its preview, with return fire, and nobody gets anything for a wreck', () => {
  const st = make(), [a, b] = st.ships;
  a.type = 'sentinel'; a.hp = 10; a.shots = 1; b.type = 'manta'; b.hp = 7; b.e = away(st, a.e, 1);
  assert.deepEqual(A.preview(st, a, b), { deal: 6, kill: false, take: 1 });
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert.equal(b.hp, 1); assert.equal(a.hp, 9);
  assert.throws(() => A.apply(st, { t: 'attack', ship: a.id, target: b.id }), 'one shot a turn');
  a.shots = 1;
  const before = plain(st);
  A.apply(st, { t: 'attack', ship: a.id, target: b.id });
  assert(!st.ships.includes(b));
  assert.deepEqual(st.players.map((p) => p.res), before.players.map((p) => p.res));
  // In a game from before, half of it.
  before.rules = 1; before.structs.forEach((s) => { if (s.type === 'harbor') s.gun = 0; });
  A.apply(before, { t: 'attack', ship: a.id, target: b.id });
  assert.deepEqual(before.players[0].res, st.players[0].res.map((n, i) => n + Math.floor(A.SHIPS.manta.cost[i] / 2)));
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
