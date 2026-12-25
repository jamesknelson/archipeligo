/* The interface: setup, turns, input, panels and dialogs. */
(function () {
  const A = globalThis.Archi, R = A.render, T = A.T;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('archipeligo.' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('archipeligo.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { localStorage.removeItem('archipeligo.' + k); } catch { /* private mode */ } },
  };
  const newSeed = () => Math.floor(Math.random() * 1e9);

  // mode.k: none | ship (one of mine) | info (someone else's) | tile | build | launch
  const S = { st: null, mode: { k: 'none' }, busy: false, token: 0, undo: [], viewer: 0, dialog: null, playing: false };
  const opts = Object.assign({ music: true, sfx: true, fast: false, lang: null }, store.get('opts'));
  if (opts.lang !== 'ja' && opts.lang !== 'en') opts.lang = /^ja/i.test(navigator.language || '') ? 'ja' : 'en';
  const saveOpts = () => store.set('opts', opts);

  /* ---------- words and small pieces of HTML ---------- */

  const plainName = (i) => S.st.players[i].name || T('color' + S.st.players[i].color);
  const name = (i) => esc(plainName(i));
  const resImg = (r) => `<img src="${A.thumb('res', r)}" alt="${T(A.RES[r])}">`;
  const priceTag = (cost, have) => '<span class="price">' + cost.map((n, r) => (n ? `<span${have && have[r] < n ? ' class="lack"' : ''}>${resImg(r)}${n}</span>` : '')).join('') + '</span>';
  const describe = (type) => T('d_' + type, { r: A.STRUCTS.tower.range });
  const weaponName = (type) => T(A.SHIPS[type].weapon);
  const typeName = (u) => T(u.deep ? 'deep' : u.type);
  const amounts = (y) => '<span class="price">' + y.map((n, r) => (n ? `<span>${resImg(r)}${n}</span>` : '')).join('') + '</span>';

  function setLang(lang) {
    A.lang = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t); });
    for (const id of ['lang', 'langTitle']) $(id).setAttribute('aria-label', T('language'));
    $('menuBtn').setAttribute('aria-label', T('menu'));
    if (S.dialog) S.dialog();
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
  function chooseLang(lang) {
    if (S.playing) {
      // In a game this belongs to the player looking at the screen.
      S.st.players[S.viewer].lang = lang;
      // Undo must not bring the old language back.
      S.undo = S.undo.map((j) => { const o = JSON.parse(j); o.players[S.viewer].lang = lang; return JSON.stringify(o); });
      save();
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
  const LOGO = [...'archipeligo'];

  function preview() {
    // Show the actual map you are about to play on behind the setup panel.
    S.st = A.newGame({ seed: cfg.seed, R: A.SIZES[cfg.size], players: active() });
    R.ui.ready = new Set();
    R.load(S.st);
    layout();
    R.fit(true);
  }

  function drawSetup() {
    const seg = (key, all) => `<div class="seg">${Object.keys(all).map((k) => `<button data-${key}="${k}" class="${cfg[key] === k ? 'on' : ''}" aria-pressed="${cfg[key] === k}">${T(k)}</button>`).join('')}</div>`;
    const pick = (i, key, list, label, cls = '') => `<select data-seat="${i}" data-key="${key}" aria-label="${T(label)}" class="${cls}">${list.map(([v, text, dis]) => `<option value="${v}" ${String(cfg.seats[i][key]) === String(v) ? 'selected' : ''} ${dis ? 'disabled' : ''}>${text}</option>`).join('')}</select>`;
    const count = active().length;
    const save = store.get('save');
    $('setup').innerHTML = `
      <h1 class="logo" aria-label="archipeligo">${LOGO.map((l, i) => `<span aria-hidden="true" style="color:${i % 4 === 2 ? '#dc5532' : '#ddd3b8'};transform:translateY(${[0, 2, -1, 1][i % 4]}px) rotate(${[-2, 1, 0, 2, -1][i % 5]}deg)">${l}</span>`).join('')}</h1>
      <p class="tag">${T('tagline')}</p>
      <div class="row"><span class="lab">${T('mapSize')}</span>${seg('size', A.SIZES)}</div>
      <div class="seats">${cfg.seats.map((s, i) => `<div class="seat ${s.kind}">
        <img src="${A.thumb('emblem', 0, i)}" alt="${T('color' + i)}">
        ${pick(i, 'kind', [['human', T('human')], ['ai', T('ai')], ['off', T('off'), s.kind !== 'off' && count <= 2]], 'players', s.kind === 'off' ? 'wide' : '')}
        ${s.kind === 'human' ? `<input data-seat="${i}" data-key="name" id="name${i}" maxlength="14" autocomplete="off" aria-label="${T('name')}" placeholder="${T('color' + i)}" value="${esc(s.name)}">${pick(i, 'lang', [['en', 'English'], ['ja', '日本語']], 'language')}` : ''}
        ${s.kind === 'ai' ? pick(i, 'level', [0, 1, 2].map((n) => [n, T('level' + n)]), 'level', 'wide') : ''}
      </div>`).join('')}</div>
      <div class="acts">
        <button class="btn go main" data-do="start">${T('start')}</button>
        ${save && save.v === 2 ? `<button class="btn on" data-do="resume" style="grid-column:1/-1">${T('resume')}</button>` : ''}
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
    if (d.size) {
      cfg.size = d.size;
      keepCfg(); drawSetup(); preview();
    } else if (d.do === 'shuffle') { cfg.seed = newSeed(); preview(); }
    else if (d.do === 'help') help();
    else if (d.do === 'start') { keepCfg(); begin(A.newGame({ seed: cfg.seed, R: A.SIZES[cfg.size], players: active() })); }
    else if (d.do === 'resume') begin(store.get('save'));
  });
  $('setup').addEventListener('input', (ev) => {
    const { seat, key } = ev.target.dataset;
    if (seat === undefined) return;
    cfg.seats[seat][key] = key === 'level' ? +ev.target.value : ev.target.value;
    keepCfg();
    if (key === 'kind') { drawSetup(); preview(); }
  });
  const keepCfg = () => store.set('cfg', { size: cfg.size, seats: cfg.seats });

  /* ---------- game flow ---------- */

  const humans = () => S.st.players.filter((p) => p.kind === 'human' && p.alive).length;
  const isHuman = () => S.st.players[S.st.cur].kind === 'human';
  const turnOpen = () => S.playing && !S.busy && S.st.winner < 0 && isHuman();
  const myTurn = () => turnOpen() && !S.dialog;

  function view(p) {
    S.viewer = p;
    const lang = S.st.players[p].lang;
    if (lang !== A.lang) setLang(lang);
  }

  async function begin(st) {
    const tok = ++S.token;
    S.st = st; S.playing = true; S.undo = []; S.ai = A.ai.memory(); S.mode = { k: 'none' }; S.busy = true;
    $('setup').hidden = $('langTitle').hidden = true; $('hud').hidden = false;
    R.speed = opts.fast ? 2.6 : 1;
    R.load(st);
    const firstHuman = st.players.findIndex((p) => p.kind === 'human' && p.alive);
    view(isHuman() ? st.cur : Math.max(0, firstHuman));
    refresh();
    layout();
    R.fit(false);
    R.home(S.viewer);
    save();
    if (isHuman()) await greet(st.cur);
    if (tok !== S.token) return;
    S.busy = false;
    refresh();
    if (!isHuman()) runAI();
  }

  function save() { if (S.st.winner >= 0) store.del('save'); else store.set('save', S.st); }

  /** On a shared device, wait for the next person before going on. */
  function greet(p) {
    view(p);
    if (humans() < 2) { A.audio.sfx('turn'); if (S.st.round <= 1) return Promise.resolve(); toast(T('yourTurn', { name: plainName(p) }), 1500); return Promise.resolve(); }
    return new Promise((ok) => {
      A.audio.sfx('turn');
      open((c) => {
        c.className = 'mid';
        c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, S.st.players[p].color, 104)}" alt=""><h2>${T('passTo', { name: name(p) })}</h2><p>${T('round', { n: S.st.round })} · ${T('portCount', { n: A.ports(S.st, p).length })}</p>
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
        if (S.st.players[e.p].kind === 'human' && !over) {
          refresh();
          await greet(e.p);
          if (tok !== S.token) return;
          R.home(e.p);
        }
        refresh();
      } else if (e.t === 'win') { victory(e.p); }
      else {
        if (e.t === 'out') toast(T('out', { name: plainName(e.p) }), 3500);
        if (e.t === 'trade') A.audio.sfx('trade');
        if (e.t === 'portLost' && e.left === 1) toast(T('lastPort', { name: plainName(e.p) }), 3500);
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

  /** Carry out one action for the human whose turn it is. */
  async function act(action) {
    if (S.busy || !isHuman()) return;
    const tok = S.token, before = JSON.stringify(S.st);
    let evs;
    try { evs = A.apply(S.st, action); } catch (e) { console.error(e); A.audio.sfx('no'); return; }
    S.undo.push(before);
    if (action.t === 'end') { S.undo = []; S.mode = { k: 'none' }; }
    // Whatever was aimed at may have just been destroyed.
    if (S.mode.k === 'ship') S.mode = { k: 'ship', id: S.mode.id };
    save();
    S.busy = true;
    await show(evs, tok);
    if (tok !== S.token) return;
    S.busy = false;
    settle();
    if (S.st.winner < 0 && !isHuman()) runAI();
  }

  async function runAI() {
    const tok = S.token;
    S.busy = true;
    refresh();
    while (tok === S.token && S.st.winner < 0 && !isHuman()) {
      await new Promise((ok) => setTimeout(ok, opts.fast ? 40 : 260));
      if (tok !== S.token) return;
      const action = A.ai.next(S.st, S.ai);
      const evs = A.apply(S.st, action);
      save();
      await show(evs, tok);
    }
    if (tok !== S.token) return;
    S.busy = false;
    refresh();
  }

  /** After an action, let go of a ship that has nothing left to do. */
  function settle() {
    if (S.mode.k === 'ship') {
      const s = S.st.ships.find((s) => s.id === S.mode.id);
      if (!s || (s.mp <= 0 && !A.targets(S.st, s).length)) S.mode = { k: 'none' };
      else S.mode = { k: 'ship', id: s.id };
    }
    refresh();
  }

  function undo() {
    if (!myTurn() || !S.undo.length) return;
    S.st = JSON.parse(S.undo.pop());
    if (S.mode.k === 'ship' && !S.st.ships.some((s) => s.id === S.mode.id)) S.mode = { k: 'none' };
    if (S.mode.k === 'ship') S.mode = { k: 'ship', id: S.mode.id };
    if (S.mode.k === 'info') S.mode = { k: 'none' };
    R.sync(S.st); save();
    A.audio.sfx('tap');
    refresh();
  }

  function quit() {
    S.token++; S.playing = false; S.busy = false; S.mode = { k: 'none' };
    shut();
    $('hud').hidden = true; $('setup').hidden = $('langTitle').hidden = false; $('toasts').textContent = '';
    cfg.seed = newSeed();
    setLang(opts.lang);
    preview();
  }

  /* ---------- heads-up display ---------- */

  const idle = () => S.st.ships.filter((s) => s.p === S.st.cur && (s.mp > 0 || (!s.fired && A.targets(S.st, s).length)));

  function refresh() {
    if (!S.playing) return;
    const st = S.st, me = S.viewer, P = st.players[me], mine = turnOpen(), m = S.mode, col = A.COLORS[P.color];
    document.documentElement.style.setProperty('--me', col.main);
    document.documentElement.style.setProperty('--me-light', col.light);

    $('chips').className = st.players.length > 2 ? 'many' : '';
    $('chips').innerHTML = st.players.map((q, i) => {
      const n = A.ports(st, i).length;
      return `<button class="chip ${i === st.cur ? 'now' : ''} ${q.alive ? '' : 'out'}" data-p="${i}" aria-label="${name(i)}, ${T('portCount', { n })}"><img src="${A.thumb('emblem', 0, q.color)}" alt=""><span>${n}</span><img class="mini" src="${A.thumb('struct', 'port', q.color)}" alt=""></button>`;
    }).join('');
    const inc = A.income(st, me);
    inc[0] -= A.appetite(st, me);
    const low = P.res[0] + inc[0] < 0;
    $('stock').innerHTML = P.res.map((n, r) => `<div class="good ${r === 0 && low ? 'low' : ''}" title="${T(A.RES[r])}">${resImg(r)}${n}<small class="${inc[r] < 0 ? 'neg' : ''}">${inc[r] < 0 ? '−' + -inc[r] : '+' + inc[r]}</small></div>`).join('');

    $('bBuild').firstElementChild.src = A.thumb('struct', 'port', P.color);
    $('bShips').firstElementChild.src = A.thumb('ship', 'lancer', P.color);
    const waiting = mine ? idle() : [];
    for (const id of ['bBuild', 'bShips', 'bTrade', 'bEnd']) $(id).disabled = !mine;
    $('bNext').disabled = !waiting.length;
    $('bUndo').disabled = !mine || !S.undo.length;
    $('bBuild').classList.toggle('on', m.k === 'build');
    $('bShips').classList.toggle('on', m.k === 'launch');
    $('bEnd').classList.toggle('done', mine && !waiting.length && st.round > 1 && !st.players[me].res.some((n) => n > 5));

    // Map highlights.
    const ui = R.ui;
    Object.assign(ui, { selected: 0, moves: [], berths: [], tiles: [], verts: [], targets: [], blocked: [], aim: 0, color: P.color, hover: null });
    ui.ready = new Set(waiting.map((s) => s.id));
    if (m.k === 'info') ui.selected = m.id;
    if (mine && m.k === 'ship') {
      const s = st.ships.find((s) => s.id === m.id);
      ui.selected = s.id;
      if (s.mp > 0) ui.moves = [...A.reach(st, s)].filter(([, r]) => r.stop).map(([e]) => e);
      ui.targets = A.targets(st, s).map((t) => t.id);
      ui.blocked = A.targets(st, s, s.e, 'blocked').map((t) => t.id);
      if (m.aim && ui.targets.includes(m.aim)) ui.aim = m.aim; else m.aim = 0;
    }
    if (mine && m.k === 'build' && m.type && A.canPay(st, st.cur, A.STRUCTS[m.type].cost)) {
      ui[m.type === 'fort' ? 'verts' : 'tiles'] = A.sites(st, st.cur, m.type);
    }
    if (mine && m.k === 'launch' && m.type && A.canPay(st, st.cur, A.SHIPS[m.type].cost)) ui.berths = A.berths(st, st.cur);
    drawPanel();
    R.touch();
  }

  function drawPanel() {
    const st = S.st, m = S.mode, el = $('panel'), P = st.players[S.viewer];
    const scroll = el.querySelector('.cards')?.scrollLeft || 0;
    const inc = () => A.income(st, st.cur)[0] - A.appetite(st, st.cur);
    let html = '';
    if (st.winner >= 0) html = `<div class="sheet unit"><h3>${T('wins', { name: name(st.winner) })}</h3><button class="btn go" data-do="again">${T('again')}</button></div>`;
    else if (!isHuman()) html = `<div class="sheet line">${T('thinking', { name: name(st.cur) })}</div>`;
    else if (m.k === 'build' || m.k === 'launch') {
      const all = m.k === 'build' ? A.STRUCTS : A.SHIPS;
      const cards = Object.keys(all).map((type) => `<button data-type="${type}" class="${m.type === type ? 'on' : ''} ${A.canPay(st, st.cur, all[type].cost) ? '' : 'dear'}"><img src="${A.thumb(m.k === 'build' ? 'struct' : 'ship', type, P.color)}" alt="">${T(type)}${priceTag(all[type].cost, P.res)}</button>`).join('');
      let note = T(m.k === 'build' ? 'chooseBuild' : 'chooseShip');
      if (m.type) {
        const lack = all[m.type].cost.map((n, r) => (P.res[r] < n ? T(A.RES[r]) + ' ' + (n - P.res[r]) : '')).filter(Boolean);
        const eats = all[m.type].eats;
        note = describe(m.type) + (eats ? ` <b>${T('eats', { n: eats })}${A.lang === 'ja' ? '。' : '.'}</b>` : '') + (eats && inc() < eats ? ` <b class="warn">${T('tooHungry')}</b>` : '') + '<br><b>' + (lack.length ? T('tooDear', { list: lack.join(T('listSep')) })
          : m.k === 'build' ? T(A.sites(st, st.cur, m.type).length ? 'pickSite' : 'noSite') : T(A.berths(st, st.cur).length ? 'pickBerth' : 'noBerth')) + '</b>';
      }
      html = `<div class="sheet"><div class="cards">${cards}</div><p>${note}</p></div>`;
    } else if (m.k === 'ship' || m.k === 'info') html = unitPanel(m);
    else if (m.k === 'tile') {
      const t = A.G(st).tiles[m.i];
      const any = t.res.some(Boolean), key = t.mount ? 't_mount' : !t.land ? 't_sea' : any ? 't_land' : 't_ruin';
      html = `<div class="sheet"><div class="tile"><h3>${T(key)}</h3>${t.res.map((n, r) => (n ? `<span class="amt">${resImg(r)}${T(A.RES[r])} ${n}</span>` : '')).join('')}</div><p>${t.mount ? T('t_mountNote') + ' ' : ''}${T(!any ? 't_none' : t.res[3] ? 't_each' : 't_eachPlain')}</p></div>`;
    } else if (A.income(st, S.viewer)[0] - A.appetite(st, S.viewer) + P.res[0] < 0 && !S.busy) html = `<div class="sheet line warn">${T('lowKelp')}</div>`;
    else if (st.round === 1 && !S.busy) html = `<div class="sheet line">${T('hint')}</div>`;
    el.innerHTML = html;
    const cards = el.querySelector('.cards');
    if (cards) cards.scrollLeft = scroll;
  }

  /** Who a ship type trades well or badly with, read straight from the damage table. */
  function matchups(type) {
    const good = [], bad = [];
    for (const o of A.SHIP_TYPES) {
      if (o === type) continue;
      const give = A.SHIPS[type].dmg[o] / A.SHIPS[o].hp, get = A.SHIPS[o].dmg[type] / A.SHIPS[type].hp;
      if (give >= 0.4 && give > get) good.push(T(o));
      if (get >= 0.4 && get > give) bad.push(T(o));
    }
    if (A.SHIPS[type].dmg.s >= 6) good.unshift(T('structures'));
    const j = (l) => l.join(T('listSep'));
    return (good.length ? `<span class="fine">${T('strong', { x: j(good) })}</span>` : '') + (bad.length ? `<span class="bad">${T('weak', { x: j(bad) })}</span>` : '');
  }

  function unitPanel(m) {
    const st = S.st, u = [...st.ships, ...st.structs].find((u) => u.id === m.id);
    if (!u) return '';
    const t = m.k === 'ship' && m.aim && [...st.ships, ...st.structs].find((t) => t.id === m.aim);
    if (t) {
      const pre = A.preview(st, u, t);
      return `<div class="sheet unit"><img src="${thumbOf(t)}" alt=""><div style="flex:1"><h3>${T('aim', { a: T(u.type), b: typeName(t) })}</h3>
        <div class="facts"><span class="fine">${T('deal', { n: pre.deal })}</span><span>${pre.kill ? T('sinks') : T('hp', { n: t.hp - pre.deal, m: A.maxHp(t) })}</span><span class="${pre.take ? 'bad' : 'fine'}">${pre.take ? T('take', { n: pre.take }) : T('noReply')}</span></div></div>
        <button class="btn go" data-do="fire">${T('fire')}</button></div>`;
    }
    const ship = A.isShip(u), spec = A.spec(u), mine = u.p === st.cur;
    const facts = [T('hp', { n: u.hp, m: A.maxHp(u) })];
    if (ship) {
      facts.push(m.k === 'ship' ? T('moves', { n: u.mp, m: spec.move }) : T('moves', { n: spec.move, m: spec.move }));
      facts.push(weaponName(u.type) + ' · ' + T('range', { n: spec.min > 1 ? spec.min + '–' + spec.range : spec.range }));
      facts.push(T('eats', { n: spec.eats }));
    }
    let note = describe(u.deep ? 'deep' : u.type), button = '';
    const y = !ship && A.yieldOf(A.G(st), u);
    if (y && y.some(Boolean)) facts.push(amounts(y));
    if (mine && u.type === 'harvester' && !u.deep) {
      note = T('refit', { list: amounts(A.harvest(A.G(st), u.tile, true)) });
      button = `<button class="btn go" data-do="upgrade" ${A.canPay(st, st.cur, A.UPGRADE.cost) ? '' : 'disabled'}>${T('upgrade')}${priceTag(A.UPGRADE.cost, st.players[st.cur].res)}</button>`;
    }
    if (m.k === 'ship') note = u.fired ? T('hasFired') : A.targets(st, u).length ? T('tapTarget') : R.ui.blocked.length ? T('masked') : T('noTargets');
    return `<div class="sheet unit"><img src="${thumbOf(u)}" alt=""><div style="flex:1"><h3>${typeName(u)}${u.p !== st.cur ? ` <span style="color:var(--soft);font-size:15px">${name(u.p)}</span>` : ''}</h3>
      <div class="facts">${facts.map((f) => `<span>${f}</span>`).join('')}</div>${ship ? `<div class="facts">${matchups(u.type)}</div>` : ''}<p>${note}</p></div>${button}</div>`;
  }
  const thumbOf = (u) => A.thumb(A.isShip(u) ? 'ship' : 'struct', u.type, S.st.players[u.p].color, 58, !!u.deep);

  function setMode(m) {
    S.mode = m;
    refresh();
    if (m.type) R.reveal(R.ui, $('stock').getBoundingClientRect().bottom, $('dock').getBoundingClientRect().top);
  }
  function select(id, look) {
    const s = S.st.ships.find((s) => s.id === id);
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
  const endTurn = () => { if (myTurn()) act({ t: 'end' }); };

  $('bBuild').onclick = () => toggle('build');
  $('bShips').onclick = () => toggle('launch');
  $('bTrade').onclick = () => { if (myTurn()) { A.audio.sfx('tap'); tradeDialog(); } };
  $('bNext').onclick = nextShip;
  $('bUndo').onclick = undo;
  $('bEnd').onclick = endTurn;
  $('menuBtn').onclick = () => { A.audio.sfx('tap'); menu(); };
  $('chips').onclick = (ev) => { const b = ev.target.closest('.chip'); if (b) centreOn(+b.dataset.p); };
  function centreOn(p) {
    const s = A.ports(S.st, p)[0];
    if (s) { const v = R.sprites.get(s.id); if (v) R.cam.to = { x: v.x, y: v.y, z: R.cam.z }; }
  }
  $('panel').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (b && b.dataset.do === 'again') return quit();
    if (!b || !myTurn()) return;
    if (b.dataset.type) { A.audio.sfx('tap'); setMode({ k: S.mode.k, type: b.dataset.type }); }
    if (b.dataset.do === 'fire') fire();
    if (b.dataset.do === 'upgrade') act({ t: 'upgrade', id: S.mode.id });
  };
  const fire = () => act({ t: 'attack', ship: S.mode.id, target: S.mode.aim });

  /* ---------- touching the map ---------- */

  function hitTest(x, y) {
    const st = S.st, m = S.mode, ui = R.ui;
    if (m.k === 'build' && ui.verts.length) return R.pick(x, y, { verts: ui.verts }, 34);
    if (m.k === 'build' && ui.tiles.length) return R.pick(x, y, { tiles: ui.tiles });
    if (m.k === 'launch' && ui.berths.length) return R.pick(x, y, { edges: ui.berths }, 34);
    if (m.k === 'ship') return R.pick(x, y, { edges: ui.moves, units: [...R.sprites.keys()] }, 30);
    return R.pick(x, y, { units: [...st.ships, ...st.structs].map((u) => u.id) }, 30);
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
      if (own && own.type === 'port') return setMode({ k: 'launch' });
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
    const run = { b: () => toggle('build'), s: () => toggle('launch'), t: () => $('bTrade').click(), n: nextShip, u: undo, e: endTurn }[ev.key.toLowerCase()];
    if (run) run();
  });

  /* ---------- dialogs ---------- */

  let onClose = null;
  function open(draw, { locked = false, onClose: done = null } = {}) {
    if (S.dialog) shut();
    closeLangs();
    const card = $('card');
    S.dialog = () => { const top = card.scrollTop; card.className = ''; draw(card); card.scrollTop = top; };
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
    A.audio.sfx('tap');
    if (b.dataset.do === 'close') shut();
    else if (S.act) S.act(b.dataset);
  });

  function tradeDialog() {
    let give = A.TRADABLE.findIndex((r) => S.st.players[S.st.cur].res[r] >= A.TRADE), get = -1;
    open((c) => {
      const res = S.st.players[S.st.cur].res;
      if (give >= 0 && res[give] < A.TRADE) give = -1;
      const row = (key, sel, off) => `<div class="picks">${A.TRADABLE.map((r) => `<button data-${key}="${r}" class="${sel === r ? 'on' : ''}" aria-pressed="${sel === r}" ${off(r) ? 'disabled' : ''}>${resImg(r)}${T(A.RES[r])}<span>${res[r]}</span></button>`).join('')}</div>`;
      c.innerHTML = `<h2>${T('tradeTitle', { n: A.TRADE })}</h2><b>${T('give', { n: A.TRADE })}</b>${row('give', give, (r) => res[r] < A.TRADE)}<b>${T('get')}</b>${row('get', get, (r) => r === give)}
        <div class="acts"><button class="btn" data-do="close">${T('close')}</button><button class="btn go" data-do="trade" ${give < 0 || get < 0 ? 'disabled' : ''}>${T('tradeGo')}</button></div>`;
    });
    S.act = (d) => {
      if (d.give) { give = +d.give; if (get === give) get = -1; }
      if (d.get) get = +d.get;
      if (d.do === 'trade') act({ t: 'trade', give, get });
      if (S.dialog) S.dialog();
    };
  }

  function menu() {
    open((c) => {
      const seg = (key, a, b, val) => `<div class="seg"><button data-opt="${key}" data-val="${a[0]}" class="${val === a[0] ? 'on' : ''}">${T(a[1])}</button><button data-opt="${key}" data-val="${b[0]}" class="${val === b[0] ? 'on' : ''}">${T(b[1])}</button></div>`;
      c.innerHTML = `<h2>${T('menu')}</h2>
        <div class="row"><span class="lab">${T('music')}</span>${seg('music', ['1', 'on'], ['', 'offS'], opts.music ? '1' : '')}</div>
        <div class="row"><span class="lab">${T('sound')}</span>${seg('sfx', ['1', 'on'], ['', 'offS'], opts.sfx ? '1' : '')}</div>
        <div class="row"><span class="lab">${T('speed')}</span>${seg('fast', ['', 'slow'], ['1', 'fast'], opts.fast ? '1' : '')}</div>
        <p style="color:var(--soft)">${T('saved')}</p>
        <div class="stack"><button class="btn" data-do="help">${T('howto')}</button><button class="btn" data-do="fit">${T('fit')}</button><button class="btn" data-do="quit">${T('quit')}</button><button class="btn go" data-do="close">${T('close')}</button></div>`;
    });
    S.act = (d) => {
      if (d.opt) {
        opts[d.opt] = !!d.val; saveOpts();
        if (d.opt === 'fast') R.speed = opts.fast ? 2.6 : 1; else A.audio.set(d.opt, opts[d.opt]);
        S.dialog();
      }
      if (d.do === 'help') help();
      if (d.do === 'fit') { shut(); R.fit(true); }
      if (d.do === 'quit') quit();
    };
  }

  function help() {
    open((c) => {
      c.className = 'wide help';
      const item = (kind, type, meta) => `<div class="item"><img class="pic" src="${A.thumb(kind, type, 0, 58)}" alt=""><div><b>${T(type)}</b>${priceTag((kind === 'ship' ? A.SHIPS : A.STRUCTS)[type].cost)}<div class="meta">${meta.map((m) => `<span>${m}</span>`).join('')}</div><p>${describe(type)}</p></div></div>`;
      const cols = [...A.SHIP_TYPES, 's'];
      c.innerHTML = `<h2>${T('howto')}</h2>
        <h3>${T('h_goal')}</h3><p>${T('h_goal1')}</p>
        <h3>${T('h_turn')}</h3><p>${T('h_turn1')}</p>
        <h3>${T('h_kelp')}</h3><p>${T('h_kelp1')}</p>
        <h3>${T('h_res')}</h3><p>${T('h_res1', { n: A.TRADE })}</p>
        <h3>${T('h_water')}</h3><p>${T('h_water1')}</p><p>${T('h_block')}</p>
        <h3>${T('h_build')}</h3><p>${T('h_build1')}</p>
        <div class="list">${A.STRUCT_TYPES.map((t) => item('struct', t, [T('hull') + ' ' + A.STRUCTS[t].hp])).join('')}
          <div class="item"><img class="pic" src="${A.thumb('struct', 'harvester', 0, 58, true)}" alt=""><div><b>${T('deep')}</b>${priceTag(A.UPGRADE.cost)}<div class="meta"><span>${T('hull')} ${A.UPGRADE.hp}</span></div><p>${describe('deep')}</p></div></div></div>
        <h3>${T('h_ships')}</h3><p>${T('h_ships1')}</p><p>${T('h_ships2')}</p>
        <div class="list">${A.SHIP_TYPES.map((t) => { const s = A.SHIPS[t]; return item('ship', t, [T('hull') + ' ' + s.hp, T('move') + ' ' + s.move, T('range', { n: s.min > 1 ? s.min + '–' + s.range : s.range }), T('eats', { n: s.eats })]); }).join('')}</div>
        <h3>${T('h_dmg')}</h3>
        <table class="dmg"><tr><th></th>${cols.map((t) => `<th><img src="${t === 's' ? A.thumb('struct', 'port', 1) : A.thumb('ship', t, 1)}" alt="${T(t === 's' ? 'struct' : t)}"></th>`).join('')}</tr>
        ${A.SHIP_TYPES.map((a) => `<tr><td><img src="${A.thumb('ship', a, 0)}" alt="${T(a)}"></td>${cols.map((b) => { const n = A.SHIPS[a].dmg[b]; return `<td class="${n >= 5 ? 'hi' : n <= 1 ? 'lo' : ''}">${n}</td>`; }).join('')}</tr>`).join('')}</table>
        <h3>${T('h_keys')}</h3><p>${T('h_keys1')}</p>
        <button class="btn go closer" data-do="close">${T('close')}</button>`;
    });
  }

  function victory(p) {
    if (S.st.players[p].kind === 'human') view(p);
    A.audio.sfx('win');
    const st = S.st;
    open((c) => {
      c.className = 'mid';
      c.innerHTML = `<img class="big" src="${A.thumb('emblem', 0, st.players[p].color, 104)}" alt=""><h2>${T('wins', { name: name(p) })}</h2>
        <p>${T('winLast', { r: st.round })}</p>
        <table style="margin-top:12px"><tr><th></th><th>${T('portsH')}</th><th>${T('sunk')}</th><th>${T('lost')}</th></tr>
        ${st.players.map((q, i) => ({ q, i, n: A.ports(st, i).length })).sort((a, b) => (b.i === p) - (a.i === p) || b.n - a.n).map(({ q, i, n }) => `<tr><td><img src="${A.thumb('emblem', 0, q.color)}" alt="" style="width:26px;height:26px;vertical-align:middle"> ${name(i)}</td><td>${n}</td><td>${q.kills}</td><td>${q.lost}</td></tr>`).join('')}</table>
        <div class="stack"><button class="btn go" data-do="again">${T('again')}</button><button class="btn" data-do="close">${T('look')}</button></div>`;
    }, { locked: true });
    S.act = (d) => { if (d.do === 'again') quit(); };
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
  A.debug = { S, act, tap };
})();
