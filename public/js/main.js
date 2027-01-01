/* The interface: setup, turns, input, panels and dialogs. */
(function () {
  const A = globalThis.Archi, R = A.render, T = A.T;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  // The keys keep the game's first name, so nobody loses a game or their settings.
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('archipeligo.' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('archipeligo.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem('archipeligo.' + k); } catch { /* private mode */ } },
  };
  const newSeed = () => Math.floor(Math.random() * 2 ** 30);

  // mode.k: none | ship (one of mine) | info (someone else's) | tile | build | launch
  const S = { st: null, mode: { k: 'none' }, busy: false, token: 0, undo: [], viewer: 0, dialog: null, playing: false,
    link: null,      // a game passed by link: see "games by link"
    replay: null };  // { final, skip } while showing what happened in one
  const opts = Object.assign({ music: true, sfx: true, fast: false, lang: null }, store.get('opts'));
  if (opts.lang !== 'ja' && opts.lang !== 'en') opts.lang = /^ja/i.test(navigator.language || '') ? 'ja' : 'en';
  const saveOpts = () => store.set('opts', opts);

  /* ---------- words and small pieces of HTML ---------- */

  const plainName = (i) => S.st.players[i].name || T('color' + S.st.players[i].color);
  const name = (i) => esc(plainName(i));
  const resImg = (r) => `<img src="${A.thumb('res', r)}" alt="${T(A.RES[r])}">`;
  const priceTag = (cost, have) => '<span class="price">' + cost.map((n, r) => (n ? `<span${have && have[r] < n ? ' class="lack"' : ''}>${resImg(r)}${n}</span>` : '')).join('') + '</span>';
  /** What a gun on a harbor does. */
  const gunText = (n) => T('d_gun' + n, { r: A.GUNS[n].range, n: A.GUNS[n].hit, m: A.GUNS[n].land });
  const describe = (type) => { const X = A.SHIPS[type] || A.STRUCTS[type]; return T('d_' + type, { r: X.range, n: X.hit || X.reach || A.SPOT, m: X.land || X.gap }); };
  const weaponName = (w) => T(w === 'laser' ? 'laserW' : w);
  const typeName = (u) => T(u.type);
  const amounts = (y) => '<span class="price">' + y.map((n, r) => (n ? `<span>${resImg(r)}${n}</span>` : '')).join('') + '</span>';

  function setLang(lang) {
    A.lang = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t); });
    for (const id of ['lang', 'langTitle']) $(id).setAttribute('aria-label', T('language'));
    $('menuBtn').setAttribute('aria-label', T('menu'));
    if (S.dialog) { S.dialog(); $('card').querySelector('.globe')?.focus({ preventScroll: true }); }
    if (S.playing) refresh(); else drawSetup();
  }

  /* ---------- the globe ---------- */

  const LANGS = [['en', 'English'], ['ja', '日本語']];

  function openLangs(globe) {
    const menu = $('langMenu'), box = globe.getBoundingClientRect();
    A.audio.sfx('tap');
    menu.setAttribute('aria-label', T('language'));
    menu.innerHTML = LANGS.map(([code, label]) => `<button role="menuitemradio" aria-checked="${code === A.lang}" data-lang="${code}" lang="${code}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>${label}</button>`).join('');
    menu.style.top = box.bottom + 9 + 'px';
    menu.style.right = innerWidth - box.right + 'px';
    globe.setAttribute('aria-expanded', 'true');
    S.globe = globe;
    $('langPop').hidden = false;
    menu.querySelector('[aria-checked=true]').focus({ preventScroll: true });
  }
  function closeLangs() {
    if (!S.globe) return;
    $('langPop').hidden = true;
    S.globe.setAttribute('aria-expanded', 'false');
    S.globe.focus({ preventScroll: true });
    S.globe = null;
  }
  /** Change a player's name, colour or language, wherever a copy of the game is kept. */
  function describeMe(p, as) {
    const L = S.link, put = (st) => {
      const free = !st.players.some((q, i) => i !== p && q.color === as.color), { color, ...rest } = as;
      Object.assign(st.players[p], rest, color !== undefined && free ? { color } : {});
    };
    put(S.st);
    if (S.replay) put(S.replay.final);
    // Undo must not bring the old ones back.
    const redo = (j) => { const o = JSON.parse(j); put(o); return JSON.stringify(o); };
    S.undo = S.undo.map(redo); if (S.kept) S.kept = S.kept.map(redo);
    if (S.replay && S.replay.undo) S.replay.undo = S.replay.undo.map(redo);
    if (L) {
      put(L.base);
      store.set('tongue', { id: L.id, p, seq: L.seq, as: tagOf((S.replay ? S.replay.final : S.st).players[p]) });
      // A link made for where the game stands now has to carry the change.
      if (!S.replay && (L.sent || S.st.winner >= 0)) { L.code = A.link.pack(L, S.st); setHash(L.code); }
    }
    // Until the replay is over this turn has not been seen, so it is not on the list yet.
    if (!S.replay || S.replay.undo) save();
  }
  const tagOf = ({ name, color, lang }) => ({ name, color, lang });
  function chooseLang(lang) {
    if (S.playing) {
      // In a game this belongs to the player looking at the screen. Somebody who
      // has not said who they are only sets it for themselves.
      if (S.viewer >= 0) describeMe(S.viewer, { lang }); else { opts.lang = lang; saveOpts(); }
    } else {
      // Seats that still match the old interface language follow along.
      for (const s of cfg.seats) if (s.lang === opts.lang) s.lang = lang;
      opts.lang = lang;
      saveOpts(); keepCfg();
    }
    setLang(lang);
  }
  for (const id of ['lang', 'langTitle']) $(id).onclick = () => openLangs($(id));
  // The popup lies on a clear sheet, so a tap outside only closes it.
  $('langPop').onclick = (ev) => {
    const b = ev.target.closest('button');
    A.audio.sfx('tap');
    closeLangs();
    if (b && b.dataset.lang !== A.lang) chooseLang(b.dataset.lang);
  };
  $('langPop').onkeydown = (ev) => {
    if (ev.key === 'Escape' || ev.key === 'Tab') closeLangs();
    else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      const all = [...$('langMenu').children], i = all.indexOf(document.activeElement);
      all[(i + (ev.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
    } else return;
    ev.preventDefault(); ev.stopPropagation();
  };

  /* ---------- setup ---------- */

  const cfg = Object.assign({ size: 'small', seats: [] }, store.get('cfg'));
  if (!A.SIZES[cfg.size]) cfg.size = 'small';
  for (let i = 0; i < 4; i++)
    cfg.seats[i] = Object.assign({ kind: ['human', 'ai', 'off', 'off'][i], name: '', level: 1, lang: opts.lang }, cfg.seats[i]);
  cfg.seed = newSeed();
  const active = () => cfg.seats.map((s, i) => ({ ...s, color: i })).filter((s) => s.kind !== 'off');
  const LOGO = [...'arkiperago'];
  // Inside someone else's page (such as a claude.ai artifact) there is no address to pass on.
  const canLink = self === top;
  const byLink = () => canLink && !!cfg.remote && active().filter((s) => s.kind === 'human').length > 1;

  function preview() {
    // Show the actual map you are about to play on behind the setup panel.
    S.st = A.newGame({ seed: cfg.seed, R: A.SIZES[cfg.size], players: active() });
    R.ui.ready = new Set();
    R.load(S.st);
    layout();
    R.fit(true);
  }

  // Games begun before the rules changed live on in v1/, which reads the same storage.
  const oldGames = () => canLink && (store.get('save') || Object.keys(store.get('links') || {}).length);

  function drawSetup() {
    const seg = (key, all) => `<div class="seg">${Object.keys(all).map((k) => `<button data-${key}="${k}" class="${cfg[key] === k ? 'on' : ''}" aria-pressed="${cfg[key] === k}">${T(k)}</button>`).join('')}</div>`;
    const pick = (i, key, list, label, cls = '') => `<select data-seat="${i}" data-key="${key}" aria-label="${T(label)}" class="${cls}">${list.map(([v, text, dis]) => `<option value="${v}" ${String(cfg.seats[i][key]) === String(v) ? 'selected' : ''} ${dis ? 'disabled' : ''}>${text}</option>`).join('')}</select>`;
    const count = active().length;
    const save = store.get('game');
    $('setup').innerHTML = `
      <h1 class="logo" aria-label="arkiperago">${LOGO.map((l, i) => `<span aria-hidden="true" style="color:${i % 4 === 2 ? '#dc5532' : '#ddd3b8'};transform:translateY(${[0, 2, -1, 1][i % 4]}px) rotate(${[-2, 1, 0, 2, -1][i % 5]}deg)">${l}</span>`).join('')}</h1>
      <p class="tag">${T('tagline')}</p>
      ${gameList()}
      <div class="row"><span class="lab">${T('mapSize')}</span>${seg('size', A.SIZES)}</div>
      <div class="seats">${cfg.seats.map((s, i) => `<div class="seat ${s.kind}">
        <img src="${A.thumb('emblem', 0, i)}" alt="${T('color' + i)}">
        ${pick(i, 'kind', [['human', T('human')], ['ai', T('ai')], ['off', T('off'), s.kind !== 'off' && count <= 2]], 'players', s.kind === 'off' ? 'wide' : '')}
        ${s.kind === 'human' ? `<input data-seat="${i}" data-key="name" id="name${i}" maxlength="14" autocomplete="off" aria-label="${T('name')}" placeholder="${T('color' + i)}" value="${esc(s.name)}">${pick(i, 'lang', [['en', 'English'], ['ja', '日本語']], 'language')}` : ''}
        ${s.kind === 'ai' ? pick(i, 'level', [0, 1, 2, 3].map((n) => [n, T('level' + n)]), 'skill', 'wide') : ''}
      </div>`).join('')}</div>
      ${canLink ? `<div class="row"><span class="lab">${T('taking')}</span><div class="seg">${[['', 'oneDevice'], ['1', 'byLink']].map(([v, k]) => `<button data-remote="${v}" class="${byLink() === !!v ? 'on' : ''}" aria-pressed="${byLink() === !!v}">${T(k)}</button>`).join('')}</div></div>` : ''}
      ${byLink() ? `<p class="note">${T('linkNote', { name: esc(calledIn(active().find((s) => s.kind === 'human'))) })}</p>` : ''}
      <div class="acts">
        <button class="btn go main" data-do="start">${T('start')}</button>
        ${save && save.v === 4 ? `<button class="btn on" data-do="resume" style="grid-column:1/-1">${T('resume')}</button>` : ''}
        ${oldGames() ? `<button class="btn" data-do="old" style="grid-column:1/-1">${T('oldGames')}</button>` : ''}
        <button class="btn" data-do="shuffle">${T('shuffle')}</button>
        <button class="btn" data-do="help">${T('howto')}</button>
      </div>`;
    layout();
  }

  $('setup').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    A.audio.sfx('tap');
    const d = b.dataset;
    if (d.game) openRecord(links()[d.game]);
    else if (d.drop) {
      // The first tap only asks.
      if (S.drop === d.drop) dropLink(d.drop); else S.drop = d.drop;
      drawSetup();
    } else if (d.remote !== undefined) {
      cfg.remote = !!d.remote;
      if (cfg.remote && !byLink()) { cfg.seats[cfg.seats[0].kind === 'human' ? 1 : 0].kind = 'human'; preview(); }
      keepCfg(); drawSetup();
    } else if (d.size) {
      cfg.size = d.size;
      keepCfg(); drawSetup(); preview();
    } else if (d.do === 'shuffle') { cfg.seed = newSeed(); preview(); }
    else if (d.do === 'help') help();
    else if (d.do === 'old') location.href = 'v1/';
    else if (d.do === 'start') { keepCfg(); const st = A.newGame({ seed: cfg.seed, R: A.SIZES[cfg.size], players: active() }); begin(st, byLink() ? newLink(st) : null); }
    else if (d.do === 'resume') begin(store.get('game'));
  });
  $('setup').addEventListener('input', (ev) => {
    const { seat, key } = ev.target.dataset;
    if (seat === undefined) return;
    cfg.seats[seat][key] = key === 'level' ? +ev.target.value : ev.target.value;
    keepCfg();
    if (key === 'kind') { drawSetup(); preview(); }
  });
  const keepCfg = () => store.set('cfg', { size: cfg.size, seats: cfg.seats, remote: cfg.remote });

  /* ---------- game flow ---------- */

  const humans = () => S.st.players.filter((p) => p.kind === 'human' && p.alive).length;
  const isAI = () => S.st.players[S.st.cur].kind === 'ai';
  /** Played by a person holding this device? */
  const isHere = (p) => S.st.players[p].kind === 'human' && (!S.link || S.link.me === p);
  const isMine = () => isHere(S.st.cur);
  /** Whose stores and colours to show. */
  const seat = () => (S.viewer < 0 ? S.st.cur : S.viewer);
  const turnOpen = () => S.playing && !S.busy && S.st.winner < 0 && isMine();
  const myTurn = () => turnOpen() && !S.dialog;

  /** p is -1 for somebody who has only come to watch. */
  function view(p) {
    S.viewer = p;
    const lang = p < 0 ? opts.lang : S.st.players[p].lang;
    if (lang !== A.lang) setLang(lang);
  }

  /** Put a game on the screen. Nothing can be played until S.busy is cleared. */
  function enter(st, link) {
    S.token++;
    shut();
    if (link) link.rev = revOf(link.id);
    S.st = st; S.link = link; S.replay = null; S.playing = true; S.undo = []; S.ai = A.ai.memory(); S.mode = { k: 'none' }; S.busy = true;
    $('setup').hidden = $('langTitle').hidden = true; $('hud').hidden = false;
    R.speed = opts.fast ? 2.6 : 1;
    R.load(st);
    view(link ? link.me : isMine() ? st.cur : Math.max(0, st.players.findIndex((p) => p.kind === 'human' && p.alive)));
    refresh();
    layout();
    R.fit(false);
    R.home(seat());
    return S.token;
  }

  async function begin(st, link = null) {
    const tok = enter(st, link);
    A.recorder.begin(link ? null : st);
    save();
    if (link) setHash(link.code);
    if (isMine() && st.winner < 0) await greet(st.cur);
    if (tok !== S.token) return;
    S.busy = false;
    refresh();
    if (st.winner >= 0) victory(st.winner); else goOn();
  }

  /** The turn may have moved on: see who has to do something now. */
  function goOn() {
    const L = S.link;
    if (S.st.winner >= 0) return;
    if (isAI()) runAI();
    else if (L && !isMine()) { const again = L.sent; if (!again) stamp(true); passDialog(again); }
    // Back to us without anyone else on the way, because they are all out.
    else if (L && L.log.length > L.from && L.log.at(-1).t === 'end') stamp(false);
  }

  function save() {
    if (S.link) return keepLink();
    if (S.st.winner >= 0) store.del('game'); else store.set('game', S.st);
    A.recorder.save(S.st);
  }

  /** On a shared device, wait for the next person before going on. */
  function greet(p) {
    view(p);
    if (humans() < 2 || S.link) { A.audio.sfx('turn'); if (S.st.round <= 1) return Promise.resolve(); toast(T('yourTurn', { name: plainName(p) }), 1500); return Promise.resolve(); }
    return new Promise((ok) => {
      A.audio.sfx('turn');
      open((c) => {
        c.className = 'mid';
        c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, S.st.players[p].color, 104)}" alt=""><h2>${T('passTo', { name: name(p) })}</h2><p>${T('round', { n: S.st.round })} · ${T('portCount', { n: A.harbors(S.st, p).length })}</p>
          <div class="stack"><button class="btn go" data-do="close">${T('ready')}</button></div>`;
      }, { onClose: ok, locked: true });
    });
  }

  async function playEvents(evs, tok) {
    for (let i = 0; i < evs.length; i++) {
      if (tok !== S.token) return;
      const e = evs[i];
      if (e.t === 'turn') {
        S.mode = { k: 'none' }; S.undo = [];
        const over = evs[i + 1] && evs[i + 1].t === 'win';
        if (isHere(e.p) && !over) {
          refresh();
          await greet(e.p);
          if (tok !== S.token) return;
          R.home(e.p);
        }
        refresh();
      } else if (e.t === 'win') { victory(e.p); }
      else {
        if (e.t === 'out') toast(T('out', { name: plainName(e.p) }), 3500);
        if (e.t === 'mode') A.audio.sfx('tap');
        if (e.t === 'harborLost' && e.left === 1) toast(T('lastPort', { name: plainName(e.p) }), 3500);
        if (e.t === 'hunger' && e.p === S.viewer) toast(T('starving', { n: e.n }), 4000);
        await R.play(e);
      }
    }
    if (tok === S.token) R.sync(S.st);
  }

  /** Animate what happened. The state is already final, so a drawing fault here
   *  must never leave the game locked: log it and snap to the truth. */
  async function show(evs, tok) {
    try {
      refresh();
      await playEvents(evs, tok);
    } catch (e) {
      console.error(e);
      if (tok !== S.token) return;
      S.mode = { k: 'none' };
      R.sync(S.st);
      if (S.st.winner >= 0 && !S.dialog) victory(S.st.winner);
    }
  }

  /** Keep what was just done, by a person or the computer. */
  function record(action) {
    if (S.link) S.link.log.push(action); else A.recorder.add(action);
    if (S.link && S.st.winner >= 0) stamp(true); else save();
  }

  /** Carry out one action for the human whose turn it is. */
  async function act(action) {
    if (S.busy || !isMine()) return;
    const tok = S.token, me = S.st.cur, before = JSON.stringify(S.st), hidden = S.st.ships.filter((s) => !A.sees(S.st, me, s)).map((s) => s.id);
    let evs;
    try { evs = A.apply(S.st, action); } catch (e) { console.error(e); A.audio.sfx('no'); return; }
    S.undo.push(before);
    // Until the link is passed on, the turn can be picked up again as it was. Not
    // once a computer has moved: that would be a second try, knowing its answer.
    const L = S.link;
    if (L && action.t === 'end') {
      L.back = S.st.winner < 0 && !isAI() && !isMine() ? { code: L.code, seq: L.seq, mine: L.log.slice(L.from) } : null;
      S.kept = S.undo.slice(0, -1);
    }
    if (action.t === 'end') { S.undo = []; S.mode = { k: 'none' }; }
    // No taking back a look at a hidden Manta.
    if (hidden.some((id) => { const u = A.find(S.st, id); return !u || A.sees(S.st, me, u); })) S.undo = [];
    // Whatever was aimed at may have just been destroyed.
    if (S.mode.k === 'ship') S.mode = { k: 'ship', id: S.mode.id };
    record(action);
    S.busy = true;
    await show(evs, tok);
    if (tok !== S.token) return;
    S.busy = false;
    settle();
    goOn();
  }

  async function runAI() {
    const tok = S.token;
    S.busy = true;
    refresh();
    while (tok === S.token && S.st.winner < 0 && isAI()) {
      const pause = new Promise((ok) => setTimeout(ok, opts.fast ? 40 : 260));
      // It thinks in small pieces, so that the picture keeps moving, and not for too long on a slow phone.
      const t0 = performance.now();
      for (let t = t0; A.ai.ponder(S.st, S.ai);) {
        if (performance.now() - t < 12) continue;
        await new Promise((ok) => setTimeout(ok, 0));
        if (tok !== S.token) return;
        t = performance.now();
        if (t - t0 > 2000) S.ai.enough = true;
      }
      await pause;
      if (tok !== S.token) return;
      const action = A.ai.next(S.st, S.ai);
      const evs = A.apply(S.st, action);
      record(action);
      await show(evs, tok);
    }
    if (tok !== S.token) return;
    S.busy = false;
    refresh();
    goOn();
  }

  /** After an action, let go of a ship that has nothing left to do. */
  function settle() {
    if (S.mode.k === 'ship') {
      const s = A.find(S.st, S.mode.id);
      if (s && !A.isShip(s)) S.mode = { k: 'ship', id: s.id };
      else if (!s || (s.mp <= 0 && !(s.shots && A.spec(s).weapon) && !A.targets(S.st, s).length)) S.mode = { k: 'none' };
      else S.mode = { k: 'ship', id: s.id };
    } else if (S.mode.k === 'info') {
      const s = A.find(S.st, S.mode.id);
      S.mode = s ? { k: 'info', id: s.id } : { k: 'none' };
    }
    refresh();
  }

  function undo() {
    if (!myTurn() || !S.undo.length) return;
    S.st = JSON.parse(S.undo.pop());
    if (S.link) S.link.log.pop(); else A.recorder.undo();
    if (S.mode.k === 'ship' && !A.find(S.st, S.mode.id)) S.mode = { k: 'none' };
    if (S.mode.k === 'ship') S.mode = { k: 'ship', id: S.mode.id };
    if (S.mode.k === 'info') S.mode = { k: 'none' };
    R.sync(S.st); save();
    A.audio.sfx('tap');
    refresh();
  }

  function quit() {
    // A finished game stays on the list only while its result is still to be sent.
    if (S.link && S.st.winner >= 0 && (!S.link.sent || S.link.shared)) dropLink(S.link.id);
    S.token++; S.playing = false; S.busy = false; S.mode = { k: 'none' }; S.link = S.replay = null;
    setHash('');
    shut();
    $('hud').hidden = true; $('setup').hidden = $('langTitle').hidden = false; $('toasts').textContent = '';
    cfg.seed = newSeed();
    setLang(opts.lang);
    preview();
  }

  /* ---------- games by link ----------
   * S.link = { id, me, base, log, from, code, seq, sent, shared, made, back }
   *   me        the seat played on this device
   *   base, log the game when the next player last saw it, and every action since
   *   from      where in the log the actions played on this device begin
   *   made      the current link was made on this device, not received
   *   code      the link we were given, or once sent is true, the one to pass on
   *   rev       the revision of the kept facts that this tab shows
   * The same facts are kept on the device per game, so a reload loses nothing
   * and an old link is noticed. The address bar always holds the current link.
   *
   * Phones open every link in a new tab, and a page cannot bring another tab to
   * the front. So all tabs share the kept facts: whichever one is looked at
   * catches up with the rest (follow), and one that is behind never saves.
   */

  const links = () => store.get('rounds') || {};
  const copyOf = (o) => JSON.parse(JSON.stringify(o));
  const calledIn = (p) => p.name || T('color' + p.color);
  const setHash = (code) => { if (canLink) try { history.replaceState(null, '', code ? '#' + A.link.airy(code) : location.pathname + location.search); } catch { /* not allowed here */ } };
  /** Who the link is for: the next player, or at the end somebody who has not seen it. */
  const receiver = () => { const st = S.st; return (st.winner >= 0 && st.players.find((p, i) => p.kind === 'human' && i !== S.link.me)) || st.players[st.cur]; };
  /** The link to share. It goes by way of a page whose preview says whose turn it is,
   *  so it needs no message with it. */
  function address() {
    const st = S.st, home = location.href.split(/[?#]/)[0], code = '#' + A.link.airy(S.link.code);
    if (!/^http/.test(home)) return home + code;   // opened as a file: folders have no pages there
    const over = st.winner >= 0, { name: who, color } = st.players[st.cur];
    // Where worker.js runs. A plain file server, as used for development, has no page for a name.
    const named = !over && /^https/.test(home) ? A.link.named(who) : '';
    return new URL(`turn/${A.link.page({ over, n: st.cur + 1, color, lang: receiver().lang, join: A.link.invites(st) })}/${named}`, home).href + code;
  }

  function newLink(st) {
    const L = { id: A.link.newId(), me: st.players.findIndex((p) => p.kind === 'human'), base: copyOf(st), log: [], from: 0, seq: A.link.seq(st), sent: false };
    L.code = A.link.pack(L, st);
    return L;
  }

  /** How many times the kept facts have changed, by this tab or another. */
  const revOf = (id) => (links()[id] || {}).rev || 0;

  /** Make a new link for where the game stands now. */
  function stamp(sent) {
    const L = S.link, st = S.st;
    if (st.winner < 0) Object.assign(L, A.link.trim(L.base, L.log, st.cur));
    Object.assign(L, { from: L.log.length, code: A.link.pack(L, st), seq: A.link.seq(st), sent, shared: false, made: sent });
    save();
    setHash(L.code);
  }

  function keepLink() {
    const L = S.link, st = S.replay ? S.replay.final : S.st, all = links(), had = all[L.id], tag = ({ name, color }) => ({ name, color });
    if (had && (had.rev || 0) !== L.rev) return void setTimeout(follow);
    const rec = {
      code: L.code, seq: L.seq, me: L.me, sent: L.sent, shared: !!L.shared, made: !!L.made, mine: L.log.slice(L.from), back: L.back || null, as: L.me < 0 ? null : tagOf(st.players[L.me]), at: Date.now(),
      round: st.round, over: st.winner >= 0, ai: st.players[st.cur].kind === 'ai', turn: tag(st.players[st.cur]), who: st.players.filter((p) => p.kind === 'human').map(tag),
    };
    // Tabs answer each other's changes, so saving the same thing twice must not be one.
    if (had && JSON.stringify({ ...had, at: 0, rev: 0 }) === JSON.stringify({ ...rec, at: 0, rev: 0 })) return;
    all[L.id] = { ...rec, rev: L.rev + 1 };
    const old = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(12);
    old.forEach((id) => delete all[id]);
    store.set('rounds', all);
    L.rev = revOf(L.id);   // still 0 where nothing can be stored
  }
  function dropLink(id) {
    const all = links();
    delete all[id];
    store.set('rounds', all);
    store.set('gone', [id, ...(store.get('gone') || [])].slice(0, 12));
  }

  /** Another tab may have gone on with this game: show what it shows.
   *  live: this tab is on screen next to the one being played in. */
  function follow(live) {
    if (document.hidden) return;   // it will be done when somebody looks
    const L = S.link;
    if (!S.playing) {
      // Only if the list changed: a button must not be replaced while it is being pressed.
      if (JSON.stringify(links()) !== S.listed && !/^(INPUT|SELECT)$/.test(document.activeElement.tagName)) drawSetup();
      return;
    }
    if (!L) return;
    const rec = links()[L.id];
    if (!rec) { if (L.rev && S.st.winner < 0 && (store.get('gone') || []).some((id) => +id === L.id)) quit(); return; }
    // The other tab is playing the computer's turn, and will save again.
    if ((rec.rev || 0) === L.rev || (live && rec.ai && !rec.over)) return;
    if (rec.seq === L.seq) openRecord(rec); else openLink(rec.code);
  }

  function gameList() {
    const all = links(), ids = Object.keys(all).sort((a, b) => all[b].at - all[a].at);
    S.listed = JSON.stringify(all);
    if (!canLink || !ids.length) return '';
    return `<div class="games"><span class="lab">${T('myLinks')}</span>${ids.map((id) => {
      const g = all[id], state = g.over ? T('overTitle') : g.sent ? T('waiting', { name: esc(calledIn(g.turn)) }) : T('yours');
      return `<div class="game"><button class="btn ${g.sent ? '' : 'on'}" data-game="${id}"><img src="${A.thumb('emblem', 0, g.turn.color)}" alt=""><span><b>${g.who.map((p) => esc(calledIn(p))).join(T('listSep'))}</b><small>${T('round', { n: g.round })} · ${state}</small></span></button>
        <button class="btn drop" data-drop="${id}" ${S.drop === id ? '' : `aria-label="${T('remove')}"`}>${S.drop === id ? T('sure') : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'}</button></div>`;
    }).join('')}</div>`;
  }

  /** The page was opened with a link, or a link was opened while it was up. */
  function openLink(code) {
    if (code[0] === 'a') return location.replace('v1/#' + code);
    if (S.playing) quit();
    let g;
    try { g = A.link.unpack(code); } catch (e) {
      if (!e.why) console.error(e);
      return notice('badLink', T(e.why === 'version' ? 'verNote' : 'badNote'));
    }
    const rec = links()[g.id], seq = A.link.seq(g.final);
    if (!rec || rec.seq < seq) arrive(code, g, rec);
    else if (rec.seq === seq) {
      // Offer to show it again, unless a turn has been started here, or the link
      // was made here and may still have to be sent.
      const seen = g.final.winner < 0 && !rec.made && !rec.mine.length;
      if (seen) arrive(code, g, rec); else openRecord(rec);
    }
    else { notice('oldLink', T('oldNote', { n: rec.round }), 'latest'); S.act = () => openRecord(rec); }
  }

  function notice(title, text, more) {
    setHash('');
    open((c) => {
      c.className = 'mid';
      c.innerHTML = `<h2>${T(title)}</h2><p>${text}</p><div class="stack">${more ? `<button class="btn go" data-do="more">${T(more)}</button>` : ''}<button class="btn ${more ? '' : 'go'}" data-do="close">${T('close')}</button></div>`;
    });
  }

  /** Carry on with a game this device already knows. */
  function openRecord(rec) {
    let g;
    try { g = A.link.unpack(rec.code); } catch (e) { return notice('badLink', T(e.why === 'version' ? 'verNote' : 'badNote')); }
    const st = g.final, log = [...g.log];
    for (const a of rec.mine) { try { A.apply(st, a); log.push(a); } catch (e) { console.error(e); break; } }
    if (rec.me >= 0) for (const o of [g.base, st]) Object.assign(o.players[rec.me], rec.as || { lang: rec.lang });
    begin(st, { id: g.id, me: rec.me, base: g.base, log, from: g.log.length, code: rec.code, seq: rec.seq, sent: rec.sent, shared: rec.shared, made: rec.made, back: rec.back });
  }

  /** Take back "end turn". */
  function resumeTurn() {
    const L = S.link, kept = S.kept || [], as = tagOf(S.st.players[L.me]);
    if (!L.back) return;
    A.audio.sfx('tap');
    openRecord({ ...L.back, me: L.me, as, sent: false, shared: false, back: null });
    S.undo = kept;
    S.kept = null;
    refresh();
  }

  /** A link was opened. Links go around in group chats, so this may be the player
   *  whose turn it is, another player, or somebody just looking. */
  function arrive(code, g, rec) {
    const st = g.final, cur = st.cur, over = st.winner >= 0, seq = A.link.seq(st), said = store.get('tongue');
    let me = rec ? rec.me : -1;
    for (const o of [g.base, st]) {
      const as = rec && me >= 0 && (rec.as || rec);
      if (as && as.lang) o.players[me].lang = as.lang;
      // Something chosen on this device before the replay was over.
      if (said && said.id === g.id) {
        const p = o.players[said.p], { name: called = p.name, color = p.color, lang } = said.as || said;
        p.lang = lang;
        if (said.seq === seq && !o.players.some((q) => q !== p && q.color === color)) Object.assign(p, { name: called, color });
      }
    }
    if (me < 0 && said && said.id === g.id && said.seq === seq) me = said.p;
    enter(copyOf(g.base), { id: g.id, me, base: g.base, log: g.log, from: g.log.length, code: code.replaceAll('.', ''), seq, sent: !over && me !== cur, shared: over || me !== cur });
    S.replay = { final: st, skip: false };
    if (rec) save();   // so that older tabs know at once
    refresh();
    turnCard(g.changed);
  }

  function play(skip) { S.replay.skip = skip; shut(); replay(); }

  /** Whose turn it is, and what the person holding this device can do about it. */
  function turnCard(changed) {
    const L = S.link, st = S.replay.final, cur = st.cur, over = st.winner >= 0, invite = A.link.invites(st);
    open((c) => {
      const mine = !over && L.me === cur, n = { name: name(cur) }, btn = (what, word, go) => `<button class="btn ${go ? 'go' : ''}" data-do="${what}">${T(word, n)}</button>`;
      c.className = 'mid';
      c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, S.st.players[over ? st.winner : cur].color, 104)}" alt=""><h2>${T(over ? 'overTitle' : invite && !mine ? 'invited' : 'yourTurn', n)}</h2>
        <p>${invite && !mine ? T('inviteNote') : T('round', { n: st.round }) + (over ? '' : ' · ' + T('portCount', { n: A.harbors(st, cur).length }))}</p>
        ${!over && !mine && L.me >= 0 ? `<p>${T('otherNote', { name: name(L.me) })}</p>` : ''}${changed ? `<p class="fuss">${T('changed')}</p>` : ''}
        <div class="stack">${over ? btn('watch', 'watch', true)
          : mine ? (L.log.length ? btn('watch', 'watch', true) + btn('skip', 'toTurn') : btn('skip', 'ready', true))
          : L.me < 0 ? btn('me', 'itsMe', true) + btn('watch', 'watch') + (invite ? btn('help', 'howto') : '')
          : btn('watch', 'watch', true) + btn('me', 'playAs')}</div>`;
    }, { locked: true });
    S.act = (d) => {
      if (d.do === 'watch' || d.do === 'skip') play(d.do === 'skip');
      if (d.do === 'help') help(() => turnCard(changed));
      // On a device that already plays somebody else there is no need to introduce them again.
      if (d.do === 'me') { if (L.me < 0 || invite) joinCard(changed); else { sitDown(); turnCard(changed); } }
    };
  }

  /** From here on this device plays whoever's turn it is. */
  function sitDown() {
    const L = S.link;
    L.me = S.replay.final.cur; L.sent = L.shared = false;
    view(L.me);
    refresh();
  }

  function joinCard(changed) {
    const L = S.link, cur = S.replay.final.cur, pick = tagOf(S.replay.final.players[cur]);
    pick.name = pick.name || (L.me < 0 && opts.name) || '';
    whoForm(cur, pick, 'joinTitle', () => `${L.log.length ? `<button class="btn go" data-do="watch">${T('watch')}</button>` : ''}<button class="btn ${L.log.length ? '' : 'go'}" data-do="skip">${T('toTurn')}</button><button class="btn" data-do="back">${T('notMe')}</button>`, (d) => {
      if (d.do === 'back') return turnCard(changed);
      const lang = L.me < 0 ? A.lang : pick.lang;
      if (pick.name) { opts.name = pick.name; saveOpts(); }
      describeMe(cur, { ...pick, lang });
      sitDown();
      play(d.do === 'skip');
    });
  }

  /** Later on, from the menu. */
  function whoAmI() {
    const pick = tagOf(S.st.players[S.link.me]);
    whoForm(S.link.me, pick, 'whoTitle', () => `<button class="btn go" data-do="done">${T('done')}</button>`, () => {
      if (pick.name) { opts.name = pick.name; saveOpts(); }
      describeMe(S.link.me, { name: pick.name, color: pick.color });
      R.sync(S.st);
      shut();
    });
  }

  /** Name and colour of player p. "pick" is filled in as they choose. */
  function whoForm(p, pick, title, buttons, then) {
    const others = S.st.players.filter((q, i) => i !== p);
    open((c) => {
      c.className = 'mid who';
      c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, pick.color, 104)}" alt=""><h2>${T(title)}</h2>
        <label for="myName">${T('name')}</label><input id="myName" maxlength="14" autocomplete="off" placeholder="${T('color' + pick.color)}" value="${esc(pick.name)}">
        <div class="lab" id="myColor">${T('colorL')}</div><div class="swatches" role="group" aria-labelledby="myColor">${A.COLORS.map((_, i) => { const gone = others.some((q) => q.color === i), word = T('color' + i); return `<button data-color="${i}" aria-pressed="${i === pick.color}" aria-label="${gone ? T('taken', { color: word }) : word}" ${gone ? 'disabled' : ''}><img src="${A.thumb('emblem', 0, i, 58)}" alt=""></button>`; }).join('')}</div>
        <div class="stack">${buttons()}</div>`;
      $('myName').oninput = (ev) => { pick.name = ev.target.value; };
      $('myName').onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') ev.target.blur(); };
    }, { locked: true });
    S.act = (d) => {
      if (d.color) { pick.color = +d.color; S.dialog(); $('card').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } else if (d.do) { pick.name = pick.name.trim(); then(d); }
    };
  }

  /** Show once more what the link showed, then come back to where things stand. */
  const canRewatch = () => !!(S.link && S.link.from && !S.replay && !S.busy);
  function rewatch() {
    if (!canRewatch()) return;
    S.replay = { final: S.st, skip: false, undo: S.undo };
    S.st = copyOf(S.link.base);
    S.busy = true; S.mode = { k: 'none' };
    shut();
    R.sync(S.st);
    refresh();
    replay();
  }

  async function replay() {
    const tok = S.token;
    if (!opts.fast) R.speed = 1.4;
    // What was played on this device since is not part of it.
    for (const action of S.link.log.slice(0, S.link.from)) {
      if (S.replay.skip) break;
      await new Promise((ok) => setTimeout(ok, 120));
      if (tok !== S.token) return;
      if (S.replay.skip) break;
      await show(A.apply(S.st, action), tok);
      if (tok !== S.token) return;
    }
    const { final, skip, undo: before = [] } = S.replay;
    R.speed = opts.fast ? 2.6 : 1;
    S.st = final; S.replay = null; S.undo = before; S.mode = { k: 'none' };
    R.sync(S.st);
    save();
    setHash(S.link.code);
    S.busy = false;
    refresh();
    if (S.st.winner >= 0) { if (!S.dialog) victory(S.st.winner); } else if (skip) { if (isMine()) greet(S.st.cur); R.home(seat()); }
  }
  function skipReplay() { S.replay.skip = true; R.speed = 40; }

  /** The link is out, or on show to be copied by hand: the turn cannot be taken back. */
  function passedOn(shared) {
    if (!S.link) return;
    if (shared) S.link.shared = true;
    S.link.back = null;
    save();
    if (S.dialog) S.dialog();
  }
  async function sendLink() {
    try { await navigator.share({ url: address() }); passedOn(true); } catch (e) { if (e.name !== 'AbortError') copyLink(); }
  }
  async function copyLink() {
    const url = address(), field = document.createElement('textarea');
    let done = true;
    try { await navigator.clipboard.writeText(url); } catch {
      // Pages without https have no clipboard, but may still copy a selection.
      field.value = url; field.readOnly = true; $('card').append(field); field.select();
      try { done = document.execCommand('copy'); } catch { done = false; }
      field.remove();
    }
    S.copied = done ? 'yes' : 'no';
    passedOn(done);
  }
  const sendButtons = () => `${navigator.share ? `<button class="btn go" data-do="send">${T('send')}</button>` : ''}<button class="btn ${navigator.share ? '' : 'go'}" data-do="copy">${T(S.copied === 'yes' ? 'copied' : 'copy')}</button>${S.copied === 'no' ? `<input class="url" readonly value="${esc(address())}" aria-label="${T('copy')}" onfocus="this.select()">` : ''}`;
  const sending = (d) => { if (d.do === 'send') sendLink(); if (d.do === 'copy') copyLink(); };

  /** Play the turn this device was waiting for. */
  function takeOver() {
    const L = S.link, first = L.me < 0 || A.link.invites(S.st), g = A.link.unpack(L.code);
    arrive(L.code, g, { me: L.me, as: L.me < 0 ? null : tagOf(S.st.players[L.me]) });
    if (first) joinCard(g.changed); else { sitDown(); turnCard(g.changed); }
  }

  /** again: the link was made earlier, so this may be the wrong person, or a shared device. */
  function passDialog(again) {
    const p = S.st.cur;
    S.copied = '';
    open((c) => {
      const n = { name: name(p) };
      c.className = 'mid';
      c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, S.st.players[p].color, 104)}" alt=""><h2>${T(again ? 'yourTurn' : 'sendTo', n)}</h2><p>${T('sendNote', n)}</p>
        <div class="stack">${sendButtons()}${again && canRewatch() ? `<button class="btn" data-do="rewatch">${T('watchAgain')}</button>` : ''}${again ? `<button class="btn" data-do="here">${T(S.link.me < 0 ? 'itsMe' : 'playAs', n)}</button>` : ''}${S.link.back ? `<button class="btn" data-do="back">${T('goBack')}</button>` : ''}<button class="btn" data-do="close">${T('look')}</button></div>`;
    });
    S.act = (d) => {
      sending(d);
      if (d.do === 'back') resumeTurn();
      if (d.do === 'rewatch') rewatch();
      if (d.do === 'here') takeOver();
    };
  }

  /* ---------- heads-up display ---------- */

  const idle = () => [...S.st.ships, ...S.st.structs].filter((s) => s.p === S.st.cur && (s.mp > 0 || A.targets(S.st, s).length));

  function refresh() {
    if (!S.playing) return;
    const st = S.st, me = seat(), P = st.players[me], mine = turnOpen(), m = S.mode, col = A.COLORS[P.color];
    document.documentElement.style.setProperty('--me', col.main);
    document.documentElement.style.setProperty('--me-light', col.light);

    $('chips').className = st.players.length > 2 ? 'many' : '';
    $('chips').innerHTML = st.players.map((q, i) => {
      const n = A.harbors(st, i).length;
      return `<button class="chip ${i === st.cur ? 'now' : ''} ${q.alive ? '' : 'out'}" data-p="${i}" aria-label="${name(i)}, ${T('portCount', { n })}"><img src="${A.thumb('emblem', 0, q.color)}" alt=""><span>${n}</span><img class="mini" src="${A.thumb('struct', 'harbor', q.color)}" alt=""></button>`;
    }).join('');
    const inc = A.forecast(st, me);
    const low = P.res[0] + inc[0] < 0;
    $('stock').innerHTML = P.res.map((n, r) => `<div class="good ${r === 0 && low ? 'low' : ''}" title="${T(A.RES[r])}">${resImg(r)}${n}<small class="${inc[r] < 0 ? 'neg' : ''}">${inc[r] < 0 ? '−' + -inc[r] : '+' + inc[r]}</small></div>`).join('');

    $('bBuild').firstElementChild.src = A.thumb('struct', 'harbor', P.color);
    $('bShips').firstElementChild.src = A.thumb('ship', 'gunboat', P.color);
    const waiting = mine ? idle() : [];
    for (const id of ['bBuild', 'bShips', 'bEnd']) $(id).disabled = !mine;
    $('bNext').disabled = !waiting.length;
    $('bUndo').disabled = !mine || !S.undo.length;
    $('bBuild').classList.toggle('on', m.k === 'build');
    $('bShips').classList.toggle('on', m.k === 'launch');
    $('bEnd').classList.toggle('done', mine && !waiting.some((s) => !s.auto) && st.round > 1 && !st.players[me].res.some((n) => n > 5));

    // Map highlights.
    const ui = R.ui;
    Object.assign(ui, { viewer: S.viewer, selected: 0, moves: [], watched: new Set(), berths: [], tiles: [], verts: [], targets: [], blocked: [], aim: 0, color: P.color, hover: null });
    ui.ready = new Set(waiting.map((s) => s.id));
    if (m.k === 'info') ui.selected = m.id;
    if (mine && m.k === 'ship') {
      const s = A.find(st, m.id);
      ui.selected = s.id;
      if (s.mp > 0) ui.moves = [...A.reach(st, s)].filter(([, r]) => r.stop).map(([e]) => e);
      ui.watched = new Set(ui.moves.filter((e) => A.watching(st, s, e).length));
      ui.targets = A.targets(st, s).map((t) => t.id);
      ui.blocked = A.targets(st, s, s.e, 'blocked').map((t) => t.id);
      if (m.aim && ui.targets.includes(m.aim)) ui.aim = m.aim; else m.aim = 0;
    }
    if (mine && m.k === 'build' && m.type && A.canPay(st, st.cur, A.STRUCTS[m.type].cost)) {
      ui[m.type === 'locks' ? 'verts' : 'tiles'] = A.sites(st, st.cur, m.type);
    }
    if (mine && m.k === 'launch' && m.type && A.canPay(st, st.cur, A.SHIPS[m.type].cost)) ui.berths = A.berths(st, st.cur, m.type);
    drawPanel();
    R.touch();
  }

  function drawPanel() {
    const st = S.st, m = S.mode, el = $('panel'), P = st.players[seat()];
    const scroll = el.querySelector('.cards')?.scrollLeft || 0;
    const inc = () => A.income(st, st.cur)[0] - A.appetite(st, st.cur);
    let html = '';
    const again = canRewatch() ? `<button class="btn small" data-do="rewatch">${T('watchAgain')}</button>` : '';
    if (S.replay) html = `<div class="sheet unit"><h3>${T('playing', { name: name(st.cur) })}</h3><button class="btn go" data-do="skip">${T('skip')}</button></div>`;
    else if (st.winner >= 0) html = `<div class="sheet unit"><h3>${T('wins', { name: name(st.winner) })}</h3><button class="btn go" data-do="again">${T('again')}</button></div>`;
    else if (isAI()) html = `<div class="sheet line">${T('thinking', { name: name(st.cur) })}</div>`;
    else if (!isMine()) html = `<div class="sheet unit"><h3>${T('waiting', { name: name(st.cur) })}</h3>${again}<button class="btn small" data-do="send">${T('send')}</button></div>`;
    else if (m.k === 'build' || m.k === 'launch') {
      const all = m.k === 'build' ? A.STRUCTS : A.SHIPS;
      // Upgrades are made on the ship itself.
      const cards = Object.keys(all).filter((type) => !all[type].from).map((type) => `<button data-type="${type}" class="${m.type === type ? 'on' : ''} ${A.canPay(st, st.cur, all[type].cost) ? '' : 'dear'}"><img src="${A.thumb(m.k === 'build' ? 'struct' : 'ship', type, P.color)}" alt="">${T(type)}${priceTag(all[type].cost, P.res)}</button>`).join('');
      let note = T(m.k === 'build' ? 'chooseBuild' : 'chooseShip');
      if (m.type) {
        const lack = all[m.type].cost.map((n, r) => (P.res[r] < n ? T(A.RES[r]) + ' ' + (n - P.res[r]) : '')).filter(Boolean);
        const eats = all[m.type].eats;
        const turns = m.k === 'build' ? A.turnsOf(st, m.type) : 1;
        note = describe(m.type) + (turns > 1 ? ` <b>${T('takesTurns', { n: turns })}</b>` : '') + (eats ? ` <b>${T('eats', { n: eats })}${A.lang === 'ja' ? '。' : '.'}</b>` : '') + (eats && inc() < eats ? ` <b class="warn">${T('tooHungry')}</b>` : '') + '<br><b>' + (lack.length ? T('tooDear', { list: lack.join(T('listSep')) })
          : m.k === 'build' ? siteNote(m.type) : T(A.berths(st, st.cur, m.type).length ? 'pickBerth' : 'noBerth')) + '</b>';
      }
      html = `<div class="sheet"><div class="cards">${cards}</div><p>${note}</p></div>`;
    } else if (m.k === 'ship' || m.k === 'info') html = unitPanel(m);
    else if (m.k === 'tile') {
      const t = A.G(st).tiles[m.i];
      const any = t.res.some(Boolean), key = t.mount ? 't_mount' : t.res[1] ? (t.land ? 't_city' : 't_sunk') : t.land ? 't_land' : 't_sea';
      const wants = ['harvester', 'rig', 'concentrator'].filter((k) => A.fits(A.G(st), k, t.i)).map((k) => T(k));
      html = `<div class="sheet"><div class="tile"><h3>${T(key)}</h3>${t.res.map((n, r) => (n ? `<span class="amt">${resImg(r)}${T(A.RES[r])} ${n}</span>` : '')).join('')}</div><p>${t.mount ? T('t_mountNote') : any ? T('t_uses', { list: wants.join(T('listSep')) }) : T(t.land ? 't_free' : 't_none')}</p></div>`;
    } else if (A.income(st, seat())[0] - A.appetite(st, seat()) + P.res[0] < 0 && !S.busy) html = `<div class="sheet line warn">${T('lowKelp')}${st.ships.some((s) => s.p === st.cur && A.canScrap(st, s)) ? (A.lang === 'ja' ? '。' : '. ') + T('canCull') : ''}</div>`;
    else if (again && S.link.log.length === S.link.from) html = `<div class="sheet unit"><h3>${T('yourTurn', { name: name(st.cur) })}</h3>${again}</div>`;
    else if (st.round === 1 && !S.busy) html = `<div class="sheet line">${T('hint')}</div>`;
    el.innerHTML = html;
    const cards = el.querySelector('.cards');
    if (cards) cards.scrollLeft = scroll;
  }

  function siteNote(type) {
    const st = S.st, at = A.sites(st, st.cur, type);
    if (!at.length) return T(A.STRUCTS[type].expert ? 'noExpert' : type === 'harbor' ? 'noHarbor' : 'noSite');
    const crew = at.map((i) => A.crew(st, st.cur, i, type)).find((k) => k?.mp);
    return T('pickSite') + (crew ? (A.lang === 'ja' ? '' : ' ') + T(A.STRUCTS[type].expert ? 'pickExpert' : 'pickCrew') : '');
  }

  /** Who a ship type trades well or badly with, read straight from the damage table. */
  function matchups(type) {
    const good = [], bad = [], hits = (a, b) => ((A.SHIPS[a].dmg[b] || 0) * A.SHIPS[a].shots) / A.SHIPS[b].hp;
    for (const o of A.SHIP_TYPES) {
      if (o === type || A.SHIPS[o].from) continue;
      const give = hits(type, o), get = hits(o, type);
      if (give >= 0.4 && give > get) good.push(T(o));
      if (get >= 0.4 && get > give) bad.push(T(o));
    }
    const D = A.SHIPS[type].dmg;
    if (D.works >= 5) good.unshift(T('kWorks'));
    if (D.tower >= 5) good.unshift(T('kTower'));
    const j = (l) => l.join(T('listSep'));
    return (good.length ? `<span class="fine">${T('strong', { x: j(good) })}</span>` : '') + (bad.length ? `<span class="bad">${T('weak', { x: j(bad) })}</span>` : '');
  }

  /** What one of your own units could be turned into where it is now. */
  function upgrade(u) {
    const st = S.st, gun = !A.isShip(u) && A.nextGun(u);
    if (gun) return { cost: gun.cost, act: { t: 'arm', id: u.id }, label: T('gun' + (u.gun + 1)) };
    const type = A.isShip(u) ? A.upgradeOf(u.type) : u.type === 'tower' && 'laser';
    if (!type) return null;
    if (A.isShip(u)) return A.berths(st, st.cur, type).includes(u.e) ? { cost: A.SHIPS[type].cost, act: { t: 'launch', type, e: u.e } } : null;
    return A.sites(st, st.cur, type).includes(u.tile) ? { cost: A.STRUCTS[type].cost, act: { t: 'build', type, at: u.tile } } : null;
  }

  function unitPanel(m) {
    const st = S.st, u = A.find(st, m.id);
    if (!u) return '';
    const t = m.k === 'ship' && m.aim && A.find(st, m.aim);
    if (t) {
      const pre = A.preview(st, u, t);
      return `<div class="sheet unit"><img src="${thumbOf(t)}" alt=""><div style="flex:1"><h3>${T('aim', { a: T(u.type), b: typeName(t) })}</h3>
        <div class="facts"><span class="fine">${T('deal', { n: pre.deal })}</span><span>${pre.kill ? T('sinks') : T('hp', { n: t.hp - pre.deal, m: A.maxHp(t) })}</span><span class="${pre.take ? 'bad' : 'fine'}">${pre.take ? T('take', { n: pre.take }) : T('noReply')}</span></div></div>
        <button class="btn go" data-do="fire">${T('fire')}</button></div>`;
    }
    const ship = A.isShip(u), X = A.spec(u), mine = u.p === st.cur && isMine(), acting = m.k === 'ship';
    const facts = [T('hp', { n: u.hp, m: A.maxHp(u) })], buttons = [];
    if (ship) {
      facts.push(T('moves', { n: acting ? u.mp : X.move, m: X.move }));
      if (X.shots > 1) facts.push(T(X.weapon ? 'shots' : 'jobs', { n: acting ? u.shots : X.shots, m: X.shots }));
    }
    if (X.weapon) facts.push(weaponName(X.weapon) + ' · ' + T('range', { n: X.min > 1 ? X.min + '–' + X.range : X.range }) + (X.far ? ` (${T('reachFar', { n: X.far })})` : ''));
    if (ship && X.heals) facts.push(T('heals', { n: X.heals }));
    if (X.sonar) facts.push(T('sonarN', { n: X.sonar }));
    if (ship) facts.push(T('eats', { n: X.eats }));
    let note = describe(u.type);
    const y = !ship && A.yieldOf(A.G(st), u);
    if (y && y.some(Boolean)) facts.push(amounts(y));
    if (u.on !== undefined) {
      const out = X.uses.map(() => 0); out[X.makes] = A.level(u);
      facts.push(T('level', { n: A.level(u), m: A.TOP }), T('makes', { a: amounts(X.uses), b: amounts(out) }));
      if (!u.on) facts.push(`<b class="warn">${T('idleNow')}</b>`);
      if (mine) { note = T('growNote', { n: A.RAMP }); buttons.push(`<button class="btn small" data-do="mode">${T(u.on ? 'turnOff' : 'turnOn')}</button>`); }
    }
    if (u.fresh) facts.push(`<b class="warn">${T('fresh')}</b>`, T(u.fresh > 1 ? 'turnsLeft' : 'turnLeft', { n: +u.fresh }));
    if (u.auto !== undefined) { if (!u.fresh) facts.push(u.fit ? `<b class="warn">${T('fit')}</b>` : T(u.fired ? 'empty' : 'loaded')); facts.push(T(u.auto ? 'auto' : 'manual')); }
    if (u.type === 'harbor' && u.gun === undefined) note = T('oldPort');
    else if (u.type === 'harbor' && !u.gun && mine) note = T('unarmed') + (A.nextGun(u) ? ' ' + gunText(1) : '');
    if (u.auto !== undefined && mine) {
      note = u.fired ? T(u.fit ? 'fitNote' : 'emptyNote') : (A.targets(st, u).length ? T('tapTarget') + (A.lang === 'ja' ? '。' : '. ') : '') + T(u.auto ? 'autoNote' : 'manualNote');
      buttons.push(`<button class="btn small" data-do="mode">${T(u.auto ? 'toManual' : 'toAuto')}</button>`);
    }
    if (u.fresh && mine) note = T(u.type === 'harbor' ? 'freshPort' : 'freshNote') + (u.fresh > 1 ? (A.lang === 'ja' ? '' : ' ') + T('growing', { m: X.hp }) : '');
    if (mine && !ship && u.type !== 'harbor') {
      if (A.canScrap(st, u)) buttons.push(`<button class="btn small" data-do="scrap">${T('takeDown')}${amounts(A.salvage(u))}</button>`);
      else if (u.type !== 'harvester' && u.type !== 'rig' && !u.fresh && !A.targets(st, u).length) note += ' ' + T('tendNote');
    }
    if (mine && u.type === 'harbor' && !u.fresh) buttons.unshift(`<button class="btn small" data-do="launch">${T('launch')}</button>`);
    if (mine && ship && A.canScrap(st, u)) buttons.push(`<button class="btn small" data-do="scrap">${T('takeDown')}${amounts(A.salvage(u))}</button>`);
    const to = mine && upgrade(u);
    if (to) buttons.unshift(`<button class="btn small" data-do="upgrade" ${A.canPay(st, st.cur, to.cost) ? '' : 'disabled'}>${to.label || T('upgrade', { x: T(to.act.type) })}${amounts(to.cost)}</button>`);
    if (acting && ship) note = X.shots && !u.shots ? T('hasFired') : A.targets(st, u).length ? T('tapTarget') : R.ui.blocked.length ? T('masked') : X.weapon ? T('noTargets') : note;
    if (acting && R.ui.watched.size) note += `<br><span class="bad">${T('watched')}</span>`;
    if (ship && X.under && mine) facts.push(u.up ? `<b class="warn">${T('surfaced')}</b>` : T('unseen'));
    return `<div class="sheet unit${buttons.length > 1 ? ' stacked' : ''}"><img src="${thumbOf(u)}" alt=""><div style="flex:1"><h3>${typeName(u)}${u.p !== st.cur ? ` <span style="color:var(--soft);font-size:15px">${name(u.p)}</span>` : ''}</h3>
      <div class="facts">${facts.map((f) => `<span>${f}</span>`).join('')}</div>${ship ? `<div class="facts">${matchups(u.type)}</div>` : ''}<p>${note}</p></div>${buttons.length ? `<div class="btns">${buttons.join('')}</div>` : ''}</div>`;
  }
  const thumbOf = (u) => A.thumb(A.isShip(u) ? 'ship' : 'struct', u.type, S.st.players[u.p].color, 58, u.gun, u.fresh ? A.stage(u).at : -1);

  function setMode(m) {
    S.mode = m;
    refresh();
    if (m.type) R.reveal(R.ui, $('stock').getBoundingClientRect().bottom, $('dock').getBoundingClientRect().top);
  }
  function select(id, look) {
    const s = A.find(S.st, id);
    if (look) R.show(...Object.values(shipXY(s)));
    A.audio.sfx('tap');
    setMode({ k: 'ship', id });
  }
  const shipXY = (s) => { const p = R.sprites.get(s.id); return { x: p.x, y: p.y }; };
  function nextShip() {
    if (!myTurn()) return;
    const list = idle();
    if (!list.length) return;
    const i = list.findIndex((s) => s.id === S.mode.id);
    select(list[(i + 1) % list.length].id, true);
  }
  const toggle = (k) => { if (!myTurn()) return; A.audio.sfx('tap'); setMode(S.mode.k === k ? { k: 'none' } : { k }); };
  function endTurn() {
    if (!myTurn()) return;
    const st = S.st, n = st.players.length;
    let next = (st.cur + 1) % n;
    while (!st.players[next].alive) next = (next + 1) % n;
    if (!S.link || st.players[next].kind !== 'ai') return act({ t: 'end' });
    open((c) => {
      c.className = 'mid';
      c.innerHTML = `<h2>${T('sureEnd')}</h2><p>${T('sureEndNote')}</p><div class="stack"><button class="btn go" data-do="end">${T('end')}</button><button class="btn" data-do="close">${T('keepOn')}</button></div>`;
    });
    S.act = (d) => { if (d.do === 'end') { shut(); act({ t: 'end' }); } };
  }

  $('bBuild').onclick = () => toggle('build');
  $('bShips').onclick = () => toggle('launch');
  $('bNext').onclick = nextShip;
  $('bUndo').onclick = undo;
  $('bEnd').onclick = endTurn;
  $('menuBtn').onclick = () => { A.audio.sfx('tap'); menu(); };
  $('chips').onclick = (ev) => { const b = ev.target.closest('.chip'); if (b) centreOn(+b.dataset.p); };
  function centreOn(p) {
    const s = A.harbors(S.st, p)[0];
    if (s) { const v = R.sprites.get(s.id); if (v) R.cam.to = { x: v.x, y: v.y, z: R.cam.z }; }
  }
  $('panel').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (b && b.dataset.do === 'again') return quit();
    if (b && b.dataset.do === 'skip' && S.replay) return skipReplay();
    if (b && b.dataset.do === 'rewatch') { A.audio.sfx('tap'); return rewatch(); }
    if (b && b.dataset.do === 'send' && !S.busy) { A.audio.sfx('tap'); return passDialog(true); }
    if (!b || !myTurn()) return;
    if (b.dataset.type) { A.audio.sfx('tap'); setMode({ k: S.mode.k, type: b.dataset.type }); }
    if (b.dataset.do === 'fire') fire();
    if (b.dataset.do === 'mode') act({ t: 'mode', id: S.mode.id });
    if (b.dataset.do === 'launch') { A.audio.sfx('tap'); setMode({ k: 'launch' }); }
    if (b.dataset.do === 'scrap') act({ t: 'scrap', id: S.mode.id });
    if (b.dataset.do === 'upgrade') act(upgrade(A.find(S.st, S.mode.id)).act);
  };
  const fire = () => act({ t: 'attack', ship: S.mode.id, target: S.mode.aim });

  /* ---------- touching the map ---------- */

  function hitTest(x, y) {
    const st = S.st, m = S.mode, ui = R.ui;
    if (m.k === 'build' && ui.verts.length) return R.pick(x, y, { verts: ui.verts }, 34);
    if (m.k === 'build' && ui.tiles.length) return R.pick(x, y, { tiles: ui.tiles });
    if (m.k === 'launch' && ui.berths.length) return R.pick(x, y, { edges: ui.berths }, 34);
    if (m.k === 'ship') return R.pick(x, y, { edges: ui.moves, units: R.shown() }, 30);
    return R.pick(x, y, { units: R.shown() }, 30);
  }

  function tap(x, y) {
    if (!myTurn()) return;
    const st = S.st, m = S.mode, hit = hitTest(x, y);
    const at = hit && (hit.v ?? hit.tile);
    if (hit && at !== undefined) return void act({ t: 'build', type: m.type, at }).then(() => S.mode.k === 'build' && setMode({ k: 'none' }));
    if (hit && hit.e !== undefined && m.k === 'launch') return void act({ t: 'launch', type: m.type, e: hit.e }).then(() => S.mode.k === 'launch' && setMode({ k: 'launch' }));
    if (hit && hit.e !== undefined) return void act({ t: 'move', ship: m.id, to: hit.e });
    if (hit && hit.id) {
      if (m.k === 'ship' && R.ui.targets.includes(hit.id)) {
        if (m.aim === hit.id) return void fire();
        A.audio.sfx('tap');
        return setMode({ ...m, aim: hit.id });
      }
      const ship = st.ships.find((s) => s.id === hit.id);
      if (ship && ship.p === st.cur) return m.k === 'ship' && m.id === ship.id ? setMode({ k: 'none' }) : select(ship.id);
      A.audio.sfx('tap');
      const own = st.structs.find((s) => s.id === hit.id && s.p === st.cur);
      if (own && (own.type === 'harbor' || own.auto !== undefined)) return setMode(m.id === own.id ? { k: 'none' } : { k: 'ship', id: own.id });
      return setMode({ k: 'info', id: hit.id });
    }
    if (m.k !== 'none') return setMode({ k: 'none' });
    const t = R.tileAt(x, y);
    if (t) { A.audio.sfx('tap'); setMode({ k: 'tile', i: t.i }); }
  }

  const map = $('map'), touches = new Map();
  let dragged = false, pinch = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  map.addEventListener('pointerdown', (ev) => {
    if (ev.button > 0) return;
    map.setPointerCapture(ev.pointerId);
    if (!touches.size) dragged = false;
    touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY });
    if (touches.size === 2) { dragged = true; pinch = spread(); }
  });
  map.addEventListener('pointermove', (ev) => {
    const p = touches.get(ev.pointerId);
    R.touch();
    if (!p) {
      if (ev.pointerType === 'mouse' && myTurn()) { const h = hitTest(ev.clientX, ev.clientY); R.ui.hover = h; map.classList.toggle('hot', !!h); }
      else map.classList.remove('hot');
      return;
    }
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    if (touches.size === 1) {
      // Fingers wobble more than mice, so allow them more before it counts as a drag.
      if (!dragged && Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0) < (ev.pointerType === 'mouse' ? 5 : 11)) return;
      dragged = true;
      map.classList.add('drag');
      R.pan(dx, dy);
      p.x = ev.clientX; p.y = ev.clientY;
    } else if (touches.size === 2) {
      p.x = ev.clientX; p.y = ev.clientY;
      const s = spread();
      R.pan(s.x - pinch.x, s.y - pinch.y);
      if (pinch.d > 0 && s.d > 0) R.zoom(s.d / pinch.d, s.x, s.y);
      pinch = s;
    }
  });
  const lift = (ev) => {
    const p = touches.get(ev.pointerId);
    if (!p) return;
    touches.delete(ev.pointerId);
    map.classList.remove('drag');
    if (ev.type === 'pointerup' && !dragged && !touches.size) tap(ev.clientX, ev.clientY);
  };
  map.addEventListener('pointerup', lift);
  map.addEventListener('pointercancel', lift);
  map.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const step = Math.max(-60, Math.min(60, ev.deltaY * (ev.deltaMode ? 20 : 1)));
    R.zoom(Math.exp(-step * (ev.ctrlKey ? 0.012 : 0.004)), ev.clientX, ev.clientY);
    R.touch();
  }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (ev) => ev.preventDefault());
  map.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (myTurn()) setMode({ k: 'none' }); });

  addEventListener('keydown', (ev) => {
    if (S.globe || ev.metaKey || ev.ctrlKey || ev.altKey || /INPUT|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === 'Escape') { if (S.dialog) { if (!S.locked) shut(); } else if (S.playing) setMode({ k: 'none' }); return; }
    if (!S.playing || S.dialog) return;
    const arrows = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[ev.key];
    if (arrows) { R.pan(...arrows); R.touch(); return ev.preventDefault(); }
    const run = { b: () => toggle('build'), s: () => toggle('launch'), n: nextShip, u: undo, e: endTurn }[ev.key.toLowerCase()];
    if (run) run();
  });

  /* ---------- dialogs ---------- */

  let onClose = null;
  /** The globe in the header is out of reach behind a dialog, so the short ones have their own. */
  function cardGlobe() {
    const b = $('lang').cloneNode(true);
    b.id = ''; b.dataset.globe = '1';
    b.setAttribute('aria-expanded', 'false');
    return b;
  }

  function open(draw, { locked = false, onClose: done = null } = {}) {
    if (S.dialog) shut();
    closeLangs();
    const card = $('card');
    S.dialog = () => { const top = card.scrollTop; card.className = ''; draw(card); if (card.classList.contains('mid')) card.prepend(cardGlobe()); card.scrollTop = top; };
    S.locked = locked;
    onClose = done;
    $('veil').hidden = false;
    S.dialog();
    card.scrollTop = 0;
    (card.querySelector('.go') || card).focus({ preventScroll: true });
    if (S.playing) refresh();
  }
  function shut() {
    if (!S.dialog) return;
    S.dialog = null; S.act = null;
    $('veil').hidden = true;
    const f = onClose; onClose = null;
    if (S.playing) refresh();
    if (f) f();
  }
  $('veil').addEventListener('click', (ev) => {
    if (ev.target === $('veil')) { if (!S.locked) shut(); return; }
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.globe) return openLangs(b);
    A.audio.sfx('tap');
    if (b.dataset.do === 'close') shut();
    else if (S.act) S.act(b.dataset);
  });

  function menu() {
    const myTurnOpen = turnOpen();
    open((c) => {
      const seg = (key, a, b, val) => `<div class="seg"><button data-opt="${key}" data-val="${a[0]}" class="${val === a[0] ? 'on' : ''}">${T(a[1])}</button><button data-opt="${key}" data-val="${b[0]}" class="${val === b[0] ? 'on' : ''}">${T(b[1])}</button></div>`;
      c.innerHTML = `<h2>${T('menu')}</h2>
        <div class="row"><span class="lab">${T('music')}</span>${seg('music', ['1', 'on'], ['', 'offS'], opts.music ? '1' : '')}</div>
        <div class="row"><span class="lab">${T('sound')}</span>${seg('sfx', ['1', 'on'], ['', 'offS'], opts.sfx ? '1' : '')}</div>
        <div class="row"><span class="lab">${T('speed')}</span>${seg('fast', ['', 'slow'], ['1', 'fast'], opts.fast ? '1' : '')}</div>
        <p style="color:var(--soft)">${T('saved')}</p>
        <div class="stack">${canRewatch() ? `<button class="btn" data-do="rewatch">${T('watch')}</button>` : ''}${S.link && myTurnOpen ? `<button class="btn" data-do="who">${T('whoTitle')}</button>` : ''}<button class="btn" data-do="help">${T('howto')}</button><button class="btn" data-do="fit">${T('fit')}</button><button class="btn" data-do="quit">${T('quit')}</button><button class="btn go" data-do="close">${T('close')}</button></div>`;
    });
    S.act = (d) => {
      if (d.opt) {
        opts[d.opt] = !!d.val; saveOpts();
        if (d.opt === 'fast') R.speed = opts.fast ? 2.6 : 1; else A.audio.set(d.opt, opts[d.opt]);
        S.dialog();
      }
      if (d.do === 'help') help();
      if (d.do === 'rewatch') rewatch();
      if (d.do === 'who') whoAmI();
      if (d.do === 'fit') { shut(); R.fit(true); }
      if (d.do === 'quit') quit();
    };
  }

  function help(then = null) {
    open((c) => {
      c.className = 'wide help';
      const item = (kind, type, meta) => `<div class="item"><img class="pic" src="${A.thumb(kind, type, 0, 58)}" alt=""><div><b>${T(type)}</b>${priceTag((kind === 'ship' ? A.SHIPS : A.STRUCTS)[type].cost)}<div class="meta">${meta.filter(Boolean).map((m) => `<span>${m}</span>`).join('')}</div><p>${describe(type)}</p></div></div>`;
      const gunItem = (n) => `<div class="item"><img class="pic" src="${A.thumb('struct', 'harbor', 0, 58, n)}" alt=""><div><b>${T('gunName' + n)}</b>${priceTag(A.GUNS[n].cost)}<div class="meta"><span>${T('range', { n: A.GUNS[n].range })}</span></div><p>${gunText(n)}</p></div></div>`;
      // Upgraded ships that deal and take the same as before need no line of their own.
      const same = (t) => { const { from } = A.SHIPS[t]; return from && A.SHIP_TYPES.every((o) => A.SHIPS[o].dmg[t] === A.SHIPS[o].dmg[from]); };
      const cols = [...A.SHIP_TYPES.filter((t) => !same(t)), ...A.KINDS], sample = { harbor: 'harbor', tower: 'tower', works: 'factory' };
      const step = (parts) => `<div class="step">${parts.map((p) => (typeof p === 'number' ? `<span>${resImg(p)}</span>` : p.length === 1 ? `<i>${p}</i>` : `<span><img src="${A.thumb('struct', p, 0, 58)}" alt="${T(p)}"></span>`)).join('')}</div>`;
      const reach = (s) => T('range', { n: s.min > 1 ? s.min + '–' + s.range : s.range }) + (s.far ? ` (${T('reachFar', { n: s.far })})` : '');
      c.innerHTML = `<h2>${T('howto')}</h2>
        <h3>${T('h_goal')}</h3><p>${T('h_goal1')}</p>
        <h3>${T('h_climb')}</h3><p>${T('h_climb1')}</p>
        <div class="steps">${step([1, '→', 'rig', '→', 2])}${step([1, '+', 2, '→', 'factory', '→', 3])}${step([3, '+', 2, '→', 'concentrator', '→', 4])}</div>
        <p>${T('h_climb2', { n: A.RAMP })}</p>
        <h3>${T('h_turn')}</h3><p>${T('h_turn1')}</p>
        <h3>${T('h_kelp')}</h3><p>${T('h_kelp1')}</p>
        <h3>${T('h_build')}</h3><p>${T('h_build1')}</p><p>${T('h_build2')}</p><p>${T('h_site', { h: A.STRUCTS.harbor.turns, f: A.STRUCTS.factory.turns })}</p><p>${T('h_guns')}</p>
        <div class="list">${A.STRUCT_TYPES.map((t) => item('struct', t, [T('hull') + ' ' + A.STRUCTS[t].hp, T(A.STRUCTS[t].turns ? 'buildTurns' : 'buildTurn', { n: A.STRUCTS[t].turns })]) + (t === 'harbor' ? [1, 2].map(gunItem).join('') : '')).join('')}</div>
        <h3>${T('h_ships')}</h3><p>${T('h_ships1')}</p><p>${T('h_sub', { n: A.SHIPS.sentinel.sonar, m: A.STRUCTS.harbor.sonar })}</p><p>${T('h_ships2', { n: A.STRUCTS.harbor.heals })}</p><p>${T('h_up')}</p>
        <div class="list">${A.SHIP_TYPES.map((t) => { const s = A.SHIPS[t]; return item('ship', t, [s.from && T('madeOf', { x: T(s.from) }), T('hull') + ' ' + s.hp, T('move') + ' ' + s.move, s.weapon ? reach(s) : s.shots && T('jobs', { n: s.shots, m: s.shots }), T('eats', { n: s.eats })]); }).join('')}</div>
        <h3>${T('h_water')}</h3><p>${T('h_water1')}</p><p>${T('h_block')}</p><p>${T('h_range')}</p>
        <h3>${T('h_dmg')}</h3>
        <table class="dmg"><tr><th></th>${cols.map((t) => `<th><img src="${sample[t] ? A.thumb('struct', sample[t], 1) : A.thumb('ship', t, 1)}" alt="${T({ harbor: 'harbor', tower: 'kTower', works: 'kWorks' }[t] || t)}"></th>`).join('')}</tr>
        ${A.SHIP_TYPES.filter((a) => A.SHIPS[a].weapon && !same(a)).map((a) => `<tr><td><img src="${A.thumb('ship', a, 0)}" alt="${T(a)}"></td>${cols.map((b) => { const n = A.SHIPS[a].dmg[b]; return `<td class="${n >= 5 ? 'hi' : n <= 1 ? 'lo' : ''}">${n}</td>`; }).join('')}</tr>`).join('')}</table><p>${T('h_dmg1')}</p>
        <h3>${T('h_link')}</h3><p>${T('h_link1')}</p><p>${T('h_link2')}</p>
        <h3>${T('h_keys')}</h3><p>${T('h_keys1')}</p>
        <button class="btn go closer" data-do="close">${T('close')}</button>`;
    }, { onClose: then });
  }

  function victory(p) {
    if (isHere(p)) view(p);
    A.audio.sfx('win');
    const st = S.st, tell = S.link && S.link.sent;
    S.copied = '';
    open((c) => {
      c.className = 'mid';
      c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, st.players[p].color, 104)}" alt=""><h2>${T('wins', { name: name(p) })}</h2>
        <p>${T('winLast', { r: st.round })}</p>
        <table style="margin-top:12px"><tr><th></th><th>${T('portsH')}</th><th>${T('sunk')}</th><th>${T('lost')}</th></tr>
        ${st.players.map((q, i) => ({ q, i, n: A.harbors(st, i).length })).sort((a, b) => (b.i === p) - (a.i === p) || b.n - a.n).map(({ q, i, n }) => `<tr><td><img src="${A.thumb('emblem', 0, q.color)}" alt="" style="width:26px;height:26px;vertical-align:middle"> ${name(i)}</td><td>${n}</td><td>${q.kills}</td><td>${q.lost}</td></tr>`).join('')}</table>
        ${tell ? `<p style="margin-top:12px">${T('endNote')}</p>` : ''}
        <div class="stack">${tell ? sendButtons() : ''}${canRewatch() ? `<button class="btn" data-do="rewatch">${T('watchAgain')}</button>` : ''}<button class="btn ${tell ? '' : 'go'}" data-do="again">${T('again')}</button><button class="btn" data-do="close">${T('look')}</button></div>`;
    }, { locked: true });
    S.act = (d) => { sending(d); if (d.do === 'rewatch') rewatch(); if (d.do === 'again') quit(); };
  }

  function toast(text, ms) {
    for (const old of [...$('toasts').children]) if (old.textContent === text) old.remove();
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    $('toasts').append(d);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }

  /* ---------- start ---------- */

  /** Tell the camera which part of the window the interface leaves free. */
  function layout() {
    const w = innerWidth, h = innerHeight, p = R.pad;
    if (S.playing) Object.assign(p, w <= 760 ? { top: 104, bottom: 84, left: 0, right: 0 } : h <= 480 ? { top: 56, bottom: 62, left: 0, right: 0 } : { top: 56, bottom: 84, left: 0, right: 0 });
    else {
      const b = $('setup').getBoundingClientRect();
      Object.assign(p, w <= 760 && !(h <= 480 && w >= 560) ? { top: 4, bottom: Math.min(h - 80, b.height), left: 0, right: 0 } : { top: 10, bottom: 10, left: b.right, right: 10 });
    }
  }
  addEventListener('resize', () => { closeLangs(); R.resize(); layout(); if (!S.playing) R.fit(true); });
  document.addEventListener('visibilitychange', () => A.audio.pause(document.hidden));
  for (const n of ['pointerdown', 'pointerup', 'keydown']) addEventListener(n, () => A.audio.unlock(), { capture: true, passive: true });

  A.audio.set('music', opts.music); A.audio.set('sfx', opts.sfx);
  R.init(map);
  setLang(opts.lang);
  preview();
  // Tabs with the same game. Those left behind close themselves where the browser
  // lets them (only if nothing else was ever open in them), or else catch up later.
  const tabs = canLink && globalThis.BroadcastChannel && new BroadcastChannel('archipeligo');
  const fromAddress = () => {
    const code = location.hash.slice(1);
    if (!canLink || !code) return;
    openLink(code);
    if (tabs && S.link) tabs.postMessage({ id: S.link.id, at: Date.now() });
  };
  if (tabs) tabs.onmessage = ({ data }) => {
    // A sleeping tab may get this much later, just as somebody returns to it.
    if (document.hidden && S.link && S.link.id === data.id && links()[data.id] && Date.now() - data.at < 3000) window.close();
  };
  addEventListener('storage', (ev) => { if (ev.key === 'archipeligo.rounds') follow(true); });
  for (const n of ['visibilitychange', 'focus', 'pageshow']) (n === 'visibilitychange' ? document : window).addEventListener(n, () => follow());
  addEventListener('hashchange', fromAddress);
  fromAddress();
  A.debug = { S, act, tap };
})();
