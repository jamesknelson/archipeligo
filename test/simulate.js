// Plays AI-only games and prints balance numbers, spread over several workers.
//   node test/simulate.js [games per scenario] [size] [players] [level]
// Level 2 is the default. Level 3 thinks ahead and takes a good deal longer.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import A from './load.js';
const SCENARIOS = [['small', 2], ['small', 3], ['small', 4], ['medium', 3], ['medium', 4], ['large', 4], ['huge', 4]]
  .filter(([size, n]) => (!process.argv[3] || size === process.argv[3]) && (!process.argv[4] || n === +process.argv[4]));
const LIMIT = 100;

const FIRSTS = ['rig', 'factory', 'concentrator', 'mothership', 'leviathan'];

function play([size, n], g) {
  const rnd = A.rng(1000 + g), built = {}, first = {}, killed = {};
  const st = A.newGame({ seed: A.FAIR + 77 + g * 13, R: A.SIZES[size], players: Array.from({ length: n }, () => ({ kind: 'ai', level: +(process.argv[5] ?? 2) })) });
  const mem = A.ai.memory(), r = { built, first, killed, slow: 0, hungry: 0, turns: 0, out: 0 };
  // Who was making the most nanites and uranium half way through?
  const lead = [];
  while (st.winner < 0 && st.round < LIMIT) {
    const t0 = performance.now(), a = A.ai.next(st, mem, rnd);
    r.slow = Math.max(r.slow, performance.now() - t0);
    const k = a.type || '';
    if (k) { built[k] = (built[k] || 0) + 1; first[k] = first[k] || st.round; }
    for (const e of A.apply(st, a)) { if (e.t === 'hunger') r.hungry++; if (e.t === 'turn') r.turns++; if (e.t === 'out' && !r.out) r.out = st.round; if (e.t === 'destroy') killed[e.kind] = (killed[e.kind] || 0) + 1; }
    if (a.t === 'end') lead[st.round] = st.players.map((_, p) => st.structs.reduce((v, s) => v + (s.p === p && s.run !== undefined ? A.level(s) * (s.type === 'factory' ? 1 : 2) : 0), 0));
  }
  const mid = lead[Math.round(st.round * 0.6)] || [], top = Math.max(...mid);
  r.ahead = top > 0 && mid.filter((v) => v === top).length === 1 ? +(mid.indexOf(top) === st.winner) : null;
  return { ...r, round: st.round, winner: st.winner };
}

function report([size, n], games) {
  const rounds = games.map((g) => g.round).sort((a, b) => a - b), sum = (k) => games.reduce((t, g) => t + g[k], 0);
  const mean = (k) => { const all = {}; for (const g of games) for (const t in g[k]) all[t] = (all[t] || 0) + g[k][t] / games.length; return all; };
  const line = (all) => Object.entries(all).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ');
  const seats = Array.from({ length: n }, (_, i) => games.filter((g) => g.winner === i).length), led = games.filter((g) => g.ahead !== null);
  console.log(`${size} ${n}p: rounds ${rounds[0]}/${rounds[games.length >> 1]}/${rounds.at(-1)}, first out ${(sum('out') / games.length).toFixed(0)}, unfinished ${games.filter((g) => g.winner < 0).length}, wins by seat ${seats}, hungry turns ${((100 * sum('hungry')) / sum('turns')).toFixed(1)}%, slowest ${Math.max(...games.map((g) => g.slow)).toFixed(0)}ms, industry leader won ${led.filter((g) => g.ahead).length}/${led.length}`);
  console.log('    built  ' + line(mean('built')));
  console.log('    lost   ' + line(mean('killed')));
  console.log('    first  ' + FIRSTS.map((k) => { const v = games.map((g) => g.first[k]).filter(Boolean).sort((a, b) => a - b); return `${k} ${v.length ? 'round ' + v[v.length >> 1] : 'never'} (${v.length}/${games.length})`; }).join(', '));
}

if (!isMainThread) parentPort.on('message', ({ scenario, g }) => parentPort.postMessage(play(scenario, g)));
else {
  // Hand out single games, longest boards first, to half the cores.
  const games = +process.argv[2] || 12, todo = [], done = SCENARIOS.map(() => []);
  SCENARIOS.forEach((_, s) => { for (let g = 0; g < games; g++) todo.push({ s, g }); });
  for (let i = 0; i < Math.max(1, Math.floor(os.cpus().length / 2)); i++) {
    const w = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
    let job;
    const next = () => { job = todo.pop(); if (job) w.postMessage({ scenario: SCENARIOS[job.s], g: job.g }); else w.terminate(); };
    w.on('message', (r) => { done[job.s].push(r); next(); });
    w.on('error', (e) => { console.error(e); process.exitCode = 1; });
    next();
  }
  process.on('exit', () => SCENARIOS.forEach((s, i) => done[i].length && report(s, done[i])));
}
