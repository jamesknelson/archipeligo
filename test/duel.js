// The computer player of the working copy against an earlier one, by today's rules.
//   node test/duel.js [git ref] [level now] [level then] [maps] [size] [players]
// Every map is played once from each seat, the working copy alone against the rest.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import vm from 'node:vm';
import A from './load.js';

const [ref = 'HEAD', now = 2, then = 2, maps = 40, size = 'small', players = 2] = process.argv.slice(2), n = +players;

function play({ map, seat }, ais) {
  const st = A.newGame({ seed: A.FAIR + 5000 + map * 13, R: A.SIZES[size], players: Array.from({ length: n }, (_, i) => ({ kind: 'ai', level: +(i === seat ? now : then) })) });
  const rnd = A.rng(map * 7 + seat), mem = st.players.map((_, i) => ais[+(i !== seat)].memory());
  while (st.winner < 0 && st.round < 120) A.apply(st, ais[+(st.cur !== seat)].next(st, mem[st.cur], rnd));
  return { won: st.winner === seat, over: st.winner >= 0, round: st.round };
}

if (isMainThread) {
  const old = execFileSync('git', ['show', `${ref}:public/js/ai.js`], { encoding: 'utf8' }), jobs = [], all = [];
  for (let map = 0; map < +maps; map++) for (let seat = 0; seat < n; seat++) jobs.push({ map, seat });
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(os.cpus().length / 2)) }, () => new Promise((ok) => {
    const w = new Worker(new URL(import.meta.url), { workerData: old, argv: process.argv.slice(2) });
    const next = () => { const job = jobs.pop(); if (job) w.postMessage(job); else { w.terminate(); ok(); } };
    w.on('message', (r) => { all.push(r); next(); });
    w.on('error', (e) => { console.error(e); process.exitCode = 1; ok(); });
    next();
  })));
  const done = all.filter((g) => g.over), share = done.filter((g) => g.won).length / done.length;
  console.log(`level ${now} now, against level ${then} of ${ref}, ${size} map, ${n} players: won ${(100 * share).toFixed(0)}% of ${done.length} (even would be ${(100 / n).toFixed(0)}%, give or take ${(200 * Math.sqrt(share * (1 - share) / done.length)).toFixed(0)}), typically in round ${all.map((g) => g.round).sort((a, b) => a - b)[all.length >> 1]}`);
} else {
  const mine = A.ai;
  vm.runInThisContext(workerData, { filename: 'then.js' });
  const ais = [mine, A.ai];
  parentPort.on('message', (job) => parentPort.postMessage(play(job, ais)));
}
