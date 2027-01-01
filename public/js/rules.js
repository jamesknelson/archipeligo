/* Game rules. No drawing and no DOM: the UI, the AI and the tests all drive
 * the game through Archi.apply(state, action), which changes the state and
 * returns a list of events for the UI to animate.
 *
 * Where things stand:  ships on edges {e}, locks on vertices {v}, every other
 * structure in the middle of a tile {tile}. An edge holds one ship on the
 * surface and one Manta below it.
 */
(function () {
  const A = globalThis.Archi;

  // Costs are [kelp, scrap, oil, nanites, uranium]. "eats" is kelp per turn.
  //   under   sails beneath everything, out of sight
  //   sonar   finds Mantas this many edges away; also spots for the Mothership
  //   sea     cannot hit anything on land except a harbor
  //   far     range when a friendly spotter is within A.SPOT edges of the target
  //   arcs    fires over mountains
  //   wet     (also for towers) its shots go through water only, and round corners
  //   builds  can build and take apart; every job takes one of its shots
  //   from    not launched, but upgraded from one of these beside a harbor
  // dmg is keyed by ship type, or by the class of a structure. An upgraded ship
  // deals and takes what it did before, unless something else is written here.
  A.SHIPS = {
    skiff:      { cost: [0, 2, 0, 0, 0], eats: 1, hp: 4, move: 5, range: 1, min: 1, shots: 1, weapon: 'scrapgun', builds: true,
                  dmg: { skiff: 2, engineer: 2, gunboat: 1, support: 2, manta: 1, sentinel: 1, disrupter: 2, mothership: 1, leviathan: 1, harbor: 1, tower: 1, works: 1 } },
    engineer:   { cost: [0, 3, 2, 2, 0], from: 'skiff', eats: 1, hp: 5, move: 3, range: 0, min: 1, shots: 2, weapon: null, builds: true, dmg: {} },
    gunboat:    { cost: [0, 5, 0, 0, 0], eats: 2, hp: 8, move: 3, range: 2, min: 1, shots: 1, weapon: 'cannon',
                  dmg: { skiff: 4, engineer: 4, gunboat: 3, support: 3, manta: 3, sentinel: 2, disrupter: 4, mothership: 2, leviathan: 1, harbor: 2, tower: 1, works: 2 } },
    ironclad:   { cost: [0, 8, 0, 1, 0], from: 'gunboat', eats: 2, hp: 15, move: 2, range: 2, min: 1, shots: 1, weapon: 'cannon' },
    support:    { cost: [0, 3, 2, 1, 0], eats: 1, hp: 8, move: 4, range: 0, min: 1, shots: 0, weapon: null, heals: 2, reach: 2, dmg: {} },
    manta:      { cost: [0, 3, 3, 2, 0], eats: 1, hp: 6, move: 3, range: 2, min: 1, shots: 1, weapon: 'torpedo', wet: true, under: true, sonar: 3, sea: true,
                  dmg: { skiff: 2, engineer: 4, gunboat: 4, support: 4, manta: 3, sentinel: 2, disrupter: 2, mothership: 6, leviathan: 6, harbor: 3, tower: 3, works: 4 } },
    sentinel:   { cost: [0, 5, 3, 3, 0], eats: 2, hp: 10, move: 4, range: 2, min: 1, shots: 1, weapon: 'seeker', wet: true, sonar: 3, spots: true, sea: true,
                  dmg: { skiff: 4, engineer: 3, gunboat: 2, support: 3, manta: 6, sentinel: 3, disrupter: 3, mothership: 3, leviathan: 2, harbor: 2, tower: 2, works: 2 } },
    disrupter:  { cost: [0, 3, 4, 3, 0], eats: 2, hp: 7, move: 5, range: 1, min: 1, shots: 1, weapon: 'arc',
                  dmg: { skiff: 1, engineer: 2, gunboat: 2, support: 3, manta: 2, sentinel: 6, disrupter: 3, mothership: 8, leviathan: 8, harbor: 3, tower: 7, works: 6 } },
    mothership: { cost: [0, 7, 4, 5, 1], eats: 3, hp: 12, move: 2, range: 3, far: 7, min: 2, shots: 1, weapon: 'drone', arcs: true,
                  dmg: { skiff: 3, engineer: 4, gunboat: 4, support: 4, manta: 2, sentinel: 4, disrupter: 3, mothership: 4, leviathan: 5, harbor: 6, tower: 6, works: 5 } },
    leviathan:  { cost: [0, 9, 4, 4, 4], eats: 4, hp: 20, move: 2, range: 3, min: 1, shots: 2, weapon: 'laser', spots: true,
                  dmg: { skiff: 4, engineer: 6, gunboat: 7, support: 6, manta: 3, sentinel: 5, disrupter: 4, mothership: 6, leviathan: 5, harbor: 6, tower: 5, works: 5 } },
  };
  A.SHIP_TYPES = Object.keys(A.SHIPS);
  for (const t of A.SHIP_TYPES) {
    const { from } = A.SHIPS[t];
    if (!from) continue;
    A.SHIPS[t].dmg ||= A.SHIPS[from].dmg;
    for (const o of A.SHIP_TYPES) if (A.SHIPS[o].dmg?.[from]) A.SHIPS[o].dmg[t] ??= A.SHIPS[o].dmg[from];
  }
  /** What a ship of this type can be upgraded to, if anything. */
  A.upgradeOf = (type) => A.SHIP_TYPES.find((t) => A.SHIPS[t].from === type);
  /** Everything that went into it. */
  A.spent = (u) => { const X = A.spec(u); return X.from ? X.cost.map((c, r) => c + A.SHIPS[X.from].cost[r]) : X.cost; };
  A.SPOT = 3;

  // "hit" is what a tower does to any ship, and "land" what it does to any building. "expert" takes an Engineer.
  // "gap" is how many tiles have to lie between two harbors of the same player.
  // "turns" is how long it takes to build, where that is more than one.
  A.STRUCTS = {
    harbor:       { cost: [0, 10, 3, 0, 0], hp: 22, turns: 3, kind: 'harbor', income: [3, 1, 0, 0, 0], sonar: 2, heals: 3, gap: 2 },
    harvester:    { cost: [0, 3, 0, 0, 0], hp: 6, kind: 'works' },
    rig:          { cost: [0, 5, 0, 0, 0], hp: 8, kind: 'works' },
    factory:      { cost: [0, 7, 4, 0, 0], hp: 12, turns: 2, kind: 'works', uses: [0, 1, 1, 0, 0], makes: 3 },
    concentrator: { cost: [0, 5, 4, 4, 0], hp: 12, turns: 2, kind: 'works', expert: true, uses: [0, 0, 1, 1, 0], makes: 4 },
    tower:        { cost: [0, 5, 0, 0, 0], hp: 10, kind: 'tower', range: 2, hit: 3, weapon: 'torpedo', wet: true },
    laser:        { cost: [0, 5, 2, 3, 2], hp: 14, turns: 2, kind: 'tower', expert: true, range: 3, hit: 6, land: 4, weapon: 'laser' },
    locks:        { cost: [0, 4, 0, 1, 0], hp: 14, kind: 'tower' },
  };
  A.STRUCT_TYPES = Object.keys(A.STRUCTS);
  A.KINDS = ['harbor', 'tower', 'works'];

  // What a harbor can be armed with, one after the other. It then has one shot a round, like a tower.
  A.GUNS = [
    null,
    { cost: [0, 4, 2, 2, 0], range: 2, hit: 4, weapon: 'cannon' },
    { cost: [0, 4, 2, 3, 2], range: 3, hit: 6, land: 4, weapon: 'laser' },
  ];

  // Which rules a game goes by. It keeps the ones it was started with.
  //   0  harbors answer every attack with 2, cannot be armed, and new buildings work at once
  //   1  harbors have to be armed, and new buildings and guns are "fresh" and "fit"
  //      until their owner's next turn: under construction, and of no use yet
  //   2  the far side of a water tile is 2 edges away instead of 3, "wet" shots go round
  //      land and never over it, and whoever destroys something gets nothing for it
  //   3  nothing comes in and nobody eats in the first round, so that everybody
  //      begins their first turn with the same; big buildings take several turns
  A.RULES = 3;
  A.rulesOf = (st) => st.rules ?? 0;

  // Factories and concentrators get better the longer they run: one more a turn
  // after every RAMP turns, up to TOP. Being hit costs them a level.
  A.RAMP = 3;
  A.TOP = 3;
  A.level = (s) => 1 + Math.min(A.TOP - 1, Math.floor((s.run || 0) / A.RAMP));

  A.SIZES = { small: 4, medium: 5, large: 6, huge: 7 };

  let map = null, of = {};
  A.G = function (st) {
    const n = st.players.length, maps = A.mapsOf(st), old = A.rulesOf(st) < 2;
    if (st.seed !== of.seed || st.R !== of.R || n !== of.n || maps !== of.maps || old !== of.old) {
      map = A.board(st.seed, st.R, n, maps); of = { seed: st.seed, R: st.R, n, maps, old };
      // Whatever is worked out from distances is kept on the map, so each way of measuring has its own.
      if (old) map = map.before ||= { ...map, old, sight: new Map(), far: null, cover: null };
    }
    return map;
  };
  A.isShip = (u) => u.e !== undefined;
  const bare = A.STRUCTS.harbor, before = { ...bare, range: 2, ret: 2, weapon: 'cannon' };
  const armed = A.GUNS.map((gun, n) => ({ ...bare, ...gun, cost: bare.cost.map((c, r) => A.GUNS.slice(1, n + 1).reduce((sum, g) => sum + g.cost[r], c)) }));
  /** The table entry for something on the map. A harbor's includes its gun. */
  A.spec = (u) => (A.isShip(u) ? A.SHIPS[u.type] : u.type !== 'harbor' ? A.STRUCTS[u.type] : u.gun === undefined ? before : armed[u.gun]);
  /** How many turns a building takes. In a game that goes by the older rules, everything takes one. */
  A.turnsOf = (st, type) => (A.rulesOf(st) > 2 && A.STRUCTS[type].turns) || 1;
  /** Which part of the work on a building is under way, counted from 0, and how many there are. */
  A.stage = (u) => { const of = A.STRUCTS[u.type].turns || 1; return { at: u.fresh > 0 && u.fresh !== true ? of - u.fresh : of - 1, of }; };
  /** The hull something can have now: a building's grows with every turn of work on it. */
  A.maxHp = (u) => { const { hp } = A.spec(u); if (A.isShip(u) || !u.fresh) return hp; const { at, of } = A.stage(u); return Math.round((hp * (at + 1)) / of); };
  A.find = (st, id) => st.ships.find((s) => s.id === id) || st.structs.find((s) => s.id === id);

  A.newGame = function ({ seed, R, players }) {
    const st = {
      v: 4, seed, R, maps: A.MAPS, rules: A.RULES, cur: 0, round: 1, nextId: 1, winner: -1,
      ships: [], structs: [],
      players: players.map((p, i) => ({
        name: p.name || '', kind: p.kind, level: p.level ?? 1, lang: p.lang || 'en',
        color: p.color ?? i, alive: true, kills: 0, lost: 0, hunger: 0,
        res: [5, 10, 0, 0, 0],
      })),
    };
    const G = A.G(st);
    G.starts.forEach((tile, p) => {
      st.structs.push(makeStruct(st, p, 'harbor', tile, true));
      st.ships.push(makeShip(st, p, 'skiff', G.slips[p], true));
    });
    return st;
  };

  function makeShip(st, p, type, e, ready) {
    const S = A.SHIPS[type];
    return { id: st.nextId++, p, type, e, hp: S.hp, mp: ready ? S.move : 0, shots: ready ? S.shots : 0, up: false };
  }
  function makeStruct(st, p, type, at, ready) {
    const T = A.STRUCTS[type], s = { id: st.nextId++, p, type, [type === 'locks' ? 'v' : 'tile']: at, hp: T.hp };
    // Like a new ship, a new tower is not ready until its owner's next turn.
    if (T.hit) Object.assign(s, { auto: true, fired: true });
    if (T.uses) Object.assign(s, { on: true, run: 0 });
    if (A.rulesOf(st)) {
      if (type === 'harbor') s.gun = 0;
      // The turns of work left. Under the older rules there was only ever one.
      if (!ready) { s.fresh = A.rulesOf(st) < 3 || A.turnsOf(st, type); s.hp = A.maxHp(s); }
    }
    return s;
  }

  /* ---------- queries ---------- */

  const under = (s) => !!A.SHIPS[s.type].under;
  /** The ship on an edge: on the surface, or below it. */
  A.shipAt = (st, e, below = false) => st.ships.find((s) => s.e === e && under(s) === below);
  A.locksAt = (st, v) => st.structs.find((s) => s.v === v);
  A.buildingAt = (st, tile) => st.structs.find((s) => s.tile === tile);
  A.canPay = (st, p, cost) => cost.every((c, i) => st.players[p].res[i] >= c);
  A.harbors = (st, p) => st.structs.filter((s) => s.p === p && s.type === 'harbor');
  /** Those that are finished: only they can launch ships and build around themselves. */
  A.ports = (st, p) => A.harbors(st, p).filter((s) => !s.fresh);
  /** The next gun for this harbor, unless it has them all or is being worked on. */
  A.nextGun = (s) => (s.type === 'harbor' && s.gun !== undefined && !s.fresh && !s.fit && A.GUNS[s.gun + 1]) || null;

  /** What a building brings in at the start of each turn. */
  A.yieldOf = function (G, s) {
    const res = s.tile !== undefined ? G.tiles[s.tile].res : null;
    if (s.type === 'harvester') return [res[0], res[1], 0, 0, 0];
    if (s.type === 'rig') return [0, 0, res[2], 0, 0];
    return A.STRUCTS[s.type].income;
  };
  /** Whatever is finished by the start of p's next turn, and so brings something in then. */
  const earning = (st, p) => st.structs.filter((s) => s.p === p && !(s.fresh > 1) && A.yieldOf(A.G(st), s)?.some(Boolean));
  A.income = function (st, p) {
    const G = A.G(st), sum = [0, 0, 0, 0, 0];
    for (const s of earning(st, p)) A.yieldOf(G, s).forEach((n, r) => (sum[r] += n));
    return sum;
  };
  A.appetite = (st, p) => st.ships.reduce((n, s) => n + (s.p === p ? A.SHIPS[s.type].eats : 0), 0);

  /** Factories, then concentrators, turn what is in store into something better. */
  function runWorks(st, p, res) {
    const list = [];
    for (const type of ['factory', 'concentrator']) for (const s of st.structs) {
      const T = A.STRUCTS[type];
      if (s.p !== p || s.type !== type || !s.on || s.fresh || T.uses.some((n, r) => res[r] < n)) continue;
      const n = A.level(s);
      T.uses.forEach((u, r) => (res[r] -= u));
      res[T.makes] += n;
      list.push({ s, r: T.makes, n });
    }
    return list;
  }

  /** How the stores will have changed when your next turn starts, if you ended this one now. */
  A.forecast = function (st, p) {
    const was = st.players[p].res, res = was.slice(), inc = A.income(st, p);
    runWorks(st, p, res);
    return res.map((n, r) => n - was[r] + inc[r] - (r === 0 ? A.appetite(st, p) : 0));
  };

  /** Can player p see this unit? Only Mantas hide, until they fire or something
   *  with sonar comes close. "moved" tries one of p's ships somewhere else. */
  A.sees = function (st, p, u, moved) {
    if (u.p === p || !A.isShip(u) || !under(u) || u.up) return true;
    const G = A.G(st);
    return st.ships.some((s) => s.p === p && A.SHIPS[s.type].sonar && A.shotDist(G, moved && moved.id === s.id ? moved : s, u) <= A.SHIPS[s.type].sonar)
      || st.structs.some((s) => s.p === p && !s.fresh && A.STRUCTS[s.type].sonar && A.shotDist(G, s, u) <= A.STRUCTS[s.type].sonar);
  };

  /** Edges a ship can sail to. Map edge -> {d, prev, via, stop}. Friendly ships
   *  can be passed but not landed on. Enemy ships block the way, though not for
   *  Mantas; enemy locks close their corner to everybody. */
  A.reach = function (st, ship, limit = ship.mp) {
    const G = A.G(st), low = under(ship);
    const ships = new Map(st.ships.filter((s) => under(s) === low).map((s) => [s.e, s]));
    const shut = new Set(st.structs.filter((s) => s.type === 'locks' && s.p !== ship.p && !s.fresh).map((s) => s.v));
    const seen = new Map([[ship.e, { d: 0, prev: -1, via: -1, stop: false }]]);
    const queue = [ship.e];
    for (let h = 0; h < queue.length; h++) {
      const e = G.edges[queue[h]], d = seen.get(e.i).d;
      if (d >= limit) continue;
      for (const v of [e.a, e.b]) {
        if (shut.has(v)) continue;
        for (const f of G.verts[v].e) {
          if (seen.has(f) || !G.edges[f].nav) continue;
          const other = ships.get(f);
          if (other && other.p !== ship.p && !low) continue;
          seen.set(f, { d: d + 1, prev: e.i, via: v, stop: !other });
          queue.push(f);
        }
      }
    }
    return seen;
  };

  /** The same water as A.reach, without the way there: for the computer, which asks all the time.
   *  "list" has the edges, nearest first, "d" how far each one is, and "stop" whether there is room to stop. */
  A.waters = function (st, ship, limit = ship.mp) {
    const G = A.G(st), n = G.edges.length, low = under(ship), there = new Uint8Array(n), shut = new Uint8Array(G.verts.length);
    const d = new Uint8Array(n).fill(255), stop = new Uint8Array(n), list = [ship.e];
    for (const s of st.ships) if (under(s) === low) there[s.e] = s.p === ship.p || low ? 1 : 2;
    for (const s of st.structs) if (s.type === 'locks' && s.p !== ship.p && !s.fresh) shut[s.v] = 1;
    d[ship.e] = 0;
    for (let h = 0; h < list.length; h++) {
      const e = G.edges[list[h]], far = d[e.i] + 1;
      if (far > limit) break;
      for (let k = 0; k < 2; k++) {
        const v = k ? e.b : e.a;
        if (shut[v]) continue;
        for (const f of G.verts[v].e) {
          if (d[f] !== 255 || !G.edges[f].nav || there[f] === 2) continue;
          d[f] = far; stop[f] = there[f] ? 0 : 1;
          list.push(f);
        }
      }
    }
    return { list, d, stop };
  };

  /* ---------- gunnery ---------- */

  const corners = (G, u) => (u.e !== undefined ? G.ends[u.e] : u.v !== undefined ? [u.v] : G.tiles[u.tile].v);
  const spot = (G, u) => (u.e !== undefined ? G.edges[u.e] : u.v !== undefined ? G.verts[u.v] : G.tiles[u.tile]);
  /** One number for each of those places. */
  const spotId = (G, u) => (u.e !== undefined ? u.e : G.edges.length + (u.v !== undefined ? u.v : G.verts.length + u.tile));

  const sides = (G, u) => (u.e !== undefined ? [u.e] : u.v !== undefined ? G.verts[u.v].e : G.tiles[u.tile].e);

  /** Distance in edges between two things. Touching = 1, and straight across a water tile = 2.
   *  wet: only through water. It never changes, and is asked for all the time, so every answer is kept. */
  A.shotDist = function (G, from, to, wet) {
    const n = G.edges.length + G.verts.length + G.tiles.length, known = (G.far ||= [new Uint8Array(n * n), new Uint8Array(n * n)])[wet ? 1 : 0];
    return (known[spotId(G, from) * n + spotId(G, to)] ||= measure(G, from, to, wet));
  };
  function measure(G, from, to, wet) {
    const dist = wet ? G.wdist : G.vdist;
    let d = 254;
    for (const a of corners(G, from)) for (const b of corners(G, to)) d = Math.min(d, dist(a, b));
    // Along the edges it would be 3.
    if (d === 2 && !G.old) { const far = sides(G, to); if (sides(G, from).some((e) => G.across[e].some((f) => far.includes(f)))) return 2; }
    return d + 1;
  }

  /** Is the straight line clear? Mountains stop direct fire, and any land stops
   *  a torpedo. The tiles the two ends stand on do not count. */
  A.clear = function (G, from, to, torpedo) {
    const key = (spotId(G, from) * 4096 + spotId(G, to)) * 2 + (torpedo ? 1 : 0);
    let ok = G.sight.get(key);
    if (ok !== undefined) return ok;
    const a = spot(G, from), b = spot(G, to);
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    ok = !G.tiles.some((t) => {
      if (!(torpedo ? t.land : t.mount) || t.i === from.tile || t.i === to.tile) return false;
      const k = len ? Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.y - a.y) * dy) / len)) : 0;
      // A ship on the tile's own shoreline is 0.87 away and may fire along it.
      return Math.hypot(a.x + dx * k - t.x, a.y + dy * k - t.y) < 0.7;
    });
    G.sight.set(key, ok);
    return ok;
  };

  /** Does anything stop this weapon on the way to something in range? */
  A.open = (G, S, from, to) => S.arcs || (S.wet && !G.old ? A.shotDist(G, from, to, true) <= S.range : A.clear(G, from, to, S.weapon === 'torpedo'));

  /** The corners a wet shot turns at. None if it can go straight. */
  A.course = function (G, from, to) {
    if (A.clear(G, from, to, true)) return [];
    let best = null;
    for (const a of corners(G, from)) for (const b of corners(G, to)) if (!best || G.wdist(a, b) < G.wdist(...best)) best = [a, b];
    const list = [best[0]];
    if (G.wdist(...best) > 3) return [];
    while (list.at(-1) !== best[1]) list.push(G.verts[list.at(-1)].n.find((v) => G.wdist(v, best[1]) < G.wdist(list.at(-1), best[1]) && G.wdist(v, list.at(-1)) === 1));
    return list;
  };

  /** Damage one shot does. Zero when this weapon cannot touch that target at all. */
  A.damage = function (G, u, target) {
    if (!A.isShip(u)) return A.spec(u)[A.isShip(target) ? 'hit' : 'land'] || 0;
    const S = A.SHIPS[u.type];
    if (A.isShip(target)) return S.dmg[target.type] || 0;
    if (S.sea && target.type !== 'harbor' && target.tile !== undefined && G.tiles[target.tile].land) return 0;
    return S.dmg[A.STRUCTS[target.type].kind] || 0;
  };

  /** Is a friendly Sentinel or Leviathan close enough to guide drones in? */
  A.spotted = (st, u, target) => st.ships.some((s) => s.p === u.p && s.id !== u.id && A.SHIPS[s.type].spots && A.shotDist(A.G(st), s, target) <= A.SPOT);

  /** 'ok', 'far', 'blocked' or 'never', for a ship firing from edge e or a tower from where it stands. */
  A.aimAt = function (st, u, target, e = u.e) {
    const G = A.G(st), S = A.spec(u), from = A.isShip(u) ? { id: u.id, e } : u;
    if (!A.damage(G, u, target)) return 'never';
    if (!A.sees(st, u.p, target, from)) return 'never';
    const d = A.shotDist(G, from, target);
    if (d < (S.min || 1) || d > (S.far || S.range)) return 'far';
    if (d > S.range && !A.spotted(st, u, target)) return 'far';
    return A.open(G, S, from, target) ? 'ok' : 'blocked';
  };

  /** Damage the target would deal back if it survives. Nobody answers a Manta they cannot see, or a tower.
   *  Buildings do not answer at all, except for harbors under the first rules: see A.watching. */
  A.returnFire = function (st, u, target, e = u.e) {
    if (!A.isShip(u)) return 0;
    const G = A.G(st), me = { ...u, e };
    if (!A.sees(st, target.p, me)) return 0;
    if (!A.isShip(target)) {
      const T = A.spec(target);
      return T.ret && A.shotDist(G, me, target) <= T.range && A.clear(G, me, target) ? T.ret : 0;
    }
    if (A.aimAt(st, target, me) !== 'ok') return 0;
    return Math.ceil(A.damage(G, target, me) / 2);
  };

  A.preview = function (st, u, target, e = u.e) {
    const deal = Math.min(A.damage(A.G(st), u, target), target.hp);
    const kill = deal >= target.hp;
    // Loaded towers join in, unless this shot destroys them.
    const sum = A.isShip(u) ? A.watching(st, u, e).reduce((n, w) => n + (kill && w.id === target.id ? 0 : A.damage(A.G(st), w, u)), 0) : 0;
    return { deal, kill, take: (kill ? 0 : A.returnFire(st, u, target, e)) + sum };
  };

  /** Everything a ship or a loaded gun on land could fire at. */
  A.targets = function (st, u, e = u.e, want = 'ok') {
    if (A.isShip(u) ? !u.shots : u.fired !== false) return [];
    return [...st.ships, ...st.structs].filter((t) => t.p !== u.p && A.aimAt(st, u, t, e) === want);
  };

  /** The enemy towers and harbor guns that would fire at this ship if it stopped at e, or shot at something from there. */
  A.watching = (st, ship, e = ship.e) => st.structs.filter((w) => w.p !== ship.p && w.auto && !w.fired && A.aimAt(st, w, { ...ship, e }) === 'ok');

  /* ---------- where things can be built ---------- */

  /** Does the ground suit this structure, ignoring who is nearby? i is a vertex for locks, else a tile. */
  A.fits = function (G, type, i) {
    if (type === 'locks') return G.verts[i].pass;
    const t = G.tiles[i];
    if (type === 'harvester') return !!(t.res[0] || t.res[1]);
    if (type === 'rig') return !!t.res[2];
    if (type === 'concentrator') return !!t.res[4];
    if (!t.land || t.mount) return false;
    return (type !== 'harbor' && type !== 'tower') || t.e.some((e) => G.edges[e].nav);
  };

  /** Can this ship still do a job this turn, of building "type" if given? */
  const handy = (k, type) => k.shots > 0 && A.SHIPS[k.type].builds && !(type && A.STRUCTS[type].expert && k.type !== 'engineer');
  /** Who could work on a structure, or a place for one. First those that have
   *  sailed already, then Skiffs, so that the most is left to do for the others. */
  const crews = (st, p, s, type) => st.ships.filter((k) => k.p === p && handy(k, type) && A.touches(A.G(st), k, s))
    .sort((a, b) => (a.mp > 0) - (b.mp > 0) || (a.type !== 'skiff') - (b.type !== 'skiff') || a.mp - b.mp || a.id - b.id);
  A.tended = (st, s) => crews(st, s.p, s).length > 0;
  /** The ship that would have to do the work, or nothing if a harbor can do it. */
  A.crew = function (st, p, at, type) {
    const G = A.G(st), locks = type === 'locks', near = !A.STRUCTS[type].expert && A.ports(st, p).some((w) => (locks ? G.tiles[w.tile].v : G.tiles[w.tile].n).includes(at));
    return near && (locks || !A.buildingAt(st, at)) ? undefined : crews(st, p, { [locks ? 'v' : 'tile']: at }, type)[0];
  };
  const work = (k) => { k.shots--; k.mp = 0; };
  A.touches = (G, ship, s) => (s.v !== undefined ? corners(G, ship).includes(s.v) : G.edges[ship.e].t.includes(s.tile));

  /** Is this too close to another of p's harbors for a new one? Packed together they are too hard to beat. */
  A.crowded = (st, p, tile) => A.harbors(st, p).some((w) => A.tileDist(A.G(st), w.tile, tile) <= A.STRUCTS.harbor.gap);

  /** Places that can be built on: beside a finished harbor, or beside a Skiff or Engineer.
   *  These can also turn one of your own finished buildings into another. */
  A.sites = function (st, p, type) {
    const G = A.G(st), tiles = new Set(), verts = new Set(), out = [];
    if (!A.STRUCTS[type].expert) for (const s of A.ports(st, p)) {
      G.tiles[s.tile].n.forEach((n) => n >= 0 && tiles.add(n));
      G.tiles[s.tile].v.forEach((v) => verts.add(v));
    }
    for (const s of st.ships) if (s.p === p && handy(s, type)) {
      G.edges[s.e].t.forEach((t) => tiles.add(t));
      corners(G, s).forEach((v) => verts.add(v));
    }
    if (type === 'locks') return [...verts].filter((v) => A.fits(G, type, v) && !A.locksAt(st, v));
    for (const t of tiles) {
      if (!A.fits(G, type, t) || (type === 'harbor' && A.crowded(st, p, t))) continue;
      const old = A.buildingAt(st, t);
      if (!old || (old.p === p && !old.fresh && old.type !== type && old.type !== 'harbor' && crews(st, p, old, type).length)) out.push(t);
    }
    return out;
  };
  /** Is this ship beside one of its own finished harbors? */
  A.docked = (st, s) => A.ports(st, s.p).some((w) => A.G(st).tiles[w.tile].e.includes(s.e));
  /** Can this be taken apart? Harbors never can. Ships can beside a harbor, though not once they have fired
   *  or worked: like an upgrade, it takes their turn. */
  A.canScrap = (st, s) => (A.isShip(s) ? (s.shots > 0 || !A.SHIPS[s.type].shots) && A.docked(st, s) : s.type !== 'harbor' && A.tended(st, s));
  A.salvage = (u) => A.spent(u).map((c) => Math.floor(c / 2));

  /** Edges beside a finished harbor where a ship can be launched, or where one lies that can be turned into it. */
  A.berths = function (st, p, type) {
    const G = A.G(st), out = new Set(), { under: low = false, from } = (type && A.SHIPS[type]) || {};
    for (const s of A.ports(st, p)) for (const e of G.tiles[s.tile].e) {
      const there = A.shipAt(st, e, low);
      if (from ? there && there.p === p && there.type === from && there.shots : G.edges[e].nav && !there) out.add(e);
    }
    return [...out];
  };

  /* ---------- actions ---------- */

  const pay = (st, cost) => cost.forEach((c, i) => (st.players[st.cur].res[i] -= c));

  /** by = -1 when nobody gets the credit. */
  function hit(st, target, dmg, by, ev) {
    target.hp -= dmg;
    if (target.run) target.run = Math.max(0, target.run - A.RAMP);
    if (target.hp > 0) return;
    const isShip = A.isShip(target), list = isShip ? st.ships : st.structs;
    list.splice(list.indexOf(target), 1);
    // The wreck goes to the bottom with everything in it.
    const loot = by < 0 || A.rulesOf(st) > 1 ? [] : A.salvage(target);
    loot.forEach((n, i) => (st.players[by].res[i] += n));
    if (by >= 0) st.players[by].kills++;
    st.players[target.p].lost++;
    ev.push({ t: 'destroy', id: target.id, kind: target.type, isShip, p: target.p, by, loot });
    if (target.type !== 'harbor') return;
    const left = A.harbors(st, target.p).length;
    if (left) { ev.push({ t: 'harborLost', p: target.p, left }); return; }
    // The last harbor is gone: that player's whole side goes down with it.
    st.players[target.p].alive = false;
    const gone = [...st.ships, ...st.structs].filter((u) => u.p === target.p).map((u) => u.id);
    st.ships = st.ships.filter((s) => s.p !== target.p);
    st.structs = st.structs.filter((s) => s.p !== target.p);
    ev.push({ t: 'out', p: target.p, gone });
    const alive = st.players.map((q, i) => (q.alive ? i : -1)).filter((i) => i >= 0);
    if (alive.length === 1) { st.winner = alive[0]; ev.push({ t: 'win', p: st.winner }); }
  }

  /** A tower or harbor gun lets fly by itself. That was its shot until its owner's next turn. */
  function volley(st, w, target, ev) {
    const dmg = Math.min(A.damage(A.G(st), w, target), target.hp);
    w.fired = true;
    ev.push({ t: 'shot', from: w.id, to: target.id, weapon: A.spec(w).weapon, dmg, hp: target.hp - dmg });
    hit(st, target, dmg, w.p, ev);
  }

  const need = (ok, why) => { if (!ok) throw new Error('illegal: ' + why); };
  const mineOf = (st, id) => st.structs.find((s) => s.id === id && s.p === st.cur);

  const ACTIONS = {
    move(st, a, ev) {
      const s = st.ships.find((s) => s.id === a.ship);
      need(s && s.p === st.cur, 'not your ship');
      const map = A.reach(st, s), to = map.get(a.to);
      need(to && to.stop, 'cannot reach');
      const path = [];
      for (let e = a.to; e !== -1; e = map.get(e).prev) path.unshift({ e, via: map.get(e).via });
      s.e = a.to;
      s.mp -= to.d;
      ev.push({ t: 'move', id: s.id, path });
      for (const w of A.watching(st, s)) if (s.hp > 0) volley(st, w, s, ev);
    },
    /** "ship" may also be a tower, or a harbor with a gun. */
    attack(st, a, ev) {
      const s = A.find(st, a.ship);
      need(s && s.p === st.cur, 'not yours');
      const target = A.targets(st, s).find((t) => t.id === a.target);
      need(target, 'no shot');
      const pre = A.preview(st, s, target), ship = A.isShip(s), reply = pre.kill ? 0 : A.returnFire(st, s, target);
      // Whoever has not found a Manta by now is taken by surprise.
      const guns = ship ? A.watching(st, s) : [];
      if (ship) { s.shots--; s.mp = 0; if (under(s)) s.up = true; } else s.fired = true;
      ev.push({ t: 'shot', from: s.id, to: target.id, weapon: A.spec(s).weapon, dmg: pre.deal, hp: target.hp - pre.deal });
      hit(st, target, pre.deal, s.p, ev);
      if (reply && st.winner < 0) {
        const dmg = Math.min(reply, s.hp);
        ev.push({ t: 'shot', from: target.id, to: s.id, weapon: A.spec(target).weapon, dmg, hp: s.hp - dmg });
        hit(st, s, dmg, target.p, ev);
      }
      for (const w of guns) if (s.hp > 0 && st.winner < 0 && st.structs.includes(w)) volley(st, w, s, ev);
    },
    build(st, a, ev) {
      const T = A.STRUCTS[a.type];
      need(T && A.canPay(st, st.cur, T.cost), 'cannot pay');
      need(A.sites(st, st.cur, a.type).includes(a.at), 'bad site');
      pay(st, T.cost);
      const old = a.type !== 'locks' && A.buildingAt(st, a.at), crew = A.crew(st, st.cur, a.at, a.type);
      if (crew) work(crew);
      if (old) takeApart(st, old, ev);
      const s = makeStruct(st, st.cur, a.type, a.at);
      st.structs.push(s);
      ev.push({ t: 'build', id: s.id, type: a.type });
    },
    /** Take one of your own buildings apart, or a ship in harbor. */
    scrap(st, a, ev) {
      const s = A.find(st, a.id);
      need(s && s.p === st.cur && A.canScrap(st, s), 'cannot take apart');
      if (!A.isShip(s)) work(crews(st, st.cur, s)[0]);
      takeApart(st, s, ev);
    },
    /** Give a harbor its first gun, or a better one. The harbor goes on working meanwhile. */
    arm(st, a, ev) {
      const s = mineOf(st, a.id), gun = s && A.nextGun(s);
      need(gun, 'cannot arm');
      need(A.canPay(st, st.cur, gun.cost), 'cannot pay');
      pay(st, gun.cost);
      s.gun++;
      s.auto ??= true;
      s.fired = s.fit = true;
      ev.push({ t: 'arm', id: s.id });
    },
    /** Guns on land: automatic or manual. Factories and concentrators: on or off. */
    mode(st, a, ev) {
      const s = mineOf(st, a.id);
      need(s && (s.auto !== undefined || s.on !== undefined), 'has no modes');
      if (s.auto !== undefined) s.auto = !s.auto; else s.on = !s.on;
      ev.push({ t: 'mode', id: s.id });
    },
    launch(st, a, ev) {
      const S = A.SHIPS[a.type];
      need(S && A.canPay(st, st.cur, S.cost), 'cannot pay');
      need(A.berths(st, st.cur, a.type).includes(a.e), 'bad berth');
      pay(st, S.cost);
      let s = S.from && A.shipAt(st, a.e);
      // Damage stays, and so does the number.
      if (s) Object.assign(s, { type: a.type, hp: Math.max(1, s.hp + S.hp - A.maxHp(s)), mp: 0, shots: 0 });
      else st.ships.push((s = makeShip(st, st.cur, a.type, a.e, false)));
      ev.push({ t: 'launch', id: s.id, type: a.type });
    },
    end(st, a, ev) {
      const me = st.cur;
      const made = runWorks(st, me, st.players[me].res);
      for (const m of made) m.s.run = Math.min(A.RAMP * (A.TOP - 1), m.s.run + 1);
      if (made.length) ev.push({ t: 'works', p: me, list: made.map(({ s, r, n }) => ({ id: s.id, r, n })) });
      do {
        st.cur = (st.cur + 1) % st.players.length;
        if (st.cur === 0) st.round++;
      } while (!st.players[st.cur].alive);
      startTurn(st, ev);
    },
  };

  function takeApart(st, s, ev) {
    const back = A.salvage(s), list = A.isShip(s) ? st.ships : st.structs;
    list.splice(list.indexOf(s), 1);
    back.forEach((n, i) => (st.players[s.p].res[i] += n));
    ev.push({ t: 'scrapped', id: s.id, back });
  }

  function startTurn(st, ev) {
    const G = A.G(st), p = st.cur, P = st.players[p];
    ev.push({ t: 'turn', p });
    // Whoever goes first starts with nothing but their stores, and so does everybody else.
    const first = st.round === 1 && A.rulesOf(st) > 2;
    if (!first) {
      const gain = A.income(st, p);
      gain.forEach((n, i) => (P.res[i] += n));
      ev.push({ t: 'income', p, gain, from: earning(st, p).map((s) => ({ id: s.id, y: A.yieldOf(G, s) })) });
    }
    // Building work goes on, or is finished. Damage done so far stays.
    const grown = [];
    for (const s of st.structs) {
      if (s.p !== p) continue;
      delete s.fit;
      if (!s.fresh) continue;
      const had = A.maxHp(s);
      if (s.fresh > 1) s.fresh--; else delete s.fresh;
      s.hp += A.maxHp(s) - had;
      grown.push({ id: s.id });
    }
    if (grown.length) ev.push({ t: 'grown', list: grown });

    // Everybody eats. Each hungry turn in a row bites one hull deeper.
    const eats = first ? 0 : A.appetite(st, p), fed = P.res[0] >= eats;
    P.res[0] = Math.max(0, P.res[0] - eats);
    P.hunger = fed ? 0 : P.hunger + 1;
    const mine = st.ships.filter((s) => s.p === p);
    if (!fed) {
      ev.push({ t: 'hunger', p, n: P.hunger, list: mine.map((s) => ({ id: s.id, hp: Math.max(0, s.hp - P.hunger) })) });
      for (const s of mine) hit(st, s, P.hunger, -1, ev);
    }
    const healed = [];
    for (const s of st.structs) {
      if (s.p !== p) continue;
      if (s.fired && !s.fresh) s.fired = false;
      if (s.hp < A.maxHp(s)) { s.hp++; healed.push({ id: s.id, n: 1, hp: s.hp }); }
    }
    const docks = new Set(A.ports(st, p).flatMap((w) => G.tiles[w.tile].e)), helpers = st.ships.filter((s) => s.p === p && A.SHIPS[s.type].heals);
    for (const s of st.ships) {
      if (s.p !== p) continue;
      const S = A.SHIPS[s.type];
      s.mp = S.move;
      s.shots = S.shots;
      s.up = false;
      // The best help at hand, not the sum of it.
      const help = Math.max(docks.has(s.e) ? A.STRUCTS.harbor.heals : 0, ...helpers.map((h) => (h !== s && A.shotDist(G, h, s) <= A.SHIPS[h.type].reach ? A.SHIPS[h.type].heals : 0)), 0);
      const n = Math.min(help, S.hp - s.hp);
      if (fed && n > 0) { s.hp += n; healed.push({ id: s.id, n, hp: s.hp }); }
    }
    if (healed.length) ev.push({ t: 'repair', list: healed });
  }

  A.apply = function (st, action) {
    if (st.winner >= 0) throw new Error('illegal: game over');
    const ev = [];
    need(ACTIONS[action.t], 'no such action');
    ACTIONS[action.t](st, action, ev);
    return ev;
  };
})();
