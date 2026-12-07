# Game Concept: Rescue Team HQ (working title)

**Status:** approved option 2 in `../game-options.md`; not yet chosen for the arcade lineup. A chaotic Overcooked-style co-op game, originally themed on Pokémon Mystery Dungeon rescue teams.

## Pitch
1–4 players run a rescue guild's base together. Jobs pour in and the team rushes to finish them before time runs out. Each run is 3 "days" with random rule changes and upgrades between days, ending in one big rescue.

## Target
- Run length: about 8–10 minutes (3 days × ~2.5 min, upgrade picks, finale)
- Players: 1–4 locally on one screen
- Platform: browser, hosted on GitHub Pages; booth PC plus USB gamepads

## Controls (whole game)
- Move
- Action: pick up, drop, use a station
- Special: the character's type ability

Keyboard fits 2 players (WASD + E/Q, arrows + . /). Gamepads allow 4.

## Core loop
1. A job card appears at the top of the screen, shown with **icons, not text**, so young kids and non-Korean speakers can play.
2. Players get items from stations, combine them, and deliver them.
3. Finishing faster gives more points; a job that times out costs a heart.
4. At the end of a day: score, then the team picks 1 of 3 upgrades, then the next day's random rule change is shown.

## Job types
- **Delivery:** get an item (and maybe combine it at the workbench), then take it to the mailbox.
- **Rescue:** a hurt client arrives. Carry them to a bed, feed them the right berry, then walk them to the exit.
- **Big client:** a heavy client needs **2 players to carry**, each steering their own side. This forces teamwork and makes a great moment for spectators.
- **Outlaw:** a wanted character runs around the base. Tackle it and drag it to the jail cell.

## Chaos (bad teamwork is the fun)
- Items can be thrown, and they hit teammates.
- Two-person carries pull in different directions.

## Character specials
- Fire: lights the cooking pot instantly
- Water: puts out fires
- Electric: powers the generator that runs machines
- Grass: grows berries at the farm patch
- Flying or Fast: dashes, can cross gaps

Choosing a team is a real decision, which is where players see the planning.

## Roguelite layer
- **Upgrades** (pick 1 of 3): carry faster, extra bed, a shelf that sorts itself, a shop, a longer timer, and so on.
- **Daily rule changes:** Rain (puddles slow you), Night (you can only see near your character), Earthquake (stations move mid-day), Guild Inspection (bonus jobs), Fire hazard (random fires).
- **Generated base layout:** stations are modules placed at random on a grid, with a check that every station can be reached. This removes most hand-made level design.

## Making solo play work
Solo players control 2 characters and switch between them with a button (as Overcooked does). Fewer jobs arrive at once.

## Booth features
- Leaderboard by team name, saved in the booth browser
- Guild rank titles at the end: Normal, Bronze, Silver, Gold, Master
- Day 1 doubles as the tutorial
- Kid-assist switch: slower jobs, no lost hearts
- Demo mode that plays on its own while nobody is playing
- Credits screen listing every asset creator

## Tech
- Phaser 3 with its simple built-in physics, plain JavaScript, no server
- Jobs, stations, upgrades and rule changes stored as JSON data files
- Browser Gamepad API for controllers
- PMD sprites are optional: 8 directions; pick species that have Walk, Idle, Attack, Hurt and Sleep animations. Other free asset packs work too.
- Claude makes the tiles, station art, item icons, effects, menus, and sound effects

## Milestones
1. **Prototype with colored squares:** 2 players, pick up and drop, 1 job type, timer. Test whether it's fun before making any art.
2. **Core:** all 4 job types, stations, specials, 4 gamepads.
3. **Roguelite:** days, upgrades, rule changes, generated layout.
4. **Polish and booth:** sprites, effects, sound, tutorial, leaderboard, demo mode, credits.

## Risks
- Chaos can upset young kids → kid-assist switch, icon-only jobs
- 4 players on one screen → the whole base must fit on screen without a camera
- Job speed must change with the number of players → balance tables per player count
- If Pokémon sprites are used, Pokémon is Nintendo's property → credit everything, make it free, and make the sprites easy to swap for original ones
