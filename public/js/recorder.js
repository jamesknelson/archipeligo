/* Keeps the last few games against the computer, move by move, so that they can
 * be studied to make it play better. They stay in this browser, without names,
 * until somebody copies them. There is no button for it. In the console:
 *
 *   copy(Arki.recordings())     all of them, the latest first
 *   copy(Arki.recordings(1))    only the latest
 *
 * tools/recording.js reads the text that gives.
 */
(function () {
  const A = globalThis.Archi, KEY = 'archipeligo.records', KEEP = 10;
  // Later rules may play a recording differently. With this and the date, the right version can be found.
  const RULES = A.link.hash(JSON.stringify([A.SHIPS, A.STRUCTS, A.GUNS, A.RAMP, A.TOP, A.SPOT])).toString(36);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const nameless = (st) => { const o = JSON.parse(JSON.stringify(st)); o.players.forEach((p) => { p.name = ''; }); return o; };

  let live = null;   // { at, id, base, log }

  A.recorder = {
    /** A game starts, or goes on after a reload. Anything but a game against the computer stops the recording. */
    begin(st) {
      live = null;
      if (!st || st.winner >= 0 || !st.players.some((p) => p.kind === 'ai')) return;
      const last = load()[0], now = nameless(st);
      if (last && last.rules === RULES) try {
        const g = A.link.unpack(last.code);
        if (A.link.same(g.final, now)) live = { at: last.at, id: g.id, base: g.base, log: g.log };
      } catch { /* start afresh from here */ }
      live ||= { at: new Date().toISOString(), id: A.link.newId(), base: now, log: [] };
    },
    add(action) { if (live) live.log.push(action); },
    undo() { if (live) live.log.pop(); },
    save(st) {
      if (!live) return;
      const { at, id, base, log } = live, rec = { at, rules: RULES, round: st.round, code: A.link.pack({ id, base, log }, nameless(st)) };
      // Games given up at once are not worth a place.
      const all = [rec, ...load().filter((r) => r.at !== at && r.round > 2)].slice(0, KEEP);
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode */ }
    },
  };

  globalThis.Arki = {
    recordings: (count = KEEP) => load().slice(0, count).map((r) => [r.at, r.rules, r.code].join(' ')).join('\n'),
  };
})();
