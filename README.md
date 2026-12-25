# archipeligo

A turn-based naval strategy game among the ruins of a drowned world, for 2–4 players: people sharing one device, computer players, or a mix. English and Japanese, chosen per player. Destroy every enemy port to win.

## Run it

Open `public/index.html` in a browser. There is no build step and nothing to install.

To play on a phone, serve the folder and open it over your Wi-Fi:

    npm start                       # then http://<your computer's IP>:8000 on the phone

## Files

`public/` is the game, and exactly what gets deployed. Everything outside it stays private.

| File | What it holds |
| --- | --- |
| `public/js/board.js` | Hex geometry, islands, mountains, resources, the land/water rule for edges |
| `public/js/rules.js` | Every cost and stat, and all game actions. No drawing |
| `public/js/ai.js` | Computer player |
| `public/js/i18n.js` | All text, as `[English, Japanese]` pairs |
| `public/js/art.js` | Ships, structures, icons |
| `public/js/render.js` | Map, camera, animation |
| `public/js/audio.js` | Synthesised music and effects |
| `public/js/main.js` | Setup, input, panels, dialogs |

To rebalance the game, edit the tables at the top of `public/js/rules.js`; the help screen and unit panels read from them.

## Check it

Needs Node.

    npm test                        # rules, computer player, translations
    npm run simulate -- 20          # computer-only games: length, fairness, hunger, what gets built
    npm run matchups                # which ship beats which, for its price

## Deploy it

Needs Cloudflare's CLI (`npm install --global cf`) and `cf auth login` once.

    npm run deploy:check            # dry run, uploads nothing
    npm run deploy                  # tests, then deploys public/ to archipeligo-game.com

The Worker name and domains are in `cloudflare.config.ts`.
