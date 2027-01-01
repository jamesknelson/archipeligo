# arkiperago

A turn-based naval strategy game among the ruins of a drowned world, for 2–4 players: people sharing one device, computer players, or a mix. English and Japanese, chosen per player. Destroy every enemy harbor to win.

The climb: scrap builds oil rigs, scrap and oil run factories that make nanites, nanites turn a Skiff into an Engineer, and Engineers build concentrators that make uranium. Each step unlocks stronger ships. Nanites also buy a harbor its turret; until then it cannot defend itself. Lasers, on towers or on armed harbors, come last: they need uranium. Building takes 3 turns for a harbor, 2 for a factory, concentrator or laser tower, and 1 for anything else; the hull grows as the work goes on. Factories and concentrators speed up the longer they run, and every hit sets them back. Every ship eats; one in harbor can be scrapped for half its cost before the whole fleet goes hungry.

## Run it

Open `public/index.html` in a browser. There is no build step and nothing to install.

To play on a phone, serve the folder and open it over your Wi-Fi:

    npm start                       # then http://<your computer's IP>:8000 on the phone

## Files

`public/` is the game, and gets deployed as it is, along with `worker.js`. Everything else stays private.

| File | What it holds |
| --- | --- |
| `public/js/board.js` | Hex geometry, islands, mountains, resources, the land/water rule for edges |
| `public/js/rules.js` | Every cost and stat, and all game actions. No drawing |
| `public/js/ai.js` | Computer player |
| `public/js/link.js` | Packs a game into a link and back |
| `public/js/i18n.js` | All text, as `[English, Japanese]` pairs |
| `public/js/art.js` | Ships, structures, icons |
| `public/js/render.js` | Map, camera, animation |
| `public/js/audio.js` | Synthesised music and effects |
| `public/js/main.js` | Setup, input, panels, dialogs |
| `public/js/recorder.js` | Keeps the last ten games against the computer in the browser, to study them |
| `public/turn/` | Previews for shared links, written by `tools/turn-pages.js` |
| `public/v1/` | The first edition, frozen, so games started before the redesign can be finished |
| `public/icons/`, `favicon.ico`, `manifest.webmanifest` | Home screen and tab icons, and the picture shown when a link is shared |
| `worker.js` | Puts the next player's name in the preview of a shared link. The only code that runs on a server |

To rebalance the game, edit the tables at the top of `public/js/rules.js`; the help screen and unit panels read from them.

## Playing by link

No server keeps any games. A link carries the game as it stood when the next player last played, plus every action since, so their screen can replay what they missed. It all sits after the `#`, which browsers never send to the host.

