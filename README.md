# archipeligo

A turn-based naval strategy game among the ruins of a drowned world, for 2–4 players: people sharing one device, computer players, or a mix. English and Japanese, chosen per player. Destroy every enemy port to win.

## Run it

Open `index.html` in a browser. There is no build step and nothing to install.

To play on a phone, serve the folder and open it over your Wi-Fi:

    python3 -m http.server 8000     # then http://<your computer's IP>:8000 on the phone

## Files

| File | What it holds |
| --- | --- |
| `js/board.js` | Hex geometry, islands, mountains, resources, the land/water rule for edges |
| `js/rules.js` | Every cost and stat, and all game actions. No drawing |
| `js/ai.js` | Computer player |
| `js/i18n.js` | All text, as `[English, Japanese]` pairs |
| `js/art.js` | Ships, structures, icons |
| `js/render.js` | Map, camera, animation |
| `js/audio.js` | Synthesised music and effects |
| `js/main.js` | Setup, input, panels, dialogs |

To rebalance the game, edit the tables at the top of `js/rules.js`; the help screen and unit panels read from them.

## Check it

Needs Node.

    node --test test/*.test.js      # rules, computer player, translations
    node test/simulate.js 20        # computer-only games: length, fairness, hunger, what gets built
    node test/matchups.js           # which ship beats which, for its price
