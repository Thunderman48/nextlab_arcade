# Arcade Plan

**Status:** planning. The game lineup is not chosen yet.

nextlab_arcade is one web page that links to several small games, hosted on GitHub Pages. Each booth computer can run a different game, so more visitors play at once.

## How the arcade is put together

```
index.html            arcade page: a card for each game (name, players, play time)
games/<slug>/         one folder per game, each runs on its own
  index.html
  main.js
  data/*.json         items, upgrades, levels
  assets/
shared/               code every game uses
  input.js            keyboard + gamepad mapping for players 1–4
  sfx.js              sound effects generated in code
  results.js          end-of-run screen
  leaderboard.js      top scores per game, saved in localStorage
vendor/phaser.min.js  local copy of Phaser 3
CREDITS.md            every outside asset and its creator
```

### The arcade page
- One card per game: name, short description, players (for example 1–4), and run length.
- Big buttons that work with a mouse, keyboard or gamepad.
- Korean first, with English as a small subtitle.

### Shared controls
Every game uses the same mapping from `shared/input.js`, so visitors only learn it once.

| Player | Keyboard | Gamepad |
| --- | --- | --- |
| 1 | WASD to move, E action, Q special | Pad 1 |
| 2 | Arrow keys to move, . action, / special | Pad 2 |
| 3 | none | Pad 3 |
| 4 | none | Pad 4 |

### Booth mode
- Each game has a "back to arcade" button.
- After a minute without input, a game returns to the arcade page.
- The arcade page plays a short demo when nobody is playing (nice to have).

## Game lineup
To be chosen from the 26 approved ideas in `game-options.md`. Suggested mix for the booth:
- One 1v1 or versus game (fast turnover, 2 players per computer)
- One chaotic 2–4 player party game (draws a crowd)
- One game that's great solo (for visitors who come alone)

Suggested way to choose: each team member ranks their top 3, then we build a one-day prototype of the top picks with plain shapes and no art, and keep whichever is most fun to play.

## Open questions
- [ ] When is the festival?
- [ ] How many team members can write code?
- [ ] How many computers and monitors will the booth have?
- [ ] How many USB gamepads can we bring?
- [ ] How many games should the arcade launch with?
