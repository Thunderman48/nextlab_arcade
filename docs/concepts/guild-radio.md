# 길드 무전 (Guild Radio, option #4)

**References:** Keep Talking and Nobody Explodes (the players who hold the information cannot see what the player acting sees; the fun is in the talking), We Were Here (asymmetric co-op where one player holds what the other needs).

## Setup (two screens on one PC)
- `games/guild-radio/` is the explorer screen (the keyboard, 1–2 explorers).
- `games/guild-radio/radio.html` is the radio screen for the second monitor. The booth can leave it open all day: it waits and shows each game when it starts. If it is not open when a game starts, the explorer screen shows **R: 무전 화면 열기**.
- The two tabs talk with BroadcastChannel, so no internet is needed.

## Core
- Explorers see only a small circle of light. The radio sees the whole floor: walls, the key, the exit, spike traps, ghosts and the explorers.
- Both screens show room coordinates (A–H, 1–5): explorers see the room they are in, the radio sees the grid, so "C3에서 오른쪽!" works.
- Explorer actions: 조명탄 (action, 3 per floor: a big light for 3 s) and 핑 (special: a ring on the radio map, "I'm here!").
- Each floor: find the key, then reach the exit. Spike traps hurt when stepped on; ghosts patrol corridors. Chests give points.
- 3 floors, 150 s each, 5 shared hearts. Running out of time or hearts ends the run.
- No solo mode: the radio needs a second person.

## Points
Floors × 300, chests × 50, hearts left × 40, seconds left × 2.
