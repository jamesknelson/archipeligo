// Whole games passed by link: every hand-over must arrive exactly as it was sent.
import test from 'node:test';
import assert from 'node:assert';
import A from './load.js';

const plain = (o) => JSON.parse(JSON.stringify(o));

/** Computer players play a game, handing it over by link after every turn.
 *  Each device knows only the link it was given. */
function relay(seed, R, n, each, limit = 110) {
  const rnd = A.rng(seed), id = A.link.newId();
  const names = ['James', 'ゆきさん', '', '🐙🐙🐙'];
  const first = A.newGame({ seed, R, players: Array.from({ length: n }, (_, i) => ({ kind: i === 3 ? 'ai' : 'human', level: 1, name: names[i], lang: i % 2 ? 'ja' : 'en' })) });
  let code = A.link.pack({ id, base: first, log: [] }, first), seq = -1;
  for (;;) {
    const g = A.link.unpack(code), st = g.final, me = st.cur, log = [...g.log], mem = A.ai.memory();
    assert.equal(g.id, id);
    assert(!g.changed);
    assert(A.link.seq(st) > seq, 'turn numbers go up');
    seq = A.link.seq(st);
    if (st.winner >= 0 || st.round > limit) return st;
    while (st.cur === me && st.winner < 0) { const a = A.ai.next(st, mem, rnd); A.apply(st, a); log.push(a); }
    const part = st.winner < 0 ? A.link.trim(g.base, log, st.cur) : { base: g.base, log };
    code = A.link.pack({ id, ...part }, st);
    const back = A.link.unpack(code);
    assert.deepStrictEqual(plain(back.final), plain(st));
    assert.deepStrictEqual(back.log, plain(part.log));
    // Nobody is shown their own turns again, and nobody misses one.
    const turns = part.log.filter((a) => a.t === 'end').length;
    if (st.winner < 0) assert(turns <= n - 1 || st.round <= 2, 'only what they missed');
    each(code);
  }
}

test('games survive being passed by link', () => {
  let longest = 0, done = 0;
  for (const [R, n, games] of [[4, 2, 5], [5, 3, 2], [5, 4, 2], [7, 4, 1]])
    for (let g = 0; g < games; g++) done += relay(100 + g * 17 + n, R, n, (c) => { longest = Math.max(longest, c.length); assert.match(c, /^e[\w-]+z$/); }).winner >= 0;
  assert(done >= 8, 'most games finish: ' + done);
  assert(longest < 3000, 'links stay short: ' + longest);
});

const sample = () => {
  const st = A.newGame({ seed: 9, R: 4, players: [{ kind: 'human' }, { kind: 'human' }] }), base = plain(st), log = [{ t: 'end' }];
  A.apply(st, log[0]);
  return { st, base, log };
};

test('damaged links are refused', () => {
  const { st, base, log } = sample(), code = A.link.pack({ id: 5, base, log }, st);
  const why = (c) => { try { A.link.unpack(c); return 'opened'; } catch (e) { return e.why; } };
  assert.equal(why(code), 'opened');
  for (let i = 1; i < code.length; i++) {
    assert.equal(why(code.slice(0, i)), 'broken', 'cut at ' + i);
    assert.equal(why(code.slice(0, i) + (code[i] === 'B' ? 'C' : 'B') + code.slice(i + 1)), 'broken', 'typo at ' + i);
  }
  for (const c of ['', 'hello', 'b', 'z', '%E3%81%82']) assert.equal(why(c), 'broken');
  assert.equal(why('a' + code.slice(1)), 'version');
});

