/* Computer player. Archi.ai.next(state, memory, random) returns the next single
 * action for the current player; call it until it returns {t:'end'}.
 * It sees and does only what a human could.
 */
(function () {
  const A = globalThis.Archi;
  const KELP = 0, SCRAP = 1, OIL = 2, NANITES = 3, URANIUM = 4;
  const WORTH = [0.8, 1, 1.4, 2.6, 5];
  const price = (cost) => cost.reduce((n, c, i) => n + c * WORTH[i], 0);
  const VALUE = {};
  for (const t of A.SHIP_TYPES) VALUE[t] = price(A.SHIPS[t].cost);
  for (const t of A.STRUCT_TYPES) VALUE[t] = price(A.STRUCTS[t].cost);
  A.price = price;

  // noise: how much random error goes into judgements. bold: appetite for
  // fighting. idle: chance to leave a ship where it is.
  // buys: the most it will build and launch in one turn.
  const LEVELS = [
    { noise: 0.9, bold: 0.5, idle: 0.35, buys: 1 },
    { noise: 0.6, bold: 0.7, idle: 0.2, buys: 2 },
    { noise: 0.05, bold: 0.9, idle: 0, buys: 99 },
  ];
  const fights = (s) => A.SHIPS[s.type].shots > 0 && s.type !== 'skiff';

  function context(st, mem, rnd) {
    const p = st.cur, G = A.G(st), L = LEVELS[st.players[p].level] || LEVELS[1];
    const c = {
      st, p, G, L, mem, rnd,
      res: st.players[p].res,
      mine: st.ships.filter((s) => s.p === p),
      foes: st.ships.filter((s) => s.p !== p && A.sees(st, p, s)),
      myStructs: st.structs.filter((s) => s.p === p),
      foeStructs: st.structs.filter((s) => s.p !== p),
    };
    if (c.foes.some((f) => f.type === 'manta')) mem.subs = true;
    c.harbors = c.myStructs.filter((s) => s.type === 'harbor');
    c.works = c.myStructs.filter((s) => s.type === 'factory' || s.type === 'concentrator');
    // What comes in per turn once the factories and concentrators have had their share.
    c.flow = A.income(st, p);
    c.flow[KELP] -= A.appetite(st, p);
    for (const type of ['factory', 'concentrator']) for (const w of c.works) {
      const T = A.STRUCTS[type];
      if (w.type !== type || !w.on || T.uses.some((n, r) => n && c.flow[r] + c.res[r] / 4 < n)) continue;
      T.uses.forEach((n, r) => (c.flow[r] -= n));
      c.flow[T.makes] += A.level(w);
    }
    c.net = c.flow[KELP];
    // How close is trouble? Enemy warships near a harbor or something precious.
    c.threat = c.foes.filter((f) => fights(f) && (c.harbors.some((w) => A.shotDist(G, f, w) <= 5) || c.works.some((w) => A.shotDist(G, f, w) <= 4)));
    return c;
  }

  const strength = (list) => list.reduce((n, s) => n + (s.type === 'skiff' ? 0.5 : VALUE[s.type] * (0.4 + (0.6 * s.hp) / A.maxHp(s))), 0);

  function unitWorth(c, u) {
    // Harbors are the whole point, last harbors most of all.
    if (u.type === 'harbor') return A.harbors(c.st, u.p).length === 1 ? 40 : 26;
    if (u.type === 'factory') return 9 + 3 * A.level(u);
    if (u.type === 'concentrator') return 14 + 5 * A.level(u);
    return VALUE[u.type] * (A.isShip(u) ? 0.9 : 0.8);
  }

  /** Rough damage a ship of this type could take next turn when waiting at e. */
  function danger(c, e, type) {
    let d = 0;
    const at = { e, type, p: c.p, id: -1 };
    for (const f of c.foes) {
      const F = A.SHIPS[f.type];
      if (A.shotDist(c.G, f, at) <= F.move + F.range) d += (F.dmg[type] || 0) * F.shots * 0.7 * (type === 'manta' && !F.sonar ? 0.35 : 1);
    }
    for (const w of c.foeStructs) {
      const T = A.STRUCTS[w.type];
      if (T.hit && A.shotDist(c.G, w, at) <= T.range && A.clear(c.G, w, at) && A.sees(c.st, w.p, at)) d += T.hit;
    }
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
      if (!s.shots) continue;
      const spots = [[s.e, 0]], S = A.SHIPS[s.type], all = [...c.foes, ...c.foeStructs, ...(S.sonar ? c.st.ships.filter((f) => f.p !== c.p && !c.foes.includes(f)) : [])];
      const near = all.filter((t) => A.shotDist(c.G, s, t) <= s.mp + (S.far || S.range));
      if (!near.length) continue;
      if (s.mp > 0) for (const [e, r] of A.reach(c.st, s)) if (r.stop) spots.push([e, r.d]);
      for (const [e, d] of spots) {
        const ts = near.filter((t) => A.aimAt(c.st, s, t, e) === 'ok');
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

  /** Worth of a steady income, weighted towards whatever is scarce. Nothing can
   *  be swapped, so more of what is piling up is worth little. */
  function flowWorth(c, y) {
    const base = [c.net < 3 ? 2 : 0.7, 1.3, 1.7, 2.4, 3];
    let n = 0;
    for (let r = 0; r < 5; r++) if (y[r]) n += y[r] * base[r] * (0.4 + 2 / (1.4 + Math.max(0, c.flow[r] + (r === KELP ? 1 : 0)) + Math.max(0, c.res[r] - 8) / 6));
    return n;
  }
  const yieldAt = (c, type, tile) => A.yieldOf(c.G, { type, tile });
  const count = (list, type) => list.filter((s) => s.type === type).length;

  function siteWorth(c, type, at) {
    const here = type === 'locks' ? { v: at } : { tile: at };
    const near = (range) => c.foes.filter((f) => fights(f) && A.shotDist(c.G, f, here) <= range).length;
    if (type === 'harvester' || type === 'rig') return flowWorth(c, yieldAt(c, type, at)) * 2.6 - near(3) * 1.5;
    if (type === 'locks') {
      // Locks plug the narrow corners on the way to our harbors.
      const V = c.G.verts[at], lanes = V.e.filter((e) => c.G.edges[e].nav).length;
      const guard = c.myStructs.some((s) => s.type === 'locks' && c.G.vdist(s.v, at) <= 2);
      return guard || lanes > 3 ? 0 : V.landTiles * 0.5 + c.threat.length * 1.2 - (c.res[NANITES] < 5 ? 2 : 0);
    }
    // What the tile could have given instead.
    const lost = Math.max(flowWorth(c, yieldAt(c, 'harvester', at)), flowWorth(c, yieldAt(c, 'rig', at)));
    const away = Math.min(...c.harbors.map((w) => A.tileDist(c.G, w.tile, at)));
    if (type === 'factory') {
      const fed = c.flow[OIL] >= 1 && c.flow[SCRAP] >= 2, n = count(c.myStructs, type);
      return (fed ? 19 : 3) - n * 5 - lost - near(4) * 3 - away;
    }
    if (type === 'concentrator') {
      const fed = c.flow[NANITES] >= 1 && c.flow[OIL] >= 0, n = count(c.myStructs, type);
      return (fed ? 38 : 3) - n * 8 - near(4) * 3 - away * 0.7;
    }
    if (type === 'harbor') {
      const room = c.G.tiles[at].n.filter((n) => n >= 0 && !A.buildingAt(c.st, n)).reduce((n, t) => n + Math.max(flowWorth(c, yieldAt(c, 'harvester', t)), flowWorth(c, yieldAt(c, 'rig', t))), 0);
      return 13 - c.harbors.length * 2.8 + Math.min(5, room * 0.5) + Math.min(3, away) - near(4) * 2.5 + (c.threat.length ? 2 : 0) - lost * 0.5;
    }
    if (type === 'tower' || type === 'laser') {
      const guards = c.myStructs.filter((s) => A.STRUCTS[s.type].hit && A.tileDist(c.G, s.tile, at) <= 2).length;
      const keep = c.harbors.some((w) => A.tileDist(c.G, w.tile, at) <= 1) ? 2 : 0;
      const prize = c.works.reduce((n, w) => n + (A.tileDist(c.G, w.tile, at) <= 2 ? 1 + A.level(w) : 0), 0);
      return guards > (type === 'laser' ? 1 : 0) ? 0 : (keep + prize + near(5) * 2) * (type === 'laser' ? 3.2 : 1) - lost;
    }
  }

  /** Turns to wait before a cost can be paid. */
  function afford(c, cost) {
    const have = c.res.slice();
    // Keep food for the fleet aside.
    have[KELP] = Math.max(0, have[KELP] - Math.max(2, -c.net * 3));
    const lack = cost.map((n, r) => Math.max(0, n - have[r]));
    let wait = 0;
    for (let r = 0; r < 5; r++) if (lack[r] > 0) wait = Math.max(wait, c.flow[r] > 0 ? Math.ceil(lack[r] / c.flow[r]) : 9);
    return wait;
  }

  function shipWorth(c, type) {
    const S = A.SHIPS[type], cost = VALUE[type], same = count(c.mine, type);
    // Never raise a fleet that cannot be fed.
    const turns = (c.net - S.eats) < 0 ? c.res[KELP] / (S.eats - c.net) : 99;
    if (turns < 5) return 0;
    if (type === 'skiff') return same === 0 ? 6 : same === 1 && c.st.round < 16 && !c.threat.length ? 2.2 : 0;
    const army = c.mine.filter(fights), mine = strength(army);
    if (type === 'support') return army.length >= 3 && same < army.length / 5 ? cost * 0.9 : 0;
    let rival = 0;
    c.st.players.forEach((q, i) => { if (i !== c.p && q.alive) rival = Math.max(rival, strength(c.foes.filter((f) => f.p === i))); });
    let match = 0;
    for (const f of c.foes) {
      if (!fights(f)) continue;
      const F = A.SHIPS[f.type], near = c.threat.includes(f) ? 1.6 : 0.5;
      match += near * VALUE[f.type] * ((S.dmg[f.type] * S.shots) / F.hp - (F.dmg[type] * F.shots) / S.hp);
    }
    // Early on, build up first unless somebody is at the door.
    const drive = 0.25 + Math.min(0.75, c.st.round * 0.03);
    const siege = ((S.dmg.harbor * S.shots) / 6) * cost * 0.3;
    let v = (cost * drive + Math.min(cost, Math.max(0, rival * 1.15 - mine) * 0.6) + siege) * c.L.bold + Math.max(-cost * 0.4, Math.min(cost * 0.6, match * 0.3)) - same * Math.max(1, cost * 0.22) + c.threat.length * 0.8;
    if (type === 'sentinel') v += c.mem.subs && same < 2 ? 6 : 0;
    if (type === 'mothership') v += c.mine.some((s) => A.SHIPS[s.type].spots) ? 4 : -3;
    return v;
  }

  function spend(c) {
    if (c.mem.bought >= c.L.buys) return null;
    const options = [];
    const add = (action, cost, worth) => {
      const wait = afford(c, cost);
      const v = ((worth + c.rnd() * c.L.noise * 3) / Math.pow(price(cost), 0.8)) * Math.pow(0.75, wait);
      if (worth > 0.8 && wait < 7) options.push({ v, action, wait });
    };
    for (const type of A.STRUCT_TYPES) {
      let best = null;
      for (const at of A.sites(c.st, c.p, type)) {
        const old = type !== 'locks' && A.buildingAt(c.st, at);
        if (old && !(old.type === 'tower' && type === 'laser')) continue;
        const w = siteWorth(c, type, at);
        if (!best || w > best.w) best = { at, w };
      }
      if (best) add({ t: 'build', type, at: best.at }, A.STRUCTS[type].cost, best.w);
    }
    for (const type of A.SHIP_TYPES) {
      const berths = A.berths(c.st, c.p, type), pick = Math.floor(c.rnd() * berths.length);
      if (berths.length) add({ t: 'launch', type, e: berths[pick] }, A.SHIPS[type].cost, shipWorth(c, type));
    }
    options.sort((x, y) => y.v - x.v);
    const top = options[0];
    if (!top || top.wait > 0) return null; // saving up for something better
    c.mem.bought++;
    return top.action;
  }

  /* ---------- sailing ---------- */

  /** The enemy harbor everyone heads for this turn: close, weak and thinly guarded. */
  function prey(c) {
    if (c.mem.prey !== undefined) return c.foeStructs.find((s) => s.id === c.mem.prey);
    let best = null;
    const army = c.mine.filter(fights);
    for (const w of c.foeStructs) {
      if (w.type !== 'harbor') continue;
      const far = army.length ? army.reduce((n, s) => n + A.shotDist(c.G, s, w), 0) / army.length : A.shotDist(c.G, c.harbors[0], w);
      const guard = strength(c.foes.filter((f) => f.p === w.p && A.shotDist(c.G, f, w) <= 4));
      const v = -far * 1.2 - guard * 0.2 - w.hp * 0.25 + (A.harbors(c.st, w.p).length === 1 ? 3 : 0);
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
    const S = A.SHIPS[s.type], far = A.reach(c.st, s, 80), goals = [], own = VALUE[s.type], skiff = s.type === 'skiff';
    const aim = (e, v, key, slow = 1) => { const r = far.get(e); if (r && (r.stop || e === s.e)) goals.push({ e, v: v - (r.d / S.move) * slow, key }); };

    // New ground. Only Skiffs can claim it.
    if (skiff) for (const t of c.G.tiles) {
      if (c.mem.claims.has(t.i) || A.buildingAt(c.st, t.i)) continue;
      if (c.harbors.some((w) => A.tileDist(c.G, w.tile, t.i) <= 1)) continue;
      let w = 0;
      for (const [type, k] of [['harvester', 0.6], ['rig', 0.75], ['concentrator', 0.9], ['harbor', 0.4]])
        if (A.fits(c.G, type, t.i)) w = Math.max(w, siteWorth(c, type, t.i) * k * Math.pow(0.85, afford(c, A.STRUCTS[type].cost)));
      for (const e of t.e) if (w > 0 && c.G.edges[e].nav) aim(e, w - danger(c, e, 'skiff') * 2, t.i);
    } else if (S.heals) {
      for (const f of c.mine) if (fights(f)) {
        const w = 3 + (1 - f.hp / A.maxHp(f)) * VALUE[f.type];
        for (const [e] of far) if (A.shotDist(c.G, { e }, f) <= S.reach) aim(e, w - danger(c, e, s.type) * 0.6);
      }
    } else {
      const goal = prey(c);
      for (const t of [...c.foes, ...c.foeStructs]) {
        const deal = Math.min(t.hp, A.damage(c.G, s, t) * S.shots);
        if (!deal) continue;
        let w = (deal / A.maxHp(t)) * unitWorth(c, t) * c.L.bold;
        if (c.threat.includes(t)) w = w * 1.6 + 3;
        const main = goal && t.id === goal.id, range = S.far && A.spotted(c.st, s, t) ? S.far : S.range;
        if (main) w += 7 * c.L.bold;
        for (const [e] of far) {
          const d = A.shotDist(c.G, { e }, t);
          if (d >= S.min && d <= range && (S.arcs || A.clear(c.G, { e }, t, S.weapon === 'torpedo'))) aim(e, w, undefined, main ? 0.55 : 1);
        }
      }
    }
    // Home for repairs.
    if (s.hp <= S.hp * 0.45)
      for (const w of c.harbors) for (const e of c.G.tiles[w.tile].e) aim(e, own * 1.4 + 3);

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
    if (fights(s)) {
      const at = { e: stops[0] }, near = (list, d) => strength(list.filter((f) => A.shotDist(c.G, f, at) <= d));
      if (near(c.foes, 4) > near(c.mine, 5) * 1.25 * c.L.bold && !c.threat.length)
        stops.sort((x, y) => danger(c, x, s.type) - danger(c, y, s.type));
    }
    return stops[0];
  }

  A.ai = {
    memory: () => ({ key: '', done: new Set(), claims: new Set(), steps: 0, bought: 0, prey: undefined, subs: false }),
    next(st, mem, rnd = Math.random) {
      const key = st.round + ':' + st.cur;
      if (mem.key !== key) Object.assign(mem, { key, done: new Set(), claims: new Set(), steps: 0, bought: 0, prey: undefined });
      if (mem.steps++ > 160) return { t: 'end' };
      const c = context(st, mem, rnd);
      return bestAttack(c) || sail(c) || spend(c) || { t: 'end' };
    },
  };
})();
