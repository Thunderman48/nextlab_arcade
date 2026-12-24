# 키보드 크롤러즈 (Keyboard Crawlers, option #27)

A new idea from the user (2026-12-24): a solo, first-person, endless parry roguelike.

**References:** Vampire Crawlers (poncle, 2026) for the look: a first-person grid corridor ("blobber" view), chunky pixel art, gothic stone, blocky menacing enemies. Risk of Rain and PokéRogue for stacking items. Everything is original and drawn in code; nothing is taken from those games.

**Art-style exception:** this game uses pixel art, not the arcade's 굵은 선 style, because the user asked for this look. The getting-ready, pick and results screens stay in the arcade's UI kit (F · 스포츠 중계).

## Core
- 1 player, keys W A S D (F to choose on menus). The arrow keys also work.
- Enemies come one at a time down an endless corridor. Each one:
  1. **Winds up an attack** from one side (↑ overhead, ← → side swings, ↓ low sweep). A red box with an arrow shows the side, with a red timer bar. The first 3 enemies show the key letter instead of the arrow.
  2. **Parry** by pressing that direction before the bar runs out. Pressing any time counts (decided 2026-12-23, user: react before it lands). A wrong key, or too late, means you take the hit.
  3. Some enemies attack 2–3 times in a row (combos). After the last parry, the **weak spot** glows yellow on one of the other three sides, with a yellow timer bar.
  4. **Hit the weak spot** in time: a one-hit kill. Too slow: the enemy recovers and attacks again. The wrong side: it blocks and hits back (60% damage).
- **Rampage (폭주) gauge:** fast parries and kills fill it; it drains slowly and drops when you're hit. When full: heal 30% of max HP, then 7 s of rampage with slower enemies, double gold and a red screen edge.
- After being hit, the enemy's next attack is 20% slower, so one mistake doesn't snowball.

## Getting harder
- Each kill makes the wind-up and the weak-spot window about 2% shorter, down to a floor of 0.5 s (about a person's reaction time for four directions). Damage grows from 14 to 40 per hit (100 HP to start).
- Patterns unlock with depth: basic → 2-hit combo (4) → fast (8) → feint, where the first glow switches sides (12) → moving weak spot (16) → 3-hit combo (20) → combo with feints and a moving weak spot (32). Feints and moving weak spots get extra time so the switch can be read.
- Enemy looks change with depth: 해골 병사 → 녹슨 기사 (10) → 강철 기사 (22) → 그림자 괴물 (36) → 핏빛 기사 (52). Every 25th enemy is the boss 문지기: a 5-hit sequence with feints and a moving weak spot, worth 30 gold.
- Target: almost every run ends within 5–10 minutes (decided 2026-12-23, user: endless, steep ramp). A test bot reacting in 0.5 s and pressing a wrong key 6% of the time died at about 38 kills.

## Items and shop
- Every 5 kills: pick 1 of 3 items. Every 15 kills: a shop instead.
- Items stack, shown as icons with a count in the bottom-left corner:
  - 철갑 심장: max HP +20.
  - 흡혈 이빨: +4 HP per kill.
  - 집중의 눈: attacks 8% slower.
  - 약점 표시: weak spot shows 12% longer.
  - 분노의 뿔: rampage fills 25% faster.
  - 피의 갑옷: rampage heals 15% more.
  - 금화 주머니: gold +30%.
  - 두꺼운 가죽: damage taken −8%.
  - 가시 방패: 15% chance per stack that a parry stuns, doubling the weak-spot time.
  - 처형인의 도끼: a fast parry has a 10% chance to kill outright.
  - 불사조 깃털: revive once at 40% HP, up to 3.
- **Shop:** 3 items (price rises with each stack you own), heal +35 for 15 gold, reroll (5 gold, +5 each time), leave. A/D to choose, F to buy, S to leave.

## End
The run ends at death. Results: kills as the headline, score = kills × 100 + gold, and the gold and item count.

All numbers are in `games/keyboard-crawlers/data/rules.json`.
