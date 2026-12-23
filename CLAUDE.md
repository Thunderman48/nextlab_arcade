# nextlab_arcade

A browser arcade of small games for our school club's festival booth. One arcade page links to several small games. Visitors pick a game, play one complete run or match (about 10–15 minutes), and leave.

Planning happens in a separate Claude chat; the plans are saved in `docs/`. **Read `docs/` before building anything.** If the code and the docs disagree, the docs win; ask before changing a planned decision, and update the docs when a decision changes.

## Planning docs
- `docs/arcade-plan.md`: how the arcade is put together, booth setup, game lineup, open questions
- `docs/direction.md`: the style the team likes and the rules every game follows
- `docs/game-options.md`: every approved game idea, numbered 1–26
- `docs/concepts/`: short design docs for individual games (one per prototype)
- `docs/research/`: research notes behind decisions
- `docs/ui-style.md`: exact colours, fonts, shapes and components of the UI style

## Rules for every game
- One run or match per visitor, about 10–15 minutes, with a clear ending screen. No replaying needed.
- Real-time action that feels like a video game, not a board game on a screen.
- Simple controls. Up to 2 players per computer, sharing one keyboard. No gamepads.
- Games for 3 or more players need several computers, connected directly with WebRTC (Trystero), with an online relay server as the backup. See `docs/arcade-plan.md`.
- Solo play wherever the design allows.
- No computer-controlled players (CPUs or bots) in any game, solo modes included.
- Korean is the main language on screen; prefer icons over text.
- **No small filler text.** Show only the text a real game shows: titles, names, scores, timers, button labels and key prompts. No captions, section labels, hints or explanations the player doesn't need. Lots of small text makes a game look AI-made. When in doubt, leave it out.
- Every game uses the same UI style: F · 스포츠 중계 (sports broadcast). Build it from `docs/ui-style.md`.

## Tech rules
- Static site on GitHub Pages: no server, no build step, no package manager needed to run it.
- Phaser 3 and plain JavaScript (ES modules). Keep a local copy of Phaser in `vendor/`; don't load it from a CDN, because booth Wi-Fi may be unreliable.
- Each game lives in its own folder, `games/<slug>/`, with its own `index.html`, and runs on its own.
- Shared code lives in `shared/`: input (keyboard mapping for players 1 and 2), sound effects, the results screen, and the leaderboard.
- Cloud leaderboards use Supabase (`shared/cloud.js`, project keys in `shared/cloud-config.js`; see `docs/arcade-plan.md`). Scores are always saved in `localStorage` first (wrapped in try/catch) and queued, so they survive when the internet is down.
- Game data (items, upgrades, levels) goes in JSON files inside the game's folder.
- All art and sound is original or CC0. List every outside asset and its creator in `CREDITS.md`. Never draw characters owned by others.
- Sound and music are arcade-themed; how to make them is up to Claude Code.
- Every game has a "back to arcade" button and returns to the arcade page after a minute without input.
