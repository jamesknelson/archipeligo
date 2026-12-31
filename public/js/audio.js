/* Synthesised sound: slow minor pads over wind, a few lonely bells, and effects.
 * Browsers only allow audio after a tap or key press, so call unlock() from one.
 */
(function () {
  const A = globalThis.Archi;
  let ac = null, out, musicBus, sfxBus, echo, noise, timer = null, bar = 0, nextBar = 0;
  const on = { music: true, sfx: true };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function setup() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = on.music ? 0.5 : 0; musicBus.connect(out);
    sfxBus = ac.createGain(); sfxBus.gain.value = on.sfx ? 0.55 : 0; sfxBus.connect(out);
    // A soft echo shared by the bells and the effects.
    echo = ac.createGain();
    const d = ac.createDelay(2), fb = ac.createGain(), lp = ac.createBiquadFilter();
    d.delayTime.value = 0.46; fb.gain.value = 0.48; lp.frequency.value = 1900;
    echo.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(out);
    echo.gain.value = 0.3;
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const n = noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(bus, type, f0, f1, at, dur, vol, attack = 0.005, wet = false) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(bus);
    if (wet) g.connect(echo);
    o.start(at); o.stop(at + dur + 0.05);
  }

  function hiss(f0, f1, at, dur, vol, type = 'lowpass', bus = sfxBus, attack = Math.min(0.03, dur / 4)) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true;
    f.type = type; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05);
  }

  /** The heavy end of a laser: low saws a hair apart, driven hard, through a filter that closes, with the throb of a transformer. */
  function beam(at, dur, vol) {
    const drive = ac.createWaveShaper(), f = ac.createBiquadFilter(), throb = ac.createGain(), g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 3.2);
    drive.curve = curve;
    f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(5200, at); f.frequency.exponentialRampToValueAtTime(1300, at + dur * 0.6); f.frequency.exponentialRampToValueAtTime(300, at + dur);
    throb.gain.value = 0.72; depth.gain.value = 0.28;
    lfo.type = 'triangle'; lfo.frequency.setValueAtTime(34, at); lfo.frequency.linearRampToValueAtTime(19, at + dur);
    lfo.connect(depth); depth.connect(throb.gain);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.setValueAtTime(vol, at + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    for (const [hz0, hz1, v] of [[74, 61, 0.24], [74.9, 61.6, 0.24], [222, 183, 0.3], [223.6, 184.6, 0.3], [445, 367, 0.16]]) {
      const o = ac.createOscillator(), og = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hz0, at); o.frequency.exponentialRampToValueAtTime(hz1, at + dur);
      og.gain.value = v; o.connect(og); og.connect(drive); o.start(at); o.stop(at + dur + 0.05);
    }
    drive.connect(f); f.connect(throb); throb.connect(g); g.connect(sfxBus);
    lfo.start(at); lfo.stop(at + dur + 0.05);
  }

  /* ---------- music ---------- */
  const BAR = 9;
  const CHORDS = [[33, 52, 57, 60, 64], [29, 53, 57, 60, 64], [38, 53, 57, 62, 64], [28, 52, 55, 59, 62], [33, 52, 57, 59, 64], [34, 53, 58, 62, 65]];
  const BELLS = [69, 72, 74, 76, 79, 81];

  function playBar(i, at) {
    const [bass, ...notes] = CHORDS[i % CHORDS.length];
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(260, at);
    f.frequency.linearRampToValueAtTime(800, at + BAR * 0.55);
    f.frequency.linearRampToValueAtTime(280, at + BAR + 2.5);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.075, at + 2.6);
    g.gain.setValueAtTime(0.075, at + BAR - 0.5);
    g.gain.linearRampToValueAtTime(0, at + BAR + 2.5);
    f.connect(g); g.connect(musicBus);
    for (const n of notes) for (const det of [-7, 6]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det;
      o.connect(f); o.start(at); o.stop(at + BAR + 2.6);
    }
    tone(musicBus, 'sine', hz(bass), hz(bass), at, BAR + 1, 0.2, 1.4);
    tone(musicBus, 'triangle', hz(bass + 12), hz(bass + 12), at, BAR, 0.05, 2);
    hiss(240, 620, at, BAR, 0.05, 'bandpass', musicBus, BAR * 0.45);
    for (let b = 0; b < 12; b++) {
      if (Math.random() > 0.2) continue;
      const n = hz(BELLS[Math.floor(Math.random() * BELLS.length)]), t = at + (b * BAR) / 12;
      tone(musicBus, 'sine', n, n, t, 1.8, 0.07, 0.01, true);
      tone(musicBus, 'triangle', n * 2, n * 2, t, 0.5, 0.016, 0.005);
    }
  }
  function tick() {
    if (!ac || ac.state !== 'running' || !on.music) return;
    if (nextBar < ac.currentTime) nextBar = ac.currentTime + 0.1;
    if (nextBar < ac.currentTime + 1.5) { playBar(bar++, nextBar); nextBar += BAR; }
  }

  /* ---------- effects ---------- */
  const seq = (t, notes, gap, type = 'triangle', vol = 0.22, len = 0.35) =>
    notes.forEach((n, i) => tone(sfxBus, type, hz(n), hz(n), t + i * gap, len, vol, 0.006, true));
  const FX = {
    tap: (t) => tone(sfxBus, 'sine', 660, 880, t, 0.09, 0.16),
    no: (t) => tone(sfxBus, 'triangle', 210, 150, t, 0.18, 0.2),
    move: (t) => { hiss(500, 1300, t, 0.42, 0.12, 'bandpass'); tone(sfxBus, 'sine', 240, 330, t, 0.35, 0.09, 0.05); },
    scrapgun: (t) => [0, 0.05, 0.1].forEach((d) => hiss(3200, 900, t + d, 0.07, 0.3, 'bandpass')),
    cannon: (t) => [0, 0.09, 0.18].forEach((d) => { hiss(1500, 180, t + d, 0.12, 0.42); tone(sfxBus, 'triangle', 190, 60, t + d, 0.1, 0.3); }),
    torpedo: (t) => { tone(sfxBus, 'sine', 130, 420, t, 0.4, 0.3, 0.04); hiss(300, 900, t, 0.5, 0.14, 'bandpass'); hiss(900, 90, t + 0.52, 0.4, 0.3); },
    // A ping, two motors under water, and the blow.
    seeker: (t, k) => {
      tone(sfxBus, 'sine', 1180, 1160, t, 0.5, 0.07, 0.005, true);
      [0, 0.09].forEach((d) => { tone(sfxBus, 'triangle', 95, 210, t + d, 0.5, 0.16, 0.05); hiss(260, 760, t + d, 0.5, 0.13, 'bandpass'); });
      hiss(1100, 80, t + 0.66 * k, 0.5, 0.42); tone(sfxBus, 'sine', 95, 38, t + 0.66 * k, 0.4, 0.4);
    },
    // Rotors spinning up one after the other, then short bursts while they circle.
    drone: (t, k) => {
      for (let i = 0; i < 4; i++) { tone(sfxBus, 'sawtooth', 70 + i * 9, 190 + i * 23, t + i * 0.075 * k, 0.5, 0.035, 0.08); hiss(500, 2100 + i * 250, t + i * 0.075 * k, 0.55, 0.075, 'bandpass'); }
      for (let i = 0; i < 16; i++) { const at = t + (0.62 + i * 0.066) * k; hiss(4200 - (i % 4) * 500, 1200, at, 0.05, 0.2, 'bandpass'); tone(sfxBus, 'triangle', 520 - (i % 4) * 60, 130, at, 0.06, 0.11); }
      tone(sfxBus, 'sawtooth', 210, 90, t + 1.75 * k, 0.7, 0.03, 0.08);
    },
    arc: (t) => { for (let i = 0; i < 7; i++) hiss(6500 - i * 500, 1800, t + i * 0.045, 0.035, 0.3, 'bandpass'); tone(sfxBus, 'sawtooth', 110, 90, t, 0.32, 0.12); },
    // It draws breath, cracks, and burns on until it runs down.
    laser: (t) => {
      hiss(700, 5200, t, 0.1, 0.1, 'bandpass', sfxBus, 0.08); tone(sfxBus, 'sine', 90, 260, t, 0.1, 0.12, 0.07);
      hiss(7000, 1800, t + 0.08, 0.09, 0.4, 'bandpass', sfxBus, 0.002); tone(sfxBus, 'sine', 150, 36, t + 0.08, 0.6, 0.34);
      beam(t + 0.08, 0.75, 0.11); hiss(4200, 1900, t + 0.09, 0.65, 0.2, 'bandpass');
    },
    works: (t) => { [0, 0.16].forEach((d) => hiss(500, 200, t + d, 0.1, 0.2)); seq(t + 0.1, [64, 71, 76], 0.07, 'sine', 0.12, 0.4); },
    hunger: (t) => { seq(t, [57, 53, 50], 0.18, 'triangle', 0.22, 0.5); hiss(300, 120, t, 0.6, 0.2); },
    hit: (t) => { hiss(1600, 200, t, 0.2, 0.32); tone(sfxBus, 'sine', 180, 70, t, 0.16, 0.3); },
    boom: (t) => { hiss(2400, 90, t, 0.8, 0.55); tone(sfxBus, 'sine', 120, 32, t, 0.65, 0.55); },
    build: (t) => { [0, 0.13].forEach((d) => { hiss(2600, 700, t + d, 0.08, 0.25, 'bandpass'); tone(sfxBus, 'square', 330, 290, t + d, 0.09, 0.05); }); seq(t + 0.2, [57, 64], 0.09); },
    launch: (t) => { seq(t, [55, 62, 67], 0.09); hiss(300, 1500, t, 0.5, 0.1, 'bandpass'); },
    income: (t) => seq(t, [79, 84], 0.08, 'sine', 0.12, 0.3),
    repair: (t) => seq(t, [69, 76], 0.1, 'sine', 0.1, 0.4),
    turn: (t) => seq(t, [67, 74, 79], 0.14, 'sine', 0.2, 0.8),
    alarm: (t) => seq(t, [70, 66, 70, 66], 0.16, 'triangle', 0.18, 0.25),
    win: (t) => seq(t, [57, 60, 64, 69, 71, 76, 81], 0.19, 'triangle', 0.24, 1.3),
  };

  A.audio = {
    on,
    unlock() {
      if (!ac && !setup()) return;
      if (ac.state !== 'running') ac.resume().catch(() => {});
      if (!timer) timer = setInterval(tick, 400);
    },
    /** pace: how long a second lasts on the map, for effects in several parts. */
    sfx(name, pace = 1) { if (ac && ac.state === 'running' && on.sfx) FX[name](ac.currentTime + 0.01, pace); },
    set(kind, value) {
      on[kind] = value;
      if (!ac) return;
      const bus = kind === 'music' ? musicBus : sfxBus;
      bus.gain.setTargetAtTime(value ? (kind === 'music' ? 0.5 : 0.55) : 0, ac.currentTime, 0.25);
      if (kind === 'music' && value) nextBar = 0;
    },
    pause(hidden) { if (ac) (hidden ? ac.suspend() : ac.resume()).catch(() => {}); },
    names: Object.keys(FX),
    state: () => (ac ? ac.state : 'none'),
  };
})();
