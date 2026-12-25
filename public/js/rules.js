/* Game rules. No drawing and no DOM: the UI, the AI and the tests all drive
 * the game through Archi.apply(state, action), which changes the state and
 * returns a list of events for the UI to animate.
 *
 * Where things stand:  ships on edges {e}, forts on vertices {v}, every other
 * structure in the middle of a tile {tile}.
 */
(function () {
  const A = globalThis.Archi;

  // Costs are [kelp, oil, iron, uranium]. "eats" is kelp per turn. "slips" sails
  // under enemy ships; "arcs" fires over mountains.
  // dmg is keyed by target; "s" is any structure.
  A.SHIPS = {
    skiff:     { cost: [0, 1, 1, 0], eats: 1, hp: 4,  move: 5, range: 1, min: 1, weapon: 'scrap',
                 dmg: { skiff: 2, lancer: 1, manta: 1, bombard: 3, spectre: 1, leviathan: 1, s: 1 } },
    lancer:    { cost: [0, 1, 3, 0], eats: 1, hp: 8,  move: 3, range: 2, min: 1, weapon: 'cannon',
                 dmg: { skiff: 4, lancer: 3, manta: 5, bombard: 4, spectre: 4, leviathan: 2, s: 2 } },
    manta:     { cost: [0, 3, 2, 0], eats: 1, hp: 6,  move: 3, range: 2, min: 1, weapon: 'torpedo', slips: true,
                 dmg: { skiff: 2, lancer: 2, manta: 3, bombard: 4, spectre: 3, leviathan: 6, s: 2 } },
    bombard:   { cost: [0, 3, 4, 0], eats: 2, hp: 6,  move: 2, range: 3, min: 2, weapon: 'mortar', arcs: true,
                 dmg: { skiff: 1, lancer: 2, manta: 1, bombard: 3, spectre: 2, leviathan: 3, s: 6 } },
    spectre:   { cost: [0, 3, 4, 1], eats: 2, hp: 9,  move: 4, range: 3, min: 1, weapon: 'rail',
                 dmg: { skiff: 3, lancer: 4, manta: 3, bombard: 5, spectre: 4, leviathan: 5, s: 4 } },
    leviathan: { cost: [0, 3, 7, 2], eats: 3, hp: 18, move: 2, range: 2, min: 1, weapon: 'reactor',
                 dmg: { skiff: 4, lancer: 6, manta: 3, bombard: 6, spectre: 6, leviathan: 5, s: 6 } },
  };
  A.SHIP_TYPES = Object.keys(A.SHIPS);

  A.STRUCTS = {
    harvester: { cost: [0, 1, 3, 0], hp: 5 },
    port:      { cost: [0, 5, 10, 0], hp: 20, range: 2, ret: 2, income: [2, 1, 1, 0] },
    tower:     { cost: [0, 2, 4, 0], hp: 10, range: 2, ret: 2, auto: 3 },
    fort:      { cost: [0, 0, 4, 1], hp: 14, range: 1, ret: 2 },
  };
  A.STRUCT_TYPES = Object.keys(A.STRUCTS);
  A.UPGRADE = { cost: [0, 0, 5, 0], hp: 9 };   // harvester -> deep harvester

  A.SIZES = { small: 4, medium: 5, large: 6, huge: 7 };
  A.TRADE = 3;                                    // give this many of one good for one of another
  A.TRADABLE = [0, 1, 2];                         // uranium is not for sale

  A.G = (st) => A.board(st.seed, st.R, st.players.length, st.v < 3);
  A.isShip = (u) => u.e !== undefined;
  A.spec = (u) => (A.isShip(u) ? A.SHIPS : A.STRUCTS)[u.type];
  A.maxHp = (u) => (u.deep ? A.UPGRADE.hp : A.spec(u).hp);

  A.newGame = function ({ seed, R, players }) {
    const st = {
      v: 3, seed, R, cur: 0, round: 1, nextId: 1, winner: -1,
      ships: [], structs: [],
      players: players.map((p, i) => ({
        name: p.name || '', kind: p.kind, level: p.level ?? 1, lang: p.lang || 'en',
        color: p.color ?? i, alive: true, kills: 0, lost: 0, hunger: 0,
        // Third and fourth seats get a little extra to make up for moving later.
        res: [5, 5 + (i > 1), 10 + (i > 1), 0],
      })),
    };
    const G = A.G(st);
    G.starts.forEach((tile, p) => {
      st.structs.push({ id: st.nextId++, p, type: 'port', tile, hp: A.STRUCTS.port.hp });
      st.ships.push(makeShip(st, p, 'skiff', G.tiles[tile].e.find((e) => G.edges[e].nav), true));
    });
    return st;
  };

  function makeShip(st, p, type, e, ready) {
    const S = A.SHIPS[type];
    return { id: st.nextId++, p, type, e, hp: S.hp, mp: ready ? S.move : 0, fired: !ready };
  }

  /* ---------- queries ---------- */

  A.shipAt = (st, e) => st.ships.find((s) => s.e === e);
  A.fortAt = (st, v) => st.structs.find((s) => s.v === v);
  A.buildingAt = (st, tile) => st.structs.find((s) => s.tile === tile);
  A.canPay = (st, p, cost) => cost.every((c, i) => st.players[p].res[i] >= c);
  A.ports = (st, p) => st.structs.filter((s) => s.p === p && s.type === 'port');

  /** What a harvester on this tile brings in each turn. */
  A.harvest = function (G, tile, deep) {
    return G.tiles[tile].res.map((n, r) => (r === 3 ? (deep ? n : 0) : n ? n + (deep ? 1 : 0) : 0));
  };
  A.yieldOf = (G, s) => (s.type === 'harvester' ? A.harvest(G, s.tile, s.deep) : A.STRUCTS[s.type].income);
  A.income = function (st, p) {
    const G = A.G(st), sum = [0, 0, 0, 0];
    for (const s of st.structs) if (s.p === p) A.yieldOf(G, s)?.forEach((n, r) => (sum[r] += n));
    return sum;
  };
  A.appetite = (st, p) => st.ships.reduce((n, s) => n + (s.p === p ? A.SHIPS[s.type].eats : 0), 0);

  /** Edges a ship can sail to. Map edge -> {d, prev, via, stop}. Friendly ships
   *  can be passed but not landed on. Enemy ships block the way unless the ship
   *  slips underneath; enemy forts close their corner to everybody. */
  A.reach = function (st, ship, limit = ship.mp) {
    const G = A.G(st), slips = A.SHIPS[ship.type].slips;
    const ships = new Map(st.ships.map((s) => [s.e, s]));
    const shut = new Set(st.structs.filter((s) => s.type === 'fort' && s.p !== ship.p).map((s) => s.v));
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
          if (other && other.p !== ship.p && !slips) continue;
          seen.set(f, { d: d + 1, prev: e.i, via: v, stop: !other });
          queue.push(f);
        }
      }
    }
    return seen;
  };

  /* ---------- gunnery ---------- */

  const corners = (G, u) => (u.e !== undefined ? [G.edges[u.e].a, G.edges[u.e].b] : u.v !== undefined ? [u.v] : G.tiles[u.tile].v);
  const spot = (G, u) => (u.e !== undefined ? G.edges[u.e] : u.v !== undefined ? G.verts[u.v] : G.tiles[u.tile]);

  /** Distance in edges between two things. Touching = 1. */
  A.shotDist = function (G, from, to) {
    let d = 255;
    for (const a of corners(G, from)) for (const b of corners(G, to)) d = Math.min(d, G.vdist(a, b));
    return d + 1;
  };

  /** Is the straight line clear? Mountains stop direct fire, and any land stops
   *  a torpedo. The tiles the two ends stand on do not count. */
  A.clear = function (G, from, to, torpedo) {
    const a = spot(G, from), b = spot(G, to);
    const key = a.x.toFixed(2) + a.y.toFixed(2) + '/' + b.x.toFixed(2) + b.y.toFixed(2) + (torpedo ? 't' : '');
    let ok = G.sight.get(key);
    if (ok !== undefined) return ok;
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

  /** 'ok', 'far' or 'blocked' for a ship type firing from edge e. */
  A.aimAt = function (G, type, e, target) {
    const S = A.SHIPS[type], d = A.shotDist(G, { e }, target);
    if (d < S.min || d > S.range) return 'far';
    return S.arcs || A.clear(G, { e }, target, S.weapon === 'torpedo') ? 'ok' : 'blocked';
  };
  A.inRange = (G, type, e, target) => A.aimAt(G, type, e, target) === 'ok';

  A.damage = (type, target) => A.SHIPS[type].dmg[A.isShip(target) ? target.type : 's'];

  /** Damage the target would deal back if it survives. */
  A.returnFire = function (st, ship, target, from = ship.e) {
    const G = A.G(st);
    if (!A.isShip(target)) {
      const T = A.STRUCTS[target.type];
      return T.ret && A.shotDist(G, { e: from }, target) <= T.range && A.clear(G, { e: from }, target) ? T.ret : 0;
    }
    if (!A.inRange(G, target.type, target.e, { e: from })) return 0;
    return Math.ceil(A.SHIPS[target.type].dmg[ship.type] / 2);
  };

  A.preview = function (st, ship, target, from = ship.e) {
    const deal = Math.min(A.damage(ship.type, target), target.hp);
    const kill = deal >= target.hp;
    return { deal, kill, take: kill ? 0 : A.returnFire(st, ship, target, from) };
  };

  A.targets = function (st, ship, from = ship.e, want = 'ok') {
    if (ship.fired) return [];
    const G = A.G(st);
    return [...st.ships, ...st.structs].filter((t) => t.p !== ship.p && A.aimAt(G, ship.type, from, t) === want);
  };

  /* ---------- where things can be built ---------- */

  /** Does the ground suit this structure, ignoring who is nearby? i is a vertex for forts, else a tile. */
  A.fits = function (G, type, i) {
    if (type === 'fort') return G.verts[i].nav && G.verts[i].t.length === 3;
    const t = G.tiles[i];
    if (type === 'harvester') return t.res.some(Boolean);
    if (!t.land || t.mount) return false;
    return type === 'tower' || t.e.some((e) => G.edges[e].nav);
  };

  /** Tiles next to your ports, and tiles or corners your ships touch. */
  A.supply = function (st, p) {
    const G = A.G(st), tiles = new Set(), verts = new Set();
    for (const s of A.ports(st, p)) {
      G.tiles[s.tile].n.forEach((n) => n >= 0 && tiles.add(n));
      G.tiles[s.tile].v.forEach((v) => verts.add(v));
    }
    for (const s of st.ships) if (s.p === p) {
      G.edges[s.e].t.forEach((t) => tiles.add(t));
      verts.add(G.edges[s.e].a); verts.add(G.edges[s.e].b);
    }
    return { tiles, verts };
  };
  A.sites = function (st, p, type) {
    const G = A.G(st), S = A.supply(st, p);
    return type === 'fort'
      ? [...S.verts].filter((v) => A.fits(G, type, v) && !A.fortAt(st, v))
      : [...S.tiles].filter((t) => A.fits(G, type, t) && !A.buildingAt(st, t));
  };
  A.berths = function (st, p) {
    const G = A.G(st), out = new Set();
    for (const s of A.ports(st, p))
      for (const e of G.tiles[s.tile].e) if (G.edges[e].nav && !A.shipAt(st, e)) out.add(e);
    return [...out];
  };

  /* ---------- actions ---------- */

  const pay = (st, cost) => cost.forEach((c, i) => (st.players[st.cur].res[i] -= c));

  /** by = -1 when nobody gets the credit. */
  function hit(st, target, dmg, by, ev) {
    target.hp -= dmg;
    if (target.hp > 0) return;
    const isShip = A.isShip(target), list = isShip ? st.ships : st.structs;
    list.splice(list.indexOf(target), 1);
    const loot = by < 0 ? [] : A.spec(target).cost.map((c) => Math.floor(c / 2));
    loot.forEach((n, i) => (st.players[by].res[i] += n));
    if (by >= 0) st.players[by].kills++;
    st.players[target.p].lost++;
    ev.push({ t: 'destroy', id: target.id, kind: target.type, isShip, p: target.p, by, loot });
    if (target.type !== 'port') return;
    const left = A.ports(st, target.p).length;
    if (left) { ev.push({ t: 'portLost', p: target.p, left }); return; }
    // The last port is gone: that player's whole side goes down with it.
    st.players[target.p].alive = false;
    const gone = [...st.ships, ...st.structs].filter((u) => u.p === target.p).map((u) => u.id);
    st.ships = st.ships.filter((s) => s.p !== target.p);
    st.structs = st.structs.filter((s) => s.p !== target.p);
    ev.push({ t: 'out', p: target.p, gone });
    const alive = st.players.map((q, i) => (q.alive ? i : -1)).filter((i) => i >= 0);
    if (alive.length === 1) { st.winner = alive[0]; ev.push({ t: 'win', p: st.winner }); }
  }

  const need = (ok, why) => { if (!ok) throw new Error('illegal: ' + why); };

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
    },
    attack(st, a, ev) {
      const s = st.ships.find((s) => s.id === a.ship);
      need(s && s.p === st.cur && !s.fired, 'cannot fire');
      const target = A.targets(st, s).find((t) => t.id === a.target);
      need(target, 'no shot');
      const pre = A.preview(st, s, target);
      s.fired = true;
      s.mp = 0;
      ev.push({ t: 'shot', from: s.id, to: target.id, weapon: A.SHIPS[s.type].weapon, dmg: pre.deal, hp: target.hp - pre.deal });
      hit(st, target, pre.deal, s.p, ev);
      if (pre.take && st.winner < 0) {
        const weapon = A.isShip(target) ? A.SHIPS[target.type].weapon : 'cannon';
        const dmg = Math.min(pre.take, s.hp);
        ev.push({ t: 'shot', from: target.id, to: s.id, weapon, dmg, hp: s.hp - dmg });
        hit(st, s, dmg, target.p, ev);
      }
    },
    build(st, a, ev) {
      const T = A.STRUCTS[a.type];
      need(T && A.canPay(st, st.cur, T.cost), 'cannot pay');
      need(A.sites(st, st.cur, a.type).includes(a.at), 'bad site');
      pay(st, T.cost);
      const s = { id: st.nextId++, p: st.cur, type: a.type, [a.type === 'fort' ? 'v' : 'tile']: a.at, hp: T.hp };
      st.structs.push(s);
      ev.push({ t: 'build', id: s.id, type: a.type });
    },
    upgrade(st, a, ev) {
      const s = st.structs.find((s) => s.id === a.id);
      need(s && s.p === st.cur && s.type === 'harvester' && !s.deep, 'cannot upgrade');
      need(A.canPay(st, st.cur, A.UPGRADE.cost), 'cannot pay');
      pay(st, A.UPGRADE.cost);
      s.deep = true;
      s.hp += A.UPGRADE.hp - A.STRUCTS.harvester.hp;
      ev.push({ t: 'upgrade', id: s.id, hp: s.hp });
    },
    launch(st, a, ev) {
      const S = A.SHIPS[a.type];
      need(S && A.canPay(st, st.cur, S.cost), 'cannot pay');
      need(A.berths(st, st.cur).includes(a.e), 'bad berth');
      pay(st, S.cost);
      const s = makeShip(st, st.cur, a.type, a.e, false);
      st.ships.push(s);
      ev.push({ t: 'launch', id: s.id, type: a.type });
    },
    trade(st, a, ev) {
      const R = st.players[st.cur].res;
      need(a.give !== a.get && A.TRADABLE.includes(a.give) && A.TRADABLE.includes(a.get) && R[a.give] >= A.TRADE, 'bad trade');
      R[a.give] -= A.TRADE;
      R[a.get]++;
      ev.push({ t: 'trade', give: a.give, get: a.get });
    },
    end(st, a, ev) {
      const G = A.G(st), me = st.cur;
      // Towers fire at whoever is closest.
      for (const w of st.structs.filter((s) => s.p === me && A.STRUCTS[s.type].auto)) {
        const T = A.STRUCTS[w.type];
        const foes = st.ships.filter((s) => s.p !== me)
          .map((s) => ({ s, d: A.shotDist(G, w, s) }))
          .filter((f) => f.d <= T.range && A.clear(G, w, f.s))
          .sort((x, y) => x.d - y.d || x.s.hp - y.s.hp);
        if (!foes.length) continue;
        const s = foes[0].s, dmg = Math.min(T.auto, s.hp);
        ev.push({ t: 'shot', from: w.id, to: s.id, weapon: 'cannon', dmg, hp: s.hp - dmg });
        hit(st, s, dmg, me, ev);
      }
      do {
        st.cur = (st.cur + 1) % st.players.length;
        if (st.cur === 0) st.round++;
      } while (!st.players[st.cur].alive);
      startTurn(st, ev);
    },
  };

  function startTurn(st, ev) {
    const G = A.G(st), p = st.cur, P = st.players[p];
    ev.push({ t: 'turn', p });
    const gain = A.income(st, p);
    gain.forEach((n, i) => (P.res[i] += n));
    ev.push({ t: 'income', p, gain, from: st.structs.filter((s) => s.p === p && A.yieldOf(G, s)?.some(Boolean)).map((s) => ({ id: s.id, y: A.yieldOf(G, s) })) });

    // Everybody eats. Each hungry turn in a row bites one hull deeper.
    const eats = A.appetite(st, p), fed = P.res[0] >= eats;
    P.res[0] = Math.max(0, P.res[0] - eats);
    P.hunger = fed ? 0 : P.hunger + 1;
    const mine = st.ships.filter((s) => s.p === p);
    if (!fed) {
      ev.push({ t: 'hunger', p, n: P.hunger, list: mine.map((s) => ({ id: s.id, hp: Math.max(0, s.hp - P.hunger) })) });
      for (const s of mine) hit(st, s, P.hunger, -1, ev);
    }
    const healed = [];
    for (const s of st.structs)
      if (s.p === p && s.hp < A.maxHp(s)) { s.hp++; healed.push({ id: s.id, n: 1, hp: s.hp }); }
    const docks = new Set(A.ports(st, p).flatMap((w) => G.tiles[w.tile].e));
    for (const s of st.ships) {
      if (s.p !== p) continue;
      const S = A.SHIPS[s.type];
      s.mp = S.move;
      s.fired = false;
      const n = Math.min(2, S.hp - s.hp);
      if (fed && n > 0 && docks.has(s.e)) { s.hp += n; healed.push({ id: s.id, n, hp: s.hp }); }
    }
    if (healed.length) ev.push({ t: 'repair', list: healed });
  }

  A.apply = function (st, action) {
    if (st.winner >= 0) throw new Error('illegal: game over');
    const ev = [];
    ACTIONS[action.t](st, action, ev);
    return ev;
  };
})();
