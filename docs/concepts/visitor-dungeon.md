# 방문자 던전 (Visitor-Built Dungeon, option #23)

**References:** Super Mario Maker (creators must be able to clear their own level, so impossible levels never get in), simple tile-palette editors (place / erase tiles, save as data).

## Core
- **Build (2 min):** one trap room on a 16 × 8 grid, entrance on the left, exit on the right. 1–2 builders, each with their own cursor.
  Tools: 벽, 가시 (go up and down), 구멍 (fall = back to the entrance), 화살 (shoots along a line; place again to turn it), 슬라임. Each costs points from a budget of 30.
- **No impossible rooms:** a path check runs on every placement. A wall or pit that would block the way from entrance to exit is refused.
- **Raid (~5 rooms):** the newest rooms other visitors built (built-in rooms fill in when there aren't enough yet). Each room shows its builder and how many cleared it or failed.
- Action swings a stick (slimes take 2 hits), special dashes (safe from hits while dashing). Shared hearts: 8. Out of hearts = the raid ends.
- Rooms are saved on the booth computer (`localStorage`), so the dungeon grows all day. The plan's cloud leaderboard service could later share rooms between booth PCs.

## Points
Rooms cleared × 150, slimes × 20, hearts left × 30.
