# Arcade Plan

**Status:** prototype. All 26 approved ideas have a playable local (1–2 players, one keyboard) version, each with a short design doc in `concepts/`. The team still picks the final lineup.

nextlab_arcade is one web page that links to several small games, hosted on GitHub Pages. Each booth computer can run a different game, so more visitors play at once.

## How the arcade is put together

```
index.html            arcade page (start, game gallery)
arcade/               the arcade page's script and styles
games.json            which games the gallery shows, in order
games/<slug>/         one folder per game, each runs on its own
  index.html
  main.js
  card.jpg            gallery picture (a screenshot of the game)
  data/game.json      title, minutes, players, how-to-play text and keys
  data/rules.json     the game's numbers: items, upgrades, levels
shared/               code every game uses
  style.css           UI kit F (colours, slabs, keycaps, buttons, HUD)
  shell.js            runs a game: getting ready → countdown → match → results, pause, idle timeout
  input.js            keyboard mapping for players 1 and 2
  sfx.js              sound effects and music (synthesized, no files)
  ready.js            getting-ready screen (arcade screen 4)
  results.js          results screen (arcade screen 5)
  hud.js, pause.js, upgrade-pick.js   in-game kit components
  skins.js            game art style 굵은 선 (colours and how shapes are drawn)
  fx.js               particles, hit-stop, slow motion, cached layers
  track.js            a smooth closed race track (racing games)
  strikes.js          Helldivers-style arrow-code strikes
vendor/phaser.min.js  local copy of Phaser 3.90.0
vendor/fonts/         local copies of the three kit fonts
vendor/trystero/      local copy of Trystero, Nostr version (direct connections between computers)
CREDITS.md            every outside asset and its creator
```

### UI style
- **Chosen (2026-12-13): F · 스포츠 중계 (sports broadcast).** Every game and the arcade page share this one UI style.
- The design is kit F on the "2차: UI 키트" page of the team's design canvas: https://claude.ai/artifact/Jni7wFyP9jmPhvqfxoyAsW#page-kits
- Exact colours, fonts, shapes and components: `ui-style.md`.
- It covers the in-game HUD (slanted score bars, timer, key hints), player tags, buttons, notifications, the upgrade pick, the results screen and the pause menu.

### Arcade screens (2026-12-17)
1. **Start:** the title and a play button.
2. ~~Nickname~~: removed (user, 2026-12-23). Players are just 1P and 2P.
3. **Game gallery** (the game selection screen; "game gallery" is only our planning name, not shown on screen): game cards with a picture of the game and its title; below them, the run length on the left and the player count as person icons on the right. The screen has a sort feature.
4. **Getting ready:** how to play and joining, including connecting other computers for players 3–4.
5. **Results:** the winner and the match result (versus), or the game's own result (solo / co-op). No leaderboard. 계속 goes back to the game gallery.

Scores are recorded automatically; there is no separate score-entry screen. Designs: page "4차: 아케이드 화면" of the design canvas, in two colour versions; the version isn't chosen yet. The prototype uses version 1 (navy and yellow), because it matches `ui-style.md`.

