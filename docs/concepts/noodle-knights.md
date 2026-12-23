# 국수 기사단 (Noodle Knights, option #16)

**References:** Gang Beasts and Sumotori Dreams (wobbly physics where your own weight is the enemy), Striker Dummies (leverage: a full swing hits hardest, and can hit yourself), 2 Player Games' top-down Sumo.

## Core
- Top-down sumo on a small platform. Move, jump, swing. Fall off and the other knight scores. First to 5 (was 10; changed 2026-12-23, user).
- Knockback grows with how far along the weapon the hit lands, so the tip hits hardest; on 2026-12-23 (user) it went up about 10%, with a further 8% at the very tip.
- The weapon hangs off the knight on a spring, so it lags and wobbles behind every move ("noodle").
- Hold swing to wind the weapon back (you slow down); release to whip it round. Damage = how fast the weapon is moving where it hits × its weight.
- A big swing pulls its owner outward while it spins: swing near the edge and you can fling yourself off.
- Jump to hop over a swing (immune while in the air). Landing outside the platform still counts as a fall.
- Two swings that meet clang and bounce apart.

## Rounds
- Each round: random weapon for each knight and the next arena. 25 s, then the platform starts shrinking.
- Weapons: 바게트 (long, light), 언 생선 (heavy), 고깔 장대 (very long, heavy), 보행기 (short, huge knockback), 대파 (long, very light, fast), 뿅망치 (short, stuns).
- Arenas: 떡볶이 팬 (rice cakes block bodies), 버스 지붕 (the bus swerves and throws you sideways), 빙판 (slippery), 대형 선풍기 (wind that turns), 씨름판 (plain ring).

2 players only (no computer opponents).
