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
  for (const t of A.SHIP_TYPES) VALUE[t] = price(A.spent({ type: t, e: 0 }));
  for (const t of A.STRUCT_TYPES) VALUE[t] = price(A.STRUCTS[t].cost);
  A.price = price;
  /** What a gun on land is worth: a tower as a whole, but only the gun of a harbor. */
  const GUN = A.GUNS.map((_, n) => A.GUNS.slice(1, n + 1).reduce((sum, g) => sum + price(g.cost), 0));
  const gunValue = (s) => (s.type === 'harbor' ? GUN[s.gun || 0] : VALUE[s.type]);

  // What it judges by, found by letting versions of it play each other thousands of times.
  const W = {
    // fighting
    hurt: 1.1, kill: 1.92, team: 0.276, take: 0.882, risk: 0.189, relief: 0.783, least: 0.144, port: 32.7, last: 27.1,
    pow: 2.46, mass: 16.9, support: 2.81, towers: 0.422,
    // sailing
    hurry: 1.34, sailRisk: 0.429, main: 11.1, guard: 1.26, home: 0.279, mend: 1.32,
    // building
    gather: 3.38, kelpLow: 1.19, kelp: 1.11, scrap: 7.99, oil: 0.685, glut: 3.93,
    factory: 13.2, factories: 3.24, conc: 24, concs: 14.7, harbor: 60, harbors: 2.67,
    escort: 0.571, exposed: 0.0391,
    tower: 1.54, laser: 6.27, locks: 0.529, forward: 0.582, cover: 0.07, arm: 2.16, armIdle: 0.626,
    // ships
    skiff2: 17.2, skiffMore: 0.927, skiffEnd: 17.7, eng: 11.1, iron: 28.8, spare: 14.2, army: 0.975, drive: 0.449, ramp: 0.0658, match: 0.248, same: 0.202, siege: 0.661,
    // keeping house
    famine: 1.16, turns: 2.28, food: 1.43, plenty: 5.06, larder: 11.9, flood: 27.6, wait: 0.826, dear: 0.647,
  };

  // How well each level plays. Nobody gets anything for free: the weaker ones are
  // held back instead.
  //   noise  random error in its judgements     idle  chance to leave a ship where it is
  //   bold   appetite for fighting              care  how well it sees danger coming
  //   buys   how much it gets round to building in a turn, on average
  //   jobs   knows that a Skiff has better things to do than shoot
  //   plans  thinks ahead: see below
  const LEVELS = [
    { noise: 0.9, bold: 0.6, idle: 0.3, buys: 1.5, care: 0.2 },
    { noise: 0.5, bold: 0.75, idle: 0.15, buys: 1.55, care: 0.6, jobs: true },
    { noise: 0.2, bold: 0.85, idle: 0.04, buys: 3.2, care: 0.9, jobs: true },
    { noise: 0.05, bold: 0.9, idle: 0, buys: 99, care: 1, jobs: true, plans: true },
  ];
  const fights = (s) => !!A.SHIPS[s.type].weapon && s.type !== 'skiff';

  function context(st, mem, rnd, W) {
    const p = st.cur, G = A.G(st), L = LEVELS[st.players[p].level] || LEVELS[1];
    const c = {
      st, p, G, L, mem, rnd, W,
      res: st.players[p].res,
      mine: st.ships.filter((s) => s.p === p),
      foes: st.ships.filter((s) => s.p !== p && A.sees(st, p, s)),
      myStructs: st.structs.filter((s) => s.p === p),
      foeStructs: st.structs.filter((s) => s.p !== p),
    };
    if (c.foes.some((f) => f.type === 'manta')) mem.subs = true;
    c.fleet = c.mine.filter(fights);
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
    // Food to spare per turn, counting what is in store.
    c.feed = c.net + c.res[KELP] / c.W.larder;
    // How close is trouble? Enemy warships near a harbor or something precious.
    c.threat = c.foes.filter((f) => fights(f) && (c.harbors.some((w) => A.shotDist(G, f, w) <= 5) || c.works.some((w) => A.shotDist(G, f, w) <= 4)));
    c.guns = c.foeStructs.filter((w) => A.spec(w).hit);
    c.risks = new Map();
    return c;
  }

  const power = (s) => (s.type === 'skiff' ? 0.5 : VALUE[s.type] * (0.4 + (0.6 * s.hp) / A.maxHp(s)));
  const strength = (list) => list.reduce((n, s) => n + power(s), 0);

  /** Every edge an enemy ship could hit next turn: where it can sail, and its range from there. */
  function zone(c, f) {
    const F = A.SHIPS[f.type], G = c.G, deep = new Uint8Array(G.verts.length).fill(99), queue = [];
    const start = (v) => { if (deep[v]) { deep[v] = 0; queue.push(v); } };
    const sea = A.waters(c.st, f, F.move);
    for (const e of sea.list) if (sea.stop[e] || e === f.e) { start(G.edges[e].a); start(G.edges[e].b); }
    for (let h = 0; h < queue.length; h++) {
      const v = queue[h], d = deep[v] + 1;
      if (d < F.range) for (const n of G.verts[v].n) if (deep[n] > d) { deep[n] = d; queue.push(n); }
    }
    return deep;
  }

  /** What waiting at e is likely to cost, in the same coin as the worth of a ship. */
  function risk(c, s, e, open) {
    const key = s.id + ':' + e + (open ? '!' : '');
    let v = c.risks.get(key);
    if (v !== undefined) return v;
    const G = c.G, { a, b } = G.edges[e], at = { e, type: s.type, p: c.p, id: s.id, up: open || s.up }, sub = s.type === 'manta';
    let dmg = 0, str = 0;
    c.zones ||= c.foes.filter((f) => A.SHIPS[f.type].shots).map((f) => ({ f, str: power(f), hit: zone(c, f) }));
    for (const z of c.zones) {
      const F = A.SHIPS[z.f.type];
      if (Math.min(z.hit[a], z.hit[b]) >= F.range) continue;
      const d = (F.dmg[s.type] || 0) * F.shots * (sub && !open && !F.sonar && !A.sees(c.st, z.f.p, at) ? 0.25 : 1);
      dmg += d; str += z.str * Math.min(1, d);
    }
    for (const w of c.guns) {
      const T = A.spec(w);
      if (A.shotDist(G, w, at) > T.range || A.aimAt(c.st, w, at) !== 'ok') continue;
      dmg += T.hit * c.W.towers; str += gunValue(w);
    }
    if (!dmg) v = 0;
    else {
      let mates = 0;
      for (const m of c.fleet) if (m.id !== s.id && A.shotDist(G, m, at) <= c.W.mass) mates += power(m);
      v = VALUE[s.type] * Math.pow(Math.min(1.3, dmg / s.hp), c.W.pow) * (str / (str + c.W.support * mates)) * c.L.care;
    }
    c.risks.set(key, v);
    return v;
  }

  function unitWorth(c, u) {
    // Harbors are the whole point, last harbors most of all.
    if (u.type === 'harbor') return (A.harbors(c.st, u.p).length === 1 ? c.W.last : c.W.port) + gunValue(u);
    if (u.type === 'factory') return 9 + 3 * A.level(u);
    if (u.type === 'concentrator') return 14 + 5 * A.level(u);
    return VALUE[u.type] * (A.isShip(u) ? 0.9 : 0.8);
  }

  /** The best shot any ship or tower can take now, if one is worth it. Shooting costs a
   *  Skiff its one job of the turn, so unless it can finish something off, that comes last. */
  function bestAttack(c, last) {
    const options = [], could = new Map();
    for (const s of [...c.mine, ...c.myStructs]) {
      const ship = A.isShip(s), S = A.spec(s);
      if (ship ? !s.shots : s.fired !== false) continue;
      const busy = ship && S.builds && c.L.jobs && !last;
      const near = [...c.foes, ...c.foeStructs].filter((t) => (!busy || A.damage(c.G, s, t) >= t.hp) && A.shotDist(c.G, s, t) <= (ship ? s.mp : 0) + (S.far || S.range));
      if (!near.length) continue;
      const spots = [s.e];
      if (ship && s.mp > 0) { const sea = A.waters(c.st, s); for (const e of sea.list) if (sea.stop[e]) spots.push(e); }
      const safest = ship ? Math.min(...spots.map((e) => risk(c, s, e))) : 0;
      const best = new Map();
      for (const e of spots) for (const t of near) {
        if (A.aimAt(c.st, s, t, e) !== 'ok') continue;
        // Whatever the towers would do on the way there is part of what it takes.
        const pre = A.preview(c.st, s, t, e);
        let cost = 0;
        if (ship) {
          const own = VALUE[s.type];
          cost = pre.take >= s.hp ? own * 1.3 : (pre.take / S.hp) * own * c.W.take;
          cost += c.W.risk * (risk(c, s, e, true) - safest * c.W.relief) + (e === s.e ? 0 : 0.02);
        }
        const old = best.get(t.id);
        if (!old || cost < old.cost) best.set(t.id, { s, t, e, cost, ...pre });
      }
      for (const o of best.values()) { options.push(o); could.set(o.t.id, (could.get(o.t.id) || 0) + o.deal * (ship ? s.shots : 1)); }
    }
    let top = null;
    for (const o of options) {
      const w = unitWorth(c, o.t), left = o.t.hp - o.deal, rest = could.get(o.t.id) - o.deal;
      let v = (o.deal / A.maxHp(o.t)) * w * c.W.hurt;
      if (o.kill) v += w * c.W.kill;
      else if (c.L.care && rest >= left) v += w * c.W.kill * c.W.team * (o.deal / o.t.hp);
      // Finishing what is already damaged beats spreading fire around.
      v *= 1 + 0.5 * (1 - o.t.hp / A.maxHp(o.t));
      v = v * (0.6 + 0.6 * c.L.bold) - o.cost;
      if (v > c.W.least && (!top || v > top.v)) top = { v, ...o };
    }
    if (!top) return null;
    const shot = { t: 'attack', ship: top.s.id, target: top.t.id };
    if (top.e === top.s.e) return shot;
    c.mem.then = shot;
    return { t: 'move', ship: top.s.id, to: top.e };
  }

  /* ---------- economy ---------- */

  /** Worth of a steady income, weighted towards whatever is scarce. Nothing can
   *  be swapped, so more of what is piling up is worth little. */
  function flowWorth(c, y) {
    const base = [c.W.kelp + (c.W.kelpLow - c.W.kelp) * Math.max(0, Math.min(1, 1 - c.feed / c.W.plenty)), c.W.scrap, c.W.oil, 2.4, 3];
    let n = 0;
    for (let r = 0; r < 5; r++) if (y[r]) n += y[r] * base[r] * (0.4 + 2 / (1.4 + Math.max(0, c.flow[r] + (r === KELP ? 1 : 0)) + Math.max(0, c.res[r] - c.W.glut) / 6));
    return n;
  }
  /** How much water a launcher on this tile would command. It never changes, so work it out once. */
  function cover(G, tile) {
    G.cover ||= new Map();
    if (!G.cover.has(tile)) G.cover.set(tile, G.edges.filter((e) => e.nav && A.shotDist(G, { tile }, { e: e.i }) <= A.STRUCTS.tower.range && A.open(G, A.STRUCTS.tower, { tile }, { e: e.i })).length);
    return G.cover.get(tile);
  }
  /** How likely something that takes several turns to build is to be finished, by who is near enough to object. */
  function chance(c, type, here) {
    const turns = A.turnsOf(c.st, type);
    if (turns < 2) return 1;
    const near = (list, range) => strength(list.filter((s) => A.shotDist(c.G, s, here) <= range));
    const foes = near(c.foes.filter(fights), 3 + turns), mates = near(c.fleet, 4);
    return 1 / (1 + Math.max(0, foes - mates * c.W.escort) * (turns - 1) * c.W.exposed);
  }
  const yieldAt = (c, type, tile) => A.yieldOf(c.G, { type, tile });
  const count = (list, type) => list.filter((s) => s.type === type).length;

  function siteWorth(c, type, at) {
    const here = type === 'locks' ? { v: at } : { tile: at };
    const near = (range) => c.foes.filter((f) => fights(f) && A.shotDist(c.G, f, here) <= range).length;
    if (type === 'harvester' || type === 'rig') return flowWorth(c, yieldAt(c, type, at)) * c.W.gather - near(3) * 1.5;
    if (type === 'locks') {
      // Locks plug the narrow corners on the way to our harbors.
      const V = c.G.verts[at], lanes = V.e.filter((e) => c.G.edges[e].nav).length;
      const guard = c.myStructs.some((s) => s.type === 'locks' && c.G.vdist(s.v, at) <= 2);
      return guard || lanes > 3 ? 0 : V.landTiles * c.W.locks + c.threat.length * 1.2 - (c.res[NANITES] < 5 ? 2 : 0);
    }
    // What the tile could have given instead.
    const lost = Math.max(flowWorth(c, yieldAt(c, 'harvester', at)), flowWorth(c, yieldAt(c, 'rig', at)));
    const away = Math.min(...c.harbors.map((w) => A.tileDist(c.G, w.tile, at)));
    if (type === 'factory') {
      const fed = c.flow[OIL] >= 1 && c.flow[SCRAP] >= 2, n = count(c.myStructs, type);
      return (fed ? c.W.factory : 3) - n * c.W.factories - lost - near(4) * 3 - away;
    }
    if (type === 'concentrator') {
      const fed = c.flow[NANITES] >= 1 && c.flow[OIL] >= 0, n = count(c.myStructs, type);
      return (fed ? c.W.conc : 3) - n * c.W.concs - near(4) * 3 - away * 0.7;
    }
    if (type === 'harbor') {
      if (A.crowded(c.st, c.p, at)) return 0;
      const room = c.G.tiles[at].n.filter((n) => n >= 0 && !A.buildingAt(c.st, n)).reduce((n, t) => n + Math.max(flowWorth(c, yieldAt(c, 'harvester', t)), flowWorth(c, yieldAt(c, 'rig', t))), 0);
      return (c.W.harbor - c.harbors.length * c.W.harbors + Math.min(5, room * 0.5) + Math.min(3, away) - near(4) * 2.5 + (c.threat.length ? 2 : 0) - lost * 0.5) * chance(c, type, here);
    }
    if (type === 'tower' || type === 'laser') {
      const guards = c.myStructs.filter((s) => A.STRUCTS[s.type].hit && A.tileDist(c.G, s.tile, at) <= 2).length;
      const keep = c.harbors.some((w) => A.tileDist(c.G, w.tile, at) <= 1) ? 2 : 0;
      const prize = c.works.reduce((n, w) => n + (A.tileDist(c.G, w.tile, at) <= 2 ? 1 + A.level(w) : 0), 0);
      const laser = type === 'laser', reach = laser ? c.foeStructs.filter((s) => A.shotDist(c.G, s, here) <= A.STRUCTS.laser.range && A.clear(c.G, here, s)).reduce((n, s) => n + unitWorth(c, s) * (A.STRUCTS.laser.land || 0) / A.maxHp(s), 0) : 0;
      return (guards > (laser ? 1 : 0) + c.res[SCRAP] / 40 ? 0 : (keep + prize + near(5) * 2) * (laser ? c.W.laser : c.W.tower * cover(c.G, at) * c.W.cover / 2)) + reach * c.W.forward - lost;
    }
  }

  /** A gun for a harbor is for whoever is close by; a laser also burns what they have built. */
  function gunWorth(c, s, gun) {
    const near = c.foes.filter((f) => A.damage(c.G, f, s) && A.shotDist(c.G, f, s) <= 5).length;
    const reach = gun.land ? c.foeStructs.filter((t) => A.shotDist(c.G, s, t) <= gun.range && A.clear(c.G, s, t)).reduce((n, t) => n + (unitWorth(c, t) * gun.land) / A.maxHp(t), 0) : 0;
    return (c.W.armIdle + near * c.W.arm) * (gun.hit - (A.spec(s).hit || 0)) + reach * c.W.forward;
  }

  /** What may make way for a factory when there is no land left for one. */
  const spare = (c, s) => {
    const y = s.type === 'rig' || s.type === 'harvester' ? A.yieldOf(c.G, s) : null;
    return !!y && !y[KELP] && y.every((n, r) => !n || c.res[r] > 30);
  };

  /** A price as it feels: what is piling up is easily spent. */
  const paid = (c, cost) => cost.reduce((n, v, r) => n + (v * WORTH[r]) / (1 + Math.max(0, c.res[r] - 12) / c.W.flood), 0.5);

  /** Turns to wait before a cost can be paid. */
  function afford(c, cost, res = c.res) {
    const have = res.slice();
    // Keep food for the fleet aside.
    have[KELP] = Math.max(0, have[KELP] - Math.max(2, -c.net * 3));
    let wait = 0;
    for (let r = 0; r < 5; r++) { const lack = cost[r] - have[r]; if (cost[r] && lack > 0) wait = Math.max(wait, c.flow[r] > 0 ? Math.ceil(lack / c.flow[r]) : 9); }
    return wait;
  }

  function shipWorth(c, type) {
    const S = A.SHIPS[type], cost = VALUE[type], same = count(c.mine, type);
    // Never raise a fleet that cannot be fed.
    const turns = (c.net - S.eats) < 0 ? c.res[KELP] / (S.eats - c.net) : 99;
    if (turns < c.W.turns) return 0;
    // One Engineer at a time will do, once there is oil for what it builds.
    // Plate over Gunboats once scrap is piling up.
    if (type === 'ironclad') return c.res[SCRAP] >= A.SHIPS[type].cost[SCRAP] + c.W.spare ? c.W.iron : 0;
    if (type === 'engineer') return !same && c.flow[OIL] >= 1 ? c.W.eng : 0;
    if (type === 'skiff') return same === 0 ? 6 : same < 5 && ((c.st.round < c.W.skiffEnd && !c.threat.length) || c.res[SCRAP] > 25) ? c.W.skiff2 - (same - 1) * c.W.skiffMore : 0;
    const army = c.fleet, mine = strength(army);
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
    const drive = c.W.drive + Math.min(0.75, c.st.round * c.W.ramp);
    const siege = ((S.dmg.harbor * S.shots) / 6) * cost * c.W.siege;
    let v = (cost * drive + Math.min(cost, Math.max(0, rival * 1.15 - mine) * 0.6) + siege) * c.L.bold + Math.max(-cost * 0.4, Math.min(cost * 0.6, match * c.W.match)) - (cost * c.W.same * 4 * same) / (army.length + 3) + c.threat.length * 0.8;
    v -= S.eats * c.W.food * Math.max(0, 1 - (c.feed - S.eats) / c.W.plenty);
    if (v > 0) v *= c.W.army;
    if (type === 'sentinel') v += c.mem.subs && same < 2 ? 6 : 0;
    if (type === 'mothership') v += c.mine.some((s) => A.SHIPS[s.type].spots) ? 4 : -3;
    return v;
  }

  function spend(c) {
    // Whoever is hoarding gets round to more, or two of them could go on for ever.
    if (!c.mem.bought) c.mem.limit = Math.floor(c.L.buys + c.rnd() + Math.max(0, c.res[SCRAP] - 40) / 40);
    if (c.mem.bought >= c.mem.limit) return null;
    const options = [];
    const add = (action, cost, worth) => {
      const wait = afford(c, cost);
      const v = ((worth + c.rnd() * c.L.noise * 3) / Math.pow(paid(c, cost), c.W.dear)) * Math.pow(c.W.wait, wait);
      if (worth > 0.8 && wait < 7) options.push({ v, action, wait, cost });
    };
    for (const type of A.STRUCT_TYPES) {
      if (afford(c, A.STRUCTS[type].cost) > 6) continue;
      let best = null;
      const sites = A.sites(c.st, c.p, type), full = type === 'factory' && !count(c.works, type) && !sites.some((at) => !A.buildingAt(c.st, at));
      for (const at of sites) {
        const old = type !== 'locks' && A.buildingAt(c.st, at);
        if (old && !(old.type === 'tower' && type === 'laser') && !(full && spare(c, old))) continue;
        const w = siteWorth(c, type, at);
        if (!best || w > best.w) best = { at, w };
      }
      if (best) add({ t: 'build', type, at: best.at }, A.STRUCTS[type].cost, best.w);
    }
    for (const s of c.harbors) {
      const gun = A.nextGun(s);
      if (gun) add({ t: 'arm', id: s.id }, gun.cost, gunWorth(c, s, gun));
    }
    for (const type of A.SHIP_TYPES) {
      const berths = A.berths(c.st, c.p, type);
      if (berths.length || type === 'engineer') add({ t: 'launch', type, e: berths[0] }, A.SHIPS[type].cost, shipWorth(c, type));
    }
    options.sort((x, y) => y.v - x.v);
    // While saving up for something, only buy what does not put it off.
    const saving = [];
    for (const o of options) {
      if (o.wait > 0 || o.action.e === undefined && o.action.t === 'launch') { if (!c.L.care) return null; saving.push(o); continue; }
      const left = c.res.map((n, r) => n - o.cost[r]);
      if (saving.some((s) => afford(c, s.cost, left) > s.wait)) continue;
      c.mem.bought++;
      if (o.action.t === 'launch') o.action.e = berth(c, o.action.type);
      return o.action;
    }
    return null;
  }

  /** Launch where it is safe, and on the side facing the enemy. */
  function berth(c, type) {
    const goal = prey(c), s = { id: -1, p: c.p, type, hp: A.SHIPS[type].hp };
    let best = null;
    for (const e of A.berths(c.st, c.p, type)) {
      const v = risk(c, s, e) + (goal ? A.shotDist(c.G, { e }, goal) * 0.3 : 0) + c.rnd() * 0.2;
      if (!best || v < best.v) best = { e, v };
    }
    return best.e;
  }

  /* ---------- sailing ---------- */

  /** The enemy harbor everyone heads for this turn: close, weak and thinly guarded. */
  function prey(c) {
    if (c.mem.prey !== undefined) return c.foeStructs.find((s) => s.id === c.mem.prey);
    let best = null;
    const army = c.fleet;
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
      const refit = overhaul(c, s);
      if (refit) return refit;
      c.mem.done.add(s.id);
      if (c.rnd() < c.L.idle) continue;
      const to = destination(c, s);
      if (to !== null && to !== s.e) return { t: 'move', ship: s.id, to };
    }
    return null;
  }

  /** A ship in harbor may be worth more upgraded. */
  function overhaul(c, s) {
    const type = A.upgradeOf(s.type);
    if (!type || shipWorth(c, type) <= 0 || afford(c, A.SHIPS[type].cost) || !A.berths(c.st, c.p, type).includes(s.e) || (type === 'engineer' && risk(c, s, s.e) > 1)) return null;
    if (c.mem.bought >= (c.mem.limit ||= Math.floor(c.L.buys + c.rnd()))) return null;
    c.mem.bought++;
    return { t: 'launch', type, e: s.e };
  }

  function destination(c, s) {
    const S = A.SHIPS[s.type], far = A.waters(c.st, s, 80), own = VALUE[s.type], skiff = !!S.builds;
    // Only the best TOP goals matter, so forget the rest every now and then.
    const TOP = 40;
    let goals = [], least = -Infinity;
    const aim = (e, v, key, slow = 1) => {
      if (!(far.stop[e] || e === s.e) || (v -= (far.d[e] / S.move) * slow) <= least) return;
      if (goals.push({ e, v, key }) > TOP * 6) { goals = goals.sort((a, b) => b.v - a.v).slice(0, TOP); least = goals[TOP - 1].v; }
    };

    // New ground. Only Skiffs and Engineers can claim it.
    const claims = skiff ? [['harvester', 0.6], ['rig', 0.75], ['factory', 0.6], ['concentrator', 0.9], ['harbor', 0.4], ['laser', 0.4]].filter(([type]) => s.type === 'engineer' || !A.STRUCTS[type].expert)
      .map(([type, k]) => [type, k, afford(c, A.STRUCTS[type].cost)]).filter((x) => x[2] < 9) : [];
    if (skiff) {
      // With no land left for a factory, something else can make way.
      const full = !count(c.works, 'factory') && !c.harbors.some((h) => c.G.tiles[h.tile].n.some((n) => n >= 0 && A.fits(c.G, 'factory', n) && !A.buildingAt(c.st, n)));
      for (const t of c.G.tiles) {
        const old = A.buildingAt(c.st, t.i), swap = old && full && old.p === c.p && spare(c, old);
        if (c.mem.claims.has(t.i) || (old && !swap)) continue;
        const near = !swap && c.harbors.some((w) => A.tileDist(c.G, w.tile, t.i) <= 1);
        let w = 0;
        for (const [type, k, wait] of claims) if ((!swap || type === 'factory') && (!near || A.STRUCTS[type].expert) && A.fits(c.G, type, t.i)) w = Math.max(w, siteWorth(c, type, t.i) * k * Math.pow(0.85, wait));
        for (const e of t.e) if (w > 0 && c.G.edges[e].nav) aim(e, w - risk(c, s, e) * 2, t.i);
      }
      // One Skiff goes home to become an Engineer.
      const w = s.type === 'skiff' && !c.mem.claims.has('refit') ? shipWorth(c, 'engineer') * Math.pow(0.7, afford(c, A.SHIPS.engineer.cost)) : 0;
      if (w > 0) for (const h of c.harbors) if (!h.fresh) for (const e of c.G.tiles[h.tile].e) aim(e, w - risk(c, s, e) * 2, 'refit');
    } else if (S.heals) {
      for (const f of c.mine) if (fights(f)) {
        const w = 3 + (1 - f.hp / A.maxHp(f)) * VALUE[f.type];
        for (const e of far.list) if (A.shotDist(c.G, { e }, f) <= S.reach) aim(e, w - risk(c, s, e) * 0.6);
      }
    } else {
      const goal = prey(c);
      for (const t of [...c.foes, ...c.foeStructs]) {
        const deal = Math.min(t.hp, A.damage(c.G, s, t) * S.shots);
        if (!deal) continue;
        let w = (deal / A.maxHp(t)) * unitWorth(c, t) * c.L.bold;
        if (c.threat.includes(t)) w = w * c.W.guard + 3;
        const main = goal && t.id === goal.id, range = S.far && A.spotted(c.st, s, t) ? S.far : S.range;
        if (main) w += c.W.main * c.L.bold;
        const slow = main ? 0.55 : 1;
        for (const e of far.list) {
          if (w - (far.d[e] / S.move) * slow <= least) break;
          const d = A.shotDist(c.G, { e }, t);
          if (d >= S.min && d <= range && A.open(c.G, S, { e }, t)) aim(e, w, undefined, slow);
        }
      }
    }
    // Home for repairs.
    if (s.hp <= S.hp * c.W.home)
      for (const w of c.harbors) if (!w.fresh) for (const e of c.G.tiles[w.tile].e) aim(e, own * c.W.mend + 3);

    if (!goals.length) return null;
    goals.sort((a, b) => b.v - a.v);
    const best = goals.slice(0, TOP)
      .map((g) => ({ ...g, v: g.v + c.rnd() * c.L.noise * 2 }))
      .reduce((a, b) => (b.v > a.v ? b : a));
    if (best.key !== undefined) c.mem.claims.add(best.key);
    // As far along the way as it is wise to go this turn.
    const back = A.waters(c.st, { ...s, e: best.e }, 80);
    let stop = null;
    for (const e of far.list) {
      if (far.d[e] > s.mp) break;
      if (!(far.stop[e] || e === s.e)) continue;
      const left = back.d[e] < 255 ? back.d[e] : 99;
      const v = -left * c.W.hurry - risk(c, s, e) * c.W.sailRisk - far.d[e] * 0.01;
      if (!stop || v > stop.v) stop = { e, v };
    }
    return stop && stop.e;
  }

  /* ---------- thinking ahead ---------- */

  // Ways to play a turn. The best computer players try all of them on a copy of
  // the game and see how each one turns out.
  const FIGHT = [
    {},
    { risk: 0.35, sailRisk: 0.35, least: 0.3, main: 1.6 },
    { risk: 2, sailRisk: 2.2 },
    { risk: 1.4, sailRisk: 1.5, main: 0.2, guard: 2, hurry: 0.7 },
    { risk: 0.1, sailRisk: 0.1, hurt: 1.4 },
    { hurt: 0.5, kill: 1.7, team: 1.5, risk: 1.2 },
  ];
  // Once the best of those is known, other ways to spend.
  const SPEND = [
    { army: 2.2, factory: 0.6, conc: 0.6, harbor: 0.6, gather: 0.6 },
    { army: 0.4, factory: 1.5, conc: 1.5, harbor: 1.4, gather: 1.3 },
  ];
  // How many rounds each of them is played on for. One is not enough to see what a harbor
  // under fire comes to, or what more land early on is good for.
  const AHEAD = 3;
  const styled = (...all) => { const w = { ...W }; for (const S of all) for (const n in S) w[n] *= S[n]; return w; };
  const fresh = () => ({ key: '', done: new Set(), claims: new Set(), steps: 0, phase: 0, then: null, bought: 0, limit: 0, prey: undefined, subs: false, plan: null, blunt: false, enough: false });

  /** With too many mouths to feed, better to scrap a few ships in harbor than to starve them all. */
  function cull(c) {
    const { st, p } = c;
    let lack = A.appetite(st, p) - A.income(st, p)[KELP] - c.res[KELP], cost = 0, first = null;
    if (lack <= 0) return null;
    const bite = st.players[p].hunger + 1, loss = c.mine.reduce((n, s) => n + VALUE[s.type] * Math.min(1, bite / s.hp), 0);
    const list = c.mine.filter((s) => A.canScrap(st, s)).map((s) => ({ s, eats: A.SHIPS[s.type].eats, v: power(s) - price(A.salvage(s)) * 0.8 })).sort((a, b) => a.v / a.eats - b.v / b.eats);
    for (const o of list) if (lack > 0) { lack -= o.eats; cost += o.v; first ||= o.s; }
    return lack <= 0 && cost < loss * c.W.famine ? { t: 'scrap', id: first.id } : null;
  }

  function step(st, mem, rnd, w) {
    if (mem.steps++ > 160) return { t: 'end' };
    // Having sailed up to something, shoot at it.
    const shot = mem.then, gun = shot && A.find(st, shot.ship);
    mem.then = null;
    if (gun && A.targets(st, gun).some((t) => t.id === shot.target)) return shot;
    const c = context(st, mem, rnd, w);
    // Fight, sail, see whether that has opened up another shot, then go shopping.
    // Skiffs that found nothing to build may shoot after all.
    for (; mem.phase < 6; mem.phase++) {
      const a = [bestAttack, sail, bestAttack, spend, bestAttack, cull][mem.phase](c, mem.phase === 4);
      if (a) return a;
    }
    return { t: 'end' };
  }

  // What a position is worth when looking ahead.
  const E = { last: 45.1, port: 40.1, thing: 0.645, years: 3.71, f0: 0.608, f1: 0.97, f2: 1.12, f3: 1.7, f4: 3.29, works: 0.812, store: 0.479 };
  /** Everything one player owns and can look forward to. */
  function wealth(st, p) {
    const P = st.players[p], G = A.G(st), ports = A.harbors(st, p);
    if (!P.alive) return 0;
    let n = 0;
    for (const s of st.ships) if (s.p === p) n += power(s);
    for (const s of st.structs) if (s.p === p) {
      // Against the hull it has when it is finished.
      const f = 0.35 + 0.65 * s.hp / A.spec(s).hp;
      if (s.type === 'harbor') n += (ports.length === 1 ? E.last : E.port) * f + gunValue(s) * E.thing;
      else {
        const y = A.yieldOf(G, s), T = A.STRUCTS[s.type];
        n += f * (VALUE[s.type] * E.thing + (y ? E.years * y.reduce((m, v, r) => m + v * E['f' + r], 0) : 0) + (T.uses && s.on ? E.years * (A.level(s) + 0.4) * E['f' + T.makes] * E.works : 0));
      }
    }
    return n + P.res.reduce((m, v, r) => m + Math.min(v, 14) * WORTH[r] * E.store, 0);
  }
  function verdict(st, p) {
    if (st.winner >= 0) return st.winner === p ? 1e4 : -1e4;
    if (!st.players[p].alive) return -1e4;
    const all = st.players.map((_, i) => wealth(st, i)), them = all.filter((_, i) => i !== p && st.players[i].alive);
    return all[p] - 0.5 * Math.max(...them) - 0.5 * them.reduce((a, b) => a + b, 0) / Math.sqrt(them.length);
  }
  const copy = (st) => ({ ...st, players: st.players.map((p) => ({ ...p, res: p.res.slice() })), ships: st.ships.map((s) => ({ ...s })), structs: st.structs.map((s) => ({ ...s })) });
  const spotted = (st, p) => st.ships.filter((s) => s.p !== p && A.sees(st, p, s)).map((s) => s.id);

  /** Try one style of turn on a copy of the game. */
  function begin(st, mem, S) {
    const me = st.cur, sim = copy(st);
    // Nobody can plan for a Manta they have not found.
    sim.ships = sim.ships.filter((s) => A.sees(st, me, s));
    // Expect everybody to play well.
    sim.players.forEach((q) => { q.level = LEVELS.length - 1; });
    return { sim, me, S, w: styled(...S), acts: null, left: AHEAD, own: { ...fresh(), subs: mem.subs } };
  }
  /** Play the next player's turn in it. True once it has gone on for long enough to see who is better off. */
  function advance(t, rnd) {
    const { sim, me } = t, p = sim.cur, first = !t.acts, own = first ? t.own : fresh();
    if (first) t.acts = [];
    while (sim.cur === p && sim.winner < 0) { const a = step(sim, own, rnd, first ? t.w : W); if (first) t.acts.push(a); A.apply(sim, a); }
    // Everybody else gets to answer, and so on for a few rounds, unless that finishes us.
    if (sim.winner < 0 && sim.players[me].alive && !(sim.cur === me && !--t.left)) return false;
    t.v = verdict(sim, me);
    return true;
  }

  const ai = A.ai = {
    W, E, LEVELS,
    memory: fresh,
    /** Think about the turn a little longer, by one player's turn. True while there is more to consider.
     *  Setting memory.enough makes it settle for the best plan so far. */
    ponder(st, mem, rnd = Math.random) {
      const key = st.round + ':' + st.cur;
      if (mem.key !== key) Object.assign(mem, fresh(), { key, subs: mem.subs });
      if (mem.blunt || !LEVELS[st.players[st.cur].level]?.plans) return false;
      const P = (mem.plan ||= { next: 0, best: null, now: null }), n = FIGHT.length;
      if ((mem.enough && P.best) || (!P.now && P.next >= n + SPEND.length)) return false;
      if (!P.now) { const k = P.next++; P.now = begin(st, mem, k < n ? [FIGHT[k]] : [P.best.S[0], SPEND[k - n]]); }
      if (advance(P.now, rnd)) { if (!P.best || P.now.v > P.best.v) P.best = P.now; P.now = null; }
      return !!P.now || P.next < n + SPEND.length;
    },
    next(st, mem, rnd = Math.random) {
      while (ai.ponder(st, mem, rnd));
      const acts = mem.plan && mem.plan.best.acts;
      if (acts && acts.length) {
        // Something may turn up that was not in the plan. Then think again.
        const a = acts.shift(), now = copy(st), known = new Set(spotted(st, st.cur));
        try {
          A.apply(now, a);
          if (a.t !== 'end' && spotted(now, st.cur).some((id) => !known.has(id))) mem.plan = null;
          return a;
        } catch { mem.plan = null; mem.blunt = true; }
      }
      return step(st, mem, rnd, W);
    },
  };
})();
