// Writes public/turn/: a tiny page per player and language, so that a link
// shared in a chat shows whose turn it is. Chat apps read the page but neither
// see what follows the # nor run scripts; people are sent straight on to the game.
// data-named is the title once the player has a name: worker.js fills it in.
//
//   npm run pages      after changing the words or this file
import fs from 'node:fs';
import vm from 'node:vm';
import A from '../test/load.js';

const SITE = 'https://arkiperago.com/';
const root = new URL('../public/', import.meta.url);
if (!A.WORDS) vm.runInThisContext(fs.readFileSync(new URL('js/i18n.js', root), 'utf8'));

function page(lang, title, note, image, named) {
  return `<!DOCTYPE html>
<html lang="${lang}"${named ? ` data-named="${named}"` : ''}>
<head>
<meta charset="utf-8">
<title>${title}</title>
<script>location.replace('../../' + location.hash)</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${note}">
<meta property="og:site_name" content="arkiperago">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${note}">
<meta property="og:image" content="${SITE}icons/${image}.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../../favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="../../icons/apple-touch-icon.png">
<style>body { background: #0e2429; color: #e9e1cc; }</style>
</head>
<body><noscript>${title}</noscript></body>
</html>
`;
}

/** Every page, as { folder name: html }. */
export function pages() {
  const out = {}, was = A.lang;
  for (const lang of ['en', 'ja']) {
    A.lang = lang;
    out[A.link.page({ over: true, lang })] = page(lang, A.T('pageOver'), A.T('pageOverNote'), 'card');
    // Anyone can pick any colour. In the first round the link is an invitation.
    for (let color = 0; color < 4; color++)
      for (let n = 1; n <= 4; n++)
        for (const join of [false, true])
          out[A.link.page({ n, color, lang, join })] = page(lang, A.T(join ? 'pageJoin' : 'pageTurn', { n, color: A.T('color' + color) }), A.T(join ? 'pageJoinNote' : 'pageTurnNote'), 'turn-' + (color + 1), A.T(join ? 'invited' : 'yourTurn', { name: '{name}' }));
  }
  A.lang = was;
  return out;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const dir = new URL('turn/', root), all = pages();
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [name, html] of Object.entries(all)) {
    fs.mkdirSync(new URL(name + '/', dir), { recursive: true });
    fs.writeFileSync(new URL(name + '/index.html', dir), html);
  }
  console.log(Object.keys(all).length + ' pages written to public/turn');
}
