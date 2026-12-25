// Equal-cost duels: how much of the attacker's price is destroyed vs lost,
// trading blows until one side is gone, averaged over who shoots first.
const A = require('./load.js');
const price = (t) => A.SHIPS[t].cost.reduce((n, c, i) => n + c * [0.8, 1, 1, 2.5][i], 0);
function duel(a, b) {
  let net = 0;
  for (const first of [0, 1]) {
    const T = [a, b], hp = T.map((t) => A.SHIPS[t].hp);
    let i = first;
    while (hp[0] > 0 && hp[1] > 0) {
      const o = 1 - i;
      hp[o] -= A.SHIPS[T[i]].dmg[T[o]];
      if (hp[o] > 0) hp[i] -= Math.ceil(A.SHIPS[T[o]].dmg[T[i]] / 2);
      i = o;
    }
    const lost = T.map((t, k) => (1 - Math.max(0, hp[k]) / A.SHIPS[t].hp) * price(t));
    net += lost[1] - lost[0];
  }
  return net / 2;
}
console.log('row vs column, net value won'.padEnd(12));
console.log(' '.repeat(11) + A.SHIP_TYPES.map((t) => t.padStart(10)).join(''));
for (const a of A.SHIP_TYPES) console.log(a.padEnd(11) + A.SHIP_TYPES.map((b) => duel(a, b).toFixed(1).padStart(10)).join('') + '   price ' + price(a).toFixed(1));