test('a game survives a change to the rules', () => {
  const { st, base, log } = sample(), was = A.SHIPS.skiff.cost;
  const berth = A.berths(st, 1)[0], more = [{ t: 'launch', type: 'skiff', e: berth }, { t: 'end' }];
  more.forEach((a) => A.apply(st, a));
  const code = A.link.pack({ id: 5, base, log: [...log, ...more] }, st);
  try {
    A.SHIPS.skiff.cost = [0, 99, 0, 0, 0];
    const g = A.link.unpack(code);
    assert(g.changed);
    assert.deepStrictEqual(g.log.map((a) => a.t), ['end', 'end'], 'the launch they can no longer afford is left out');
    assert.equal(g.final.cur, 0);
  } finally { A.SHIPS.skiff.cost = was; }
  assert(!A.link.unpack(code).changed);
});

// Made by the version before Engineers: round 13, blue's turn played back.
const OLD = 'b8hyAAABjAAAAE0unayKyAQLj-EYAhoLW00xABcYXCAEhN7SQfBAOgoEAKDYFUiz4MoOw4gARLSGgiqjNBkrIADTUQAFIgqIIxJDQZYiAAyLkAZCEFmBQs2IiKQiMyGRowyMkERlw0Q6GRkwiMiGiHgiNqIRiA2ZJYjMhoJjoQGRnAkMsIFpQyMeGRmgwsSGRigoPbARGgoETTpmgESsYnxLDmWQwpBdrK8lUThGiGNM0KCdsM9IEDSIgJE7fjZAz';
test('links from before there were Engineers still open', () => {
  const g = A.link.unpack(OLD), st = g.final, kinds = (l) => l.map((u) => u.type).sort().join();
  assert.equal(g.id, 99); assert.equal(st.round, 14); assert.equal(st.cur, 0); assert.equal(st.players[0].name, 'Aki');
  assert.equal(kinds(g.base.ships), 'disrupter,gunboat,gunboat,gunboat,gunboat,gunboat,gunboat,manta,sentinel,skiff,skiff,skiff,support');
  assert(g.base.structs.some((s) => s.type === 'concentrator'));
  // It goes on as a link of today's.
  const next = A.link.unpack(A.link.pack({ id: 99, base: g.base, log: g.log }, st));
  assert(!next.changed); assert.deepStrictEqual(plain(next.final), plain(st));
});

// Made on the first day of fair maps, before games remembered their edition.
const FAIR = 'cpTWil-eYD-6QLapYCLRAABVAAAZDbGF1ZGWmAACqAAAAhAnRKhQeRKhBBawULQlRzRkRtBKGbCoz';
test('links from before games remembered their map still open, on the same map', () => {
  const g = A.link.unpack(FAIR), st = g.final;
  assert(!g.changed); assert.equal(st.maps, 1); assert.equal(st.players[0].name, 'Claude'); assert.equal(st.cur, 1);
  const next = A.link.unpack(A.link.pack({ id: g.id, base: g.base, log: g.log }, st));
  assert(!next.changed); assert.deepStrictEqual(plain(next.final), plain(st));
  // So do games saved in the browser.
  const saved = plain(st); delete saved.maps;
  assert.equal(A.G(saved), A.G(st)); assert(A.link.same(saved, st));
});

