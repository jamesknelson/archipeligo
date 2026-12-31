/* Sprites, drawn with canvas paths. Ships are seen from above with the bow
 * towards +x; structures stand upright, centred on the tile or corner they
 * occupy. Everything is scrap metal, concrete and rust.
 */
(function () {
  const A = globalThis.Archi;
  const INK = '#0c0e10', STEEL = '#7c8583', DARK = '#3c4446', RUST = '#8a4b2b', CONCRETE = '#a19a88', LAMP = '#ffd27a', GLOW = '#c6ff3d', NANO = '#ff8fc4', WATER = '#245856', ROCK = '#575049', TIMBER = '#d8b070', EARTH = '#84694a', MUD = '#55432f', YELLOW = '#e5b32f';
  A.ROCK = ROCK;
  A.INK = INK;
  A.COLORS = [
    { main: '#dc5532', dark: '#8a2d1d', light: '#f29a76' },
    { main: '#e5b32f', dark: '#8f661a', light: '#f5da86' },
    { main: '#55bccd', dark: '#286a7b', light: '#a5e4ec' },
    { main: '#ddd3b8', dark: '#8b8068', light: '#f6f0de' },
  ];
  A.RES_COLORS = ['#7fae4c', '#cf7440', '#8d7bb0', NANO, GLOW];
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
    // A work platform on two floats: a vat of nanites, and an arm reaching out ahead.
    engineer(c, k, t) {
      shape(c, STEEL, box(-20, -13, 33, 7, 3.5)); shape(c, STEEL, box(-20, 6, 33, 7, 3.5));
      shape(c, k.main, box(-17, -8.5, 27, 17, 2));
      shape(c, '#e5b32f', box(4, -8.5, 6, 17, 1), 1.6);
      for (const y of [-6.5, -1.5, 3.5]) shape(c, INK, poly(4, y + 3, 10, y, 10, y + 2.4, 4, y + 5.4), 0);
      halo(c, -10, 0, 13, NANO, 0.3 + 0.12 * Math.sin(t * 2.4));
      shape(c, DARK, disc(-10, 0, 5.4)); shape(c, NANO, disc(-10, 0, 3), 1.2);
      c.save(); c.translate(1, 0); c.rotate(Math.sin(t * 0.8) * 0.16);
      shape(c, null, line(0, 0, 13, -6, 24, 0), 5.4); shape(c, null, line(0, 0, 13, -6, 24, 0), 2.4, '#e5b32f');
      shape(c, null, line(28, -4, 24, 0, 28, 4), 4.4); shape(c, null, line(28, -4, 24, 0, 28, 4), 1.6, CONCRETE);
      shape(c, STEEL, disc(13, -6, 2.2), 1.4); shape(c, k.dark, disc(0, 0, 4.4));
      c.restore();
    },
    // Gunboat with a twin autocannon.
    gunboat(c, k) {
      shape(c, k.main, poly(26, 0, 13, -8, -18, -9, -23, -5, -23, 5, -18, 9, 13, 8));
      shape(c, k.dark, poly(17, 0, 9, -4.5, -16, -5.5, -16, 5.5, 9, 4.5), 0);
      patch(c, -19, -8, 6, 5); patch(c, 4, 3, 6, 4, STEEL);
      shape(c, DARK, box(3, -4, 18, 2.6), 1.4); shape(c, DARK, box(3, 1.4, 18, 2.6), 1.4);
      shape(c, STEEL, disc(1, 0, 6)); shape(c, CONCRETE, box(-15, -4, 9, 8)); shape(c, LAMP, box(-9, -2.5, 2, 5), 0);
    },
    // A Gunboat under riveted plates, with a ram for a bow.
    ironclad(c, k) {
      shape(c, STEEL, poly(30, 0, 17, -10, -18, -13, -25, -8, -25, 8, -18, 13, 17, 10));
      shape(c, k.main, poly(20, 0, 11, -6.5, -16, -8.5, -20, -5, -20, 5, -16, 8.5, 11, 6.5), 1.6);
      for (const s of [-1, 1]) {
        for (const x of [-9, 3]) shape(c, null, line(x, s * 8, x, s * 11.6), 1.4);
        for (const x of [-15, -3, 9]) shape(c, INK, disc(x, s * 10, 1), 0);
      }
      shape(c, null, line(30, 0, 20, 0), 1.6);
      shape(c, DARK, box(3, -4, 18, 2.6), 1.4); shape(c, DARK, box(3, 1.4, 18, 2.6), 1.4);
      shape(c, DARK, disc(0, 0, 7.6)); shape(c, STEEL, disc(0, 0, 4.6), 1.6);
      shape(c, CONCRETE, box(-17, -4, 8, 8)); shape(c, LAMP, box(-12, -2.5, 2, 5), 0);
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
    // A repair barge with a crane and a big cross on deck.
    support(c, k) {
      shape(c, k.main, poly(22, -5, 15, -12, -18, -12, -23, -7, -23, 7, -18, 12, 15, 12, 22, 5));
      shape(c, '#d9d2bd', box(-18, -8.5, 30, 17, 2), 1.6);
      shape(c, k.main, poly(-9, -7, -3, -7, -3, -3, 1, -3, 1, 3, -3, 3, -3, 7, -9, 7, -9, 3, -13, 3, -13, -3, -9, -3), 1.6);
      shape(c, null, line(8, 5, 19, -9), 5); shape(c, null, line(8, 5, 19, -9), 2, '#e5b32f');
      shape(c, STEEL, disc(8, 5, 4)); shape(c, LAMP, disc(19, -9, 2), 1.4);
    },
    // Slim escort under a turning radar dish.
    sentinel(c, k, t) {
      shape(c, k.main, poly(27, 0, 15, -7, -14, -8, -23, -4, -23, 4, -14, 8, 15, 7));
      shape(c, k.dark, poly(20, 0, 12, -4, -12, -4.5, -12, 4.5, 12, 4), 0);
      shape(c, DARK, box(-21, -7, 6, 4), 1.4); shape(c, DARK, box(-21, 3, 6, 4), 1.4); shape(c, DARK, disc(14, 0, 3.4), 1.6);
      c.save(); c.translate(-3, 0); c.rotate(t * 1.1 + 0.6);
      shape(c, STEEL, disc(0, 0, 5));
      shape(c, '#dfe4da', (c) => { c.moveTo(4, -12); c.quadraticCurveTo(15, 0, 4, 12); c.quadraticCurveTo(8, 0, 4, -12); c.closePath(); }, 2);
      shape(c, null, line(2, 0, 15, 0), 1.8); shape(c, '#7fe3ff', disc(15, 0, 2.4), 1.4);
      c.restore();
    },
    // A tuning fork with engines. Power jumps between the prongs.
    disrupter(c, k, t) {
      halo(c, -18, 0, 17, '#7fe3ff', 0.5);
      shape(c, DARK, box(-24, -8, 8, 6, 2)); shape(c, DARK, box(-24, 2, 8, 6, 2));
      shape(c, k.main, poly(-18, -9, -4, -12, 4, -11, 27, -9, 27, -5, 5, -4, 2, 0, 5, 4, 27, 5, 27, 9, 4, 11, -4, 12, -18, 9));
      shape(c, k.dark, poly(-14, -5, -3, -7, -1, 0, -3, 7, -14, 5), 0);
      shape(c, STEEL, disc(-7, 0, 4)); shape(c, '#7fe3ff', disc(-7, 0, 1.9), 0);
      for (const x of [11, 18, 25]) {
        const j = (n) => Math.sin(t * 23 + x * n) * 2.4;
        shape(c, null, line(x, -5, x + j(1), -1.7, x + j(2), 1.7, x, 5), 1.7, `rgba(160,236,255,${0.55 + 0.45 * Math.sin(t * 17 + x)})`);
      }
    },
    // A floating launch deck, all hatches.
    mothership(c, k, t) {
      halo(c, -22, 0, 20, GLOW, 0.25);
      shape(c, DARK, poly(29, -8, 22, -17, -22, -17, -30, -10, -30, 10, -22, 17, 22, 17, 29, 8));
      shape(c, k.main, poly(25, -6, 19, -13, -19, -13, -25, -8, -25, 8, -19, 13, 19, 13, 25, 6), 1.6);
      shape(c, k.dark, box(-10, -10.5, 29, 21, 2), 0);
      for (let i = 0; i < 6; i++) {
        const x = -4 + (i % 3) * 9, y = i < 3 ? -5.4 : 5.4;
        shape(c, STEEL, disc(x, y, 4), 1.6); shape(c, Math.sin(t * 1.5 + i * 2) > 0.7 ? LAMP : INK, disc(x, y, 1.9), 0);
      }
      shape(c, CONCRETE, box(-21, -6, 9, 12, 2)); shape(c, LAMP, box(-15, -4, 2, 8), 0); shape(c, null, line(-18, 0, -27, 0), 2, STEEL);
    },
    // Reactor battleship, welded from several others.
    leviathan(c, k, t) {
      halo(c, -20, 0, 24, GLOW, 0.32 + 0.1 * Math.sin(t * 2));
      shape(c, DARK, poly(31, 0, 22, -11, 6, -16, -24, -15, -29, -8, -29, 8, -24, 15, 6, 16, 22, 11));
      shape(c, k.main, poly(25, 0, 18, -8, 5, -11.5, -21, -11, -21, 11, 5, 11.5, 18, 8), 1.6);
      patch(c, -20, 4, 10, 7); patch(c, -4, -11, 9, 5); patch(c, 8, 4, 7, 5, STEEL);
      for (const x of [9, -5]) {
        shape(c, STEEL, box(x - 6, -6, 10, 12, 3), 1.8);
        shape(c, DARK, box(x + 1, -2.6, 12, 5.2, 2), 1.5); shape(c, GLOW, disc(x + 13, 0, 2.6), 1.4);
      }
      shape(c, CONCRETE, disc(-19, 0, 6)); shape(c, GLOW, disc(-19, 0, 3.2), 1.4);
    },
  };
  /** One of a Mothership's drones: two engines, a pod between them, and a gun. */
  A.drawDrone = function (c, p, t = 0) {
    const k = A.COLORS[p];
    halo(c, -8, 0, 9, NANO, 0.55 + 0.25 * Math.sin(t));
    shape(c, DARK, poly(-3, -9, 6, -10, 8, -7, -3, -4), 1.6); shape(c, DARK, poly(-3, 9, 6, 10, 8, 7, -3, 4), 1.6);
    shape(c, k.main, poly(11, 0, 2, -5, -8, -4, -5, 0, -8, 4, 2, 5), 2);
    shape(c, NANO, disc(2, 0, 2.2), 1.2);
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
  // o: open = the directions a harbor has water in, off = switched off.
  // A paved quay with a basin at its centre, and a channel cut to every side ships
  // can lie on. Channels are thick strokes, laid down one layer at a time for all
  // sides at once, so that they run together. Dry ones have a dam across the mouth.
  const plot = (r) => (c) => { for (let i = 0; i < 6; i++) c.lineTo(Math.cos(((i + 0.5) * TAU) / 6) * r, Math.sin(((i + 0.5) * TAU) / 6) * r); c.closePath(); };
  function quay(c, k, t, o, dry) {
    const open = (o.open || [TAU / 6, 0]).map((a) => [Math.cos(a), Math.sin(a)]);
    // The bank is thicker where it faces us.
    const mouth = (z) => 41.5 + Math.max(0, z) * 11;
    const cut = (width, r, col) => {
      c.beginPath(); for (const [x, z] of open) { const m = mouth(z) - (dry ? 7 : 0); c.moveTo(0, 0); c.lineTo(x * m, z * m); }
      c.lineCap = 'butt'; c.lineWidth = width; c.strokeStyle = col; c.stroke();
      c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = col; c.fill();
    };
    shape(c, CONCRETE, plot(41), 2.6);
    if (dry) {
      cut(25, 27.6, INK); cut(20.5, 25.3, MUD);
      for (const [x, z] of open) for (const [w, col] of [[7.5, INK], [4, TIMBER]]) { const m = mouth(z) - 7; shape(c, null, line(x * m - z * 11, z * m + x * 11, x * m + z * 11, z * m - x * 11), w, col); }
      return;
    }
    cut(27, 28.5, k.main); cut(22.5, 26.2, INK);
    // Past the bank the water fades into the open sea, hiding the shoreline.
    for (const [x, z] of open) {
      const m = mouth(z), g = c.createLinearGradient(x * m, z * m, x * 64, z * 64);
      g.addColorStop(0, WATER); g.addColorStop(1, 'rgba(36,88,86,0)');
      c.beginPath(); c.moveTo(x * (m - 1), z * (m - 1)); c.lineTo(x * 64, z * 64); c.lineWidth = 22.5; c.strokeStyle = g; c.stroke();
    }
    cut(17.5, 23.7, WATER);
    const clear = c.globalAlpha;
    open.forEach(([x, z], i) => {
      for (const at of [0, 0.5]) {
        const f = (t * 0.16 + at + i * 0.23) % 1, r = 25 + f * 27;
        c.globalAlpha = Math.sin(f * Math.PI) * 0.65 * clear;
        shape(c, null, line(x * r - z * 4.5, z * r + x * 4.5, x * r + z * 4.5, z * r - x * 4.5), 2, '#cfe0c8');
      }
      c.globalAlpha = clear;
      for (const side of [-1, 1]) shape(c, o.stage >= 0 ? DARK : LAMP, disc(x * 36 - z * 13.4 * side, z * 36 + x * 13.4 * side, 2.2), 1.6);
    });
  }
  /** The island in the basin that the hall stands on. */
  const island = (c, k) => { shape(c, INK, disc(0, 7, 18.5, 12)); shape(c, k.dark, disc(0, 4.5, 18.5, 12)); shape(c, CONCRETE, disc(0, 2, 18.5, 12)); };

  const STRUCTS = {
    harbor(c, k, t, p, o) {
      const w = Math.sin(t * 3) * 1.4;
      quay(c, k, t, o);
      c.save(); c.translate(0, 3);
      island(c, k);
      smoke(c, -13, -25, t);
      shape(c, RUST, box(-16, -24, 6, 18)); shape(c, k.main, box(-16, -20, 6, 4), 1.4);
      shape(c, CONCRETE, poly(-19, 8, -16, -9, 13, -9, 16, 8)); shape(c, k.main, poly(-16, -9, -11, -15, 9, -15, 13, -9));
      shape(c, INK, poly(-9, 8, -7, -3, 5, -3, 7, 8), 0); shape(c, LAMP, box(-6, 1, 10, 2), 0);
      shape(c, null, line(10, -13, 10, -37), 2.4);
      shape(c, k.main, poly(10, -37, 27, -35 + w, 24, -30.5 + w, 27, -26 + w, 10, -25), 1.8);
      A.emblem(c, p, 17, -31 + w * 0.6, 3);
      if (o.arms) (o.fit ? PARTS : GUNS)[o.arms](c, k, t);
      c.restore();
    },
    // A squat machine with a toothed wheel.
    harvester(c, k, t) {
      pad(c, k, 22);
      shape(c, RUST, box(-15, -22, 5, 12)); shape(c, k.main, poly(-17, 4, -15, -12, 6, -12, 9, 4)); shape(c, k.dark, box(-12, -8, 9, 6, 1), 1.4); shape(c, LAMP, box(-10.5, -6.5, 6, 3), 0);
      c.save(); c.translate(11, -4); c.rotate(t * 1.3);
      shape(c, STEEL, (c) => { for (let i = 0; i < 16; i++) { const q = i % 4 < 2 ? 11.5 : 8.6, a = (i * TAU) / 16; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); });
      shape(c, DARK, disc(0, 0, 4.6), 1.8); shape(c, LAMP, disc(0, 0, 1.6), 0);
      c.restore();
    },
    // Derrick with a flare on top.
    rig(c, k, t) {
      pad(c, k, 22);
      shape(c, RUST, box(8, -7, 11, 11, 3)); shape(c, k.main, box(8, -4, 11, 3), 0);
      for (const [w, col] of [[4.6, INK], [2, k.main]]) {
        shape(c, null, line(-14, 3, -3, -34, 3, -34, 9, 3), w, col);
        shape(c, null, line(-11.5, -6, 6.5, -6, -8, -17, 4.5, -17, -5.5, -26, 2.5, -26), w * 0.72, col);
      }
      shape(c, null, line(-2.5, 2, -2.5, -24 + Math.sin(t * 2.2) * 5), 2.4, STEEL);
      const f = 1 + 0.2 * Math.sin(t * 11) + 0.12 * Math.sin(t * 17);
      halo(c, 0, -42, 19, '#ff9a3d', 0.55);
      shape(c, '#ff8a3a', (c) => { c.moveTo(-4, -35); c.quadraticCurveTo(-6, -41, 0.5, -35 - 13 * f); c.quadraticCurveTo(6, -41, 4, -35); c.closePath(); }, 1.8);
      shape(c, LAMP, disc(0, -38, 2), 0);
    },
    // Saw-tooth hall with a vat of nanites.
    factory(c, k, t, p, o) {
      pad(c, k, 28);
      if (!o.off) { smoke(c, 13, -34, t); smoke(c, 20, -29, t + 2.2); }
      shape(c, RUST, box(10, -34, 6, 22)); shape(c, RUST, box(18, -29, 6, 20)); shape(c, k.main, box(10, -30, 6, 4), 1.3);
      shape(c, CONCRETE, box(-24, -12, 47, 18, 1));
      for (const x of [-24, -12, 0]) shape(c, k.main, poly(x, -12, x, -23, x + 12, -12));
      shape(c, INK, box(12, -5, 7, 11), 0);
      if (!o.off) halo(c, -9, -2, 22, NANO, 0.5 + 0.2 * Math.sin(t * 2));
      shape(c, o.off ? DARK : NANO, box(-20, -7, 27, 8, 4), 2);
      if (!o.off) for (let i = 0; i < 5; i++) shape(c, '#fff', disc(-16 + ((i * 5.1 + t * 4) % 20), -3 + Math.sin(t * 3 + i * 2) * 1.8, 0.9), 0);
    },
    // Centrifuges round a glowing core.
    concentrator(c, k, t, p, o) {
      pad(c, k, 28);
      if (!o.off) halo(c, 0, -14, 36, GLOW, 0.5 + 0.15 * Math.sin(t * 2.4));
      shape(c, STEEL, box(-22, -19, 11, 22, 5)); shape(c, STEEL, box(11, -19, 11, 22, 5));
      shape(c, k.main, box(-22, -11, 11, 5), 1.5); shape(c, k.main, box(11, -11, 11, 5), 1.5);
      shape(c, DARK, box(-9, -29, 18, 34, 7)); shape(c, o.off ? '#4b5557' : GLOW, box(-5, -24, 10, 22, 5), 1.8);
      if (!o.off) for (let i = 0; i < 3; i++) shape(c, null, line(-4, -20 + ((i * 8 + t * 9) % 18), 4, -20 + ((i * 8 + t * 9) % 18)), 1.6, 'rgba(12,14,16,.45)');
      shape(c, null, line(-16, -19, -16, -25, -8, -25), 3); shape(c, null, line(16, -19, 16, -25, 8, -25), 3);
      shape(c, k.main, box(-9, 0, 18, 6, 2));
    },
    // Three torpedo tubes on a turntable, with a spare on the rack.
    tower(c, k, t) {
      pad(c, k, 24);
      shape(c, INK, disc(0, 2, 17, 9)); shape(c, STEEL, disc(0, -1, 17, 9)); shape(c, k.dark, disc(0, -2, 12, 6), 1.6);
      shape(c, CONCRETE, poly(-17, -3, -15, -15, -5, -15, -3, -3)); shape(c, LAMP, box(-13.5, -11, 7, 3), 1.2);
      c.save(); c.translate(1, -9); c.rotate(Math.sin(t * 0.5) * 0.12 - 0.16);
      for (const y of [-11, -4, 3]) {
        shape(c, '#d98f4e', disc(21, y + 3, 5, 2.9), 1.8);
        shape(c, y === -4 ? k.main : STEEL, box(-9, y, 28, 6.4, 2.6), 2);
        shape(c, INK, box(15, y + 0.6, 3, 5.2, 1), 0);
      }
      shape(c, k.main, box(-4, -12.5, 6, 23, 2), 2);
      c.restore();
    },
    // Pylon with a burning lens.
    laser(c, k, t) {
      pad(c, k, 22);
      halo(c, 0, -36, 27, GLOW, 0.6 + 0.15 * Math.sin(t * 2.7));
      shape(c, DARK, poly(-13, 4, -5, -27, 5, -27, 13, 4)); shape(c, k.main, poly(-10.6, -5, -9.2, -11, 9.2, -11, 10.6, -5), 1.6); shape(c, k.main, poly(-7.9, -16, -6.6, -21, 6.6, -21, 7.9, -16), 1.6);
      shape(c, STEEL, poly(-11, -29, -7, -26, 7, -26, 11, -29, 8, -41, 5, -33, -5, -33, -8, -41));
      shape(c, GLOW, poly(0, -45, 5.5, -37, 0, -29, -5.5, -37), 2); shape(c, '#fff', poly(0, -41, 2, -37, 0, -34, -2, -37), 0);
    },
    // Two steel gates on a round pier.
    locks(c, k, t, p) {
      shape(c, INK, disc(0, 5, 19, 16)); shape(c, k.dark, disc(0, 3, 19, 16)); shape(c, STEEL, disc(0, 0, 19, 16));
      for (const s of [-1, 1]) { c.save(); c.scale(s, 1); shape(c, '#e5b32f', poly(2, -10, 15, -7, 15, 7, 2, 10), 2.2); shape(c, INK, poly(5, -9.4, 9, -8.4, 5, 0, 2, 0, 2, -5), 0); shape(c, INK, poly(12, -7.6, 15, -7, 15, -3, 9, 8.4, 5, 9.2), 0); c.restore(); }
      shape(c, k.main, disc(0, -4, 8, 7.4)); A.emblem(c, p, 0, -4, 3.4);
    },
  };
  // On the roof of a harbor: twin barrels on a turret, or a lens like the laser tower's.
  const GUNS = [null,
    (c, k, t) => {
      shape(c, INK, disc(-2, -14, 11, 5.5)); shape(c, STEEL, disc(-2, -16, 11, 5.5));
      c.save(); c.translate(-2, -20); c.rotate(-0.42 + Math.sin(t * 0.5) * 0.1);
      for (const y of [-5.4, 0.6]) { shape(c, STEEL, box(2, y, 25, 4.8, 1.6), 2); shape(c, INK, box(23, y - 0.6, 5, 6, 1.4), 1); }
      shape(c, k.main, box(-8, -8, 15, 15, 5), 2.2); shape(c, LAMP, box(-4, -4.5, 6, 3, 1), 1.2);
      c.restore();
    },
    (c, k, t) => {
      halo(c, -2, -31, 24, GLOW, 0.6 + 0.15 * Math.sin(t * 2.7));
      shape(c, INK, disc(-2, -14, 11, 5.5)); shape(c, DARK, poly(-11, -14, -7, -26, 3, -26, 7, -14)); shape(c, k.main, poly(-9.4, -17, -8.2, -21, 4.2, -21, 5.4, -17), 1.4);
      shape(c, STEEL, poly(-12, -27, -8, -24, 4, -24, 8, -27, 5.6, -38, 2.6, -30, -6.6, -30, -9.6, -38));
      shape(c, GLOW, poly(-2, -42, 3.6, -34, -2, -26, -7.6, -34), 2); shape(c, '#fff', poly(-2, -38, 0, -34, -2, -31, -4, -34), 0);
    },
  ];
  /* What is not finished yet has drawings of its own, one for every turn of work: no
   * lights or smoke, bare timber and steel, and a crane or a digger at it. */

  /** A mast with an arm, and whatever hangs from it. */
  function crane(c, k, x, y, high, reach, t, load) {
    const top = y - high, dir = Math.sign(reach), sway = Math.sin(t * 0.9) * 2, hook = x + reach * 0.8 + sway;
    for (const [w, col] of [[5.6, INK], [2.6, YELLOW]]) { shape(c, null, line(x, y, x, top - 6), w, col); shape(c, null, line(x - dir * 9, top, x + reach, top), w, col); }
    shape(c, null, line(x - dir * 9, top, x, top - 7, x + reach, top), 1.3);
    shape(c, k.main, box(x - dir * 9 - 4, top - 2, 8, 7), 1.8);
    c.save(); c.translate(hook, top); load(c); c.restore();
  }
  /** Two legs over the work on a roof, for the parts of a gun. */
  function hoist(c, x, y, half, high) { for (const [w, col] of [[4.8, INK], [2.2, YELLOW]]) shape(c, null, line(x - half, y, x, y - high, x + half, y), w, col); }
  const rope = (c, to) => shape(c, null, line(0, 1, 0, to), 1.4);
  const beam = (c, y) => { rope(c, y); shape(c, STEEL, box(-9, y, 18, 4), 1.8); };
  function digger(c, k, x, y, t) {
    const q = Math.sin(t * 1.1) * 3;
    shape(c, DARK, box(x - 12, y, 23, 7.5, 3.7)); shape(c, STEEL, disc(x - 7.5, y + 3.7, 1.6), 0); shape(c, STEEL, disc(x + 6.5, y + 3.7, 1.6), 0);
    for (const [w, col] of [[6, INK], [3, YELLOW]]) shape(c, null, line(x + 3, y - 5, x + 12, y - 17 + q * 0.5, x + 21, y - 5 + q), w, col);
    shape(c, STEEL, poly(x + 17, y - 6 + q, x + 25, y - 6 + q, x + 23, y + 2 + q, x + 16, y + 1 + q), 1.8);
    shape(c, k.main, box(x - 11, y - 11, 17, 11, 2)); shape(c, '#cfe0dc', box(x - 2, y - 9, 6, 5), 1.4);
  }
  const flag = (c, k, p, x, y) => { shape(c, null, line(x, y, x, y - 23), 2.4); shape(c, k.main, poly(x, y - 23, x + 15, y - 18, x, y - 12), 1.8); A.emblem(c, p, x + 4.6, y - 17.6, 2.4); };
  const heap = (c, x, y, r) => shape(c, '#9b7d58', (c) => { c.moveTo(x - r, y); c.quadraticCurveTo(x - r * 0.4, y - r, x, y - r * 0.9); c.quadraticCurveTo(x + r * 0.6, y - r * 0.7, x + r, y); c.closePath(); }, 2);
  const posts = (c, list, w = 2.6) => { for (const [ww, col] of [[w + 2.6, INK], [w, STEEL]]) for (const l of list) shape(c, null, line(...l), ww, col); };

  const SITES = {
    harbor: [
      // The plot is staked out and the basin dug,
      (c, k, t, p) => {
        shape(c, EARTH, plot(41), 2.6); shape(c, MUD, disc(-1, 3, 27, 20)); shape(c, null, (c) => c.ellipse(-1, 5, 20, 13, 0, 0.15, Math.PI - 0.15), 2, '#3b2e20');
        heap(c, -21, -13, 10); heap(c, -10, -18, 8);
        for (let i = 0; i < 6; i++) { const x = Math.cos(((i + 0.5) * TAU) / 6) * 36, y = Math.sin(((i + 0.5) * TAU) / 6) * 36; shape(c, TIMBER, box(x - 2, y - 8, 4, 10), 1.8); }
        digger(c, k, -4, 6, t);
        flag(c, k, p, 24, -14);
      },
      // then the quay is poured and the channels are cut, still dry behind their dams,
      (c, k, t, p, o) => {
        quay(c, k, t, o, true);
        c.save(); c.translate(0, 3); island(c, k);
        shape(c, STEEL, box(-15, -1, 27, 7, 1)); posts(c, [[-14, 0, -14, -13], [-5, 0, -5, -13], [4, 0, 4, -13], [11, 0, 11, -13], [-14, -13, 11, -13]]);
        crane(c, k, -19, 5, 40, 30, t, (c) => beam(c, 15));
        c.restore();
        flag(c, k, p, 26, -14);
      },
      // and last the water is let in and the hall gets its roof.
      (c, k, t, p, o) => {
        quay(c, k, t, o);
        c.save(); c.translate(0, 3); island(c, k);
        shape(c, CONCRETE, poly(-19, 8, -16, -9, 13, -9, 16, 8)); shape(c, INK, poly(-9, 8, -7, -3, 5, -3, 7, 8), 0);
        for (const [w, col] of [[4.4, INK], [2, TIMBER]]) { shape(c, null, line(-16, -9, -11, -16, 9, -16, 13, -9), w, col); for (const x of [-7, -1, 5]) shape(c, null, line(x, -9, x, -16), w, col); }
        crane(c, k, 19, 7, 47, -28, t, (c) => { rope(c, 9); shape(c, null, line(-9, 13, 0, 8, 9, 13), 1.3); shape(c, k.main, poly(-14, 18, -9, 12, 9, 12, 14, 18), 2); });
        c.restore();
      },
    ],
    harvester: [(c, k, t) => {
      pad(c, k, 22);
      shape(c, k.main, poly(-17, 4, -16, -5, 5, -5, 7, 4)); posts(c, [[-14, -5, -14, -14], [2, -5, 2, -14], [-14, -14, 2, -14]], 2.2);
      c.save(); c.translate(12, 3); c.scale(1, 0.55);
      shape(c, STEEL, (c) => { for (let i = 0; i < 16; i++) { const q = i % 4 < 2 ? 11.5 : 8.6, a = (i * TAU) / 16; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }); shape(c, DARK, disc(0, 0, 4.6), 1.8);
      c.restore();
    }],
    rig: [(c, k, t) => {
      pad(c, k, 22);
      for (const [w, col] of [[4.6, INK], [2, k.main]]) { shape(c, null, line(-14, 3, -8.6, -15), w, col); shape(c, null, line(9, 3, 6.2, -15), w, col); shape(c, null, line(-11.5, -6, 7.6, -6, -8.6, -15, 6.2, -15), w * 0.72, col); }
      for (const y of [6, 2.5]) shape(c, STEEL, box(-6, y - 1, 22, 3.6, 1.8), 1.7);
      shape(c, RUST, box(11, -5, 9, 7, 2.5), 2);
    }],
    factory: [(c, k, t) => {
      pad(c, k, 28);
      shape(c, STEEL, box(-24, 1, 47, 5, 1)); posts(c, [[-22, 2, -22, -11], [-7, 2, -7, -11], [8, 2, 8, -11], [21, 2, 21, -11], [-22, -11, 8, -11]]);
      crane(c, k, 21, 4, 38, -34, t, (c) => beam(c, 12));
    }, (c, k, t) => {
      pad(c, k, 28);
      shape(c, RUST, box(18, -19, 6, 12)); shape(c, CONCRETE, box(-24, -12, 47, 18, 1)); shape(c, INK, box(12, -5, 7, 11), 0); shape(c, INK, box(-20, -7, 27, 8, 4), 0);
      for (const [w, col] of [[4.4, INK], [2, TIMBER]]) for (const x of [-24, -12]) shape(c, null, line(x, -12, x, -23, x + 12, -12), w, col);
      shape(c, k.main, poly(0, -12, 0, -23, 12, -12));
      crane(c, k, 14, -10, 28, -30, t, (c) => { rope(c, 5); shape(c, k.main, poly(-6, 14, -6, 4, 6, 14), 1.8); });
    }],
    concentrator: [(c, k, t) => {
      pad(c, k, 28);
      for (const x of [-16.5, 16.5]) { shape(c, STEEL, disc(x, 0, 7, 4)); shape(c, INK, disc(x, -0.5, 4, 2), 0); }
      shape(c, DARK, box(-9, -5, 18, 11, 3)); posts(c, [[-7, -4, -7, -13], [0, -4, 0, -13], [7, -4, 7, -13]], 2.2);
      crane(c, k, -20, 1, 36, 26, t, (c) => { rope(c, 6); shape(c, DARK, box(-7, 6, 14, 10, 4), 2); });
    }, (c, k, t) => {
      pad(c, k, 28);
      shape(c, STEEL, disc(16.5, 0, 7, 4)); shape(c, INK, disc(16.5, -0.5, 4, 2), 0);
      shape(c, STEEL, box(-22, -19, 11, 22, 5)); shape(c, k.main, box(-22, -11, 11, 5), 1.5);
      shape(c, DARK, box(-9, -23, 18, 28, 5)); shape(c, '#4b5557', box(-5, -17, 10, 16, 4), 1.8); shape(c, INK, disc(0, -22, 7, 2.6), 0); shape(c, k.main, box(-9, 0, 18, 6, 2));
      crane(c, k, -3, -22, 19, 24, t, (c) => { rope(c, 6); shape(c, STEEL, box(-5.5, 6, 11, 21, 5), 2); shape(c, k.main, box(-5.5, 13, 11, 5), 1.5); });
    }],
    tower: [(c, k, t) => {
      pad(c, k, 24);
      shape(c, INK, disc(0, 2, 17, 9)); shape(c, STEEL, disc(0, -1, 17, 9)); shape(c, k.dark, disc(0, -2, 12, 6), 1.6);
      shape(c, CONCRETE, poly(-17, -3, -15, -12, -5, -12, -3, -3)); shape(c, k.main, box(-2, -9, 6, 9, 2), 2);
      for (const [x, y] of [[-6, 8], [-1, 12]]) { shape(c, '#d98f4e', disc(x + 22, y + 3, 4.5, 2.7), 1.7); shape(c, STEEL, box(x, y, 21, 5.6, 2.6), 1.9); }
    }],
    laser: [(c, k, t) => {
      pad(c, k, 22);
      shape(c, DARK, poly(-13, 4, -10, -9, 10, -9, 13, 4)); shape(c, k.main, poly(-10.6, -4, -10, -8, 10, -8, 10.6, -4), 1.6); posts(c, [[-7, -9, -5.6, -18], [0, -9, 0, -18], [7, -9, 5.6, -18]], 2.2);
      crane(c, k, -17, 4, 41, 24, t, (c) => { rope(c, 7); shape(c, DARK, poly(-7, 16, -5, 7, 5, 7, 7, 16), 2); });
    }, (c, k, t) => {
      pad(c, k, 22);
      shape(c, DARK, poly(-13, 4, -5, -27, 5, -27, 13, 4)); shape(c, k.main, poly(-10.6, -5, -9.2, -11, 9.2, -11, 10.6, -5), 1.6); shape(c, k.main, poly(-7.9, -16, -6.6, -21, 6.6, -21, 7.9, -16), 1.6);
      crane(c, k, 17, 4, 50, -21, t, (c) => { rope(c, 6); shape(c, STEEL, poly(-9, 13, -6, 16, 6, 16, 9, 13, 6, 4, 4, 10, -4, 10, -6, 4), 2); });
      shape(c, '#6f8443', poly(-13, 13, -7.5, 8, -2, 13, -7.5, 18), 2);
    }],
    locks: [(c, k) => {
      shape(c, INK, disc(0, 5, 19, 16)); shape(c, k.dark, disc(0, 3, 19, 16)); shape(c, STEEL, disc(0, 0, 19, 16)); shape(c, DARK, disc(0, 0, 13, 10.5), 1.6);
      c.save(); c.scale(-1, 1); shape(c, YELLOW, poly(2, -10, 15, -7, 15, 7, 2, 10), 2.2); shape(c, INK, poly(5, -9.4, 9, -8.4, 5, 0, 2, 0, 2, -5), 0); shape(c, INK, poly(12, -7.6, 15, -7, 15, -3, 9, 8.4, 5, 9.2), 0); c.restore();
      for (const [w, col] of [[4.2, INK], [1.9, TIMBER]]) shape(c, null, line(2, -10, 15, -7, 15, 7, 2, 10, 2, -10, 15, 7), w, col);
    }],
  };
  // A gun that is not fitted yet. The harbor below it goes on working.
  const PARTS = [null,
    (c, k) => {
      shape(c, INK, disc(-2, -14, 11, 5.5)); shape(c, STEEL, disc(-2, -16, 11, 5.5)); shape(c, DARK, disc(-2, -17, 6.5, 3), 1.4);
      hoist(c, -2, -13, 17, 33);
      shape(c, null, line(-2, -45, -2, -36), 1.4); shape(c, k.main, box(-9, -36, 14, 12, 4), 2); shape(c, INK, box(-5.5, -32, 6, 2.6, 1), 0);
    },
    (c, k) => {
      shape(c, INK, disc(-2, -14, 11, 5.5)); shape(c, DARK, poly(-11, -14, -8.4, -22, 4.4, -22, 7, -14)); shape(c, k.main, poly(-9.4, -16, -8.6, -19.5, 4.6, -19.5, 5.4, -16), 1.4);
      hoist(c, -2, -13, 17, 37);
      shape(c, null, line(-2, -49, -2, -42), 1.4); shape(c, STEEL, poly(-11, -31, -7.5, -28, 3.5, -28, 7, -31, 4.6, -41, 2, -34, -6, -34, -8.6, -41), 2);
    },
  ];
  /** How many turns of work are left, on a sign in front of the building. The font is up to the caller. */
  A.drawSign = function (c, x, y, n) {
    shape(c, YELLOW, poly(x, y - 10.5, x + 10.5, y, x, y + 10.5, x - 10.5, y), 2.4);
    c.fillStyle = INK; c.textAlign = 'center'; c.fillText(n, x, y + 4.4);
  };

  /** "o.stage" is the part of the building work under way, if it is not finished. */
  A.drawStruct = (c, type, p, t = 0, o = {}) => (o.stage >= 0 ? SITES[type][o.stage] : STRUCTS[type])(c, A.COLORS[p], t, p, o);

  /* ---------- resource tokens, about 24px across ---------- */
  const TOKENS = [
    (c) => {
      shape(c, '#7fae4c', (c) => { c.moveTo(-1, 10); c.quadraticCurveTo(-13, 2, -6, -10); c.quadraticCurveTo(-3, -2, 1, 0); c.quadraticCurveTo(1, -8, 9, -9); c.quadraticCurveTo(12, 4, -1, 10); });
      shape(c, null, (c) => { c.moveTo(-1, 9); c.quadraticCurveTo(-6, 2, -6, -4); c.moveTo(0, 8); c.quadraticCurveTo(5, 2, 7, -4); }, 1.6);
    },
    (c) => {
      shape(c, '#7c8583', poly(-11, 8, -9, -3, -3, -1, -4, 8)); shape(c, '#cf7440', poly(-4, 8, -2, -10, 3, -6, 5, -9, 5, 8));
      shape(c, '#a4532c', poly(5, 8, 5, -1, 11, 1, 11, 8)); shape(c, INK, box(-1, -3, 3, 3), 0); shape(c, INK, box(-1, 2, 3, 3), 0);
      shape(c, null, line(-8, -2, -8, -8), 1.7);
    },
    (c) => {
      shape(c, '#57476f', (c) => { c.moveTo(0, -12); c.bezierCurveTo(4, -5, 9, -1, 9, 4); c.arc(0, 4, 9, 0, Math.PI); c.bezierCurveTo(-9, -1, -4, -5, 0, -12); }, 2.2);
      shape(c, null, (c) => { c.arc(0, 4, 5, 0.6 * Math.PI, 1.05 * Math.PI); }, 2.4, '#cbb8ec');
    },
    (c) => {
      const cell = (x, y, col) => { shape(c, col, (c) => { for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos((i * TAU) / 6 + TAU / 12) * 6, y + Math.sin((i * TAU) / 6 + TAU / 12) * 6); c.closePath(); }, 2); shape(c, INK, disc(x, y, 1.7), 0); };
      cell(-5.3, 4.4, NANO); cell(5.3, 4.4, NANO); cell(0, -4.8, '#ffc2de');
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
    // What is left of a tower block, standing in rubble or in the sea.
    (c, t, sea, i = 0) => {
      const h = [30, 24, 27][i % 3];
      if (sea) shape(c, 'rgba(190,215,190,.28)', disc(0, 6, 16, 6), 0);
      else shape(c, '#4a443c', poly(-15, 8, -10, 2, 11, 2, 16, 8, 8, 11, -9, 11), 2);
      shape(c, '#6d6a60', poly(-8, 7, -8, 7 - h * 0.8, -4, 3 - h, 0, 8 - h, 4, 6 - h * 0.72, 9, 9 - h * 0.6, 9, 7));
      shape(c, null, line(-6, 4 - h * 0.8, -7, -2 - h), 1.8, RUST); shape(c, null, line(6, 7 - h * 0.62, 9, -h * 0.7), 1.8, RUST);
      for (let b = 0; b < 3; b++) { shape(c, b === i % 3 ? LAMP : '#1b1d1e', box(-5.5, 1 - b * 6.5, 4, 3.4), 0); if (b < 2) shape(c, '#1b1d1e', box(2, 1 - b * 6.5, 4, 3.4), 0); }
      if (sea) shape(c, null, (c) => { c.ellipse(0, 6, 13, 4, 0, 0.15 * Math.PI, 0.85 * Math.PI); }, 2, 'rgba(205,225,200,.6)');
    },
    (c, t, sea) => {
      shape(c, sea ? '#6f6391' : '#83769c', disc(0, 0, 13.5, 7.5), 2);
      shape(c, '#14121a', disc(0, 0, 10.5, 5.2), 0);
      shape(c, null, (c) => { c.ellipse(-1, -0.5, 6.5, 2.6, 0, Math.PI * 1.05, Math.PI * 1.7); }, 1.6, '#b79ce0');
      const f = (t * 0.4) % 1;
      if (t) shape(c, '#3a3247', disc(3, 0.5 - f, 1 + f * 2.6), 1, '#8d7bb0');
    },
    () => {},
    (c, t) => {
      halo(c, 0, -2, 25, GLOW, 0.6 + 0.2 * Math.sin(t * 2.2));
      shape(c, '#5b6660', disc(0, 5, 12, 5.5), 1.8);
      for (const [x, y, h] of [[-5, 4, 13], [5, 4, 11], [0, 7, 16]]) shape(c, GLOW, poly(x - 3, y, x - 3, y - h + 3, x, y - h, x + 3, y - h + 3, x + 3, y), 1.7);
    },
  ];
  A.drawUnit = (c, r, t, sea, i) => UNITS[r](c, t, sea, i);

  /** The peaks of a mountain tile, as [x, y of the foot, height, half width]:
   *  one summit between two shoulders, and foothills down to the shore. */
  A.massif = function (rnd) {
    const j = (n) => (rnd() - 0.5) * 2 * n, side = rnd() < 0.5 ? -1 : 1;
    return [
      [side * 4 + j(4), 16, 57 + j(3), 41], [side * -27 + j(3), 17, 38 + j(5), 27], [side * 29 + j(3), 20, 46 + j(5), 28],
      [side * 12 + j(4), 32, 32 + j(4), 25], [side * -16 + j(4), 35, 27 + j(4), 25], [side * -37 + j(3), 28, 19 + j(3), 18], [side * 37 + j(2), 32, 20 + j(3), 18], [j(9), 45, 17 + j(3), 22],
    ];
  };
  /** Lit from the left. Slopes and outlines fade out towards the foot, so that
   *  a peak grows out of the ground instead of standing on it. */
  A.drawPeak = function (c, [x, foot, h, w], rnd) {
    const top = foot - h, X = (k) => x + k * w, Y = (k) => top + k * h, r = Array.from({ length: 5 }, rnd), big = h > 34;
    const down = (a, b, from) => { const g = c.createLinearGradient(0, top, 0, foot); g.addColorStop(from, a); g.addColorStop(1, b); return g; };
    const trace = (pts) => { c.beginPath(); for (const p of pts) c.lineTo(...p); }, area = (pts, col) => { trace(pts); c.closePath(); c.fillStyle = col; c.fill(); };
    const left = [[X(-0.24 - r[0] * 0.1), Y(0.3)], [X(-0.42 - r[1] * 0.12), Y(0.46)], [X(-1), foot]], right = [[X(0.2 + r[2] * 0.1), Y(0.24)], [X(0.46 + r[3] * 0.12), Y(0.52)], [X(1), foot]];
    const spine = [[x, top], [X(0.1), Y(0.22)], [X(-0.06), Y(0.42)], [X(0.16), Y(0.68)], [X(0.06), foot]], tip = [x, top];
    area([tip, ...left, ...[...spine].reverse()], down('#928c80', ROCK, 0.35));
    area([tip, ...right, ...[...spine].reverse()], down('#413f3d', ROCK, 0.45));
    if (big) {
      // Ash lies on the summit.
      const z = 0.27 + r[4] * 0.06, a = left[0], b = right[0], on = (q, k) => [x + (q[0] - x) * k, top + (q[1] - top) * k];
      area([tip, on(a, z / 0.3), [X(-0.14), Y(z - 0.06)], [X(-0.07), Y(z + 0.08)], [X(0.02), Y(z - 0.03)], [X(0.1), Y(0.22)]], '#dcd6c2');
      area([tip, [X(0.1), Y(0.22)], [X(0.11), Y(z + 0.04)], [X(0.17), Y(z - 0.05)], on(b, 0.92)], '#98968a');
    }
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = down(INK, 'rgba(12,14,16,0)', 0.5); c.lineWidth = big ? 2.6 : 2;
    trace([...[...left].reverse(), tip, ...right]); c.stroke();
    c.lineWidth = 1.3; trace(spine.slice(1, 4)); c.stroke();
    if (big) { trace([[X(-0.36), Y(0.6)], [X(-0.3), Y(0.72)], [X(-0.4), Y(0.86)]]); c.stroke(); }
  };

  const deadTree = (c, x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); shape(c, null, line(0, 5, 0, -10, -6, -17), 3); shape(c, null, line(0, -6, 6, -13), 2.2); shape(c, null, line(-3, -13, -1, -20), 1.8); c.restore(); };
  A.scenery = function (c, tile, rnd) {
    if (tile.mount) return;
    // Cracks everywhere, rubble round the ruins, dead trees elsewhere.
    for (let i = 0; i < 3; i++) {
      let x = (rnd() - 0.5) * 60, y = (rnd() - 0.5) * 56; const p = [x, y];
      for (let k = 0; k < 3; k++) { x += (rnd() - 0.5) * 20; y += rnd() * 9; p.push(x, y); }
      shape(c, null, line(...p), 1.5, 'rgba(12,14,16,.5)');
    }
    if (tile.res[1]) { for (let i = 0; i < 4; i++) shape(c, '#57534a', box(-34 + rnd() * 60, -34 + rnd() * 22, 5 + rnd() * 9, 4 + rnd() * 6), 1.4); }
    else { deadTree(c, -24 + rnd() * 6, -20, 0.8); if (rnd() < 0.7) deadTree(c, 24, -15, 0.65); }
  };

  /* ---------- small images for the HTML interface ---------- */
  const cache = new Map();
  A.thumb = function (kind, type, p = 0, size = 48, arms = 0, stage = -1) {
    const key = [kind, type, p, size, arms, stage].join();
    if (cache.has(key)) return cache.get(key);
    const cv = document.createElement('canvas');
    cv.width = cv.height = size * 2;
    const c = cv.getContext('2d');
    c.scale((size * 2) / 64, (size * 2) / 64);
    c.translate(32, 32);
    if (kind === 'ship') { const z = { skiff: 1.45, engineer: 1.2, gunboat: 1.15, ironclad: 1.05, support: 1.2, manta: 1.15, sentinel: 1.12, disrupter: 1.1 }[type] || 0.95; c.rotate(-0.5); c.scale(z, z); if (type === 'manta') c.translate(4, 0); A.drawShip(c, type, p); }
    else if (kind === 'struct') { const [y, z] = { harbor: [1, 0.64], harvester: [9, 1.3], rig: [16, 1.02], factory: [12, 1.02], concentrator: [11, 1.02], tower: [7, 1.18], laser: [18, 1.02], locks: [0, 1.5] }[type]; c.translate(type === 'harbor' ? -4 : 0, y); c.scale(z, z); A.drawStruct(c, type, p, 0, { arms, stage }); }
    else if (kind === 'res') { c.scale(2.3, 2.3); A.drawToken(c, type); }
    else if (kind === 'emblem') { shape(c, A.COLORS[p].main, disc(0, 0, 27), 5); A.emblem(c, p, 0, p === 1 ? 2 : 0, 11); }
    const url = cv.toDataURL();
    cache.set(key, url);
    return url;
  };
})();
