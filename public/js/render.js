/* Map drawing, camera, picking and animation.
 *
 * The islands are painted once to an offscreen canvas. Everything that moves
 * is drawn from sprites, which trail behind the game state: play(event)
 * animates one rules event, sync(state) snaps every sprite to the truth.
 */
(function () {
  const A = globalThis.Archi;
  const U = 64;              // world pixels per hex edge
  const INSET = 0.23;        // how far the shore sits back from a water edge
  const TAU = Math.PI * 2;
  const FONT = '800 {n}px "Avenir Next Condensed", "Roboto Condensed", Bahnschrift, "Arial Narrow", system-ui, sans-serif';
  const font = (n) => FONT.replace('{n}', n);

  let cv, ctx, dpr = 1, W = 0, H = 0;
  let st = null, G = null, base = null, baseBox = null;
  const sprites = new Map();
  let fx = [];
  const cam = { x: 0, y: 0, z: 1, to: null };
  const pad = { top: 0, right: 0, bottom: 0, left: 0 };
  const calm = globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const R = (A.render = {
    cam, pad, sprites, speed: 1,
    // What the interface wants highlighted.
    ui: { selected: 0, ready: new Set(), moves: [], watched: new Set(), berths: [], tiles: [], verts: [], targets: [], blocked: [], aim: 0, hover: null, color: 0, viewer: 0 },
  });
  const now = () => performance.now() / 1000;
  const wait = (s) => new Promise((ok) => setTimeout(ok, (s * 1000) / R.speed));
  const V = (v) => ({ x: G.verts[v].x * U, y: G.verts[v].y * U });
  const E = (e) => ({ x: G.edges[e].x * U, y: G.edges[e].y * U });
  const C = (t) => ({ x: G.tiles[t].x * U, y: G.tiles[t].y * U });
  /** Where a ship floats on its edge: the middle, or nudged clear of locks at one end. */
  function berth(e) {
    const m = E(e), a = !!A.locksAt(st, G.edges[e].a), b = !!A.locksAt(st, G.edges[e].b);
    if (a === b) return m;
    const from = V(a ? G.edges[e].a : G.edges[e].b);
    return { x: m.x + (m.x - from.x) * 0.26, y: m.y + (m.y - from.y) * 0.26 };
  }
  /** A Manta lies to one side of whatever floats above it. */
  function mooring(e, low) {
    const m = berth(e);
    if (!low || !A.shipAt(st, e)) return m;
    const a = G.edges[e].ang + Math.PI / 2;
    return { x: m.x + Math.cos(a) * 19, y: m.y + Math.sin(a) * 19 };
  }
  const home = (u) => (A.isShip(u) ? mooring(u.e, A.SHIPS[u.type].under) : u.v !== undefined ? V(u.v) : C(u.tile));

  /* ---------- islands ---------- */

  /** Trace the shoreline of every island as closed loops of points. */
  function shoreline(G, rnd) {
    const next = new Map(), key = (p) => Math.round(p.x * 1000) + ',' + Math.round(p.y * 1000);
    const link = (list) => { for (let i = 0; i + 1 < list.length; i++) next.set(key(list[i]), list[i + 1]); };
    const starts = [];
    const cut = (v, e) => {
      // Where the shore crosses a dry edge, measured from its corner v.
      const a = G.verts[v], ed = G.edges[e], b = G.verts[ed.a === v ? ed.b : ed.a];
      const d = a.water ? 0.33 : 0.17;
      return { x: a.x + (b.x - a.x) * d, y: a.y + (b.y - a.y) * d };
    };
    for (const t of G.tiles) {
      if (!t.land) continue;
      const corner = [];
      for (let k = 0; k < 6; k++) {
        const v = G.verts[t.v[k]], e0 = t.e[(k + 5) % 6], e1 = t.e[k];
        const n0 = G.edges[e0].nav, n1 = G.edges[e1].nav;
        if (n0 && n1) {
          const f = INSET * 1.1547 * (v.water ? 1.25 : 0.8);
          const p = { x: v.x + (t.x - v.x) * f, y: v.y + (t.y - v.y) * f };
          corner.push({ first: p, last: p });
        } else if (n0) corner.push({ first: cut(v.i, e1) });
        else if (n1) corner.push({ last: cut(v.i, e0) });
        else {
          corner.push({});
          if (v.open) { const a = cut(v.i, e0), b = cut(v.i, e1); link([a, b]); starts.push(a); }
        }
      }
      for (let k = 0; k < 6; k++) {
        const e = G.edges[t.e[k]];
        if (!e.nav) continue;
        const a = corner[k].last, b = corner[(k + 1) % 6].first;
        const mid = (f) => {
          const px = G.verts[t.v[k]].x * (1 - f) + G.verts[t.v[(k + 1) % 6]].x * f;
          const py = G.verts[t.v[k]].y * (1 - f) + G.verts[t.v[(k + 1) % 6]].y * f;
          const n = Math.hypot(t.x - e.x, t.y - e.y), d = INSET + (rnd() - 0.4) * 0.07;
          return { x: px + ((t.x - e.x) / n) * d, y: py + ((t.y - e.y) / n) * d };
        };
        link([a, mid(0.32), mid(0.68), b]);
        starts.push(a);
      }
    }
    const loops = [], used = new Set();
    for (const s of starts) {
      if (used.has(key(s))) continue;
      const loop = [];
      let p = s;
      while (p && !used.has(key(p))) { used.add(key(p)); loop.push(p); p = next.get(key(p)); }
      loops.push(loop);
    }
    return loops;
  }

  function coastPath(loops) {
    const p = new Path2D();
    for (const l of loops) {
      const n = l.length, m = (i) => ({ x: ((l[i % n].x + l[(i + 1) % n].x) / 2) * U, y: ((l[i % n].y + l[(i + 1) % n].y) / 2) * U });
      const s = m(0);
      p.moveTo(s.x, s.y);
      for (let i = 1; i <= n; i++) { const q = m(i); p.quadraticCurveTo(l[i % n].x * U, l[i % n].y * U, q.x, q.y); }
      p.closePath();
    }
    return p;
  }

  const hexPath = (c, t, r) => {
    c.beginPath();
    for (let k = 0; k < 6; k++) { const a = ((60 * k - 30) * Math.PI) / 180; c.lineTo(t.x * U + Math.cos(a) * r, t.y * U + Math.sin(a) * r); }
    c.closePath();
  };
  function ground(t) {
    if (t.mount) return A.ROCK;
    if (t.res[1]) return '#67594b';
    if (t.res[2]) return '#50493d';
    return '#7a6a50';
  }

  /** A mountain fills its tile and stops at the edge of it. Neighbouring ones run
   *  together. Everything is drawn from back to front. */
  function paintMountains(c) {
    const area = new Path2D(), peaks = [], rnd = A.rng(st.seed + 9);
    for (const t of G.tiles) if (t.mount) {
      for (let k = 0; k < 6; k++) { const a = ((60 * k - 30) * Math.PI) / 180, p = [t.x * U + Math.cos(a) * U, t.y * U + Math.sin(a) * U]; if (k) area.lineTo(...p); else area.moveTo(...p); }
      area.closePath();
      for (const [x, y, h, w] of A.massif(rnd)) peaks.push([t.x * U + x, t.y * U + y, h, w]);
    }
    for (const e of G.edges) if (!e.nav && e.t.every((i) => G.tiles[i].mount)) peaks.push([e.x * U, e.y * U + 14, 30 + rnd() * 8, 25]);
    c.save(); c.clip(area);
    for (const p of peaks.sort((a, b) => a[1] - b[1] || a[0] - b[0])) A.drawPeak(c, p, rnd);
    c.restore();
  }

  function paintBase() {
    const w = (Math.sqrt(3) * (2 * G.R + 1) + 1.2) * U, h = (3 * G.R + 2 + 1.2) * U;
    baseBox = { x: -w / 2, y: -h / 2, w, h };
    const small = Math.min(screen.width, screen.height) < 700;
    const s = Math.min(3, Math.sqrt((small ? 7e6 : 12e6) / (w * h)));
    base = document.createElement('canvas');
    base.width = Math.ceil(w * s); base.height = Math.ceil(h * s);
    const c = base.getContext('2d'), rnd = A.rng(st.seed + 5);
    c.scale(s, s); c.translate(w / 2, h / 2);
    c.lineJoin = c.lineCap = 'round';

    for (const t of G.tiles) { hexPath(c, t, U + 13); c.fillStyle = 'rgba(120,170,140,.08)'; c.fill(); }
    for (const t of G.tiles) {
      const near = t.n.some((n) => n >= 0 && G.tiles[n].land);
      hexPath(c, t, U + 0.6);
      c.fillStyle = near ? ['#1f4f50', '#1d4b4d'][t.i % 2] : ['#173e44', '#153a40'][t.i % 2];
      c.fill();
    }
    c.strokeStyle = 'rgba(205,220,180,.32)'; c.lineWidth = 2; c.setLineDash([1, 7]);
    c.beginPath();
    for (const e of G.edges) if (e.nav) { const a = V(e.a), b = V(e.b); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    c.stroke(); c.setLineDash([]);

    const coast = coastPath(shoreline(G, rnd));
    for (const [lw, col] of [[32, 'rgba(134,150,104,.2)'], [18, 'rgba(158,168,120,.26)']]) { c.lineWidth = lw; c.strokeStyle = col; c.stroke(coast); }
    c.save(); c.translate(0, 9); c.fillStyle = '#211b19'; c.strokeStyle = A.INK; c.lineWidth = 3.4; c.stroke(coast); c.fill(coast, 'evenodd'); c.restore();
    c.save(); c.translate(0, 4); c.fillStyle = '#3d312a'; c.fill(coast, 'evenodd'); c.restore();
    c.fillStyle = '#9c8a66'; c.fill(coast, 'evenodd');
    c.save();
    c.clip(coast, 'evenodd');
    for (const t of G.tiles) if (t.land) { hexPath(c, t, U + 0.7); c.fillStyle = ground(t); c.fill(); }
    // Grit.
    for (const t of G.tiles) if (t.land) for (let i = 0; i < 46; i++) {
      c.fillStyle = rnd() < 0.5 ? 'rgba(12,14,16,.2)' : 'rgba(225,205,160,.13)';
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * U; c.beginPath(); c.arc(t.x * U + Math.cos(a) * d, t.y * U + Math.sin(a) * d, 0.8 + rnd() * 2.6, 0, TAU); c.fill();
    }
    c.strokeStyle = 'rgba(12,14,16,.34)'; c.lineWidth = 2.4;
    c.beginPath();
    for (const e of G.edges) if (!e.nav) { const a = V(e.a), b = V(e.b); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    c.stroke();
    c.lineWidth = 9; c.strokeStyle = '#9c8a66'; c.stroke(coast);
    paintMountains(c);
    c.restore();
    c.lineWidth = 3; c.strokeStyle = A.INK; c.stroke(coast);
    for (const t of G.tiles) if (t.land) { c.save(); c.translate(t.x * U, t.y * U); c.scale(0.92, 0.92); A.scenery(c, t, rnd);
      A.units(t).forEach((u, i) => { c.save(); c.translate(u.x, u.y); A.drawUnit(c, u.r, 0, false, t.i + i); c.restore(); });
      c.restore(); }
  }

  /* ---------- sprites ---------- */

  function addSprite(u) {
    const ship = A.isShip(u), at = home(u);
    const s = { id: u.id, ship, type: u.type, p: u.p, x: at.x, y: at.y, ang: ship ? G.edges[u.e].ang : 0, hp: u.hp, max: A.maxHp(u), low: ship && !!A.SHIPS[u.type].under, seen: true, open: u.type === 'harbor' ? shores(u.tile) : null, born: -9, flash: -9, seed: (u.id * 1.7) % 6 };
    sprites.set(u.id, s);
    trim(s, u);
    return s;
  }
  /** The directions a tile has water in: every side that a ship, or a torpedo, can come from. */
  function shores(tile) {
    const t = G.tiles[tile];
    return t.e.map((e) => G.edges[e]).filter((e) => e.nav).map((e) => Math.atan2(e.y - t.y, e.x - t.x));
  }
  /** Copy across what only changes the look. */
  function trim(s, u) {
    s.off = u.on === false || !!u.fresh; s.lvl = u.on !== undefined ? A.level(u) : 0; s.gun = u.fired !== undefined; s.loaded = u.fired === false; s.up = !!u.up;
    s.arms = u.gun || 0; s.left = +(u.fresh || 0); s.stage = u.fresh ? A.stage(u).at : -1; s.fit = !!u.fit; s.max = A.maxHp(u);
    s.at = { e: u.e, v: u.v, tile: u.tile };
  }
  /** Decide which Mantas the person at the screen can see. */
  function look() {
    for (const s of sprites.values()) if (s.low) { const u = st.ships.find((q) => q.id === s.id); if (u) { s.up = !!u.up; s.seen = A.sees(st, R.ui.viewer, u); } }
  }
  /** Ids of everything on show. */
  R.shown = () => { look(); return [...sprites.values()].filter((s) => s.seen).map((s) => s.id); };
  R.sync = function (state = st) {
    st = state;
    const live = new Set();
    for (const u of [...st.ships, ...st.structs]) {
      live.add(u.id);
      const s = sprites.get(u.id);
      if (!s || s.type !== u.type) { addSprite(u); continue; }
      const at = home(u);
      s.x = at.x; s.y = at.y; s.hp = u.hp; s.max = A.maxHp(u); trim(s, u); s.anim = null;
      if (s.ship) {
        const a = G.edges[u.e].ang;
        s.ang = Math.cos(s.ang - a) >= 0 ? a : a + Math.PI;
      }
    }
    for (const id of [...sprites.keys()]) if (!live.has(id)) sprites.delete(id);
    look();
  };
  R.load = function (state) {
    st = state; G = A.G(st);
    sprites.clear(); fx = [];
    paintBase();
    R.sync(st);
  };

  /* ---------- animation ---------- */

  const spritePos = (id) => { const s = sprites.get(id); return s && s.seen ? { x: s.x, y: s.y - (s.ship ? 0 : 7) } : null; };
  const addFx = (kind, dur, data) => fx.push({ kind, t0: now(), dur: dur / Math.min(R.speed, 1.6), ...data });
  R.float = (x, y, text, color = '#fff') => addFx('text', 1.1, { x, y, text, color });

  function boom(x, y, big) {
    addFx('ring', 0.5, { x, y, r: big ? 58 : 26 });
    const cols = ['#ffe9a8', '#f2a33a', '#d8512f', '#4b4a48'];
    for (let i = 0; i < (big ? 20 : 7); i++) {
      const a = Math.random() * TAU, v = (big ? 26 : 12) + Math.random() * (big ? 46 : 20);
      addFx('bit', 0.45 + Math.random() * 0.4, { x, y, dx: Math.cos(a) * v, dy: Math.sin(a) * v, r: (big ? 5 : 3) + Math.random() * (big ? 8 : 3), color: cols[i % 4] });
    }
  }

  /** The water a torpedo throws up. */
  function plume(x, y) {
    for (let i = 0; i < 9; i++) addFx('bit', 0.4 + Math.random() * 0.35, { x: x + (Math.random() - 0.5) * 16, y, dx: (Math.random() - 0.5) * 34, dy: -22 - Math.random() * 40, r: 4 + Math.random() * 5, color: i % 3 ? '#cfe6df' : '#fff' });
  }

  /** Bring something into view if it is off to the side. */
  R.show = function (x, y) {
    const p = R.toScreen(x, y), m = 50;
    if (p.x > pad.left + m && p.x < W - pad.right - m && p.y > pad.top + m && p.y < H - pad.bottom - m) return false;
    cam.to = { x, y, z: cam.z };
    return true;
  };

  /** Pan so that these places sit between two screen heights. */
  R.reveal = function ({ berths = [], verts = [], tiles = [] }, top, bottom) {
    const pts = [...berths.map(E), ...verts.map(V), ...tiles.map(C)];
    if (!pts.length || pts.every((p) => { const s = R.toScreen(p.x, p.y); return s.x > 16 && s.x < W - 16 && s.y > top + 24 && s.y < bottom - 30; })) return;
    const mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
    cam.to = { x: mid('x'), y: mid('y') + (centre().y - (top + bottom) / 2) / cam.z, z: cam.z };
  };

  R.play = async function (ev) {
    const sfx = A.audio.sfx;
    if (ev.t === 'move') {
      const s = sprites.get(ev.id);
      if (!s) return;
      const end = mooring(ev.path[ev.path.length - 1].e, s.low), was = s.seen;
      look();
      // Nothing to show of a Manta that slips from one hiding place to another.
      if (!was && !s.seen) { s.x = end.x; s.y = end.y; s.at = { e: ev.path.at(-1).e }; return; }
      const after = s.seen;
      s.seen = true;
      if (R.show(end.x, end.y)) await wait(0.35);
      const pts = ev.path.map((p) => ({ mid: E(p.e), via: p.via >= 0 ? V(p.via) : null }));
      pts[0].mid = { x: s.x, y: s.y };
      pts[pts.length - 1].mid = end;
      const dur = (0.16 + 0.15 * (pts.length - 1)) / R.speed;
      s.anim = { pts, t0: now(), dur };
      sfx('move');
      await wait(dur * R.speed);
      s.anim = null; s.x = end.x; s.y = end.y; s.seen = after; s.at = { e: ev.path.at(-1).e };
    } else if (ev.t === 'shot') {
      look();
      const a = spritePos(ev.from), b = spritePos(ev.to), target = sprites.get(ev.to), from = sprites.get(ev.from);
      if (!a || !b) return;
      if (R.show(b.x, b.y)) await wait(0.35);
      if (from) a.y -= from.type === 'laser' ? 30 : from.arms ? [0, 10, 26][from.arms] : 0;
      const dur = { scrapgun: 0.24, cannon: 0.32, torpedo: 0.6, seeker: 0.7, laser: 0.7, drone: 1.7, arc: 0.4 }[ev.weapon];
      const wet = ev.weapon === 'torpedo' || ev.weapon === 'seeker', shot = { a, b, weapon: ev.weapon, color: from && st.players[from.p].color };
      // Round the land, if there is any in between.
      if (wet) shot.way = route(a, from && target ? A.course(G, from.at, target.at).map(V) : [], b);
      addFx('shot', dur * Math.min(R.speed, 1.6) / R.speed, shot);
      sfx(ev.weapon, 1 / R.speed);
      await wait(dur);
      if (ev.weapon === 'drone') addFx('shot', 0.9, { ...shot, home: true });
      if (wet) plume(b.x, b.y);
      if (from && from.gun) from.loaded = false;
      if (target) { target.hp = ev.hp; target.flash = now(); const u = A.find(st, ev.to); if (u) trim(target, u); }
      boom(b.x, b.y, false);
      sfx('hit');
      R.float(b.x, b.y - 24, '−' + ev.dmg, '#ffb59c');
      await wait(0.28);
    } else if (ev.t === 'destroy') {
      const p = spritePos(ev.id);
      sprites.delete(ev.id);
      if (p) boom(p.x, p.y, true);
      sfx('boom');
      const loot = ev.loot.map((n, r) => ({ n, r })).filter((l) => l.n);
      if (p) addFx('loot', 1.5, { x: p.x, y: p.y - 10, list: loot });
      await wait(0.5);
    } else if (ev.t === 'out') {
      for (const id of ev.gone) { const p = spritePos(id); sprites.delete(id); if (p) boom(p.x, p.y, true); }
      if (ev.gone.length) sfx('boom');
      await wait(0.5);
    } else if (ev.t === 'build' || ev.t === 'launch') {
      const u = [...st.ships, ...st.structs].find((u) => u.id === ev.id);
      if (!u) return;
      const s = addSprite(u);
      look();
      if (!s.seen) return;
      if (R.show(s.x, s.y)) await wait(0.35);
      s.born = now();
      addFx('ring', 0.6, { x: s.x, y: s.y, r: 44 });
      sfx(ev.t);
      await wait(0.38);
    } else if (ev.t === 'arm') {
      const s = sprites.get(ev.id), u = A.find(st, ev.id);
      if (!s || !u) return;
      if (R.show(s.x, s.y)) await wait(0.35);
      trim(s, u);
      addFx('ring', 0.6, { x: s.x, y: s.y - 14, r: 40 });
      sfx('build');
      await wait(0.38);
    } else if (ev.t === 'mode') {
      const s = sprites.get(ev.id);
      if (s) trim(s, A.find(st, ev.id));
    } else if (ev.t === 'scrapped') {
      const p = spritePos(ev.id);
      sprites.delete(ev.id);
      if (!p) return;
      boom(p.x, p.y, false);
      addFx('loot', 1.4, { x: p.x, y: p.y - 10, list: ev.back.map((n, r) => ({ n, r })).filter((l) => l.n) });
      sfx('build');
      await wait(0.35);
    } else if (ev.t === 'works') {
      for (const w of ev.list) {
        const p = spritePos(w.id), s = sprites.get(w.id), u = A.find(st, w.id);
        if (s && u) trim(s, u);
        if (p) addFx('loot', 1.6, { x: p.x, y: p.y - 26, list: [{ n: w.n, r: w.r }] });
      }
      sfx('works');
      await wait(0.45);
    } else if (ev.t === 'hunger') {
      for (const h of ev.list) {
        const s = sprites.get(h.id);
        if (s) { s.hp = h.hp; s.flash = now(); if (s.seen) R.float(s.x, s.y - 24, '−' + ev.n, '#f2a33a'); }
      }
      sfx('hunger');
      await wait(0.6);
    } else if (ev.t === 'grown') {
      // The next part of the work, or the finished building.
      for (const g of ev.list) {
        const s = sprites.get(g.id), u = A.find(st, g.id);
        if (!s || !u) continue;
        s.hp = u.hp; trim(s, u);
        addFx('ring', 0.6, { x: s.x, y: s.y, r: 44 });
      }
      sfx('build');
      await wait(0.3);
    } else if (ev.t === 'repair') {
      for (const h of ev.list) {
        const s = sprites.get(h.id);
        if (s) { s.hp = h.hp; if (s.seen) R.float(s.x, s.y - 26, '+' + h.n, '#b7d98a'); }
      }
      A.audio.sfx('repair');
      await wait(0.25);
    } else if (ev.t === 'income') {
      if (ev.gain.some(Boolean)) {
        for (const f of ev.from) { const p = spritePos(f.id); if (p) addFx('loot', 1.4, { x: p.x, y: p.y - 26, list: f.y.map((n, r) => ({ n, r })).filter((l) => l.n) }); }
        sfx('income');
        await wait(0.35);
      }
    }
  };

  /* ---------- camera ---------- */

  const centre = () => ({ x: (pad.left + W - pad.right) / 2, y: (pad.top + H - pad.bottom) / 2 });
  R.toScreen = (x, y) => { const c = centre(); return { x: (x - cam.x) * cam.z + c.x, y: (y - cam.y) * cam.z + c.y }; };
  R.toWorld = (x, y) => { const c = centre(); return { x: (x - c.x) / cam.z + cam.x, y: (y - c.y) / cam.z + cam.y }; };
  const fitZoom = () => Math.min((W - pad.left - pad.right) / (baseBox.w - 30), (H - pad.top - pad.bottom) / (baseBox.h - 30));
  function clamp() {
    cam.z = Math.max(Math.min(fitZoom() * 0.9, 0.6), Math.min(2.4, cam.z));
    const mx = baseBox.w / 2, my = baseBox.h / 2;
    cam.x = Math.max(-mx, Math.min(mx, cam.x));
    cam.y = Math.max(-my, Math.min(my, cam.y));
  }
  R.fit = function (whole) {
    cam.to = null;
    cam.x = cam.y = 0;
    // On a phone the whole board would be too small to tap, so start closer.
    cam.z = whole ? fitZoom() : Math.min(1.5, Math.max(fitZoom(), 0.72));
    clamp();
  };
  R.pan = (dx, dy) => { cam.to = null; cam.x -= dx / cam.z; cam.y -= dy / cam.z; clamp(); };
  R.zoom = function (f, sx, sy) {
    cam.to = null;
    const a = R.toWorld(sx, sy);
    cam.z *= f; clamp();
    const b = R.toWorld(sx, sy);
    cam.x += a.x - b.x; cam.y += a.y - b.y; clamp();
  };
  R.home = function (p) {
    const port = A.harbors(st, p)[0];
    if (port && fitZoom() < cam.z * 0.95) cam.to = { ...C(port.tile), z: cam.z };
  };
  R.resize = function () {
    dpr = Math.min(globalThis.devicePixelRatio || 1, 2.5);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (baseBox) clamp();
  };

  /** Nearest thing to a screen point from lists of edges, vertices, tiles and units. */
  R.pick = function (sx, sy, { edges = [], verts = [], tiles = [], units = [] }, radius = 30) {
    if (tiles.length) { const t = R.tileAt(sx, sy); return t && tiles.includes(t.i) ? { tile: t.i } : null; }
    let best = null, bd = radius;
    const test = (p, hit, bias = 0) => { const s = R.toScreen(p.x, p.y), d = Math.hypot(s.x - sx, s.y - sy) + bias; if (d < bd) { bd = d; best = hit; } };
    for (const e of edges) test(E(e), { e });
    for (const v of verts) test(V(v), { v });
    for (const id of units) { const p = spritePos(id); if (p) test(p, { id }, -4); }
    return best;
  };
  R.tileAt = function (sx, sy) {
    const w = R.toWorld(sx, sy);
    let best = null, bd = U;
    for (const t of G.tiles) { const d = Math.hypot(t.x * U - w.x, t.y * U - w.y); if (d < bd) { bd = d; best = t; } }
    return best;
  };

  /* ---------- drawing ---------- */

  function drawEdge(e, color, width, len = 0.27) {
    const m = E(e), a = G.edges[e].ang, dx = Math.cos(a) * U * len, dy = Math.sin(a) * U * len;
    ctx.beginPath(); ctx.moveTo(m.x - dx, m.y - dy); ctx.lineTo(m.x + dx, m.y + dy);
    ctx.lineCap = 'round'; ctx.strokeStyle = A.INK; ctx.lineWidth = width + 5; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  function drawPlot(tile, hot, t) {
    hexPath(ctx, G.tiles[tile], U * 0.8);
    ctx.fillStyle = hot ? 'rgba(255,240,190,.5)' : `rgba(255,226,150,${0.2 + 0.07 * Math.sin(t * 4)})`; ctx.fill();
    ctx.lineJoin = 'round'; ctx.strokeStyle = A.INK; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = hot ? '#fff' : '#ffdf94'; ctx.lineWidth = 3.6; ctx.stroke();
  }

  function drawSite(v, hot, t) {
    const p = V(v), r = 11 + Math.sin(t * 4) * 1.2 + (hot ? 4 : 0);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fillStyle = hot ? '#fff' : 'rgba(255,255,255,.82)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = A.INK; ctx.stroke();
  }

  function place(s, t) {
    const a = s.anim;
    if (!a) return;
    const n = a.pts.length - 1, f = Math.min(1, (t - a.t0) / a.dur) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const p = a.pts[i].mid, q = a.pts[i + 1].mid, c = a.pts[i + 1].via;
    s.x = (1 - k) * (1 - k) * p.x + 2 * k * (1 - k) * c.x + k * k * q.x;
    s.y = (1 - k) * (1 - k) * p.y + 2 * k * (1 - k) * c.y + k * k * q.y;
    s.ang = Math.atan2(2 * (1 - k) * (c.y - p.y) + 2 * k * (q.y - c.y), 2 * (1 - k) * (c.x - p.x) + 2 * k * (q.x - c.x));
    if (Math.random() < 0.4) addFx('bit', 0.6, { x: s.x - Math.cos(s.ang) * 20, y: s.y - Math.sin(s.ang) * 20, dx: 0, dy: 0, r: 5, color: 'rgba(190,205,180,.5)', plain: true });
  }

  function bar(s, t) {
    const w = 34, y = s.y + (s.ship ? 20 : 19), f = Math.max(0, s.hp / s.max);
    ctx.fillStyle = A.INK; ctx.beginPath(); ctx.roundRect(s.x - w / 2 - 2, y - 2, w + 4, 9, 4.5); ctx.fill();
    ctx.fillStyle = f > 0.55 ? '#8fbf52' : f > 0.28 ? '#e5b32f' : '#e0492c';
    if (f > 0) { ctx.beginPath(); ctx.roundRect(s.x - w / 2, y, Math.max(5, w * f), 5, 2.5); ctx.fill(); }
  }

  function drawSprite(s, t) {
    const pop = Math.min(1, (t - s.born) / 0.35), k = pop < 1 ? 0.3 + 0.7 * (1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2)) : 1;
    const shake = t - s.flash < 0.25 ? Math.sin(t * 90) * 3 : 0;
    ctx.save();
    ctx.translate(s.x + shake, s.y);
    if (s.ship) {
      const bob = calm ? 0 : Math.sin(t * 1.6 + s.seed);
      ctx.save(); ctx.translate(2, 6); ctx.rotate(s.ang); ctx.fillStyle = 'rgba(4,8,10,.45)'; ctx.beginPath(); ctx.ellipse(0, 0, 23 * k, 11 * k, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.translate(0, bob * 1.3); ctx.rotate(s.ang + bob * 0.025); ctx.scale(k, k);
      if (s.low && !s.up) ctx.globalAlpha = 0.62;
      A.drawShip(ctx, s.type, st.players[s.p].color, calm ? 0 : t + s.seed);
      ctx.globalAlpha = 1;
      ctx.rotate(-s.ang);
    } else {
      ctx.scale(k, k);
      A.drawStruct(ctx, s.type, st.players[s.p].color, calm ? 0 : t + s.seed, s);
      // A harbor always has land at its foot, whichever sides its channels are on.
      if (s.left) { ctx.font = font(15); A.drawSign(ctx, 0, s.type === 'harbor' ? 36 : 13, s.left); }
      else { if (s.lvl) pips(s); if (s.gun) lamp(0, s.loaded ? '#ffd27a' : '#2b3133'); }
    }
    ctx.restore();
  }

  /** One lamp per level of a factory or concentrator. A tower has one that is lit while it is loaded. */
  function lamp(x, color) {
    ctx.beginPath(); ctx.arc(x, 11, 4.4, 0, TAU);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = A.INK; ctx.lineWidth = 2; ctx.stroke();
  }
  function pips(s) {
    for (let i = 0; i < A.TOP; i++) lamp((i - (A.TOP - 1) / 2) * 11, i < s.lvl && !s.off ? A.RES_COLORS[A.STRUCTS[s.type].makes] : '#2b3133');
  }

  function drawFx(f, t) {
    const k = Math.min(1, (t - f.t0) / f.dur);
    if (f.kind === 'ring') {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + 0.7 * Math.sqrt(k)), 0, TAU);
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; ctx.lineWidth = 7 * (1 - k) + 1; ctx.stroke();
    } else if (f.kind === 'bit') {
      const e = 1 - (1 - k) * (1 - k);
      ctx.globalAlpha = f.plain ? 1 - k : 1;
      ctx.beginPath(); ctx.arc(f.x + f.dx * e, f.y + f.dy * e, Math.max(0.1, f.r * (1 - k)), 0, TAU);
      ctx.fillStyle = f.color; ctx.fill();
      if (!f.plain) { ctx.strokeStyle = A.INK; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.globalAlpha = 1;
    } else if (f.kind === 'text') {
      ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
      ctx.font = font(24); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.strokeStyle = A.INK; ctx.lineWidth = 6; ctx.strokeText(f.text, f.x, f.y - 26 * k);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - 26 * k);
      ctx.globalAlpha = 1;
    } else if (f.kind === 'loot') {
      ctx.globalAlpha = Math.min(1, (1 - k) * 2.5);
      ctx.font = font(17); ctx.textAlign = 'left'; ctx.lineJoin = 'round';
      f.list.forEach((l, i) => {
        const x = f.x + (i - (f.list.length - 1) / 2) * 42, y = f.y - 30 * Math.sqrt(k);
        ctx.save(); ctx.translate(x - 8, y); ctx.scale(0.8, 0.8); A.drawToken(ctx, l.r); ctx.restore();
        ctx.strokeStyle = A.INK; ctx.lineWidth = 5; ctx.strokeText('+' + l.n, x + 3, y + 6);
        ctx.fillStyle = '#fff'; ctx.fillText('+' + l.n, x + 3, y + 6);
      });
      ctx.globalAlpha = 1;
    } else if (f.kind === 'shot') drawShot(f, k);
  }

  function drawShot({ a, b, weapon, way, color, home }, k) {
    const dash = (from, to, color, w) => {
      const p = (f) => [a.x + (b.x - a.x) * Math.max(0, Math.min(1, f)), a.y + (b.y - a.y) * Math.max(0, Math.min(1, f))];
      ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...p(from)); ctx.lineTo(...p(to));
      ctx.strokeStyle = A.INK; ctx.lineWidth = w + 5; ctx.stroke(); ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
    };
    const ball = (x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = A.INK; ctx.lineWidth = 2.6; ctx.stroke(); };
    if (weapon === 'cannon') for (let i = 0; i < 3; i++) { const q = k * 1.6 - i * 0.28; if (q > 0 && q < 1) dash(q - 0.07, q, '#ffd27a', 4); }
    if (weapon === 'scrapgun') for (let i = 0; i < 4; i++) { const q = k * 1.4 - i * 0.12; if (q > 0 && q < 1) ball(a.x + (b.x - a.x) * q + Math.sin(i * 5) * 7, a.y + (b.y - a.y) * q + Math.cos(i * 5) * 7, 2.6, '#a9a08c'); }
    // A laser is one steady line from muzzle to target for as long as it lasts.
    if (weapon === 'laser') {
      const f = k < 0.08 ? k / 0.08 : k > 0.75 ? (1 - k) / 0.25 : 1, hum = calm ? 1 : 1 + 0.12 * Math.sin(k * 70);
      ctx.lineCap = 'round'; ctx.globalAlpha = f;
      for (const [w, col] of [[26, 'rgba(198,255,61,.22)'], [15, A.INK], [10, '#c6ff3d'], [4, '#fbffe6']]) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = col; ctx.lineWidth = w * hum; ctx.stroke();
      }
      ball(a.x, a.y, 7 * hum, '#fbffe6'); ball(b.x, b.y, 11 * hum, '#e9ff9c');
      ctx.globalAlpha = 1;
    }
    if (weapon === 'arc') {
      const n = 7, len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      for (const [w, col] of [[9, A.INK], [4.5, '#7fe3ff'], [1.8, '#fff']]) {
        ctx.lineJoin = ctx.lineCap = 'round'; ctx.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
        for (const side of [1, 2]) {
          ctx.beginPath(); ctx.moveTo(a.x, a.y);
          for (let i = 1; i < n; i++) { const o = Math.sin(Math.floor(k * 9) * 7.3 + i * 4.1 * side) * 13; ctx.lineTo(a.x + ((b.x - a.x) * i) / n + nx * o, a.y + ((b.y - a.y) * i) / n + ny * o); }
          ctx.lineTo(b.x, b.y); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    if (weapon === 'drone') for (let i = 0; i < DRONES; i++) flyDrone(i, a, b, k, home, color);
    if (weapon === 'torpedo') swim(way, k, 0, 1, '#d98f4e');
    // A pair that weaves along, with a glowing nose.
    if (weapon === 'seeker') for (const i of [0, 1]) swim(way, Math.min(1, k * 1.12 - i * 0.12), (i ? -8 : 8) * Math.sin(k * Math.PI) * (1 + 0.5 * Math.sin(k * 14)), 0.72, '#a4532c', '#7fe3ff');
  }

  /** The way from a to b past some corners, cutting each of them a little: 0..1 -> where, and heading where. */
  function route(a, corners, b) {
    const n = Math.max(1, corners.length), mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    const turns = corners.length ? corners : [mid(a, b)], stops = [a, ...turns.slice(1).map((c, i) => mid(turns[i], c)), b];
    return (q) => {
      const f = Math.max(0, Math.min(1, q)) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, p = stops[i], c = turns[i], r = stops[i + 1];
      return {
        x: (1 - k) * (1 - k) * p.x + 2 * k * (1 - k) * c.x + k * k * r.x, y: (1 - k) * (1 - k) * p.y + 2 * k * (1 - k) * c.y + k * k * r.y,
        ang: Math.atan2((1 - k) * (c.y - p.y) + k * (r.y - c.y), (1 - k) * (c.x - p.x) + k * (r.x - c.x)),
      };
    };
  }

  /** A torpedo with a trail of bubbles. off = how far to the side of its way. */
  function swim(way, k, off, size, color, nose) {
    if (k <= 0 || k >= 1) return;
    const at = (q) => { const p = way(q); return { x: p.x - Math.sin(p.ang) * off, y: p.y + Math.cos(p.ang) * off, ang: p.ang }; };
    for (let i = 1; i < 8; i++) {
      const q = k - i * 0.045;
      if (q <= 0) break;
      const p = at(q), side = Math.sin(k * 30 + i * 2) * 3;
      ctx.beginPath(); ctx.arc(p.x - Math.sin(p.ang) * side, p.y + Math.cos(p.ang) * side, (4.6 - i * 0.4) * size, 0, TAU);
      ctx.fillStyle = `rgba(235,255,255,${0.75 - i * 0.09})`; ctx.fill();
    }
    const p = at(k);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang); ctx.scale(size, size);
    ctx.beginPath(); ctx.moveTo(-12, -6); ctx.lineTo(-6, 0); ctx.lineTo(-12, 6); ctx.lineJoin = 'round'; ctx.strokeStyle = A.INK; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-10, -4, 20, 8, 4); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = A.INK; ctx.lineWidth = 2.6; ctx.stroke();
    if (nose) { ctx.beginPath(); ctx.arc(7, 0, 2.6, 0, TAU); ctx.fillStyle = nose; ctx.fill(); }
    ctx.restore();
  }

  /* A Mothership's drones: out to the target, round it while they shoot, and home. */
  const DRONES = 4, OUT = 0.36, BOLTS = 4;
  /** Where one of them is on its rounds, a little above the target. */
  const circling = (i, b, k) => {
    const turn = i % 2 ? -1 : 1, w = (i * TAU) / DRONES + 0.5 + turn * (k - OUT) * 9.5, r = 38 + Math.sin(k * 11 + i * 2) * 8;
    return { x: b.x + Math.cos(w) * r, y: b.y - 14 + Math.sin(w) * r * 0.72 };
  };
  function flyDrone(i, a, b, k, home, color) {
    const at = (k) => {
      if (home) {
        // Every one of them peels off by itself, and shrinks onto the deck.
        const q = Math.max(0, Math.min(1, k * 1.25 - i * 0.08)), from = circling(i, b, 1), e = q * q * (3 - 2 * q), s = i % 2 ? 1 : -1;
        const c = { x: (a.x + from.x) / 2 + s * (a.y - from.y) * 0.22, y: (a.y + from.y) / 2 - s * (a.x - from.x) * 0.22 - 30 };
        return { x: (1 - e) * (1 - e) * from.x + 2 * e * (1 - e) * c.x + e * e * a.x, y: (1 - e) * (1 - e) * from.y + 2 * e * (1 - e) * c.y + e * e * a.y, up: Math.min(1, (1 - q) * 4) };
      }
      const start = i * 0.045, q = (k - start) / (OUT - start);
      if (q >= 1) return { ...circling(i, b, k), up: 1 };
      if (q <= 0) return { ...a, up: 0 };
      // It joins the circle already flying the way it will go round.
      const to = circling(i, b, OUT), on = circling(i, b, OUT + 0.02), len = Math.hypot(on.x - to.x, on.y - to.y) || 1, e = q * (0.6 + 0.4 * q);
      const c = { x: to.x - ((on.x - to.x) / len) * 80, y: to.y - ((on.y - to.y) / len) * 80 - 20 };
      return { x: (1 - e) * (1 - e) * a.x + 2 * e * (1 - e) * c.x + e * e * to.x, y: (1 - e) * (1 - e) * a.y + 2 * e * (1 - e) * c.y + e * e * to.y, up: Math.min(1, q * 4) };
    };
    const p = at(k), n = at(k + 0.012);
    if (p.up <= 0) return;
    ctx.fillStyle = `rgba(4,8,10,${0.35 * p.up})`; ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 20 * p.up, 8 * p.up, 4 * p.up, 0, 0, TAU); ctx.fill();
    if (!home && k > OUT) {
      const f = ((k - OUT) / (1 - OUT)) * BOLTS - (i * 0.8) / DRONES, q = (f - Math.floor(f)) / 0.42;
      if (f > 0 && q < 1) {
        const hit = { x: b.x + Math.sin(i * 5 + Math.floor(f) * 3) * 9, y: b.y + Math.cos(i * 3 + Math.floor(f) * 5) * 7 }, on = (u) => [p.x + (hit.x - p.x) * u, p.y + (hit.y - p.y) * u];
        ctx.lineCap = 'round';
        for (const [w, col] of [[8, A.INK], [4.5, A.RES_COLORS[3]], [1.8, '#fff']]) { ctx.beginPath(); ctx.moveTo(...on(Math.max(0, q - 0.35))); ctx.lineTo(...on(Math.min(1, q + 0.15))); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); }
        if (q > 0.7) { ctx.beginPath(); ctx.arc(...on(1), 9 * (1.3 - q), 0, TAU); ctx.fillStyle = '#ffe3f1'; ctx.fill(); }
      }
    }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(n.y - p.y, n.x - p.x)); ctx.scale(p.up, p.up);
    A.drawDrone(ctx, color, k * 40 + i);
    ctx.restore();
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.45, Math.max(W, H) * 0.75);
    g.addColorStop(0, '#16383c'); g.addColorStop(0.6, '#0e2429'); g.addColorStop(1, '#091418');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!G) return;
    const c = centre(), ui = R.ui, clock = calm ? 0 : t;
    ctx.translate(c.x, c.y); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);

    // Slow swell lines out past the board.
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(170,190,160,.13)'; ctx.lineWidth = 4;
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399, r = baseBox.w * (0.5 + 0.011 * i), x = Math.cos(a) * r + Math.sin(clock * 0.3 + i) * 12, y = Math.sin(a) * r * 0.95;
      ctx.beginPath(); ctx.arc(x, y, 13, Math.PI * 1.2, Math.PI * 1.8); ctx.arc(x + 22, y, 13, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    }
    ctx.drawImage(base, baseBox.x, baseBox.y, baseBox.w, baseBox.h);
    for (const tile of G.tiles) {
      if (tile.land) continue;
      const units = A.units(tile);
      if (!units.length) {
        const f = (clock * 0.12 + tile.i * 0.37) % 1;
        ctx.strokeStyle = `rgba(190,208,176,${0.26 * Math.sin(f * Math.PI)})`; ctx.lineWidth = 3;
        const x = tile.x * U - 14 + f * 16, y = tile.y * U + ((tile.i * 17) % 30) - 15;
        ctx.beginPath(); ctx.arc(x, y, 9, Math.PI * 1.2, Math.PI * 1.8); ctx.arc(x + 15, y, 9, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
      }
      units.forEach((u, i) => { ctx.save(); ctx.translate(tile.x * U + u.x, tile.y * U + u.y); A.drawUnit(ctx, u.r, clock + tile.i + u.x + 40, true, tile.i + i); ctx.restore(); });
    }

    const hot = ui.hover;
    for (const p of ui.tiles) drawPlot(p, hot && hot.tile === p, t);
    // Red where an enemy tower is waiting.
    for (const e of ui.moves) drawEdge(e, hot && hot.e === e ? '#fff' : ui.watched.has(e) ? '#ff5a36' : 'rgba(255,223,148,.9)', hot && hot.e === e ? 11 : 7);
    for (const e of ui.berths) drawEdge(e, hot && hot.e === e ? '#fff' : A.COLORS[ui.color].light, (hot && hot.e === e ? 13 : 9) + Math.sin(t * 4));

    look();
    for (const s of sprites.values()) place(s, t);
    const ships = [...sprites.values()].filter((s) => s.ship && (s.seen || s.anim)).sort((a, b) => b.low - a.low), builds = [...sprites.values()].filter((s) => !s.ship).sort((a, b) => a.y - b.y);
    for (const s of [...ships, ...builds.filter((s) => s.gun || s.type === 'harbor')]) {
      const wide = s.type === 'harbor' ? 16 : 0;
      if (s.id === ui.selected) {
        ctx.beginPath(); ctx.arc(s.x, s.y, 31 + wide + Math.sin(t * 5) * 1.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.fill();
        ctx.setLineDash([9, 7]); ctx.lineDashOffset = -t * 14; ctx.lineWidth = 3.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]);
      } else if (ui.ready.has(s.id)) {
        ctx.beginPath(); ctx.arc(s.x, s.y, 27 + wide, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = `rgba(255,255,255,${0.55 + 0.35 * Math.sin(t * 3)})`; ctx.stroke();
      }
    }
    // Torpedoes run beneath everything.
    fx = fx.filter((f) => t - f.t0 < f.dur);
    for (const f of fx) if (f.way) drawFx(f, t);
    for (const s of builds) if (s.type !== 'locks') drawSprite(s, t);
    for (const s of ships) drawSprite(s, t);
    for (const s of builds) if (s.type === 'locks') drawSprite(s, t);
    for (const s of sprites.values()) if (s.seen && (s.hp < s.max || s.id === ui.selected || ui.targets.includes(s.id))) bar(s, t);
    for (const v of ui.verts) drawSite(v, hot && hot.v === v, t);

    if (ui.aim) {
      const a = spritePos(ui.selected), b = spritePos(ui.aim);
      if (a && b) {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.setLineDash([4, 11]); ctx.lineDashOffset = -t * 40;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke(); ctx.setLineDash([]);
      }
    }
    for (const id of ui.targets) {
      const p = spritePos(id);
      if (!p) continue;
      const on = id === ui.aim || (hot && hot.id === id), r = (on ? 27 : 31) + Math.sin(t * 5) * 1.5;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(clock * 0.6);
      for (const [col, w] of [[A.INK, 8], [on ? '#fff' : '#ff4a26', 4]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w;
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, r, i * TAU / 4 + 0.3, (i + 1) * TAU / 4 - 0.3); ctx.stroke(); }
      }
      ctx.restore();
    }
    // In range, but there is rock in the way.
    const me = ui.selected && spritePos(ui.selected);
    for (const id of ui.blocked) {
      const p = spritePos(id);
      if (!p || !me) continue;
      ctx.lineCap = 'round';
      for (const [col, w] of [[A.INK, 8], ['#a9a08c', 3.5]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(p.x, p.y, 25, 0, TAU); ctx.moveTo(p.x - 17.5, p.y - 17.5); ctx.lineTo(p.x + 17.5, p.y + 17.5); ctx.stroke(); }
    }
    for (const f of fx) if (!f.way) drawFx(f, t);
    weather(clock);
  }

  /** Drifting smog, falling ash and a dark rim, over everything on the map. */
  function weather(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < 5; i++) {
      const r = Math.max(W, H) * 0.34, x = ((i * 0.27 + t * 0.006) % 1.4 - 0.2) * W, y = ((i * 0.41) % 1) * H;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(120,124,96,.13)'); g.addColorStop(1, 'rgba(120,124,96,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(214,205,178,.4)';
    for (let i = 0; i < 46; i++) {
      const x = ((i * 0.618 + t * 0.008 + Math.sin(t * 0.5 + i) * 0.01) % 1) * W, y = ((i * 0.377 + t * (0.012 + (i % 5) * 0.004)) % 1) * H;
      ctx.beginPath(); ctx.arc(x, y, 0.7 + (i % 3) * 0.55, 0, TAU); ctx.fill();
    }
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    v.addColorStop(0, 'rgba(4,8,9,0)'); v.addColorStop(1, 'rgba(4,8,9,.6)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  let last = 0, busyUntil = 0;
  R.touch = () => { busyUntil = now() + 1; };
  function frame() {
    requestAnimationFrame(frame);
    const t = now();
    const moving = cam.to || fx.length || t < busyUntil || [...sprites.values()].some((s) => s.anim);
    if (!moving && t - last < 0.031) return; // idle scenery runs at half rate
    const dt = Math.min(0.05, t - last);
    last = t;
    if (cam.to) {
      const k = 1 - Math.exp(-dt * 9);
      cam.x += (cam.to.x - cam.x) * k; cam.y += (cam.to.y - cam.y) * k;
      if (Math.hypot(cam.to.x - cam.x, cam.to.y - cam.y) < 1) cam.to = null;
      const x = cam.x, y = cam.y; clamp();
      if (x !== cam.x || y !== cam.y) cam.to = null;
    }
    draw(t);
  }
  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    R.resize();
    requestAnimationFrame(frame);
  };
})();
