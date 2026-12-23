# 비트 배틀 (Beat Battle, option #22)

**Changed 2026-12-23 (user):** option #22 was "Beat Dungeon" (a rhythm roguelike). The user decided it should be a **versus rhythm game**; the dungeon part is gone. Folder: `games/beat-battle/` (was `beat-dungeon`).

**References:** arrow-lane rhythm games (DDR, Friday Night Funkin'-style battles): notes scroll to a hit line and are judged on timing; combos reward streaks.

## Core
- 1P vs 2P on one keyboard, side by side: each has 4 lanes (← ↓ ↑ →; 1P A S W D, 2P the arrow keys). Both play the same chart to the same song, so it's fair.
- Timing: 완벽 (±60 ms), 좋아 (±130 ms), otherwise 놓침. Pressing with no note near breaks your combo.
- Points per hit grow with the combo.
- **Attacks (the versus part):** good hits fill your gauge. When it's full, press action (E / .) to hit the rival's lanes for 5 seconds with one of: 뒤집기 (their lanes swap left-right), 안개 (fog hides the top of their lanes), 가속 (their notes scroll faster), 흔들기 (their lanes wobble).
- A tug-of-war bar in the middle shows who's ahead.
- 3 songs, faster each time (100 → 122 → 144 BPM). The higher score wins the song; most songs won wins the match (total score breaks a tie).
- **Solo:** one panel in the middle; a full gauge gives 피버 (double points for 6 s). Score and accuracy grade.

## Points
Leaderboard points = total score ÷ 20.