Additions in the prototype (2026-12-22), to be approved by the team:
- **Changed 2026-12-23 (user):** no nicknames, no leaderboard and no saved scores. Player 2 joins on the getting-ready screen with `.` and leaves with `/`.
- Getting ready has the area for connecting other computers: type the same 4-digit 방 번호 (number keys, Backspace to erase) on each computer for the same game, and they join one room; each connected computer shows as a row with its players. No game uses players from other computers yet.
- After a game ends (results, or leaving from the pause menu), the arcade opens the game gallery with that game selected, not the start screen. Only the one-minute idle timeout goes back to the start screen.
- Esc on a game's getting-ready screen goes back to the game gallery (with that game selected), not the start screen (user, 2026-12-23).
- The game gallery has a back button (Esc). With more than 8 games it has pages; left/right at the edge of the grid turn the page.
- Screen text is Korean.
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
- **Removed (user, 2026-12-23):** no leaderboard, no nicknames and no saved scores. Each game shows only its own result on the results screen. (A Supabase leaderboard was built on 2026-12-23 and taken out the same day; it's in the git history.)

## Game lineup
The approved ideas in `game-options.md`. The build order is the order the user gives Claude Code.

### Prototype (2026-12-22)
Every approved idea has a prototype. Local play only (1–2 players on one keyboard); connecting computers comes later. Titles are working titles. Design notes for each game: `concepts/<folder>.md`.

| # | Idea | Folder | Players | Notes |
| --- | --- | --- | --- | --- |
| 1 | Upgrade Duel → **업그레이드 결투** | `upgrade-duel` | 2 | First to 5 (user, 2026-12-23); no spike trap; the loser picks an upgrade, the winner's round adds a trap. Hold fire to aim (up/down) along a shown arc, release to shoot; bullets fall in an arc, and bullets that meet cancel out, the stronger one breaking through (2026-12-23) |
| 2 | Rescue Team HQ → **구조대 본부** | `rescue-hq` | 1–2 | 3 days; beds and bandages, two-person lifts, wet dogs, fires; thrown items hit teammates |
| 3 | Expedition Crew → **탐험선 크루** | `expedition-crew` | 1–2 | Helm, two cannons (can hit your own hull), shield, repairs; 3 seas to a kraken |
| 4 | Guild Radio → **길드 무전** | `guild-radio` | 1–2 + radio | Needs a second monitor: `games/guild-radio/radio.html` shows the map; the tabs talk over BroadcastChannel |
| 5 | Hold the Drill → **드릴을 지켜라** | `hold-the-drill` | 1–2 | 8 waves, arrow-code strikes, friendly fire, drop pods, shuttle escape |
| 6 | The Group Project → **조별과제** | `group-project` | 1–2 | Stations overnight; secret selfish goals revealed at the end; 무임승차상 |
| 7 | Last Hit Raid → **막타 레이드** | `last-hit-raid` | 1–2 | 3 bosses; the last hit takes the treasure; the health bar hides below 25% |
| 8 | K-Drama Disaster → **K-드라마 촬영장** | `kdrama` | 1–2 | Actor and camera swap each scene; replay through the filmed frame, then the NG reel |
| 9 | Who Am I? → **누가 나야?** | `who-am-i` | 1–2 | 4 identical runners; control shuffles every 12 s |
| 10 | 커닝 Panic → **커닝 패닉** | `cheat-panic` | 1–2 | Teacher's two-zone sight cone, suspicion meter, paper balls |
| 11 | 배달 Rider Wars → **배달 라이더 워즈** | `delivery-wars` | 1–2 | One-screen city, star ratings, ram to steal orders |
| 12 | Friendly Fire Extraction → **아군 사격 탈출작전** | `ff-extraction` | 1–2 | Steal the vault, carry it to extraction, hold out for the shuttle |
| 13 | One Boat, Four Oars → **한배 탄 사이** | `one-boat` | 1–2 | One river to a waterfall, about 5 minutes |
| 14 | Tilt Island → **기우뚱 섬** | `tilt-island` | 1–2 | The island sails toward its heavy side; carry crates and the anchor |
| 15 | Cake Run → **케이크 배달** | `cake-run` | 1–2 | Two ends of one cake board; the stack sways and drops layers |
| 16 | Noodle Knights → **국수 기사단** | `noodle-knights` | 2 | Top-down sumo with springy giant weapons; 5 arenas |
| 17 | Rocket Office Chairs → **로켓 의자** | `rocket-chairs` | 2 | First to 5 ring-outs (user, 2026-12-23); stronger bumper knockback, and the spray pushes the rival (user, 2026-12-23); the roof collapses after 40 s |
| 18 | Escort the Idiot King → **바보 왕 호위대** | `idiot-king` | 1–2 | The king chases shiny things; shove, carry, throw; the worst guard is banished |
| 19 | 병맛 Olympics → **병맛 올림픽** | `silly-olympics` | 1–2 | 5 events and a medal ceremony |
| 20 | Dungeon Dive → **던전 다이브** | `dungeon-dive` | 1–2 | Sword combat, reward doors, 3 bosses, escape-or-deeper choice |
| 21 | Mystery Dungeon Rescue → **구조 던전** | `rescue-dungeon` | 1–2 | Turn-based, 5 floors, the lost squirrel on the last |
| 22 | Beat Dungeon | — | — | Deleted (user, 2026-12-23): it was remade as a versus rhythm game, then removed. It's in the git history if it's wanted again |
| 23 | Visitor-Built Dungeon → **방문자 던전** | `visitor-dungeon` | 1–2 | Build a room (path always kept open), raid other visitors' rooms; saved on the booth PC |
| 24 | Card Golf → **카드 골프** | `card-golf` | 1–2 | 9 holes, shot cards, slimes |
| 25 | Two-Seat Tanks → **2인승 탱크** | `two-seat-tank` | 1–2 | Co-op on one PC (see below); driver and gunner swap each stage |
| 26 | Last Place Builds → **꼴찌의 역습** | `last-place` | 2 | Kart race; the player behind drops obstacles in front of the leader |

**Changes from the plans, to be approved by the team** (details in each concept doc):
- **2인승 탱크** is co-op (2 players share one tank against fortresses), because 2v2 needs 4 players and there are no computer opponents. 2v2 can come with connected computers.
- **누가 나야?** has 2 players on 4 runners; runners nobody controls stand still (no computer racers).
- **병맛 올림픽**: the three-legged sprint needs 4 players, so it became a sack race with the same rhythm idea.
- **K-드라마 촬영장**: with 2 players the roles are actor and camera (they swap); the boom mic, dog and truck are scripted disasters. Solo: you run the camera.
- **조별과제**: solo has no useless computer teammates; you do the project alone with your own secret goal.
- Solo modes that the plan gave computer opponents (Upgrade Duel, Rocket Chairs, Noodle Knights, Last Place Builds, 커닝 Panic, Who Am I?) are 2-player only, or solo for points where the game allows it.

## Open questions
- [ ] When is the festival?
- [ ] How many team members can write code?
- [ ] How many computers and monitors will the booth have?
- [ ] How many games should the arcade launch with?
- [ ] Which relay server is the backup: Photon or Cloudflare?
- [x] Cloud leaderboards? No: the leaderboard and saved scores were removed (user, 2026-12-23). The Supabase project made for it is unused.
- [x] Which art style for the games? 굵은 선, after JindoBlu's "2 Player Games" (2026-12-22).
- [ ] Version 1 or 2 colours for the arcade screens? (The prototype uses version 1.)
- [ ] Keep "처음부터" (restart) in the pause menu? It lets a visitor replay, against "one run per visitor".
- [ ] Final Korean titles for the games.
- [ ] Which games make the launch lineup, and which booth computer runs which? (길드 무전 needs a PC with two monitors.)
- [x] Has the multiplayer connection been tried on the school network? Yes: it works (2026-12-07).
