# Game Options

All 27 approved game ideas (#27 added by the user on 2026-12-24). **Deleted from the arcade 2026-12-23 and 2026-12-24 (user):** #2, #3, #4, #5, #6, #7, #8, #9, #10, #12, #14, #18, #19, #20, #21, #22, #23, #25, #26 (prototypes built and removed; they're in the git history). No game has been chosen for the arcade yet (see `arcade-plan.md`). The live, editable version of this list is the team's Claude Doc "Festival Booth Game: Genre Options".

Every option is one run or match of about 10–15 minutes.

**No computer-controlled players (decided 2026-12-17).** Where a description below says "Vs computer" or mentions computer teammates or opponents, that part is dropped. Solo modes are worked out again in each game's design doc.

Each computer has at most 2 players (one shared keyboard, no gamepads). Where a game lists 3–4 players, it needs more than one computer.

| # | Option | Genre mix | Solo play | Players per PC | Run length | Build effort |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Upgrade Duel | Arena shooter + upgrade cards | Vs computer | 2 (4 with 2v2) | 10 min | Medium |
| 2 | Rescue Team HQ | Base management + physics chaos | Weak | 1–4 | 8–10 min | Medium |
| 3 | Expedition Crew | Shared ship + route map | Fair | 2–4 | 10 min | High |
| 4 | Guild Radio | Dungeon crawl + talking puzzle | None | 2–4 | 5–8 min | Medium |
| 5 | Hold the Drill | Wave defense + combo strikes | Good | 1–4 | 12 min | High |
| 6 | 조별과제: The Group Project | Co-op tasks + secret selfish goals | Fair | 1–4 | 10 min | Medium |
| 7 | Last Hit Raid | Co-op boss fight + last-hit betrayal | Good | 1–4 | 10 min | Medium |
| 8 | K-Drama Disaster | Co-op timing + blooper replay | Fair | 1–4 | 10 min | High |
| 9 | Who Am I? | Racing + controller shuffle | Vs computer | 2–4 | 8 min | Low |
| 10 | 커닝 Panic | Stealth + sabotage race | Vs computer | 2–4 | 10 min | Medium |
| 11 | 배달 Rider Wars | Driving + order stealing | Fair | 2–4 | 10 min | High |
| 12 | Friendly Fire Extraction | Squad shooter + combo strikes | Fair | 1–4 | 10 min | High |
| 13 | One Boat, Four Oars | River run + one-button rowing | Good | 1–4 | 10 min | Low |
| 14 | Tilt Island | Journey + weight-balance physics | Fair | 1–4 | 10 min | Medium |
| 15 | Cake Run | Obstacle course + shared carrying | Fair | 1–4 | 10 min | Medium |
| 16 | Noodle Knights | Ragdoll sumo + giant silly weapons | Vs computer | 2–4 | 10 min | Medium |
| 17 | Rocket Office Chairs | Bumper cars + recoil movement | Vs computer | 2–4 | 8–10 min | Low |
| 18 | Escort the Idiot King | Escort mission + ragdoll physics | Fair | 1–4 | 10 min | Medium |
| 19 | 병맛 Olympics | Physics sports event series | Fair | 2–4 | 10 min | High |
| 20 | Dungeon Dive | Action roguelite + escape choice | Great | 1–2 | 10–15 min | High |
| 21 | Mystery Dungeon Rescue | Turn-based roguelike | Great | 1–2 | 12–15 min | High |
| 22 | Beat Dungeon | Rhythm + roguelike | Great | 1–2 | 10 min | Medium |
| 23 | Visitor-Built Dungeon | Level editor + dungeon raid | Good | 1–2 | 10 min | High |
| 24 | Card Golf | Mini golf + cards + monsters | Great | 1–4 | 10 min | Medium |
| 25 | Two-Seat Tanks | 2v2 tank battle + shared vehicle | Fair | 2–4 | 10 min | Medium |
| 26 | Last Place Builds | Kart racing + loser drops obstacles | Vs computer | 2–4 | 8 min | Medium |

---

## Versus

### 1. Upgrade Duel (inspired by ROUNDS)
Two players fight in a small side-view arena with guns and one-hit health bars. A round lasts 20–40 seconds. **The loser picks 1 of 3 upgrade cards**, so whoever is behind keeps getting stronger. First to 10 points wins, which takes about 10 minutes.

- **Upgrades:** bouncing bullets, homing shots, a double jump, a shield, explosions on hit, bigger but slower bullets. They stack into silly builds people love to watch.
- **Our twist:** the round winner adds one stage hazard (spikes, low gravity, a moving wall) instead of an upgrade. Leading gets harder, not just staying ahead.
- **Solo:** against a simple computer opponent. **Party:** 2v2.
- **Build plan:** movement and shooting first; then cards as a data file (about 30); then about 12 hand-made arenas.
- **Good:** 2 players per computer, so the line moves; comebacks are exciting to watch; it's a real action game.
- **Bad:** a big skill gap makes one-sided games; a good computer opponent takes real work.

## Party chaos
In these games the team is its own worst enemy: friendly fire, shared controls, physics that drag everyone down. Each serves 2–4 people per computer.

### 2. Rescue Team HQ (chaotic base management)
2–4 players run a rescue base for 3 "days": take jobs, carry items, heal clients. Items can be thrown, and they hit teammates. Heavy clients need two players carrying at once, each steering their own side.

- **Good:** biggest crowd draw; easy to learn.
- **Bad:** weak alone; closest to existing games (Overcooked).

### 3. Expedition Crew (crew one ship together)
2–4 players run the stations of one ship: steering, cannon, shield, repairs. Players bump each other off ladders, and a badly aimed cannon can hit your own hull. The ship crosses 3 sectors to a final boss in one run.

- **Good:** rare; chaos and real progress in one game.
- **Bad:** solo needs automatic stations; ship combat needs tuning.

### 4. Guild Radio (one player has the map)
Explorers walk a dark dungeon and see only nearby. The "radio" player at a second monitor sees the whole map and has to talk them through. The fun is the miscommunication: "YOUR other left!" Both screens run on one PC as two browser tabs.

- **Good:** very rare; huge laughs for people watching.
- **Bad:** needs 2 monitors; no solo mode.

### 5. Hold the Drill (Helldivers-style wave defense)
A top-down co-op shooter for 1–4 players. The team defends a drill through 10 waves of bugs, about 12 minutes. When the drill finishes, everyone runs for the escape shuttle, and anyone not aboard in 60 seconds is left behind.

- **Upgrades:** after each wave, each player picks 1 of 3 upgrades (weapons, turrets, armour). The team also votes on one drill upgrade.
- **Strikes:** air strikes, supply drops and turrets are called with quick arrow-key combos. A typo calls the wrong one.
- **The chaos:** friendly fire is always on. Turrets shoot whoever is in front of them. Fallen players return in a drop pod the team aims, which can land on a teammate.
- **Solo:** fewer bugs and one extra revive.
- **Build plan:** movement, shooting and one bug type first; then waves and the upgrade pick; then strikes; then more bug types and the escape.
- **Good:** easy to understand (shoot the bugs, protect the drill); the escape ending gives every run a dramatic finish.
- **Bad:** many bugs on screen need performance work; many enemy types and effects to make.

### 6. 조별과제: The Group Project (co-op with secret selfish goals)
A top-down co-op game for 2–4 players. It's the night before the deadline, and the clock runs from 9 PM to 9 AM in about 10 minutes. Do research on library computers, make slides, fight the jammed printer, and rehearse. But each player also secretly draws a selfish goal: nap 3 times, eat ramen, play games on the lab PC, or put only your name on the cover.

- **The ending:** the team grade, then everyone's secret goal is revealed, along with a "free rider" award.
- **Solo:** you and three useless computer teammates.
- **Good:** every Korean student will relate; the secret goals turn co-op into quiet betrayal.
- **Bad:** many small task types to build.

### 7. Last Hit Raid (co-op that turns into betrayal)
2–4 players fight giant bosses together, 3 bosses in about 10 minutes. The catch: **whoever lands the final hit takes all the treasure**. In the last phase the boss's health bar disappears, so everyone starts holding back, blocking, and "accidentally" stunning each other.

- **Solo:** a computer "friend" fights beside you and tries to steal every last hit.
- **Good:** teamwork falls apart on its own, with no extra rules; the end of every fight is tense.
- **Bad:** a 4-player boss fight must stay readable on one screen.

### 8. K-Drama Disaster (film it, then watch the bloopers)
The team films one K-drama episode in 6 short scenes. Actors hit their marks and press line prompts at the right moment, the boom-mic player keeps the mic out of the shot, and the camera player follows the action. Random disasters strike: rain machines, a dog on set, a slap that lands on the wrong person.

- **The ending:** the game plays back the finished episode and then a blooper reel of every mistake. The crowd watching gets the biggest laugh.
- **Solo:** you run the camera while computer actors mess up.
- **Good:** very original; the replay makes even a bad run worth it.
- **Bad:** recording and replaying every take takes careful code.

### 9. Who Am I? (shuffled-controller race)
4 identical characters race through an obstacle course. Every 20 seconds an alarm sounds and the controllers are shuffled at random, so you might suddenly be driving a rival. Everyone wiggles to find themselves, then runs again. First to finish 3 laps wins.

- **Solo:** against computer racers, with the same shuffles.
- **Good:** only move and jump; instant chaos; original.
- **Bad:** can feel unfair, so give a short glow on your new character after each shuffle.

### 10. 커닝 Panic (exam cheating race)
A competitive top-down classroom. A teacher patrols with a sight cone while players copy answers, pass notes, and sneak phone checks. Throw a paper ball to make the teacher look at a rival. Get caught and you sit on the detention bench for 20 seconds. 3 exam periods, about 10 minutes; the highest score wins.

- **Solo:** against computer classmates.
- **Good:** school humour everyone gets; sneaking and sabotage mixed together.
- **Bad:** the teacher's patrols must be readable, or getting caught feels random.

### 11. 배달 Rider Wars (delivery chaos)
A competitive top-down city during the lunch rush, about 10 minutes. Ride a scooter, grab orders, and steal rivals' orders. Crashes spill the soup and lower your rating. Customers ask for ridiculous things: "leave it on the 3rd-floor balcony", "it has to arrive still boiling". The best star rating wins.

- **Solo:** beat a target rating.
- **Good:** simple driving controls; Korean delivery culture gives easy jokes.
- **Bad:** a city map with traffic is a lot to build.

### 12. Friendly Fire Extraction (inspired by Helldivers)
A top-down squad shooter with friendly fire always on. Air strikes are called with quick arrow-key combos, and a typo drops the wrong one. Fallen players come back in a drop pod that can land on teammates. Grab the objective, which slows whoever carries it, and reach the extraction point within 10 minutes.

- **Solo:** works as a harder mission with fewer enemies.
- **Good:** chaotic and dramatic; the strike combos are fun to learn fast.
- **Bad:** many enemy types and effects to make.

### 13. One Boat, Four Oars (one-button rowing)
Each player controls one oar with a single button. The boat turns away from whichever side rows harder, so steering needs everyone in sync. One trip down a river, about 10 minutes: rocks, rapids, crocodiles, floating treasure, and a waterfall at the end. Docks along the way sell upgrades like a sail or a cannon.

- **Solo:** two buttons for two oars.
- **Good:** the simplest controls of any option; people watching will shout "LEFT!".
- **Bad:** may feel too simple for gamers, so route choices and treasure have to add depth.

### 14. Tilt Island (steer with your weight)
The team stands on a floating island that tilts toward wherever the players stand. The only controls are move and grab. Steering means everyone running to the right spot, while crates slide around and teammates fall off. Reach the far shore in about 10 minutes, collecting crates on the way. Every crate makes the island heavier.

- **Solo:** you steer alone, carrying a heavy anchor to shift the weight.
- **Good:** almost no controls to learn; the physics comedy needs no explaining.
- **Bad:** the tilt has to be easy to read, or it feels random.

### 15. Cake Run (carry it together)
2–4 players carry one tall, wobbly cake through a crowded festival to the stage. Each player holds one side, so the cake leans toward wherever the team pulls. Extra layers along the way add points but make it wobblier. One delivery, about 10 minutes.

- **Solo:** a smaller cake on a cart.
- **Good:** rules fit in one sentence; the tension is fun to watch.
- **Bad:** one main mechanic, so the route needs lots of variety.

### 16. Noodle Knights (giant-weapon sumo)
2–4 wobbly knights fight on a small platform, each holding a weapon far too heavy for them: a 3-metre baguette, a frozen fish, a traffic cone on a pole, a grandma's walker. Hold to wind up a swing; a big swing can spin you right off the edge too. The last one standing scores, and first to 10 points wins.

- **Between rounds:** weapons swap at random, and the arena gets sillier: a giant frying pan of tteokbokki, a bus roof on the move, an ice floor, a huge fan.
- **Solo:** against wobbly computer knights.
- **Good:** funny from the first swing; 3 buttons (move, jump, swing); 4 players per computer.
- **Bad:** ragdoll fighting must feel controllable enough that skill still matters.

### 17. Rocket Office Chairs (extinguisher bumper cars)
Each player sits on a school office chair whose only engine is a fire extinguisher. Aim and blast to fly backwards, slam into rivals, and push them off the school roof. The foam makes the floor slippery for everyone. Rounds last about 40 seconds; first to 10 points wins.

- **Pickups:** a bigger extinguisher, a leaf blower, a stack of textbooks for weight.
- **Solo:** against computer chairs, or a stunt course for the best time.
- **Good:** one-stick aim plus one button; the school theme gets laughs.
- **Bad:** only one way to move, so arena variety carries the match.

### 18. Escort the Idiot King (co-op)
The team guards a pompous, clumsy king who walks straight toward every danger: cliffs, bees, open manholes. Players can't control him. They shove him, carry him, or throw him over hazards, and he complains loudly the whole time. Get him to his coronation in about 10 minutes, with as much of his dignity as possible.

- **Twist:** the king holds a grudge. Whoever hurt him most is "banished" at the end, shown on a funny awards screen.
- **Solo:** one bodyguard and a slightly less clumsy king.
- **Good:** original; the team's own mistakes are the comedy.
- **Bad:** the king's wandering must look random but stay fair.

### 19. 병맛 Olympics (absurd sports, one medal table)
4 players compete in 5 short, ridiculous physics events: fish-slap boxing, office-chair curling, cabbage shot put, mop jousting and three-legged sprinting. About 10 minutes in total, with a medal ceremony at the end.

- **Solo:** go for the record in each event.
- **Good:** variety keeps everyone laughing; each event is easy to learn.
- **Bad:** closest to a party mini-game collection; 5 events means 5 small games to build.

### 25. Two-Seat Tanks (2v2, driver plus gunner)
Two teams of two, each sharing one tank: one player only drives, the other only aims and fires. Rounds are short; after each one, roles swap and both tanks get a random silly upgrade, like bouncing shells or ice-skate treads. First team to 10 points wins, about 10 minutes.

- **Solo:** drive and shoot alone against a computer tank.
- **Good:** 4 players per computer; team arguments are part of the fun.
- **Bad:** sits close to Upgrade Duel, so it could become a 2v2 mode of that game.

### 26. Last Place Builds (racing with revenge)
A top-down kart race over 3 tracks. Whoever is in last place stops driving for a few seconds and becomes the "builder": they drop obstacles in front of the leader, like banana peels, a herd of cows, or a Seoul traffic jam. Then they're back in the race. About 8 minutes.

- **Solo:** against computer karts and a computer builder.
- **Good:** the losing player always has the most fun power; comebacks are guaranteed.
- **Bad:** kart handling must feel good; Who Am I? is already an approved racer.

## Solo-first action
Each of these is one complete run of about 10–15 minutes, great alone, with a multiplayer mode on top.

### 20. Dungeon Dive (action roguelite with an escape choice)
Real-time fights room by room across 3 floors, picking a power-up after each room. After each floor: escape now with your score, or go deeper for more?

- **Multiplayer:** 2-player co-op, or two players racing on a split screen.
- **Good:** feels the most modern; the escape choice is tense for players and people watching.
- **Bad:** combat must feel great, which is the hardest polish job; beginners die fast.

### 21. Mystery Dungeon Rescue (turn-based roguelike)
A classic grid roguelike where every step is a turn, cut down to one 5-floor rescue mission. A client waits on the last floor, and the run ends when you bring them home.

- **Multiplayer:** a second player controls the partner character.
- **Good:** deep; PMD-style 8-direction sprites suit it exactly.
- **Bad:** slow for passers-by; hard to keep under 15 minutes.

### 22. Beat Dungeon (rhythm action roguelike)
**Deleted 2026-12-23 (user):** it was remade as a versus rhythm game, then removed from the arcade.

A grid dungeon where you move and attack on the beat. One run is 3 floors, each with its own song, and a boss whose attacks follow the music. The chiptune music can be generated in code.

- **Multiplayer:** 2 players on one keyboard, both on the beat.
- **Good:** rare genre; great to watch.
- **Bad:** hard for players with weak rhythm, so add a slower mode; keeping audio in sync in a browser takes care.

### 23. Visitor-Built Dungeon (build a room, raid everyone else's)
Each visit has two parts: build one trap room in 2 minutes, then raid a dungeon made of rooms earlier visitors built, in about 8 minutes. The dungeon grows all day, saved on the booth PC.

- **Multiplayer:** 2 players build together, then raid together.
- **Good:** made for a booth; people return to see whether anyone beat their room.
- **Bad:** a room editor is a lot of interface work; impossible rooms need automatic checks.

### 24. Card Golf (mini golf meets action)
Top-down mini golf where every shot is a card: power shot, curve, bounce, rewind. Monsters roam the course, and a well-aimed ball knocks them out. One round of 9 holes, picking a new card after each hole.

- **Multiplayer:** 2–4 players taking turns, which golf already does.
- **Good:** everyone knows golf; turn-based multiplayer is easy to build.
- **Bad:** ball physics must feel right; holes are designed by hand or built from pieces.

---

### 27. Keyboard Crawlers (first-person parry roguelike)
Added by the user on 2026-12-24. A solo, endless first-person corridor: each enemy attacks from one of four sides and has a weak spot on another. Press WASD to parry, then hit the weak spot; everything dies in one hit. Fast play fills a rampage gauge that heals. Enemies get faster, stronger and trickier the deeper you go; stacking items every few kills and a shop now and then. Looks like Vampire Crawlers (pixel art). See `concepts/keyboard-crawlers.md`.

- **Multiplayer:** none, solo only.
- **Good:** instantly readable (one enemy, four keys); short, tense runs; every run ends on its own.
- **Bad:** reaction-based, so the ramp has to be tuned for booth visitors.

---

## Assets and tech notes
- **Claude makes:** tiles, menus, icons, effects, simple pixel art, sound effects, and chiptune music generated in code. Claude won't draw characters owned by others.
- **Free packs:** Kenney's asset packs are free to use (CC0) and cover most genres here.
- **PMD sprites (optional):** 8 directions, fit top-down games. Fan-made ones need their creators credited. Pokémon belongs to Nintendo, so fan games online can be taken down; keep sprites swappable.
- **Two screens on one PC** (Guild Radio): two browser tabs can message each other with BroadcastChannel, no internet needed.
- **Online play:** possible with WebRTC, but school Wi-Fi often blocks it. Treat it as a bonus, not the plan.