// Made by the version before harbors had to be armed: a harbor is shelled, and hits back.
const BEFORE = 'dIQhAAABNAABV8Af2kjwWEAQcCIAQBoLW04wgBcLxgAIsurW0tEBWEAFBnEqPCIEqEC9ECCC8EqRCREqEB1EAHBYEqNByEqJFVIaEEwGAFE4IaCGZIA6EILWChZAQjVhEaUIjWhkZEMjLhkY8QjKDkagMjQBEbMIjOBEbIMjYBkYkQjOiIaYMjPikYoIjGCIi4NELCog4ILDBhZUQLbChVsZmSTEJlCFJIaYwJGAuKCzsG0KipKsKmgtxJbAbcC2wRGTCzkJdAz';
test('a game goes on under the rules it was started with', () => {
  const g = A.link.unpack(BEFORE), st = g.final;
  assert(!g.changed); assert.equal(st.rules, 0); assert.equal(st.round, 9); assert.equal(st.players[1].name, 'Yuki');
  const again = plain(g.base), hits = g.log.flatMap((a) => { const target = a.t === 'attack' && A.find(again, a.target); return A.apply(again, a).filter((e) => target && target.type === 'harbor' && e.t === 'shot' && e.from === target.id); });
  assert(hits.length && hits.every((e) => e.dmg === 2), 'harbors hit back');
  assert(st.structs.every((s) => s.fresh === undefined && s.gun === undefined));
  const next = A.link.unpack(A.link.pack({ id: g.id, base: g.base, log: g.log }, st));
  assert(!next.changed); assert.deepStrictEqual(plain(next.final), plain(st));
  // New buildings there work at once, and harbors take no gun.
  st.players[st.cur].res = [90, 90, 90, 90, 90];
  A.apply(st, { t: 'build', type: 'tower', at: A.sites(st, st.cur, 'tower').find((t) => !A.buildingAt(st, t)) });
  assert.equal(st.structs.at(-1).fresh, undefined);
  assert.throws(() => A.apply(st, { t: 'arm', id: A.harbors(st, st.cur)[0].id }), /illegal/);
  // So do games saved in the browser before games remembered their rules.
  const saved = plain(st); delete saved.rules;
  assert(A.link.same(saved, st));
});

test('a link remembers how far the building work has come', () => {
  const st = A.newGame({ seed: 5, R: 4, players: [{ kind: 'human' }, { kind: 'human' }] }), G = A.G(st), free = (type) => G.tiles.find((t) => A.fits(G, type, t.i) && !A.buildingAt(st, t.i)).i;
  for (const [type, fresh, hp, more] of [['harbor', 3, 7, { gun: 0 }], ['harbor', 2, 9, { gun: 0 }], ['harbor', 1, 22, { gun: 0 }], ['factory', 2, 6, { on: true, run: 0 }], ['tower', 1, 10, { auto: true, fired: true }]])
    st.structs.push({ id: st.nextId++, p: 0, type, tile: free(type), hp, fresh, ...more });
  const g = A.link.unpack(A.link.pack({ id: 3, base: st, log: [] }, st));
  assert(!g.changed); assert.deepEqual(plain(g.final), plain(st));
});

test('a scrapped ship travels by link', () => {
  const st = A.newGame({ seed: 5, R: 4, players: [{ kind: 'human' }, { kind: 'human' }] }), base = plain(st), log = [{ t: 'scrap', id: st.ships[0].id }, { t: 'end' }];
  log.forEach((a) => A.apply(st, a)); assert.equal(st.ships.length, 1); assert.equal(st.players[0].res[1], 11);
  const g = A.link.unpack(A.link.pack({ id: 3, base, log }, st));
  assert(!g.changed); assert.deepEqual(g.log, log); assert.deepEqual(plain(g.final), plain(st));
});

test('shared links have no run of characters long enough for Messages to cut', () => {
  const { st, base, log } = sample(), code = A.link.pack({ id: 5, base, log }, st);
  for (const c of [code, 'b' + 'A'.repeat(700) + 'z']) {
    const link = A.link.airy(c);
    assert(link.split(/[^A-Za-z0-9]/).every((run) => run.length <= 100));
    assert.match(link, /^[\w-].*z$/);
    assert.equal(link.replaceAll('.', ''), c);
  }
  assert.deepStrictEqual(plain(A.link.unpack(A.link.airy(code))), plain(A.link.unpack(code)));
});

test('a new name, colour and language travel with the link', () => {
  const { st, base, log } = sample();
  Object.assign(st.players[1], { name: 'ゆき', color: 3, lang: 'ja' });
  const g = A.link.unpack(A.link.pack({ id: 5, base, log }, st));
  assert(!g.changed);
  for (const o of [g.base, g.final]) { const { name, color, lang } = o.players[1]; assert.deepEqual([name, color, lang], ['ゆき', 3, 'ja']); }
});
