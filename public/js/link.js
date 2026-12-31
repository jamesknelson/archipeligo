/* Games passed around as links. No DOM in here.
 *
 * A link holds the game as it stood when the next player last ended their turn,
 * plus every action since, so their screen can play back what they missed. The
 * map is not included: it is rebuilt from its seed. Numbers are packed bit by
 * bit, six bits to a character.
 *
 *   e + check (3) + packed bits + z
 *
 * The first letter is the format: change it whenever the layout below changes.
 * Links that start with b are from before there were Engineers, c from before
 * games remembered which edition of the maps they use, and d from before they
 * remembered which rules they go by. They still open.
 * The z is there because some apps drop a "-" or "_" from the end of a link.
 * When shared, a dot goes in after every 100 characters (A.link.airy): Apple's
 * Messages cuts a link in two if more than 301 letters and digits come in a row.
 * The dots mean nothing and are dropped on the way in.
 */
(function () {
  const A = globalThis.Archi;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const FORMAT = 'e', LAST = 'z';   // 'a' was the first edition, now in v1/
  // Ships by number. New ones go at the end. The first eight fit in three bits, as they had to in 'b'.
  const SHIPS = ['skiff', 'gunboat', 'support', 'manta', 'sentinel', 'disrupter', 'mothership', 'leviathan', 'engineer', 'ironclad'];
  const numbered = (format) => format > 'c';   // does it say which edition of the maps?
  const ruled = (format) => format > 'd';   // does it say which rules?
  const shipBits = (format) => (format === 'b' ? 3 : 4);
  const TYPES = ['move', 'attack', 'build', 'scrap', 'mode', 'launch', 'end', 'arm'];
  const RES = [0, 1, 2, 3, 4];

  /** Why a link cannot be opened: 'broken' (cut short or mistyped) or 'version'. */
  const fail = (why) => { throw Object.assign(new Error('link: ' + why), { why }); };
  const ok = (test) => { if (!test) fail('broken'); };

  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return (h ^ (h >>> 15)) >>> 0;
  }
  const short = (text, bits) => hash(text) % 2 ** bits;
  const bitsFor = (count) => Math.max(1, Math.ceil(Math.log2(count)));

  /* ---------- bits ---------- */

  function writer() {
    let out = '', acc = 0, n = 0;
    const w = {
      put(v, bits) {
        v = +v;
        if (!Number.isInteger(v) || v < 0 || v >= 2 ** bits) throw new Error(`${v} does not fit in ${bits} bits`);
        for (let i = bits - 1; i >= 0; i--) {
          acc = acc * 2 + (Math.floor(v / 2 ** i) % 2);
          if (++n === 6) { out += ABC[acc]; acc = n = 0; }
        }
      },
      /** Any size of number; small ones are short. */
      num(v) { do { w.put(v > 15, 1); w.put(v % 16, 4); v = Math.floor(v / 16); } while (v); },
      text(s) {
        let b = [];
        // Whole characters only, in case a name is very long.
        for (const c of s) { const more = [...new TextEncoder().encode(c)]; if (b.length + more.length > 63) break; b.push(...more); }
        w.put(b.length, 6);
        b.forEach((x) => w.put(x, 8));
      },
      done() { while (n) w.put(0, 1); return out; },
    };
    return w;
  }

  function reader(s) {
    let at = 0;
    const r = {
      put(bits) {
        let v = 0;
        for (let i = 0; i < bits; i++, at++) {
          ok(at < s.length * 6);
          v = v * 2 + ((ABC.indexOf(s[Math.floor(at / 6)]) >> (5 - (at % 6))) & 1);
        }
        return v;
      },
      num() { let v = 0, k = 1, more; do { ok(k < 2 ** 40); more = r.put(1); v += r.put(4) * k; k *= 16; } while (more); return v; },
      /** An index into something with this many entries. */
      idx(count) { const v = r.put(bitsFor(count)); ok(v < count); return v; },
      text: () => new TextDecoder().decode(new Uint8Array(Array.from({ length: r.put(6) }, () => r.put(8)))),
    };
    return r;
  }

  /* ---------- the game state ---------- */

  const mapPrint = (G) => short(JSON.stringify([G.starts, G.tiles.map((t) => [t.land, t.mount, t.res])]), 14);

  function putState(w, st, format = FORMAT) {
    const G = A.G(st), seat = bitsFor(st.players.length);
    w.put(st.R - 4, 2); w.put(st.players.length - 2, 2); w.put(st.seed, 30);
    if (numbered(format)) w.num(A.mapsOf(st));
    if (ruled(format)) w.num(A.rulesOf(st));
    w.put(mapPrint(G), 14);
    w.num(st.round); w.put(st.cur, seat); w.num(st.nextId);
    for (const p of st.players) {
      w.put(p.kind === 'human', 1); w.put(p.level, 2); w.put(p.lang === 'ja', 1); w.put(p.color, 2); w.put(p.alive, 1);
      [p.kills, p.lost, p.hunger, ...p.res].forEach(w.num);
      w.text(p.name);
    }
    // Ids only ever go up, so store the steps between them.
    let id = 0;
    w.num(st.ships.length);
    for (const s of st.ships) {
      w.num(s.id - id); id = s.id;
      w.put(s.p, seat); w.put(SHIPS.indexOf(s.type), shipBits(format)); w.put(s.e, bitsFor(G.edges.length));
      w.put(s.hp, 6); w.put(s.mp, 3); w.put(s.shots, 2); w.put(s.up, 1);
    }
    id = 0;
    w.num(st.structs.length);
    for (const s of st.structs) {
      w.num(s.id - id); id = s.id;
      w.put(s.p, seat); w.put(A.STRUCT_TYPES.indexOf(s.type), 3); w.put(s.hp, 6);
      if (s.type === 'locks') w.put(s.v, bitsFor(G.verts.length)); else w.put(s.tile, bitsFor(G.tiles.length));
      if (ruled(format) && A.rulesOf(st)) {
        // One bit under the older rules, where building took one turn at most.
        w.put(+(s.fresh || 0), A.rulesOf(st) > 2 ? 2 : 1);
        if (s.type === 'harbor') { w.put(s.gun, 2); if (s.gun) w.put(!!s.fit, 1); }
      }
      if (s.auto !== undefined) { w.put(s.auto, 1); w.put(s.fired, 1); }
      if (s.on !== undefined) { w.put(s.on, 1); w.put(s.run, 3); }
    }
  }

  const getShip = (r, format) => { const type = SHIPS[r.put(shipBits(format))]; ok(type); return type; };

  function getState(r, format) {
    const R = r.put(2) + 4, n = r.put(2) + 2, seed = r.put(30), maps = numbered(format) ? r.num() : A.mapsOf({ seed }), rules = ruled(format) ? r.num() : 0, print = r.put(14);
    ok(n <= 4);
    if (maps > A.MAPS || rules > A.RULES) fail('version');
    const G = A.board(seed, R, n, maps);
    if (mapPrint(G) !== print) fail('version');
    const st = { v: 4, seed, R, maps, rules, round: r.num(), cur: r.idx(n), nextId: r.num(), winner: -1, players: [], ships: [], structs: [] };
    for (let i = 0; i < n; i++) {
      const p = { kind: r.put(1) ? 'human' : 'ai', level: r.idx(4), lang: r.put(1) ? 'ja' : 'en', color: r.put(2), alive: !!r.put(1) };
      p.kills = r.num(); p.lost = r.num(); p.hunger = r.num();
      p.res = RES.map(r.num);
      p.name = r.text();
      st.players.push(p);
    }
    let id = 0;
    for (let k = r.num(); k > 0; k--) {
      const s = { id: (id += r.num()), p: r.idx(n), type: getShip(r, format), e: r.idx(G.edges.length), hp: r.put(6), mp: r.put(3), shots: r.put(2), up: !!r.put(1) };
      ok(s.hp > 0 && G.edges[s.e].nav);
      st.ships.push(s);
    }
    id = 0;
    for (let k = r.num(); k > 0; k--) {
      const s = { id: (id += r.num()), p: r.idx(n), type: A.STRUCT_TYPES[r.idx(A.STRUCT_TYPES.length)], hp: r.put(6) };
      if (s.type === 'locks') s.v = r.idx(G.verts.length); else s.tile = r.idx(G.tiles.length);
      if (rules) {
        const left = r.put(rules > 2 ? 2 : 1);
        ok(left <= (rules > 2 ? A.STRUCTS[s.type].turns || 1 : 1));
        if (left) s.fresh = rules > 2 ? left : true;
        if (s.type === 'harbor') { s.gun = r.idx(A.GUNS.length); if (s.gun && r.put(1)) s.fit = true; }
      }
      if (A.spec(s).hit) { s.auto = !!r.put(1); s.fired = !!r.put(1); }
      if (A.STRUCTS[s.type].uses) { s.on = !!r.put(1); s.run = r.put(3); }
      ok(s.hp > 0);
      st.structs.push(s);
    }
    // Whoever is in the game has a harbor, and whose turn it is is in the game.
    ok(st.players[st.cur].alive && st.players.every((p, i) => p.alive === A.harbors(st, i).length > 0));
    return st;
  }

  /* ---------- actions ---------- */

  function putAction(w, a, G, ids) {
    w.put(TYPES.indexOf(a.t), 3);
    if (a.t === 'move') { w.put(a.ship, ids); w.put(a.to, bitsFor(G.edges.length)); }
    if (a.t === 'attack') { w.put(a.ship, ids); w.put(a.target, ids); }
    if (a.t === 'build') { w.put(A.STRUCT_TYPES.indexOf(a.type), 3); w.put(a.at, bitsFor((a.type === 'locks' ? G.verts : G.tiles).length)); }
    if (['scrap', 'mode', 'arm'].includes(a.t)) w.put(a.id, ids);
    if (a.t === 'launch') { w.put(SHIPS.indexOf(a.type), shipBits(FORMAT)); w.put(a.e, bitsFor(G.edges.length)); }
  }
  function getAction(r, G, ids, format) {
    const t = TYPES[r.idx(TYPES.length)];
    if (t === 'move') return { t, ship: r.put(ids), to: r.idx(G.edges.length) };
    if (t === 'attack') return { t, ship: r.put(ids), target: r.put(ids) };
    if (t === 'build') { const type = A.STRUCT_TYPES[r.idx(A.STRUCT_TYPES.length)]; return { t, type, at: r.idx((type === 'locks' ? G.verts : G.tiles).length) }; }
    if (['scrap', 'mode', 'arm'].includes(t)) return { t, id: r.put(ids) };
    if (t === 'launch') return { t, type: getShip(r, format), e: r.idx(G.edges.length) };
    return { t };
  }

  /* ---------- links ---------- */

  const copy = (o) => JSON.parse(JSON.stringify(o));
  const bits = (st) => { const w = writer(); putState(w, st); return w.done(); };
  const print = (st, format) => { const w = writer(); putState(w, st, format); return short(w.done() + st.winner, 18); };

  A.link = {
    hash,
    newId: () => Math.floor(Math.random() * 2 ** 30),

    /** Is this the same position? */
    same: (a, b) => a.seed === b.seed && a.R === b.R && bits(a) === bits(b),

    /** Later turns of the same game have higher numbers. */
    seq: (st) => st.round * st.players.length + st.cur + (st.winner >= 0 ? 0.5 : 0),

    /** The folder in turn/ whose preview says whose turn it is: see tools/turn-pages.js. */
    page: ({ over, n, color, lang, join }) => (over ? 'over' : (join ? 'join-' : '') + n + '-' + A.WORDS['color' + color][0].toLowerCase()) + '-' + lang,

    /** The current player's name as the next folder, for worker.js to put in the preview. */
    named: (name) => (/^\.*$/.test(name) ? '' : encodeURIComponent(name.replace(/[\ud800-\udfff]/gu, '')).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16)) + '/'),

    airy: (code) => code.match(/.{1,100}/g).join('.'),
    /** In the first round, whoever is up next has only just been asked to play. */
    invites: (st) => st.round === 1 && st.winner < 0,

    /** Drop everything player p has already seen: start from their last "end turn". */
    trim(base, log, p) {
      const st = copy(base);
      let from = 0, start = base;
      log.forEach((a, i) => {
        const mine = a.t === 'end' && st.cur === p;
        A.apply(st, a);
        if (mine && st.winner < 0) { from = i + 1; start = copy(st); }
      });
      return { base: start, log: log.slice(from) };
    },

    pack({ id, base, log }, final) {
      const w = writer(), G = A.G(base), st = copy(base), ids = bitsFor(base.nextId + log.length + 1);
      // Names, languages and colours can change during a turn.
      st.players.forEach((p, i) => { Object.assign(p, { name: final.players[i].name, lang: final.players[i].lang, color: final.players[i].color }); });
      w.put(id, 30);
      putState(w, st);
      w.num(log.length);
      log.forEach((a) => putAction(w, a, G, ids));
      w.put(print(final), 18);
      const body = w.done();
      const c = short(body, 18);
      return FORMAT + ABC[c >> 12] + ABC[(c >> 6) & 63] + ABC[c & 63] + body + LAST;
    },

    /** changed: the rules differ from the sender's, so the replay came out
     *  differently. Moves that are no longer allowed are left out, so a game
     *  survives a change to the rules. */
    unpack(code) {
      code = code.replaceAll('.', '');
      const format = code[0];
      if (!['b', 'c', 'd', FORMAT].includes(format)) fail(/^[af-y][\w-]{40,}z$/.test(code) ? 'version' : 'broken');
      ok(/^[\w-]{8,}$/.test(code) && code.at(-1) === LAST);
      const body = code.slice(4, -1);
      ok(short(body, 18) === [...code.slice(1, 4)].reduce((n, c) => n * 64 + ABC.indexOf(c), 0));
      const r = reader(body), id = r.put(30), base = getState(r, format), G = A.G(base), count = r.num();
      const ids = bitsFor(base.nextId + count + 1), final = copy(base), log = [];
      for (let i = 0; i < count; i++) {
        const a = getAction(r, G, ids, format);
        if (final.winner >= 0) continue;
        try { A.apply(final, a); log.push(a); } catch (e) { if (!/^illegal/.test(e.message)) throw e; }
      }
      return { id, base, log, final, changed: print(final, format) !== r.put(18) };
    },
  };
})();
