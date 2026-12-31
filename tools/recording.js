// Reads recorded games (see public/js/recorder.js) and shows how each player's
// economy and fleet grew, round by round.
//
//   npm run recording -- games.txt [round to print the moves from] [to]
//   pbpaste | npm run recording
import fs from 'node:fs';
import A from '../test/load.js';

const strength = (st, p) => st.ships.reduce((n, s) => n + (s.p === p && A.SHIPS[s.type].weapon && s.type !== 'skiff' ? A.price(A.spent(s)) * s.hp / A.maxHp(s) : 0), 0);

/** The game as it stood each time somebody ended their turn. */
export function* turns({ base, log }) {
  const st = JSON.parse(JSON.stringify(base));
  let acts = [];
  for (const a of log) {
    const p = st.cur, round = st.round;
    const s = a.ship && A.find(st, a.ship), t = a.target && A.find(st, a.target);
    acts.push(a.t === 'move' ? `${s.type} sails` : a.t === 'attack' ? `${s.type} hits ${t.type} of ${t.p}` : a.t === 'end' ? 'end' : `${a.t} ${a.type || A.find(st, a.id).type}`);
    A.apply(st, a);
    if (a.t === 'end' || st.winner >= 0) { yield { p, round, st, acts }; acts = []; }
  }
}

export function sheet(st, p) {
  const count = (type) => st.structs.filter((s) => s.p === p && s.type === type).length, inc = A.income(st, p), G = A.G(st);
  return {
    harbors: count('harbor'), harvesters: count('harvester'), rigs: count('rig'), works: count('factory') + count('concentrator'), guns: count('tower') + count('laser') + count('locks'),
    rich: st.structs.filter((s) => s.p === p && s.type === 'harvester' && G.tiles[s.tile].res[1] >= 3).length,
    scrap: inc[1], oil: inc[2], 'kelp net': inc[0] - A.appetite(st, p), fleet: Math.round(strength(st, p)), skiffs: st.ships.filter((s) => s.p === p && A.SHIPS[s.type].builds).length, unspent: st.players[p].res.join('/'),
  };
}

function report(line, from, to) {
  const [at, rules, code] = line.trim().split(/\s+/), g = A.link.unpack(code), { base, final } = g;
  const mark = A.link.hash(JSON.stringify([A.SHIPS, A.STRUCTS, A.GUNS, A.RAMP, A.TOP, A.SPOT])).toString(36), G = A.G(base);
  const who = (p) => (base.players[p].kind === 'human' ? 'human' : 'level ' + base.players[p].level);
  console.log(`\n${at}  ${Object.keys(A.SIZES).find((k) => A.SIZES[k] === base.R)} map ${base.seed}, ${base.players.map((_, p) => who(p)).join(' / ')}, ${g.log.length} moves, ${final.winner >= 0 ? `won by ${final.winner} (${who(final.winner)})` : 'not finished'} in round ${final.round}`);
  console.log(`rich scrap sites on the map: ${G.tiles.filter((t) => t.res[1] >= 3).length}`);
  if (rules !== mark || g.changed) console.log(`!! Played by other rules (${rules}, now ${mark}): check out the version of that date, or this is not what happened.`);
  const rows = [];
  for (const { p, round, st, acts } of turns(g)) {
    if (from && round >= from && round <= (to || from)) console.log(`round ${round} player ${p}: ${acts.join(', ')}`);
    if (round <= 6 || round % 3 === 0 || st.winner >= 0) rows.push({ round, player: `${p} ${who(p)}`, ...sheet(st, p) });
  }
  console.table(Object.fromEntries(rows.map((r, i) => [i, r])), ['round', 'player', ...Object.keys(sheet(final, 0))]);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [file, from, to] = process.argv.slice(2);
  for (const line of fs.readFileSync(file && file !== '-' ? file : 0, 'utf8').split('\n')) if (line.trim()) report(line, +from, +to);
}
