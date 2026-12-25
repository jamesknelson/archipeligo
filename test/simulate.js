// Plays AI-only games and prints balance numbers, spread over several workers.
//   node test/simulate.js [games per scenario] [size] [players]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import A from './load.js';
const SCENARIOS = [['small', 2], ['small', 3], ['small', 4], ['medium', 3], ['medium', 4], ['large', 4], ['huge', 4]]
  .filter(([size, n]) => (!process.argv[3] || size === process.argv[3]) && (!process.argv[4] || n === +process.argv[4]));
const LIMIT = 100;

function play([size, n], g) {
  const rnd = A.rng(1000 + g), built = {};
  const st = A.newGame({ seed: 77 + g * 13, R: A.SIZES[size], players: Array.from({ length: n }, () => ({ kind: 'ai', level: 2 })) });
  const mem = A.ai.memory(), r = { built, slow: 0, hungry: 0, turns: 0, out: 0 };
  while (st.winner < 0 && st.round < LIMIT) {
    const t0 = performance.now(), a = A.ai.next(st, mem, rnd);
    r.slow = Math.max(r.slow, performance.now() - t0);
    const k = a.type || (a.t === 'upgrade' ? a.t : '');
    if (k) built[k] = (built[k] || 0) + 1;
    for (const e of A.apply(st, a)) { if (e.t === 'hunger') r.hungry++; if (e.t === 'turn') r.turns++; if (e.t === 'out' && !r.out) r.out = st.round; }
  }
  return { ...r, round: st.round, winner: st.winner };
}

function report([size, n], games) {
  const rounds = games.map((g) => g.round).sort((a, b) => a - b), sum = (k) => games.reduce((t, g) => t + g[k], 0), built = {};
  for (const g of games) for (const k in g.built) built[k] = (built[k] || 0) + g.built[k] / games.length;
  const seats = Array.from({ length: n }, (_, i) => games.filter((g) => g.winner === i).length);
  console.log(`${size} ${n}p: rounds ${rounds[0]}/${rounds[games.length >> 1]}/${rounds.at(-1)}, first out ${(sum('out') / games.length).toFixed(0)}, unfinished ${games.filter((g) => g.winner < 0).length}, wins by seat ${seats}, hungry turns ${((100 * sum('hungry')) / sum('turns')).toFixed(1)}%, slowest ${Math.max(...games.map((g) => g.slow)).toFixed(0)}ms`);
  console.log('    ' + Object.entries(built).sort().map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
}

if (!isMainThread) parentPort.on('message', ({ scenario, g }) => parentPort.postMessage(play(scenario, g)));
else {
  // Hand out single games, longest boards first, to half the cores.
  const games = +process.argv[2] || 12, todo = [], done = SCENARIOS.map(() => []);
  SCENARIOS.forEach((_, s) => { for (let g = 0; g < games; g++) todo.push({ s, g }); });
  for (let i = 0; i < Math.max(1, Math.floor(os.cpus().length / 2)); i++) {
    const w = new Worker(new URL(import.meta.url));
    let job;
    const next = () => { job = todo.pop(); if (job) w.postMessage({ scenario: SCENARIOS[job.s], g: job.g }); else w.terminate(); };
    w.on('message', (r) => { done[job.s].push(r); next(); });
    w.on('error', (e) => { console.error(e); process.exitCode = 1; });
    next();
  }
  process.on('exit', () => SCENARIOS.forEach((s, i) => done[i].length && report(s, done[i])));
}
