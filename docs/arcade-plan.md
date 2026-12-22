# Arcade Plan

**Status:** planning. The lineup is the approved ideas; game designs are still being written.

nextlab_arcade is one web page that links to several small games, hosted on GitHub Pages. Each booth computer can run a different game, so more visitors play at once.

## How the arcade is put together

```
index.html            arcade page (start, nickname, game gallery)
arcade/               the arcade page's script and styles
games.json            which games the gallery shows, in order
games/<slug>/         one folder per game, each runs on its own
  index.html
  main.js
  data/game.json      title, minutes, players, how-to-play text and keys
  data/rules.json     the game's numbers: items, upgrades, levels
shared/               code every game uses
  style.css           UI kit F (colours, slabs, keycaps, buttons, HUD)
  shell.js            runs a game: getting ready → countdown → match → results, pause, idle timeout
  input.js            keyboard mapping for players 1 and 2
  sfx.js              sound effects and music (synthesized, no files)
  ready.js            getting-ready screen (arcade screen 4)
  nickname.js         nickname pop-up (arcade screen 2)
  results.js          results screen (arcade screen 5)
  leaderboard.js      total points per nickname (localStorage for now)
  hud.js, pause.js, upgrade-pick.js   in-game kit components
  skins.js            art styles for the game scenes (colours and how shapes are drawn)
  fx.js               particles, hit-stop, slow motion, cached layers
vendor/phaser.min.js  local copy of Phaser 3.90.0
vendor/fonts/         local copies of the three kit fonts
vendor/trystero/      local copy of Trystero, Nostr version (direct connections between computers)
CREDITS.md            every outside asset and its creator
tools/styles/         team tool: the art styles side by side, with screenshots
```

### UI style
- **Chosen (2026-12-13): F · 스포츠 중계 (sports broadcast).** Every game and the arcade page share this one UI style.
- The design is kit F on the "2차: UI 키트" page of the team's design canvas: https://claude.ai/artifact/Jni7wFyP9jmPhvqfxoyAsW#page-kits
- Exact colours, fonts, shapes and components: `ui-style.md`.
- It covers the in-game HUD (slanted score bars, timer, key hints), player tags, buttons, notifications, the upgrade pick, the results screen and the pause menu.

### Arcade screens (2026-12-17)
1. **Start:** the title, a play button, and a leaderboard showing only its title and the players with their points.
2. **Nickname:** a pop-up asking for the player's nickname.
3. **Game gallery** (the game selection screen; "game gallery" is only our planning name, not shown on screen): game cards with a picture of the game and its title; below them, the run length on the left and the player count as person icons on the right. The screen has a sort feature.
4. **Getting ready:** how to play and joining, including connecting other computers for players 3–4.
5. **Results:** the winner (multiplayer) or the points earned (solo), with the leaderboard of total points beside it.

Scores are recorded automatically; there is no separate score-entry screen. Designs: page "4차: 아케이드 화면" of the design canvas, in two colour versions; the version isn't chosen yet. The prototype uses version 1 (navy and yellow), because it matches `ui-style.md`.

Additions in the prototype (2026-12-22), to be approved by the team:
- Getting ready asks player 2's nickname when they join (`.` key), and player 2 can leave with `/`.
- The game gallery has a back button (Esc).
- Screen text is Korean: "순위" instead of LEADERBOARD.
- The leaderboard always shows this run's players, with their real rank, even below the top 8; a player who scored 0 is listed too.
- On the gallery card and the getting-ready screen, optional player icons are faded (a 1–2 player game shows one solid and one faded person).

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

### Prototype (2026-12-22)
The first three games, chosen because they are quick to build. Local play only (1–2 players on one keyboard); connecting computers comes later. Titles are working titles.

| # | Idea | Folder | Players | Notes |
| --- | --- | --- | --- | --- |
| 17 | Rocket office chairs → **로켓 의자** | `games/rocket-chairs/` | 2 | First to 10 ring-outs; the roof starts collapsing after 40 s each round |
| 13 | One boat, four oars → **한배 탄 사이** | `games/one-boat/` | 1–2 | Solo: Q and E are the two oars. Duo: 1P E, 2P `.` One river to a waterfall, about 5 minutes |
| 1 | Upgrade duel → **업그레이드 결투** | `games/upgrade-duel/` | 2 | First to 10; the loser picks 1 of 3 upgrade cards, the winner's round adds a trap |

## Open questions
- [ ] When is the festival?
- [ ] How many team members can write code?
- [ ] How many computers and monitors will the booth have?
- [ ] How many games should the arcade launch with?
- [ ] Which relay server is the backup: Photon or Cloudflare?
- [ ] Which service runs the cloud leaderboards?
- [ ] Which art style for the games? Compare them on `tools/styles/` (A 카드 테이블, B 노을 풍경, C 종이 공작, D 굵은 선). Until then the gallery cards show screenshots in the selected style.
- [ ] Version 1 or 2 colours for the arcade screens? (The prototype uses version 1.)
- [ ] Keep "처음부터" (restart) in the pause menu? It lets a visitor replay, against "one run per visitor".
- [ ] Nickname filter: the public leaderboard needs a bad-word check.
- [ ] Two visitors with the same nickname share one leaderboard entry. Is that OK?
- [ ] Final Korean titles for the three prototype games.
- [x] Has the multiplayer connection been tried on the school network? Yes: it works (2026-12-07).
