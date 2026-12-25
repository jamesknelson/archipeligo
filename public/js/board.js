/* Board geometry and island generation.
 *
 * Units: one hex edge = 1. Hexes are pointy-top, y points down.
 * Everything here is a pure function of (seed, radius, players), so a saved
 * game only has to remember those three numbers. It must come out the same in
 * every browser, because games are passed between devices: never let a sort
 * draw random numbers, since each browser compares in its own order.
 */
(function () {
  const A = (globalThis.Archi = globalThis.Archi || {});

  A.RES = ['kelp', 'oil', 'iron', 'uranium'];
  const KELP = 0, OIL = 1, IRON = 2, URANIUM = 3;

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
      mids.push(t);
      open.add(t.i);
      shuffle(t.n.filter((n) => n >= 0), rnd).slice(0, 2 + Math.floor(rnd() * 2)).forEach((n) => open.add(n));
    }
    const wanted = Math.round(inner.length * 0.66);
    let land = 0, id = 0;
    for (const seed of shuffle(inner.slice(), rnd)) {
      if (land >= wanted) break;
      if (isle[seed.i] || open.has(seed.i)) continue;
      const cells = [seed.i];
      isle[seed.i] = ++id;
      land++;
      const size = [1, 2, 2, 3, 3][Math.floor(rnd() * 5)];
      while (cells.length < size && land < wanted) {
        const room = cells.flatMap((c) => G.tiles[c].n).filter((n) => n >= 0 && !isle[n] && !open.has(n) && G.tiles[n].ring < G.R);
        if (!room.length) break;
        const pick = room[Math.floor(rnd() * room.length)];
        isle[pick] = id;
        cells.push(pick);
        land++;
      }
    }
    return isle;
  }

  function tryBoard(R, players, rnd, old) {
    const G = geometry(R);
    const { tiles, verts, edges } = G;
    const isle = growIslands(G, rnd);
    for (const t of tiles) { t.land = isle[t.i] > 0; t.isle = isle[t.i]; t.mount = false; t.res = [0, 0, 0, 0]; }

    // Vertices are water or land. Where different islands meet it is always
    // water, which is what cuts channels between neighbouring tiles.
    for (const v of verts) {
      const l = v.t.filter((t) => tiles[t].land);
      const isles = new Set(l.map((t) => isle[t])).size;
      if (l.length === 0) v.water = true;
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
    }

    G.starts = pickStarts(G, players, rnd);
    if (!G.starts) return null;
    placeResources(G, rnd, old);

    // Distances between vertices along edges, for weapon ranges.
    const N = verts.length, dist = new Uint8Array(N * N).fill(255), q = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      let h = 0, tl = 0;
      q[tl++] = s; dist[s * N + s] = 0;
      while (h < tl) {
        const v = q[h++], dv = dist[s * N + v];
        for (const w of verts[v].n) if (dist[s * N + w] === 255) { dist[s * N + w] = dv + 1; q[tl++] = w; }
      }
    }
    G.vdist = (a, b) => dist[a * N + b];
    G.sight = new Map();
    return G;
  }

  /** Starting ports: well spread, on open shores, about equally central. */
  function pickStarts(G, players, rnd) {
    const cands = G.tiles.filter((t) => t.land && t.e.filter((e) => G.edges[e].nav).length >= 3);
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

  /** Each tile holds up to three units in all, of one or two kinds. */
  function placeResources(G, rnd, old) {
    const { tiles } = G, starts = G.starts.map((i) => tiles[i]);
    const home = (t) => Math.min(...starts.map((s) => hexDist(s, t)));
    const land = tiles.filter((t) => t.land), sea = tiles.filter((t) => !t.land);
    const roll = (n) => 1 + Math.floor(rnd() * n);

    // Mountains stop gunfire. They hold the richest iron.
    const peaks = Math.round(land.length * 0.22);
    shuffle(land.filter((t) => home(t) > 0), rnd).slice(0, peaks).forEach((t) => { t.mount = true; t.res[IRON] = roll(3); });
    for (const t of land) {
      if (t.mount || !home(t)) continue;
      const r = rnd();
      if (r < 0.3) t.res[IRON] = roll(2);
      else if (r < 0.52) t.res[OIL] = roll(2);
      else if (r < 0.68) { t.res[IRON] = 1; t.res[OIL] = roll(2); }
    }
    for (const t of sea) {
      if (t.ring === G.R && rnd() < 0.45) continue;
      const r = rnd();
      if (r < 0.28) t.res[KELP] = roll(3);
      else if (r < 0.38) t.res[OIL] = roll(2);
      else if (r < 0.46) { t.res[KELP] = roll(2); t.res[OIL] = 1; }
    }
    // Uranium lies out in the water, away from everybody's doorstep.
    const far = shuffle(sea.filter((t) => t.ring < G.R && home(t) >= 2), rnd);
    // Games saved before version 3 keep the map they started on.
    const deep = old ? far.sort((a, b) => home(b) - home(a) + (rnd() - 0.5) * 3)
      : far.map((t) => ({ t, k: home(t) + rnd() * 3 })).sort((a, b) => b.k - a.k).map((f) => f.t);
    let left = Math.max(G.starts.length + 1, Math.round(tiles.length / 15));
    for (const gap of [3, 2, 1])
      for (const t of deep) {
        if (!left) break;
        if (deep.some((d) => d.res[URANIUM] && hexDist(d, t) < gap)) continue;
        if (t.res[KELP] + t.res[OIL] > 1) { t.res[KELP] = Math.min(1, t.res[KELP]); t.res[OIL] = 0; }
        t.res[URANIUM] = roll(2);
        left--;
      }
    // Nobody starts without the basics within reach.
    for (const s of starts) {
      const by = tiles.filter((t) => hexDist(s, t) === 1), wide = tiles.filter((t) => hexDist(s, t) <= 2 && t !== s);
      const grant = (r, want, ok) => {
        let have = by.reduce((n, t) => n + t.res[r], 0);
        for (const pool of [by, wide])
          for (const t of shuffle(pool.filter((t) => ok(t) && home(t) > 0), rnd))
            while (have < want && t.res.reduce((a, b) => a + b) < 3 && t.res.filter((n, i) => n && i !== r).length < 2) { t.res[r]++; have++; }
      };
      grant(KELP, 3, (t) => !t.land);
      grant(IRON, 2, (t) => t.land);
      grant(OIL, 2, () => true);
    }
  }

  const cache = new Map();
  A.board = function (seed, R, players, old = false) {
    const key = seed + ':' + R + ':' + players + (old ? ':old' : '');
    if (cache.has(key)) return cache.get(key);
    const rnd = A.rng(seed);
    let G = null;
    for (let i = 0; i < 400 && !G; i++) G = tryBoard(R, players, rnd, old);
    if (!G) throw new Error('could not generate a board for ' + key);
    if (cache.size > 4) cache.clear();
    cache.set(key, G);
    return G;
  };
})();
