# 꼴찌의 역습 (Last Place Builds, option #26)

**References:** Micro Machines and Super Sprint (fixed top-down view, chunky cars, twisty courses), notes on arcade kart handling (simple vector physics, grip that damps sideways sliding, steering that depends on speed).

## Core
- 2 players, top-down kart race on one fixed screen. 3 races, 6 laps each; most race wins takes the match.
- W gas, S brake/reverse, A/D steer. Grass slows you down; karts bump each other.
- **Builder:** the player behind fills a builder meter (faster the further behind). When it is full, press E: your kart stops for 4 seconds and a cursor appears on the road ahead of the leader. Steer the cursor with A/D and press E to drop up to 3 random obstacles. Then you drive again.
- Obstacles: 바나나 껍질 (spin out), 소 떼 (cows wander across), 교통 체증 (slow cars), 기름 (no grip), 고깔 (bounce away, slow you a little). They vanish after 20 s or when hit.

## Points
Race win = 1 on the scoreboard; leaderboard points = race wins × 250 + 50 per race finished.
No solo mode: the builder needs a rival (no computer players).
