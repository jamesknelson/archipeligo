/* Board geometry and island generation.
 *
 * Units: one hex edge = 1. Hexes are pointy-top, y points down.
 * Everything here is a pure function of (seed, radius, players, edition), so a
 * saved game only has to remember those four numbers. It must come out the same in
 * every browser, because games are passed between devices: never let a sort
 * draw random numbers, since each browser compares in its own order, and never
 * use Math.pow and the like, which may differ in the last digit.
 */
(function () {
  const A = (globalThis.Archi = globalThis.Archi || {});

  A.RES = ['kelp', 'scrap', 'oil', 'nanites', 'uranium'];
  const KELP = 0, SCRAP = 1, OIL = 2, URANIUM = 4;

  /** Which edition of the maps new games get. A game remembers its own, so that
   *  it keeps its map when the generator changes: add one whenever it does.
   *    0  before maps were made fair
   *    1  fair, but there could be a 3-scrap site to spare in the middle
   *    2  as many of those on every side
   *    3  the same map from every player's seat */
  A.MAPS = 3;
  /** Games from before they remembered. Until edition 1, seeds were below a billion, and with it above. */
  A.mapsOf = (st) => st.maps ?? (st.seed >= 1e9 ? 1 : 0);

  // How many ways to lay out the resources are tried, to find the fairest.
  const TRIES = 40;
  // How many maps without any 3-scrap site are turned down. With more players there is
  // often no room for them, and looking takes time.
  const picky = (players) => (players < 3 ? 60 : 8);
  // As far as a Skiff sails in a turn.
  const DAY = 5;

  A.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

  /** Tiles, vertices and edges of a hexagon-shaped board with radius R. */
  function geometry(R) {
    const tiles = [], verts = [], edges = [];
    const tileAt = new Map(), vertAt = new Map(), edgeAt = new Map();
    for (let r = -R; r <= R; r++)
      for (let q = -R; q <= R; q++) {
        if (Math.abs(q + r) > R) continue;
        tileAt.set(q + ',' + r, tiles.length);
        tiles.push({
          i: tiles.length, q, r,
          x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r,
          ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)),
          v: [], e: [], n: [],
        });
      }
    for (const t of tiles) {
      for (let k = 0; k < 6; k++) {
        const ang = ((60 * k - 30) * Math.PI) / 180;
        const x = t.x + Math.cos(ang), y = t.y + Math.sin(ang);
        const key = Math.round(x * 100) + ',' + Math.round(y * 100);
        let v = vertAt.get(key);
        if (v === undefined) {
          v = verts.length;
          vertAt.set(key, v);
          verts.push({ i: v, x, y, t: [], e: [], n: [] });
        }
        verts[v].t.push(t.i);
        t.v.push(v);
      }
      for (const [dq, dr] of DIRS) {
        const n = tileAt.get(t.q + dq + ',' + (t.r + dr));
        t.n.push(n === undefined ? -1 : n);
      }
    }
    for (const t of tiles)
      for (let k = 0; k < 6; k++) {
        const a = t.v[k], b = t.v[(k + 1) % 6];
        const key = Math.min(a, b) + ',' + Math.max(a, b);
        let e = edgeAt.get(key);
        if (e === undefined) {
          e = edges.length;
          edgeAt.set(key, e);
          const va = verts[a], vb = verts[b];
          edges.push({
            i: e, a, b, t: [],
            x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2,
            ang: Math.atan2(vb.y - va.y, vb.x - va.x),
          });
          va.e.push(e); vb.e.push(e);
          va.n.push(b); vb.n.push(a);
        }
        edges[e].t.push(t.i);
        t.e.push(e);
      }
    return { R, tiles, verts, edges };
  }

  function shuffle(list, rnd) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /** The ways to turn or mirror the board that put one player's side on another's:
   *  half a turn for two players, thirds for three, and for four a mirror each way.
   *  They go round the table. Each says where every tile and every corner ends up.
   *  "fold" lists a tile together with the ones that must be like it. */
  const TWISTS = {
    1: [[(q, r) => [q, r], (k) => k]],
    2: [[(q, r) => [q, r], (k) => k], [(q, r) => [-q, -r], (k) => k + 3]],
    3: [[(q, r) => [q, r], (k) => k], [(q, r) => [-q - r, q], (k) => k + 2], [(q, r) => [r, -q - r], (k) => k + 4]],
    4: [[(q, r) => [q, r], (k) => k], [(q, r) => [-q - r, r], (k) => 10 - k], [(q, r) => [-q, -r], (k) => k + 3], [(q, r) => [q + r, -r], (k) => 7 - k]],
  };
  function fold(G, players) {
    const at = new Map(G.tiles.map((t) => [t.q + ',' + t.r, t]));
    G.twists = TWISTS[players].map(([place, corner]) => {
      const tiles = [], verts = [];
      for (const t of G.tiles) {
        const to = at.get(place(t.q, t.r).join(','));
        tiles.push(to.i);
        t.v.forEach((v, k) => { verts[v] = to.v[corner(k) % 6]; });
      }
      return { tiles, verts };
    });
    G.tiles.forEach((t) => { t.fold = [...new Set(G.twists.map((g) => g.tiles[t.i]))]; });
  }

  const hexDist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
  A.tileDist = (G, a, b) => hexDist(G.tiles[a], G.tiles[b]);

  /** Many islets of one to three tiles, packed close so that channels run
   *  between them, around a few patches kept clear as open sea.
   *  Returns an island id per tile, 0 = sea. */
  function growIslands(G, rnd) {
    const isle = new Array(G.tiles.length).fill(0), open = new Set();
    const inner = G.tiles.filter((t) => t.ring < G.R);
    const mids = [];
    for (const t of shuffle(inner.slice(), rnd)) {
      if (mids.length >= Math.max(2, Math.round(inner.length / 19))) break;
      if (mids.some((m) => hexDist(m, t) < 3)) continue;
      const clear = (i) => G.tiles[i].fold.forEach((j) => open.add(j));
      t.fold.forEach((i) => mids.push(G.tiles[i]));
      clear(t.i);
      shuffle(t.n.filter((n) => n >= 0), rnd).slice(0, 2 + Math.floor(rnd() * 2)).forEach(clear);
    }
    const wanted = Math.round(inner.length * 0.66);
    let land = 0, id = 0;
    for (const seed of shuffle(inner.slice(), rnd)) {
      if (land >= wanted) break;
      if (isle[seed.i] || open.has(seed.i)) continue;
      // The same island goes up on every side. One that lies on the fold grows evenly.
      const cells = [], ids = new Map(), still = G.twists.filter((g) => g.tiles[seed.i] === seed.i);
      const evenly = (c) => [...new Set(still.map((g) => g.tiles[c]))];
      const settle = (c) => {
        for (const g of G.twists) {
          const home = g.tiles[seed.i], to = g.tiles[c];
          if (!ids.has(home)) ids.set(home, ++id);
          if (!isle[to]) { isle[to] = ids.get(home); land++; }
        }
        cells.push(...evenly(c));
      };
      settle(seed.i);
      const size = [1, 2, 2, 3, 3][Math.floor(rnd() * 5)];
      while (cells.length < size && land < wanted) {
        const room = cells.flatMap((c) => G.tiles[c].n).filter((n) => n >= 0 && !isle[n] && !open.has(n) && G.tiles[n].ring < G.R
          && cells.length + evenly(n).length <= 3 && G.twists.every((g) => g.tiles[n] !== n || still.includes(g)));
        if (!room.length) break;
        settle(room[Math.floor(rnd() * room.length)]);
      }
    }
    return isle;
  }

  function tryBoard(R, players, rnd, maps, choosy, anyOil) {
    const G = geometry(R), even = maps > 2;
    const { tiles, verts, edges } = G;
    fold(G, even ? players : 1);
    const isle = growIslands(G, rnd);
    for (const t of tiles) { t.land = isle[t.i] > 0; t.isle = isle[t.i]; t.mount = false; t.res = [0, 0, 0, 0, 0]; }

    // Vertices are water or land. Where different islands meet it is always
    // water, which is what cuts channels between neighbouring tiles.
    for (const v of verts) {
      const l = v.t.filter((t) => tiles[t].land);
      const isles = new Set(l.map((t) => isle[t])).size;
      const twin = G.twists.map((g) => g.verts[v.i]).find((j) => j < v.i);
      if (twin !== undefined) v.water = verts[twin].water;
      else if (l.length === 0) v.water = true;
      else if (isles > 1) v.water = true;
      else if (l.length === 3) v.water = rnd() < 0.14;
      else v.water = rnd() < 0.35;
      v.landTiles = l.length;
    }
    // THE edge rule: an edge beside a sea tile is water; an edge between two
    // land tiles is water exactly when both of its vertices are water.
    for (const e of edges)
      e.nav = e.t.some((t) => !tiles[t].land) || e.t.length < 2 ||
        (verts[e.a].water && verts[e.b].water);

    // Every navigable edge has to be reachable from the open sea.
    const start = edges.find((e) => e.t.length === 1);
    const seen = new Set([start.i]), queue = [start.i];
    while (queue.length) {
      const e = edges[queue.pop()];
      for (const v of [e.a, e.b])
        for (const f of verts[v].e)
          if (edges[f].nav && !seen.has(f)) { seen.add(f); queue.push(f); }
    }
    if (edges.some((e) => e.nav && !seen.has(e.i))) return null;
    for (const v of verts) {
      v.nav = v.e.some((e) => edges[e].nav);
      v.open = v.nav || v.water; // no solid ground right at this corner
      v.coast = v.nav && v.landTiles > 0;
      // Where a channel between two pieces of land begins or runs on.
      v.pass = v.e.some((e) => edges[e].nav && edges[e].t.length === 2 && edges[e].t.every((t) => tiles[t].land));
    }

    G.starts = (even ? pickEvenStarts : pickStarts)(G, players, rnd);
    if (!G.starts) return null;
    G.slips = even ? evenSlips(G) : G.starts.map((s) => tiles[s].e.find((e) => edges[e].nav));
    if (maps) placeFairly(G, rnd, maps); else placeResources(G, rnd);
    if (choosy && !tiles.some((t) => t.res[SCRAP] >= 3)) return null;
    if (even && !anyOil && !mixed(G)) return null;

    // Distances between vertices along edges, for weapon ranges: along any edge, and along water only.
    G.ends = edges.map((e) => [e.a, e.b]);
    const N = verts.length, distances = (use) => {
      const dist = new Uint8Array(N * N).fill(255), q = new Int32Array(N);
      const next = verts.map((v) => v.e.filter((e) => use(edges[e])).map((e) => edges[e].a + edges[e].b - v.i));
      for (let s = 0; s < N; s++) {
        let h = 0, tl = 0;
        q[tl++] = s; dist[s * N + s] = 0;
        while (h < tl) {
          const v = q[h++], dv = dist[s * N + v];
          for (const w of next[v]) if (dist[s * N + w] === 255) { dist[s * N + w] = dv + 1; q[tl++] = w; }
        }
      }
      return (a, b) => dist[a * N + b];
    };
    G.vdist = distances(() => true);
    G.wdist = distances((e) => e.nav);
    // For every edge, those straight across a water tile from it.
    G.across = edges.map((e) => e.t.filter((t) => !tiles[t].land).map((t) => tiles[t].e[(tiles[t].e.indexOf(e.i) + 3) % 6]));
    G.sight = new Map();
    return G;
  }

  /** A harbor starts on an open shore with land beside it. */
  const canStart = (G, t) => t.land && t.e.filter((e) => G.edges[e].nav).length >= 3 && t.n.filter((n) => n >= 0 && G.tiles[n].land).length >= 2 && t.n.some((n) => n >= 0 && !G.tiles[n].land);

  /** Starting harbors: well spread and about equally central. */
  function pickStarts(G, players, rnd) {
    const cands = G.tiles.filter((t) => canStart(G, t));
    if (cands.length < players) return null;
    let best = null, bestScore = -1e9;
    for (let k = 0; k < 400; k++) {
      const set = Array.from({ length: players }, () => cands[Math.floor(rnd() * cands.length)]);
      let near = 99, sum = 0;
      for (let i = 0; i < players; i++) for (let j = 0; j < i; j++) { const d = hexDist(set[i], set[j]); near = Math.min(near, d); sum += d; }
      if (near < 3) continue;
      const rings = set.map((t) => t.ring);
      const score = near * 2 + (sum / (players * players)) * 0.6 - (Math.max(...rings) - Math.min(...rings)) * 1.2;
      if (score > bestScore) { bestScore = score; best = set.map((t) => t.i); }
    }
    return best;
  }

  /** One harbor, and the same place on every other side: as far apart as the land allows. */
  function pickEvenStarts(G, players, rnd) {
    let best = null, bestScore = -1;
    for (const t of shuffle(G.tiles.filter((t) => canStart(G, t)), rnd)) {
      const far = t.fold.slice(1).map((i) => hexDist(t, G.tiles[i])), near = Math.min(...far);
      if (t.fold.length < players || near < 3) continue;
      const score = near * 10 + far.reduce((a, b) => a + b, 0);
      if (score > bestScore) { bestScore = score; best = t.fold; }
    }
    return best;
  }

  /** What lies where. Scrap is what is left of the cities: every harbor stands
   *  in the middle of one, with more scattered about. Oil is never next to a
   *  starting harbor. Uranium is out at sea: one deposit on each player's side
   *  and the rest to fight over. For a fair map, "sail" is how far everything is
   *  from each harbor, and "early" what can be reached in the very first turn. */
  function placeResources(G, rnd, sail, early, spare) {
    const { tiles } = G, starts = G.starts.map((i) => tiles[i]), even = G.twists.length > 1;
    // On an even map, what one side gets the others get too: one player stands for all.
    const some = even ? starts.slice(0, 1) : starts, once = (t) => t.fold.every((i) => i >= t.i);
    const twins = (t) => t.fold.map((i) => tiles[i]), put = (t, k, n) => twins(t).forEach((o) => { o.res[k] = n; });
    const home = (t) => Math.min(...starts.map((s) => hexDist(s, t)));
    const roll = (n) => 1 + Math.floor(rnd() * n);
    const inner = tiles.filter((t) => t.ring < G.R), land = tiles.filter((t) => t.land);
    const shore = (t) => t.land || t.n.some((n) => n >= 0 && tiles[n].land);
    const bare = (t) => !t.res.some(Boolean) && !t.mount;

    const peaks = Math.round(land.length * 0.17);
    let high = 0;
    for (const t of shuffle(land.filter((t) => home(t) > 1), rnd)) if (high < peaks && !t.mount) for (const o of twins(t)) { o.mount = true; high++; }

    // Home cities: the same amount for everybody.
    for (const s of some) {
      const by = shuffle(tiles.filter((t) => hexDist(s, t) === 1), rnd);
      const dry = by.filter((t) => t.land), wet = by.filter((t) => !t.land), kelp = [2, 2], scrap = [2, 2, 1];
      // Leave the last piece of dry land clear: there has to be room for a factory.
      for (const t of wet) if (kelp.length && bare(t)) put(t, KELP, kelp.pop());
      for (const t of [...dry.slice(1), ...wet]) if (scrap.length && bare(t)) put(t, SCRAP, scrap.pop());
      for (const t of shuffle(tiles.filter((t) => hexDist(s, t) === 2 && home(t) === 2 && t.ring < G.R), rnd)) {
        if (!bare(t)) continue;
        if (kelp.length && !t.land) put(t, KELP, kelp.pop());
        else if (scrap.length && shore(t)) put(t, SCRAP, scrap.pop());
        else if (shore(t) && rnd() < 0.2) put(t, SCRAP, 1);
      }
    }
    // The same thing on every side can end up side by side.
    const spread = (t, d) => t.fold.every((i) => i === t.i || hexDist(tiles[i], t) >= d);
    // Uranium, before the sea fills up.
    const lodes = [], deep = shuffle(inner.filter((t) => !t.land && bare(t)), rnd);
    const lode = (t) => { if (t) { put(t, URANIUM, 1); lodes.push(...twins(t)); } };
    const apart = (t, d) => lodes.every((l) => hexDist(l, t) >= d) && spread(t, d);
    for (const s of some) {
      const mine = (d) => deep.find((t) => hexDist(s, t) === d && home(t) === d && starts.every((o) => o === s || hexDist(o, t) > d) && bare(t) && apart(t, 2));
      lode(mine(3) || mine(2) || mine(4));
    }
    const total = starts.length + Math.max(1, Math.round(tiles.length / 45));
    for (const [gap, far] of [[3, 3], [2, 3], [2, 2], [1, 2]]) for (const t of deep) if (lodes.length < total && bare(t) && home(t) >= far && apart(t, gap)) lode(t);

    // Lost cities, away from everybody's.
    const cores = [], cities = Math.max(1, Math.round(tiles.length / 32));
    const spaced = (t) => cores.every((c) => hexDist(c, t) >= 3) && spread(t, 3);
    const found = (t, size = 3) => {
      cores.push(...twins(t));
      put(t, SCRAP, size);
      for (const n of t.n) if (n >= 0 && bare(tiles[n]) && home(tiles[n]) > 1 && shore(tiles[n]) && rnd() < 0.45) put(tiles[n], SCRAP, roll(2));
    };
    const ground = shuffle(land.filter((t) => home(t) >= 3 && bare(t)), rnd);
    if (even) evenCities(ground.filter((t) => !early.has(t.i)), sail, cities, cores, spaced, found);
    else if (sail) shareCities(ground.filter((t) => !early.has(t.i)), sail, cities, spaced, found, spare);
    // Where players sit too close together for that, what is left is smaller.
    for (const t of ground) if (cores.length < cities && spaced(t) && bare(t)) found(t, sail ? 2 : 3);
    // Oil lies between and around the harbors, but never beside one.
    for (const t of inner) if (once(t) && home(t) >= 2 && bare(t) && rnd() < 0.27) put(t, OIL, roll(2));
    for (const s of some) {
      const near = shuffle(inner.filter((t) => hexDist(s, t) <= 3 && home(t) >= 2 && !t.mount && !t.res[URANIUM]), rnd).sort((a, b) => hexDist(s, a) - hexDist(s, b));
      let have = near.reduce((n, t) => n + (hexDist(s, t) === 2 ? t.res[OIL] : 0), 0);
      for (const t of near) if (have < 3 && bare(t)) { put(t, OIL, 2); have += 2; }
      for (const t of near) if (have < 3 && !t.res[OIL]) { twins(t).forEach((o) => { o.res = [0, 0, 2, 0, 0]; }); have += 2; }
    }
    // Kelp drifts through whatever sea is left, and round the odd oil field.
    for (const t of tiles) {
      if (!once(t) || t.land || t.res[URANIUM] || t.res[SCRAP] || home(t) < 2) continue;
      if (bare(t) && rnd() < (t.ring === G.R ? 0.16 : 0.42)) put(t, KELP, roll(3));
      else if (t.res[OIL] && rnd() < 0.25) put(t, KELP, 1);
    }
  }

  /** Where everybody's first Skiff lies: at the same berth of their harbor, neither
   *  the closest to the middle of the map nor the furthest from it. */
  function evenSlips(G) {
    // Sixteen times the distance squared is a whole number, so every browser sorts alike.
    const out = (e) => Math.round(16 * (G.edges[e].x * G.edges[e].x + G.edges[e].y * G.edges[e].y));
    const berths = G.tiles[G.starts[0]].e.filter((e) => G.edges[e].nav).sort((a, b) => out(b) - out(a) || a - b);
    const { a, b } = G.edges[berths[berths.length >> 1]];
    return G.twists.map(({ verts }, p) => G.tiles[G.starts[p]].e.find((e) => [G.edges[e].a, G.edges[e].b].sort().join() === [verts[a], verts[b]].sort().join()));
  }

  /** Steps by water from some edges to the shore of every tile. */
  function voyage(G, from) {
    const far = new Array(G.edges.length).fill(-1), queue = from.slice();
    queue.forEach((e) => { far[e] = 0; });
    for (let h = 0; h < queue.length; h++) {
      const e = G.edges[queue[h]];
      for (const v of [e.a, e.b]) for (const f of G.verts[v].e) if (G.edges[f].nav && far[f] < 0) { far[f] = far[e.i] + 1; queue.push(f); }
    }
    return G.tiles.map((t) => Math.min(99, ...t.e.filter((e) => G.edges[e].nav).map((e) => far[e])));
  }

  /** As many lost cities on everybody's own side, about as far from home. Any to
   *  spare used to go where two players could race for them, but whoever goes
   *  first wins that race. */
  function shareCities(ground, sail, cities, spaced, found, spare) {
    const lead = (t, p) => Math.min(...sail.filter((_, q) => q !== p).map((d) => d[t.i])) - sail[p][t.i];
    let left = cities;
    for (let k = Math.max(1, Math.floor(cities / sail.length)); k > 0; k--) {
      const picks = [];
      for (let p = 0; p < sail.length; p++) {
        let best = null;
        for (const t of ground) {
          if (lead(t, p) < 3 || !spaced(t) || picks.some((o) => hexDist(o, t) < 3)) continue;
          const off = p ? Math.abs(sail[p][t.i] - sail[0][picks[0].i]) : 0;
          if (!best || off < best.off) best = { t, off };
        }
        if (!best) break;
        picks.push(best.t);
      }
      // One for everybody, or for nobody.
      if (picks.length < sail.length) break;
      picks.forEach((t) => found(t));
      left -= picks.length;
    }
    if (spare) for (const t of ground) {
      if (left <= 0) break;
      const [a, b] = sail.map((d) => d[t.i]).sort((x, y) => x - y);
      if (b - a <= 1 && spaced(t)) { found(t); left--; }
    }
  }

  /** On an even map every lost city has its twins. Clearly on somebody's own side:
   *  whoever goes first would win a race for one in between. */
  function evenCities(ground, sail, cities, cores, spaced, found) {
    for (const t of ground) {
      const [a, b] = sail.map((d) => d[t.i]).sort((x, y) => x - y);
      if (b - a >= 3 && spaced(t) && (!cores.length || cores.length + sail.length <= cities)) found(t);
    }
  }

  /** How much better off the best placed player is than the worst, over all resources. */
  function gap(G, sail) {
    const own = sail.map(() => [0, 0, 0, 0, 0]);
    for (const t of G.tiles) {
      if (!t.res.some(Boolean)) continue;
      // Worth most to whoever is closest, and more the closer it is.
      const pull = sail.map((d) => { let n = 1; for (let i = 0; i < d[t.i]; i++) n *= 0.75; return n; });
      const sum = pull.reduce((a, b) => a + b, 0), near = 1 / (1 + Math.min(...sail.map((d) => d[t.i])) / 10);
      pull.forEach((n, p) => t.res.forEach((r, k) => { own[p][k] += (r * near * n) / sum; }));
    }
    return [0.7, 1.5, 1, 0, 2].reduce((n, w, k) => n + w * (Math.max(...own.map((o) => o[k])) - Math.min(...own.map((o) => o[k]))), 0);
  }

  /** Oil has to lie both on land and at sea. */
  const mixed = (G) => [true, false].every((land) => G.tiles.some((t) => t.res[OIL] && t.land === land));

  function placeFairly(G, rnd, maps) {
    const sail = G.starts.map((s) => voyage(G, G.tiles[s].e.filter((e) => G.edges[e].nav))), early = new Set();
    // On an even map, whatever one player reaches from their edge counts for every side.
    const from = maps > 2 ? G.slips.map((e) => [e]) : G.starts.map((s) => G.tiles[s].e.filter((e) => G.edges[e].nav).slice(0, maps));
    for (const edges of from) voyage(G, edges).forEach((d, i) => { if (d <= DAY) G.tiles[i].fold.forEach((j) => early.add(j)); });
    let best = null;
    for (let i = 0; i < TRIES; i++) {
      for (const t of G.tiles) { t.mount = false; t.res = [0, 0, 0, 0, 0]; }
      placeResources(G, rnd, sail, early, maps < 2);
      const both = mixed(G);
      const off = gap(G, sail) + (both ? 0 : 100);
      if (!best || off < best.off) best = { off, tiles: G.tiles.map((t) => [t.mount, t.res]) };
      if (maps > 2 && both) break;
    }
    G.tiles.forEach((t, i) => { [t.mount, t.res] = best.tiles[i]; });
  }

  const cache = new Map();
  A.board = function (seed, R, players, maps = A.MAPS) {
    const key = [seed, R, players, maps].join(':');
    if (cache.has(key)) return cache.get(key);
    const rnd = A.rng(seed);
    let G = null;
    // Rather a map where everybody has a 3-scrap site, if one turns up soon enough.
    for (let i = 0; i < 400 && !G; i++) G = tryBoard(R, players, rnd, maps, maps > 1 && i < picky(players), i >= 200);
    if (!G) throw new Error('could not generate a board for ' + key);
    if (cache.size > 4) cache.clear();
    cache.set(key, G);
    return G;
  };
})();
