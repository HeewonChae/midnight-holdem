## Tools

Codex desktop with GPT-6 built the original game from the Forkomos starter template; Claude Code with Claude Fable 5.2 made this version (the window-filling layout, the showdown, Luna's reads and table talk, sound, the title and end screens). Git throughout, and headless Chrome driven by Playwright to play-test it and to capture the cover and the preview video.

## Concept

One table, one opponent, one night. You play heads-up no-limit Texas hold'em against Luna with 2,000 play chips each, and the match ends when one of you has everything. There is no real money and nothing to buy.

The feeling it goes for is a quiet late game against someone who is paying attention. The table is navy felt with gold trim and crescent card backs. The moon in the corner is the clock: it starts as a thin crescent and fills as the blinds rise, and Luna plays with more nerve the fuller it gets. She says a line now and then, never more than a few words.

## Ideas

The first version already had the whole rule set and an opponent that estimates her chances honestly from her own cards. What it lacked was the part of poker that happens between the cards, so that is where the work went.

- **Seeing the showdown.** Hands used to be replaced by the next deal the moment they ended, and the result only appeared in the log. Now a finished hand stays on the table for a few seconds: Luna's cards turn over, both hands are named, the five winning cards light up and the rest dim. The next hand still deals by itself, and a Next hand button skips the wait.
- **An opponent who notices you.** Luna counts how often you fold to her bets and how often you bet or raise yourself. Fold a lot and she bluffs more; bet all the time and she calls you lighter. When a bluff works she sometimes turns her cards over to show you.
- **The moon as the difficulty curve.** Eight blind levels map onto eight steps of the moon. Each level makes Luna a little quicker to raise and to bluff, and the last level is announced as a full moon.
- **Sound and motion made in code.** Cards flick, chips click and fly to the pot, an all-in thumps and shakes the table, the pot counts up. Every sound is a few oscillators or a burst of filtered noise.
- **A start and an end.** A title screen, an end screen with the story of the match, and records kept between visits.

Left out on purpose: a Next hand button as the only way forward (the original dropped it because it broke the flow, so the pause ends by itself), difficulty levels to choose from (the rising moon does that job inside one match), and advice on what to do (naming your current hand and the price of a call is enough without playing the game for you).

What could come next: Luna remembering you between matches, a short history of past matches, and other opponents with their own temperaments.

## Game flow

The title screen shows your records and one button. A match starts with 2,000 chips each and blinds of 10/20; the dealer button changes sides every hand, and the player on the button posts the small blind and acts first before the flop.

On your turn you fold, check or call, or choose a bet with the slider or the Min, ½ pot, Pot and All in buttons. Your current hand is named next to your seat and the status line says what a call costs and what it can win. Luna takes a moment, acts, and sometimes comments. When someone is all in, betting stops and the rest of the board is dealt one street at a time with both hands face up.

Every hand ends with a short pause that shows who won and why, then the next hand is dealt. The blinds rise every six hands: 15/30, 20/40, 30/60, 50/100, 80/160, 120/240 and finally 200/400 under the full moon, where the stacks are so shallow that most hands become all-in decisions. The match ends when one stack is empty, and the end screen shows the number of hands, the biggest pot, your best hand and your records.

## Implementation tips

- **Rules and screen are separate.** `game/poker.js` knows nothing about the page: `Poker.Match` holds one match (deal, legal actions, betting rounds, all-in run-outs, showdown, refunds of uncalled bets) and can be run in Node, which is how the balance was checked by playing hundreds of matches against simple scripted players. `game/game.js` only reads the match and draws it. Change rules in the first file and looks in the second.
- **Luna cannot cheat.** `aiView()` hands `chooseAI()` only her own cards, the board, the pot and what she has counted about you. Her estimate comes from dealing the unseen cards at random 144 times. The numbers that shape her are in `chooseAI()`: the calling threshold, the two raise thresholds, the bluff rates, and `nerve`, `bluffBias` and `trust`, which bend them with the blind level and with your habits. Her habit counts start from a guess (`FOLD_PRIOR`, `RAISE_PRIOR`) so three hands of data do not swing her.
- **One function drives the turn order.** `step()` draws the table and then schedules exactly one thing: Luna's move, the next street of a run-out, or the pause after a hand (`enterBeat()` and `leaveBeat()`). Every turn timer goes through one variable that is cleared first, so a new match can never leave an old timer running.
- **Effects read the log.** The rules engine appends every action to `match.history`. `effects(from)` looks at the entries added since `from` and plays the sound, flies the chips and picks Luna's line. A new kind of action only needs a log entry and a case there.
- **The table sizes its own cards.** `.table` is a size container and the card width is `min()` of three limits in container units: five cards across, three rows of cards down, and one row of cards between the two seat boxes. The two pixel constants beside it (`--fixed-tall`, `--fixed-short`) are the heights of everything else in the table; if you change the seat boxes, the pot or the gaps, change them too, or rows will overlap in short windows. A table under 300 px tall hides the street list to give the cards room.
- **Three layouts from the same markup.** Upright: bar, table, controls in a column, with the score and log in a sheet. Short and wide (a phone held sideways): table on the left, everything else on the right. Wide and tall: the score and log become a column. It was checked from 320×568 up to 1920×1080; a window that is both narrower than 540 px and shorter than 480 px is too small for it.
- **Dialogs close with buttons, not forms.** The player frame blocks form submission, and `<form method="dialog">` counts. Help and New match use plain buttons that call `close()`.
- **Sound waits for input.** `Sfx.unlock()` creates the audio context on the first `pointerdown` or `keydown`; before that `Sfx.play()` does nothing.
- **Saving.** One `localStorage` key holds the records and the sound setting, read and written inside `try/catch` so the game still plays where storage is blocked. A match in progress is not saved.
