# 카드 골프 (Card Golf, option #24)

**References:** Cursed to Golf (Ace Cards that bend a shot: U-turns, rocket balls, mulligans; a timing meter for power), 2 Player Games' Minigolf (one screen, simple shapes).

## Core
- Top-down mini golf, 3 holes per round (was 9, then 5; changed 2026-12-24, user): always 첫 홀 first, then 2 drawn at random from 풍차 길, 연못과 풍차, 움직이는 벽 and 마지막 홀. 1–2 players taking turns. Both balls stay on the course and can knock each other.
- Left/right aim (slow at first, faster while held), action starts the power meter, action again shoots. Up/down choose a card from your hand; the plain shot is always free.
- Cards (used up when played): 강타, 왼쪽/오른쪽 커브 (bends the ball only until it first hits something, and for 1.6 s at most), 점프 샷 (flies over walls, water, windmills and sliding walls at first; a ball that lands on a wall is pushed off it), 자석, 폭탄 공 (pushes nearby balls), 유령 공 (through walls and every obstacle: windmills, sliding walls, bumpers and the other ball; it never stops inside a wall; 2026-12-24), 공짜 샷 (no stroke).
- Start with 2 cards; after each hole every player picks 1 of 3 new cards.
- **No monsters** (changed 2026-12-23, user). Made a little easier on 2026-12-24 (user): windmills turn about a quarter slower with thinner blades, and sliding walls move slower with a slightly bigger opening. Instead: 풍차 (windmills whose spinning blades knock the ball away, even a ball sitting still) and 움직이는 벽 (blocks sliding up and down across a gap). A ball knocked while its player is aiming stays that player's turn.
- Water: back to where you shot from, with no penalty stroke (changed 2026-12-23, user: a ball knocked in by the rival mustn't help the rival). Sand: the ball stops fast. Bumpers bounce hard.
- 8 strokes max per hole.

## Result
Strokes, fewer is better (changed 2026-12-24, user reported the points were wrong: the old 400-based points stopped at a minimum of 50, so most rounds showed the same 50점).
- 2 players: each player's total in 타; the fewer strokes win, and a tie shows 무승부.
- Solo: the total in 타 and the score against par (e.g. 파 8 with +3, or 파! when exactly on par).
- Every hole costs at least 1 stroke, so a 공짜 샷 into the cup or a ball knocked in before its owner shot can't make a 0-stroke hole.
