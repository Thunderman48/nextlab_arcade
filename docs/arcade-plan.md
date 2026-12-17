# Arcade Plan

**Status:** planning. The lineup is the approved ideas; game designs are still being written.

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
  input.js            keyboard mapping for players 1 and 2
  sfx.js              sound effects (arcade-themed; Claude Code decides how)
  results.js          end-of-run screen
  leaderboard.js      top scores per game
vendor/phaser.min.js  local copy of Phaser 3
vendor/trystero/      local copy of Trystero, Nostr version (direct connections between computers)
CREDITS.md            every outside asset and its creator
```

### UI style
- **Chosen (2026-12-13): F · 스포츠 중계 (sports broadcast).** Every game and the arcade page share this one UI style.
- The design is kit F on the "2차: UI 키트" page of the team's design canvas: https://claude.ai/artifact/Jni7wFyP9jmPhvqfxoyAsW#page-kits
- Exact colours, fonts, shapes and components: `ui-style.md`.
- It covers the in-game HUD (slanted score bars, LIVE tag, timer, "다시보기" replay captions, key hints), player tags, buttons, notifications, the upgrade pick, the results screen and the pause menu.

### The arcade page
- One card per game: name, number of players, and run length.
- Korean first.

### Players and controls
- No gamepads. Each computer has at most 2 players, sharing one keyboard.
- Games for 3 or more players need several computers.

### Connecting computers
- **Main plan:** direct connections between computers (WebRTC), using the Trystero library. Public Nostr relays introduce the computers to each other (no account or setup); after that, game data goes straight between them. Changed from Supabase on 2026-12-07.
- **Backup:** if the school network blocks direct connections, use an online relay server instead. Photon or Cloudflare; not chosen yet.
- **Tested:** on 2026-12-07 a small test page connected devices directly through Nostr on the school network, and the team confirmed it works. The page has been removed; it is in the git history (commit `00adcd7`, `tools/net-test/`) if it's needed again, for example to check the booth network.
- Other multiplayer details (who runs the match, teams, what happens offline) are decided per game.
- Research notes: `research/multiplayer.md`.

| Player | Keyboard |
| --- | --- |
| 1 | WASD to move, E action, Q special |
| 2 | Arrow keys to move, . action, / special |

### Booth mode
- Each game has a "back to arcade" button.
- After a minute without input, a game returns to the arcade page.
- The arcade page plays a short demo when nobody is playing.

## Leaderboards
- Cloud leaderboards: yes. Every booth computer (and anyone at home) shares the same rankings.
- The service is not chosen yet (Supabase was suggested). Scores are saved on the computer when the internet is down.

## Game lineup
The approved ideas in `game-options.md`. The build order is the order the user gives Claude Code.

## Open questions
- [ ] When is the festival?
- [ ] How many team members can write code?
- [ ] How many computers and monitors will the booth have?
- [ ] How many games should the arcade launch with?
- [ ] Which relay server is the backup: Photon or Cloudflare?
- [ ] Which service runs the cloud leaderboards?
- [x] Has the multiplayer connection been tried on the school network? Yes: it works (2026-12-07).