- Shared links go through a page in `public/turn/`, so a chat app's preview can say "Player 2's turn". `npm run pages` writes those pages from the word list; a test fails if they are out of date.
- If the next player has a name, it is added as a folder: `/turn/2-bone-en/Yuki/`. No file matches that, so Cloudflare runs `worker.js`, which serves the same page with "Yuki's turn" as its title. The name is therefore sent to Cloudflare; the script keeps nothing and its logs are off. `npm start` has no such script, so names are only added on https.
- Links end up in group chats, so anyone may open one. Someone new can watch, or say who they are and pick a name and colour. In the first round the preview is an invitation.
- Shared links have a dot after every 100 characters. Without them, Apple's Messages cuts a link in two when more than 301 letters and digits come in a row. The dots are dropped when a link is opened.
- Only the seed of the map is sent, so the map generator must give the same result in every browser. A test guards this.
- After a change to costs or stats, games in progress carry on; moves that are no longer legal are left out of the replay. For a bigger change, a game remembers which rules it was started with (`A.RULES` in `rules.js`) and keeps them: under 0 harbors hit back at every attacker and new buildings work at once, and under 0 and 1 whoever destroys something gets half its cost, and ranges are counted differently (`G.old`). Up to 2, everybody but the first player gets an income before their first turn, and every building takes one turn. Once those games are over, `rulesOf`, `G.old` and everything that asks for them can go.
- Phones open every link in a new tab, and a page cannot bring another tab to the front. So the tabs of one browser keep each other up to date through `localStorage` (`follow` in `main.js`): whichever tab somebody goes back to shows the game as it stands. A left-behind tab closes itself where the browser allows it.
- A game remembers which edition of the maps it uses (`A.MAPS` in `board.js`), so it keeps its map when the generator changes. In today's edition the map looks the same from every seat: two players are half a turn apart, three a third, and four are mirrored left to right and top to bottom (`TWISTS`). Everybody's Skiff starts at the same berth of their harbor. 3-scrap sites are out of reach in the first turn, and never in between two players. When you change the generator, add an edition and keep the old one working until its games are over; a test guards all of them.
- Between equal computer players, whoever went first won about 70% of two-player games. Between two that look three rounds ahead it is more: 17 of 23 on small maps, 31 of 35 on medium and 17 of 18 on large ones. Everybody still starts with the same, because a head start for the others feels unfair even when it is not. For one day everybody else had a second Skiff (and a third player 2 more scrap, a fourth 4 more), which made it about even; see `newGame` in commit `1c11137` if it is ever wanted back.
- After a change to the layout in `link.js`, change the `FORMAT` letter. Old links stop opening unless `link.js` can still read the old layout, as it does for links that start with `b`, `c` or `d`.
- Links that start with `a` belong to the first edition and are sent on to `public/v1/`. That folder keeps its saves under `archipeligo.save` and `archipeligo.links`; the current game uses `archipeligo.game` and `archipeligo.rounds`. Once nobody has an old game left, the folder can go, along with the lines in `main.js` that point to it.

## The computer player

It plays by the same rules as everybody else: no extra income, and it cannot see a hidden Manta. The numbers it judges by are in `W` at the top of `public/js/ai.js`; they came from letting versions of it play each other thousands of times. The top level, "Merciless", also thinks ahead: it drafts a turn in several styles, plays each one forward for three rounds (`AHEAD`) on a copy of the game, with everybody else answering as well as it knows how, and takes the one that turns out best. It thinks for up to two seconds, one player's turn at a time so that the picture keeps moving; on a slow phone it gets through fewer styles. The others do not look ahead, and the lower ones make mistakes on purpose (`LEVELS`).

After a change to costs or stats, check that it still copes with `npm run simulate`. To see whether a change to `ai.js` made it stronger, let it play the version from git:

    npm run duel -- HEAD            # Fierce, working copy against the last commit
    npm run duel -- HEAD 1 2        # Normal now against Fierce back then

## Check it

Needs Node.

    npm test                        # rules, computer player, translations
    npm run simulate -- 20          # computer-only games: length, fairness, hunger, what gets built
    npm run matchups                # which ship beats which, for its price

To see how people beat the computer: on the page, `copy(Arki.recordings())` in the browser's console copies the last ten games against it, without names (`Arki.recordings(1)` for only the latest). Nothing is sent anywhere. Then

    pbpaste | npm run recording     # both economies side by side, round by round

A recording only plays back under the rules it was made with; the tool says so if they have changed.

## Deploy it

Needs Cloudflare's CLI (`npm install --global cf`) and `cf auth login` once.

    npm run deploy:check            # dry run, uploads nothing
    npm run deploy                  # tests, then deploys to arkiperago.com

Both first run `tools/build.js`, which copies `public/` and `worker.js` to where `cf deploy --prebuilt` looks for them. Nothing is compiled.

The script fits in Cloudflare's free plan: 100,000 runs a day, a few for each link sent. Files in `public/` do not count. Past that, links with a name in them fail until the next day; nothing is billed.

The Worker name and domains are in `cloudflare.config.ts`. The game used to be called archipeligo: the Worker, the browser storage keys and the old domain keep that name. Browsers store saved games per domain, so archipeligo-game.com has to stay up, without a redirect, for as long as people have games there.
