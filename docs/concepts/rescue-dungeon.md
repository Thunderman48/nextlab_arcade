# 구조 던전 (Mystery Dungeon Rescue, option #21)

**References:** Pokémon Mystery Dungeon: Rescue Team (rescue missions: reach a floor and find the client; turn-based battles on the map itself, no separate battle screen; small parties; beginner-friendly "roguelite" feel), Rogue.

## Core
- Grid dungeon, every step is a turn: you move, then the dungeon moves. 5 floors, each one screen of rooms and corridors with stairs.
- 1P leads, 2P is the partner (their own turns). With 2 players, a turn resolves when both have chosen, or 1.2 s after the first press, so nobody waits long.
- Walk into an enemy to attack. Action eats a berry (+8 HP). Special throws a bomb seed in the direction you face (hits everything in its blast).
- Enemies: 벌레 (weak), 새 (fast: moves twice), 바위골렘 (tough), more each floor. Level up every 3 kills (+HP, +attack).
- On floor 5 the lost 아기 다람쥐 waits. Reach them and the rescue badge warps everyone home.
- Both down = mission failed. Fast animations keep it lively.

## Points
Floors × 100, kills × 15, items found × 20, rescue 600.
