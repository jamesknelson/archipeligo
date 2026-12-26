// Duels, one ship against one: value destroyed minus value lost, trading blows
// until one side is gone, averaged over who shoots first.
import A from './load.js';
const TYPES = A.SHIP_TYPES.filter((t) => A.SHIPS[t].weapon), price = (t) => A.price(A.spent({ type: t, e: 0 }));
function duel(a, b) {
  let net = 0;
  for (const first of [0, 1]) {
    const T = [a, b], hp = T.map((t) => A.SHIPS[t].hp);
    for (let i = first; hp[0] > 0 && hp[1] > 0; i = 1 - i) {
      const o = 1 - i;
      for (let n = A.SHIPS[T[i]].shots; n && hp[0] > 0 && hp[1] > 0; n--) {
        hp[o] -= A.SHIPS[T[i]].dmg[T[o]];
        if (hp[o] > 0) hp[i] -= Math.ceil(A.SHIPS[T[o]].dmg[T[i]] / 2);
      }
    }
    const lost = T.map((t, k) => (1 - Math.max(0, hp[k]) / A.SHIPS[t].hp) * price(t));
    net += lost[1] - lost[0];
  }
  return net / 2;
}
console.log('row vs column, net value won');
console.log(' '.repeat(11) + TYPES.map((t) => t.padStart(11)).join(''));
for (const a of TYPES) console.log(a.padEnd(11) + TYPES.map((b) => duel(a, b).toFixed(1).padStart(11)).join('') + '   price ' + price(a).toFixed(1));
