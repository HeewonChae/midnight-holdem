# Midnight Hold’em

Heads-up no-limit Texas hold’em against Luna, an AI opponent, at a moonlit table. You both start with 2,000 play chips and the match ends when one of you has them all. The blinds rise every six hands and the moon fills with them; Luna watches how you play and grows bolder as the night goes on. Play chips only, no real money. Playable by touch or with mouse and keyboard.

![Midnight Hold’em: a showdown won with a flush](media/cover.jpg)

## How to play

- **Check / Call** passes or matches Luna’s bet. **Fold** gives up the hand.
- **Bet / Raise**: pick an amount with the slider or with **Min**, **½ pot**, **Pot** and **All in**, then press the gold button.
- The best five cards from your two and the five on the table win. Your current hand is named beside your seat. At a showdown the winning five cards light up, then the next hand is dealt by itself (or press **Next hand**).
- Blinds start at 10/20 and rise every 6 hands: 15/30, 20/40, 30/60, 50/100, 80/160, 120/240, 200/400.
- The list button in the top bar opens the score and the hand log (they sit beside the table in a wide window). **New match** is there too.
- Keyboard: `F` fold, `C` check or call, `R` bet or raise, `←` `→` bet size, `1`–`4` presets, `Space` next hand, `H` help, `M` sound.

Your records (matches won, fastest win, biggest pot, best hand) and the sound setting are kept in the browser's `localStorage`.

## Run it locally

Open `game/index.html` in a browser, or serve the folder:

```
cd game
python3 -m http.server 8000 --bind 127.0.0.1
```

## Files

| Path | What it is |
|---|---|
| `game/` | The game: `index.html`, `style.css`, `poker.js` (rules, hand ranking, Luna), `game.js` (screen and input), `sound.js` (synthesized sound). No build step, no outside requests |
| `media/cover.jpg` | The cover image, 1280×720 |
| `media/gameplay.mp4` | A 12-second preview, H.264, 1280×720 |
| `RECIPE.md` | How the game was made |

## Credits

Midnight Hold’em was created by [01098711667a-hue](https://github.com/01098711667a-hue/midnight-holdem). This repository is a fork of that project that upgrades the game.

## Forkomos

This game is made for [Forkomos](http://heeon-macbookair.tail19d071.ts.net:3100/), a place to publish browser games made with AI tools, play them, and fork them. It was started from the [Forkomos starter template](https://github.com/HeewonChae/forkomos-starter), and the [creator docs](http://heeon-macbookair.tail19d071.ts.net:3100/docs) explain how to publish your own.

This version is released under the GPL-3.0 license (see `LICENSE`). The original it was forked from is CC0 1.0.
