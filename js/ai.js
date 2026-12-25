/* Computer player. Archi.ai.next(state, memory, random) returns the next single
 * action for the current player; call it until it returns {t:'end'}.
 * It sees and does only what a human could.
 */
(function () {
  const A = globalThis.Archi;
  const KELP = 0, OIL = 1, IRON = 2, URANIUM = 3;
  const WORTH = [0.8, 1, 1, 2.5];
  const price = (cost) => cost.reduce((n, c, i) => n + c * WORTH[i], 0);
  const VALUE = {};
  for (const t of A.SHIP_TYPES) VALUE[t] = price(A.SHIPS[t].cost);
  for (const t of A.STRUCT_TYPES) VALUE[t] = price(A.STRUCTS[t].cost);

  // noise: how much random error goes into judgements. bold: appetite for
  // fighting. idle: chance to leave a ship where it is. trades: uses the exchange.
  const LEVELS = [
    { noise: 0.9, bold: 0.5, idle: 0.35, trades: false },
    { noise: 0.3, bold: 0.85, idle: 0.08, trades: true },
    { noise: 0.05, bold: 1.15, idle: 0, trades: true },
  ];

  function context(st, mem, rnd) {
    const p = st.cur, G = A.G(st), L = LEVELS[st.players[p].level] || LEVELS[1];
    const c = {
      st, p, G, L, mem, rnd,
      res: st.players[p].res,
      mine: st.ships.filter((s) => s.p === p),
      foes: st.ships.filter((s) => s.p !== p),
      myStructs: st.structs.filter((s) => s.p === p),
      foeStructs: st.structs.filter((s) => s.p !== p),
      income: A.income(st, p),
    };
    c.ports = c.myStructs.filter((s) => s.type === 'port');
    c.net = c.income[KELP] - A.appetite(st, p);
    // How close is trouble? Enemy warships near one of our ports.
    c.threat = c.foes.filter((f) => f.type !== 'skiff' && c.ports.some((w) => A.shotDist(G, f, w) <= 5));
    return c;
  }

  const strength = (list) => list.reduce((n, s) => n + (s.type === 'skiff' ? 0.5 : VALUE[s.type] * (0.4 + (0.6 * s.hp) / A.maxHp(s))), 0);

  function unitWorth(c, u) {
    if (u.type !== 'port') return VALUE[u.type] * (A.isShip(u) ? 0.9 : 0.8) + (u.deep ? 5 : 0);
    // Ports are the whole point, last ports most of all.
    return A.ports(c.st, u.p).length === 1 ? 34 : 22;
  }

  /** Rough damage a ship of this type could take next turn when waiting at e. */
  function danger(c, e, type) {
    let d = 0;
    for (const f of c.foes) {
      const F = A.SHIPS[f.type];
      if (A.shotDist(c.G, f, { e }) <= F.move + F.range) d += F.dmg[type] * 0.7;
    }
    for (const w of c.foeStructs)
      if (w.type === 'tower' && A.shotDist(c.G, w, { e }) <= A.STRUCTS.tower.range && A.clear(c.G, w, { e })) d += A.STRUCTS.tower.auto;
    return d;
  }

  function attackValue(c, ship, target, from) {
    const pre = A.preview(c.st, ship, target, from), w = unitWorth(c, target), own = VALUE[ship.type];
    let v = (pre.deal / A.maxHp(target)) * w + (pre.kill ? w * 0.7 : 0);
    // Finishing what is already damaged beats spreading fire around.
    v *= 1 + 0.5 * (1 - target.hp / A.maxHp(target));
    return v - (pre.take >= ship.hp ? own * 1.3 : (pre.take / A.SHIPS[ship.type].hp) * own * 0.7);
  }

  function bestAttack(c) {
    let best = null;
    for (const s of c.mine) {
      if (s.fired) continue;
      const spots = [[s.e, 0]];
      if (s.mp > 0) for (const [e, r] of A.reach(c.st, s)) if (r.stop) spots.push([e, r.d]);
      for (const [e, d] of spots) {
        const ts = A.targets(c.st, s, e);
        if (!ts.length) continue;
        const risk = Math.min(1.2, danger(c, e, s.type) / s.hp) * VALUE[s.type] * 0.3;
        for (const t of ts) {
          const v = attackValue(c, s, t, e) * (0.6 + 0.6 * c.L.bold) - risk / c.L.bold - d * 0.01;
          if (v > 0.15 && (!best || v > best.v)) best = { v, s, e, t };
        }
      }
    }
    if (!best) return null;
    return best.e === best.s.e
      ? { t: 'attack', ship: best.s.id, target: best.t.id }
      : { t: 'move', ship: best.s.id, to: best.e };
  }

  /* ---------- economy ---------- */

  /** Worth of a steady income, weighted towards whatever is scarce. */
  function flowWorth(c, y) {
    const have = [Math.max(0, c.net + 1), c.income[OIL], c.income[IRON], c.income[URANIUM]];
    const base = [c.net < 2 ? 1.7 : 0.6, 1, 1.25, 2.4];
    let n = 0;
    for (let r = 0; r < 4; r++) if (y[r]) n += y[r] * base[r] * (0.45 + 2 / (1.4 + have[r]));
    return n;
  }

  function siteWorth(c, type, at) {
    const near = (range, list) => list.filter((f) => f.type !== 'skiff' && A.shotDist(c.G, f, type === 'fort' ? { v: at } : { tile: at }) <= range).length;
    if (type === 'harvester') {
      const now = flowWorth(c, A.harvest(c.G, at, false)), later = flowWorth(c, A.harvest(c.G, at, true));
      return (now + Math.max(0, later - now) * 0.35) * 2.6 - near(3, c.foes) * 1.5;
    }
    if (type === 'port') {
      const room = c.G.tiles[at].n.filter((n) => n >= 0 && !A.buildingAt(c.st, n)).reduce((n, t) => n + flowWorth(c, A.harvest(c.G, t, false)), 0);
      const spread = Math.min(...c.ports.map((w) => A.tileDist(c.G, w.tile, at)));
      return 13 - c.ports.length * 2.6 + Math.min(5, room * 0.5) + Math.min(3, spread) - near(4, c.foes) * 2.5 + (c.threat.length ? 2 : 0);
    }
    if (type === 'tower') {
      const guards = c.myStructs.filter((s) => s.type === 'tower' && A.tileDist(c.G, s.tile, at) <= 2).length;
      const port = c.ports.some((w) => A.tileDist(c.G, w.tile, at) === 1);
      return guards ? 0 : (port ? 2 : 0) + near(5, c.foes) * 1.8;
    }
    // Forts plug the narrow corners on the way to our ports.
    const V = c.G.verts[at], lanes = V.e.filter((e) => c.G.edges[e].nav).length;
    const guard = c.myStructs.some((s) => s.type === 'fort' && c.G.vdist(s.v, at) <= 2);
    return guard || lanes > 3 ? 0 : V.landTiles * 0.5 + c.threat.length * 1.2 - (c.res[URANIUM] < 3 ? 2 : 0);
  }

  /** Turns to wait, and the first step to take, before a cost can be paid. */
  function afford(c, cost) {
    const have = c.res.slice();
    // Keep food for the fleet aside.
    have[KELP] = Math.max(0, have[KELP] - Math.max(2, -c.net * 3));
    const lack = cost.map((n, r) => Math.max(0, n - have[r]));
    let first = null;
    if (c.L.trades) {
      const spare = A.TRADABLE.map((r) => Math.floor(Math.max(0, have[r] - cost[r]) / A.TRADE));
      for (const get of A.TRADABLE)
        while (lack[get] > 0) {
          const give = spare.indexOf(Math.max(...spare));
          if (spare[give] <= 0) break;
          spare[give]--; lack[get]--;
          first = first || { t: 'trade', give, get };
        }
    }
    if (!lack.some(Boolean)) return { wait: 0, first };
    let wait = 0;
    for (let r = 0; r < 4; r++) if (lack[r] > 0) wait = Math.max(wait, c.income[r] ? Math.ceil(lack[r] / c.income[r]) : 9);
    return { wait };
  }

  function shipWorth(c, type) {
    const S = A.SHIPS[type], cost = VALUE[type];
    // Never raise a fleet that cannot be fed.
    const turns = (c.net - S.eats) < 0 ? c.res[KELP] / (S.eats - c.net) : 99;
    if (turns < 5) return 0;
    if (type === 'skiff') {
      const n = c.mine.filter((s) => s.type === 'skiff').length;
      return n === 0 ? 4 : n === 1 && c.st.R > 4 && c.st.round < 10 ? 2 : 0;
    }
    const mine = strength(c.mine);
    let rival = 0;
    c.st.players.forEach((q, i) => { if (i !== c.p && q.alive) rival = Math.max(rival, strength(c.foes.filter((f) => f.p === i))); });
    let match = 0;
    for (const f of c.foes) {
      const F = A.SHIPS[f.type], near = c.threat.includes(f) ? 1.6 : 0.5;
      match += near * VALUE[f.type] * (S.dmg[f.type] / F.hp - F.dmg[type] / S.hp);
    }
    const drive = 0.5 + Math.min(0.5, c.st.round * 0.03);
    const siege = (S.dmg.s / 6) * cost * 0.35;
    const same = c.mine.filter((s) => s.type === type).length;
    return (cost * drive + Math.min(cost, Math.max(0, rival * 1.15 - mine) * 0.6) + siege) * c.L.bold + Math.max(-cost * 0.4, Math.min(cost * 0.6, match * 0.3)) - same * 0.9 + c.threat.length * 0.8;
  }

  function spend(c) {
    const options = [];
    const add = (action, cost, worth) => {
      const a = afford(c, cost);
      const v = ((worth + c.rnd() * c.L.noise * 3) / Math.pow(price(cost), 0.8)) * Math.pow(0.7, a.wait);
      if (worth > 0.8 && a.wait < 6) options.push({ v, action, ...a });
    };
    for (const type of A.STRUCT_TYPES) {
      let best = null;
      for (const at of A.sites(c.st, c.p, type)) {
        const w = siteWorth(c, type, at);
        if (!best || w > best.w) best = { at, w };
      }
      if (best) add({ t: 'build', type, at: best.at }, A.STRUCTS[type].cost, best.w);
    }
    for (const s of c.myStructs)
      if (s.type === 'harvester' && !s.deep) {
        const more = A.harvest(c.G, s.tile, true).map((n, r) => n - A.harvest(c.G, s.tile, false)[r]);
        add({ t: 'upgrade', id: s.id }, A.UPGRADE.cost, flowWorth(c, more) * 2.6);
      }
    const berths = A.berths(c.st, c.p);
    if (berths.length) {
      const e = berths[Math.floor(c.rnd() * berths.length)];
      for (const type of A.SHIP_TYPES) add({ t: 'launch', type, e }, A.SHIPS[type].cost, shipWorth(c, type));
    }
    options.sort((x, y) => y.v - x.v);
    const top = options[0];
    if (!top || top.wait > 0) return null; // saving up for something better
    return top.first || top.action;
  }

  /* ---------- sailing ---------- */

  /** The enemy port everyone heads for this turn: close, weak and thinly guarded. */
  function prey(c) {
    if (c.mem.prey !== undefined) return c.foeStructs.find((s) => s.id === c.mem.prey);
    let best = null;
    const army = c.mine.filter((s) => s.type !== 'skiff');
    for (const w of c.foeStructs) {
      if (w.type !== 'port') continue;
      const far = army.length ? army.reduce((n, s) => n + A.shotDist(c.G, s, w), 0) / army.length : A.shotDist(c.G, c.ports[0], w);
      const guard = strength(c.foes.filter((f) => f.p === w.p && A.shotDist(c.G, f, w) <= 4));
      const v = -far * 1.2 - guard * 0.25 - w.hp * 0.25 + (A.ports(c.st, w.p).length === 1 ? 3 : 0);
      if (!best || v > best.v) best = { v, w };
    }
    c.mem.prey = best ? best.w.id : -1;
    return best && best.w;
  }

  function sail(c) {
    for (const s of c.mine) {
      if (s.mp <= 0 || c.mem.done.has(s.id)) continue;
      c.mem.done.add(s.id);
      if (c.rnd() < c.L.idle) continue;
      const to = destination(c, s);
      if (to !== null && to !== s.e) return { t: 'move', ship: s.id, to };
    }
    return null;
  }

  function destination(c, s) {
    const S = A.SHIPS[s.type], far = A.reach(c.st, s, 80), goals = [], own = VALUE[s.type];
    const aim = (e, v, key, slow = 1) => { const r = far.get(e); if (r && (r.stop || e === s.e)) goals.push({ e, v: v - (r.d / S.move) * slow, key }); };

    // New ground, for whoever can claim it from the water.
    for (const t of c.G.tiles) {
      if (c.mem.claims.has(t.i) || A.buildingAt(c.st, t.i)) continue;
      if (c.ports.some((w) => A.tileDist(c.G, w.tile, t.i) <= 1)) continue;
      let w = A.fits(c.G, 'harvester', t.i) ? siteWorth(c, 'harvester', t.i) * 0.5 : 0;
      if (A.fits(c.G, 'port', t.i)) w = Math.max(w, siteWorth(c, 'port', t.i) * 0.4);
      w *= s.type === 'skiff' ? 1.3 : 0.25;
      for (const e of t.e) if (c.G.edges[e].nav) aim(e, w, t.i);
    }
    if (s.type !== 'skiff') {
      const goal = prey(c);
      for (const t of [...c.foes, ...c.foeStructs]) {
        const pre = A.preview(c.st, s, t);
        let w = (pre.deal / A.maxHp(t)) * unitWorth(c, t) * c.L.bold;
        if (c.threat.includes(t)) w = w * 1.6 + 3;
        const main = goal && t.id === goal.id;
        if (main) w += 7 * c.L.bold;
        for (const [e] of far) if (A.inRange(c.G, s.type, e, t)) aim(e, w, undefined, main ? 0.55 : 1);
      }
    }
    // Home for repairs.
    if (s.hp <= S.hp * 0.45)
      for (const w of c.ports) for (const e of c.G.tiles[w.tile].e) aim(e, own * 1.4 + 3);

    if (!goals.length) return null;
    goals.sort((a, b) => b.v - a.v);
    const best = goals.slice(0, 40)
      .map((g) => ({ ...g, v: g.v + c.rnd() * c.L.noise * 2 }))
      .reduce((a, b) => (b.v > a.v ? b : a));
    if (best.key !== undefined) c.mem.claims.add(best.key);
    // Walk back along the route to somewhere we can stop this turn.
    const stops = [];
    for (let e = best.e; e !== -1; e = far.get(e).prev) { const r = far.get(e); if (r.d <= s.mp && (r.stop || e === s.e)) stops.push(e); }
    if (!stops.length) return null;
    // Go in together: hang back while the ships near us are clearly outgunned.
    if (s.type !== 'skiff') {
      const at = { e: stops[0] }, near = (list, d) => strength(list.filter((f) => A.shotDist(c.G, f, at) <= d));
      if (near(c.foes, 4) > near(c.mine, 5) * 1.25 * c.L.bold && !c.threat.length)
        stops.sort((x, y) => danger(c, x, s.type) - danger(c, y, s.type));
    }
    return stops[0];
  }

  A.ai = {
    memory: () => ({ key: '', done: new Set(), claims: new Set(), steps: 0, prey: undefined }),
    next(st, mem, rnd = Math.random) {
      const key = st.round + ':' + st.cur;
      if (mem.key !== key) Object.assign(mem, { key, done: new Set(), claims: new Set(), steps: 0, prey: undefined });
      if (mem.steps++ > 140) return { t: 'end' };
      const c = context(st, mem, rnd);
      return bestAttack(c) || sail(c) || spend(c) || { t: 'end' };
    },
  };
})();
