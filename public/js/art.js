/* Sprites, drawn with canvas paths. Ships are seen from above with the bow
 * towards +x; structures stand upright, centred on the tile or corner they
 * occupy. Everything is scrap metal, concrete and rust.
 */
(function () {
  const A = globalThis.Archi;
  const INK = '#0c0e10', STEEL = '#7c8583', DARK = '#3c4446', RUST = '#8a4b2b', CONCRETE = '#a19a88', LAMP = '#ffd27a', GLOW = '#c6ff3d';
  A.INK = INK;
  A.COLORS = [
    { main: '#dc5532', dark: '#8a2d1d', light: '#f29a76' },
    { main: '#e5b32f', dark: '#8f661a', light: '#f5da86' },
    { main: '#55bccd', dark: '#286a7b', light: '#a5e4ec' },
    { main: '#ddd3b8', dark: '#8b8068', light: '#f6f0de' },
  ];
  A.RES_COLORS = ['#7fae4c', '#8d7bb0', '#cf7440', GLOW];
  const TAU = Math.PI * 2;

  function shape(c, fill, path, line = 2.2, ink = INK) {
    c.beginPath();
    path(c);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.strokeStyle = ink; c.lineWidth = line; c.lineJoin = c.lineCap = 'round'; c.stroke(); }
  }
  const poly = (...p) => (c) => { for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); };
  const line = (...p) => (c) => { c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); };
  const disc = (x, y, r, ry) => (c) => { c.ellipse(x, y, r, ry || r, 0, 0, TAU); };
  const box = (x, y, w, h, r = 1) => (c) => { c.roundRect(x, y, w, h, r); };
  function halo(c, x, y, r, color, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save(); c.globalAlpha *= a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }

  /** Each player also has a shape, so colour is never the only cue. */
  A.emblem = function (c, p, x, y, r, fill = INK) {
    c.beginPath();
    if (p === 0) c.arc(x, y, r, 0, TAU);
    else if (p === 1) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.15, y + r * 0.85); c.lineTo(x - r * 1.15, y + r * 0.85); }
    else if (p === 2) c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
    else { c.moveTo(x, y - r * 1.3); c.lineTo(x + r * 1.3, y); c.lineTo(x, y + r * 1.3); c.lineTo(x - r * 1.3, y); }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };

  const patch = (c, x, y, w, h, col = RUST) => shape(c, col, box(x, y, w, h), 1.2);
  const SHIPS = {
    // Two oil drums and an outboard motor.
    skiff(c, k) {
      shape(c, RUST, box(-13, -10.5, 22, 6, 3)); shape(c, STEEL, box(-13, 4.5, 22, 6, 3));
      shape(c, null, line(-6, -10, -6, -5), 1.4); shape(c, null, line(3, 5, 3, 10), 1.4);
      shape(c, k.main, poly(17, 0, 8, -6, -11, -6, -11, 6, 8, 6));
      shape(c, DARK, box(-18, -3, 8, 6)); shape(c, LAMP, disc(9, 0, 2.2), 1.2);
      patch(c, -6, -3, 7, 6, k.dark);
    },
    // Gunboat with a twin autocannon.
    lancer(c, k) {
      shape(c, k.main, poly(26, 0, 13, -8, -18, -9, -23, -5, -23, 5, -18, 9, 13, 8));
      shape(c, k.dark, poly(17, 0, 9, -4.5, -16, -5.5, -16, 5.5, 9, 4.5), 0);
      patch(c, -19, -8, 6, 5); patch(c, 4, 3, 6, 4, STEEL);
      shape(c, DARK, box(3, -4, 18, 2.6), 1.4); shape(c, DARK, box(3, 1.4, 18, 2.6), 1.4);
      shape(c, STEEL, disc(1, 0, 6)); shape(c, CONCRETE, box(-15, -4, 9, 8)); shape(c, LAMP, box(-9, -2.5, 2, 5), 0);
    },
    // Low black submarine shaped like a ray.
    manta(c, k, t) {
      const f = Math.sin(t * 2.2) * 1.4;
      shape(c, null, line(-12, 0, -20, f, -28, -f), 4.5); shape(c, null, line(-12, 0, -20, f, -27, -f), 1.6, STEEL);
      shape(c, k.main, poly(20, 0, 10, -5, -2, -17 - f, -8, -15 - f, -6, -6, -15, 0, -6, 6, -8, 15 + f, -2, 17 + f, 10, 5));
      shape(c, DARK, poly(12, 0, 4, -5, -10, 0, 4, 5), 1.6);
      shape(c, null, line(-3, -7, -3, -13), 1.4); shape(c, null, line(-3, 7, -3, 13), 1.4);
      shape(c, '#ff6a3d', disc(8, 0, 2), 1.2);
    },
    // A barge with one huge pipe welded on.
    bombard(c, k) {
      shape(c, k.main, poly(-21, -10, -15, -14, 13, -14, 20, -8, 20, 8, 13, 14, -15, 14, -21, 10));
      shape(c, k.dark, box(-15, -10, 28, 20, 2), 0);
      patch(c, -19, 5, 9, 7); patch(c, 5, -13, 8, 5);
      shape(c, DARK, box(-3, -6, 24, 12, 2)); shape(c, STEEL, box(15, -7.5, 6, 15, 2));
      shape(c, STEEL, disc(-5, 0, 8)); shape(c, RUST, disc(-5, 0, 4), 1.4);
    },
    // Reactor-driven raider built round a railgun.
    spectre(c, k, t) {
      halo(c, -12, 0, 20, GLOW, 0.35 + 0.12 * Math.sin(t * 3));
      shape(c, k.main, poly(20, -2, 4, -7, -16, -14, -22, -13, -17, -5, -20, 0, -17, 5, -22, 13, -16, 14, 4, 7, 20, 2));
      shape(c, k.dark, poly(8, 0, -2, -4.5, -14, -6, -14, 6, -2, 4.5), 0);
      shape(c, STEEL, box(-4, -3.8, 33, 2.8), 1.4); shape(c, STEEL, box(-4, 1, 33, 2.8), 1.4);
      shape(c, GLOW, box(0, -0.8, 27, 1.6), 0); shape(c, GLOW, disc(-11, 0, 4), 1.8);
    },
    // Reactor battleship, welded from several others.
    leviathan(c, k, t) {
      halo(c, -20, 0, 24, GLOW, 0.32 + 0.1 * Math.sin(t * 2));
      shape(c, DARK, poly(31, 0, 22, -11, 6, -16, -24, -15, -29, -8, -29, 8, -24, 15, 6, 16, 22, 11));
      shape(c, k.main, poly(25, 0, 18, -8, 5, -11.5, -21, -11, -21, 11, 5, 11.5, 18, 8), 1.6);
      patch(c, -20, 4, 10, 7); patch(c, -4, -11, 9, 5); patch(c, 8, 4, 7, 5, STEEL);
      for (const x of [9, -5]) {
        shape(c, DARK, box(x, -5, 15, 3), 1.3); shape(c, DARK, box(x, 2, 15, 3), 1.3);
        shape(c, STEEL, box(x - 6, -6, 10, 12, 3), 1.8);
      }
      shape(c, CONCRETE, disc(-19, 0, 6)); shape(c, GLOW, disc(-19, 0, 3.2), 1.4);
    },
  };
  A.drawShip = (c, type, p, t = 0) => SHIPS[type](c, A.COLORS[p], t);

  function pad(c, k, r) {
    const hex = (y, s) => (c) => { for (let i = 0; i < 6; i++) c.lineTo(Math.cos((i * TAU) / 6) * r * s, y + Math.sin((i * TAU) / 6) * r * 0.6 * s); c.closePath(); };
    shape(c, INK, hex(8, 1)); shape(c, k.dark, hex(5, 1)); shape(c, CONCRETE, hex(0, 1));
    shape(c, null, hex(0, 0.84), 2.6, k.main);
  }
  function smoke(c, x, y, t, col = '#565a55') {
    for (let i = 0; i < 3; i++) {
      const f = (t * 0.22 + i / 3) % 1;
      c.save(); c.globalAlpha = 0.55 * (1 - f);
      shape(c, col, disc(x + f * 13, y - f * 24, 3 + f * 6), 0); c.restore();
    }
  }
  const STRUCTS = {
    port(c, k, t, p) {
      pad(c, k, 29);
      smoke(c, -15, -27, t);
      shape(c, RUST, box(-18, -26, 6, 20)); shape(c, k.main, box(-18, -22, 6, 4), 1.4);
      shape(c, CONCRETE, poly(-20, 6, -17, -10, 9, -10, 12, 6)); shape(c, k.main, poly(-17, -10, -13, -15, 6, -15, 9, -10));
      shape(c, INK, poly(-12, 6, -10, -5, 2, -5, 4, 6), 0); shape(c, LAMP, box(-9, 0, 10, 2), 0);
      shape(c, null, line(17, 4, 17, -27, -2, -27), 4.6); shape(c, null, line(17, 4, 17, -27, -2, -27), 1.8, k.main);
      shape(c, null, line(17, -17, 8, -27), 2); shape(c, null, line(0, -27, 0, -20), 1.6); shape(c, STEEL, box(-3, -20, 6, 4), 1.4);
      const w = Math.sin(t * 3) * 1.4;
      shape(c, null, line(17, -27, 17, -43), 2.4);
      shape(c, k.main, poly(17, -43, 33, -41 + w, 30, -36.5 + w, 33, -32 + w, 17, -31), 1.8);
      A.emblem(c, p, 23.5, -37 + w * 0.6, 3);
    },
    harvester(c, k, t, p, deep) {
      pad(c, k, 22);
      if (deep) halo(c, 0, -10, 30, GLOW, 0.4 + 0.12 * Math.sin(t * 2.4));
      // A nodding pump.
      const a = Math.sin(t * 1.8) * 0.2;
      shape(c, null, line(-6, 3, 0, -17, 6, 3), 4.4); shape(c, null, line(-6, 3, 0, -17, 6, 3), 1.6, STEEL);
      c.save(); c.translate(0, -17); c.rotate(a);
      shape(c, k.main, box(-17, -3, 33, 6, 1)); shape(c, DARK, poly(-21, -6, -13, -7, -13, 7, -21, 6)); shape(c, STEEL, box(11, -5, 6, 11), 1.8);
      c.restore();
      const y = -17 - Math.sin(a) * 17;
      shape(c, null, line(-17, y + 5, -17, 3), 1.8);
      if (deep) { shape(c, STEEL, box(8, -9, 10, 13, 2)); shape(c, GLOW, box(10.5, -6, 5, 7, 1), 1.4); } else shape(c, RUST, box(9, -5, 8, 9, 1));
    },
    tower(c, k, t) {
      pad(c, k, 21);
      shape(c, CONCRETE, poly(-12, 4, -8, -17, 8, -17, 12, 4)); shape(c, k.main, poly(-9.8, -8, -8.8, -13, 8.8, -13, 9.8, -8), 1.6);
      shape(c, INK, box(-3, -4, 6, 8), 0);
      c.save(); c.translate(0, -23); c.rotate(Math.sin(t * 0.5) * 0.14);
      shape(c, DARK, box(4, -4.5, 21, 3.4), 1.6); shape(c, DARK, box(4, 1, 21, 3.4), 1.6);
      shape(c, k.main, poly(-12, 7, -11, -5, -4, -9, 7, -8, 10, 7)); shape(c, LAMP, box(-1, -4, 6, 3), 1.2);
      c.restore();
    },
    fort(c, k, t, p) {
      const star = (r1, r2, y) => (c) => { for (let i = 0; i < 12; i++) { const r = i % 2 ? r2 : r1, a = (i * TAU) / 12; c.lineTo(Math.cos(a) * r, y + Math.sin(a) * r * 0.86); } c.closePath(); };
      halo(c, 0, 0, 27, GLOW, 0.3 + 0.1 * Math.sin(t * 2));
      shape(c, INK, star(21, 14, 5)); shape(c, k.dark, star(21, 14, 3)); shape(c, STEEL, star(21, 14, 0));
      shape(c, CONCRETE, disc(0, -2, 12, 10.5)); shape(c, k.main, disc(0, -5, 9.5, 8.2));
      A.emblem(c, p, 0, -5, 4);
    },
  };
  A.drawStruct = (c, type, p, t = 0, deep = false) => STRUCTS[type](c, A.COLORS[p], t, p, deep);

  /* ---------- resource tokens, about 24px across ---------- */
  const TOKENS = [
    (c) => {
      shape(c, '#7fae4c', (c) => { c.moveTo(-1, 10); c.quadraticCurveTo(-13, 2, -6, -10); c.quadraticCurveTo(-3, -2, 1, 0); c.quadraticCurveTo(1, -8, 9, -9); c.quadraticCurveTo(12, 4, -1, 10); });
      shape(c, null, (c) => { c.moveTo(-1, 9); c.quadraticCurveTo(-6, 2, -6, -4); c.moveTo(0, 8); c.quadraticCurveTo(5, 2, 7, -4); }, 1.6);
    },
    (c) => {
      shape(c, '#57476f', (c) => { c.moveTo(0, -12); c.bezierCurveTo(4, -5, 9, -1, 9, 4); c.arc(0, 4, 9, 0, Math.PI); c.bezierCurveTo(-9, -1, -4, -5, 0, -12); }, 2.2);
      shape(c, null, (c) => { c.arc(0, 4, 5, 0.6 * Math.PI, 1.05 * Math.PI); }, 2.4, '#cbb8ec');
    },
    (c) => {
      shape(c, '#a4532c', poly(-11, 7, -7, -3, 9, -3, 12, 7)); shape(c, '#e08a52', poly(-7, -3, -3, -9, 7, -9, 9, -3));
      shape(c, '#f7bd8d', poly(-7, 4, -5, 0, 0, 0, -1, 4), 0);
    },
    (c) => {
      shape(c, GLOW, disc(0, 0, 11));
      for (let i = 0; i < 3; i++) shape(c, INK, (c) => { const a = -Math.PI / 2 + Math.PI / 3 + (i * TAU) / 3; c.arc(0, 0, 8.6, a - 0.5, a + 0.5); c.arc(0, 0, 3.6, a + 0.5, a - 0.5, true); c.closePath(); }, 0);
      shape(c, INK, disc(0, 0, 2), 0);
    },
  ];
  A.drawToken = (c, r) => TOKENS[r](c);

  /* ---------- the map ---------- */

  /** One object per unit of resource, laid out round the middle of a tile so
   *  that you can count them and still have room for a building. */
  A.units = function (tile) {
    const kinds = tile.res.flatMap((n, r) => Array(n).fill(r));
    const at = [[], [[0, 27]], [[-28, 14], [28, 14]], [[-28, 6], [28, 6], [0, 32]]][Math.min(3, kinds.length)];
    return at.map(([x, y], i) => ({ x, y, r: kinds[i] }));
  };
  const UNITS = [
    (c, t) => {
      for (const [x, h, g] of [[-6, 17, '#4e7a3a'], [0, 23, '#7fae4c'], [6, 15, '#5f8f40']]) {
        const w = Math.sin(t * 1.2 + x) * 3.5, stem = (c) => { c.moveTo(x, 6); c.bezierCurveTo(x - 5, 6 - h * 0.35, x + 5, 6 - h * 0.65, x + w, 6 - h); };
        shape(c, null, stem, 7.5); shape(c, null, stem, 3.8, g);
      }
    },
    (c, t, sea) => {
      shape(c, sea ? '#6f6391' : '#83769c', disc(0, 0, 13.5, 7.5), 2);
      shape(c, '#14121a', disc(0, 0, 10.5, 5.2), 0);
      shape(c, null, (c) => { c.ellipse(-1, -0.5, 6.5, 2.6, 0, Math.PI * 1.05, Math.PI * 1.7); }, 1.6, '#b79ce0');
      const f = (t * 0.4) % 1;
      if (t) shape(c, '#3a3247', disc(3, 0.5 - f, 1 + f * 2.6), 1, '#8d7bb0');
    },
    (c) => {
      shape(c, '#8f4826', poly(-13, 7, -10, -3, -4, -6, 1, -1, 2, 7)); shape(c, '#cf7440', poly(-1, 7, 0, -5, 6, -9, 12, -3, 13, 7));
      shape(c, '#f0a572', poly(3, -3, 6, -6, 9, -3, 6, 0), 0); shape(c, '#c4693a', poly(-9, -1, -5, -4, -3, -1), 0);
    },
    (c, t) => {
      halo(c, 0, -2, 25, GLOW, 0.6 + 0.2 * Math.sin(t * 2.2));
      shape(c, '#5b6660', disc(0, 5, 12, 5.5), 1.8);
      for (const [x, y, h] of [[-5, 4, 13], [5, 4, 11], [0, 7, 16]]) shape(c, GLOW, poly(x - 3, y, x - 3, y - h + 3, x, y - h, x + 3, y - h + 3, x + 3, y), 1.7);
    },
  ];
  A.drawUnit = (c, r, t, sea) => UNITS[r](c, t, sea);

  const deadTree = (c, x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); shape(c, null, line(0, 5, 0, -10, -6, -17), 3); shape(c, null, line(0, -6, 6, -13), 2.2); shape(c, null, line(-3, -13, -1, -20), 1.8); c.restore(); };
  function ruin(c, x, y, w, h, rnd) {
    const j = () => rnd() * 7;
    shape(c, '#57564e', poly(x, y, x, y - h + j(), x + w * 0.3, y - h - j(), x + w * 0.55, y - h + 5 + j(), x + w, y - h * 0.62, x + w, y));
    for (let a = 0; a < 2; a++) for (let b = 0; b < h / 11 - 1.4; b++) shape(c, rnd() < 0.13 ? LAMP : '#1b1d1e', box(x + 3 + a * (w / 2 - 1), y - 9 - b * 10, w / 2 - 5, 5), 0);
  }
  A.scenery = function (c, tile, rnd) {
    if (tile.mount) {
      const crag = (x, y, s) => {
        c.save(); c.translate(x, y); c.scale(s, s);
        shape(c, '#6b6f72', poly(-38, 20, -27, -4, -18, -10, -7, -37, 4, -27, 12, -31, 24, -4, 31, 1, 39, 20), 3);
        shape(c, '#3e4246', poly(-7, -37, 4, -27, 12, -31, 24, -4, 31, 1, 39, 20, 7, 20, 11, 2, 2, -10), 0);
        shape(c, '#c3c2b6', poly(-14, -19, -7, -37, 4, -27, 12, -31, 16, -22, 9, -23, 4, -17, -2, -24, -8, -15), 1.8);
        shape(c, null, line(-20, 12, -15, 0, -18, -5), 1.6); c.restore();
      };
      crag(-14, -14, 0.62); crag(3, -3, 0.98);
      return;
    }
    // Cracks everywhere, ruins where there is nothing to dig up.
    for (let i = 0; i < 3; i++) {
      let x = (rnd() - 0.5) * 60, y = (rnd() - 0.5) * 56; const p = [x, y];
      for (let k = 0; k < 3; k++) { x += (rnd() - 0.5) * 20; y += rnd() * 9; p.push(x, y); }
      shape(c, null, line(...p), 1.5, 'rgba(12,14,16,.5)');
    }
    if (tile.res.some(Boolean)) { deadTree(c, -22 + rnd() * 6, -20, 0.8); if (rnd() < 0.6) deadTree(c, 22, -17, 0.65); }
    else {
      ruin(c, -30, 12, 18, 25 + rnd() * 16, rnd); ruin(c, 9, 8, 21, 28 + rnd() * 18, rnd); ruin(c, -11, 23, 17, 13 + rnd() * 12, rnd);
      deadTree(c, 27, 25, 0.7);
    }
  };

  /* ---------- small images for the HTML interface ---------- */
  const cache = new Map();
  A.thumb = function (kind, type, p = 0, size = 48, deep = false) {
    const key = [kind, type, p, size, deep].join();
    if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size * 2;
    const c = cv.getContext('2d');
    c.scale((size * 2) / 64, (size * 2) / 64);
    c.translate(32, 32);
    if (kind === 'ship') { const z = { skiff: 1.45, lancer: 1.15, manta: 1.15, bombard: 1.2, spectre: 1.05 }[type] || 0.98; c.rotate(-0.5); c.scale(z, z); if (type === 'manta') c.translate(4, 0); A.drawShip(c, type, p); }
    else if (kind === 'struct') { const [y, z] = { port: [16, 0.98], harvester: [13, 1.25], tower: [15, 1.25], fort: [0, 1.4] }[type]; c.translate(type === 'port' ? -2 : 0, y); c.scale(z, z); A.drawStruct(c, type, p, 0, deep); }
    else if (kind === 'res') { c.scale(2.3, 2.3); A.drawToken(c, type); }
    else if (kind === 'emblem') { shape(c, A.COLORS[p].main, disc(0, 0, 27), 5); A.emblem(c, p, 0, p === 1 ? 2 : 0, 11); }
    const url = cv.toDataURL();
    cache.set(key, url);
    return url;
  };
})();
