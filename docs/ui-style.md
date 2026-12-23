# UI Style Spec: F · 스포츠 중계 (Sports Broadcast)

Every game and the arcade page use this style (chosen 2026-12-13). Everything here is taken from kit F on the design canvas: https://claude.ai/artifact/Jni7wFyP9jmPhvqfxoyAsW#page-kits

Names, scores and labels shown in the kit (철수, 영희, 바게트, "10점 선취" and so on) are placeholders. Each game's design doc sets its own words and rules.

## Text

**No small filler text.** Show only the text a real game shows: titles, names, scores, timers, button labels and key prompts. No captions, section labels, hints or explanations the player doesn't need. Lots of small text makes a game look AI-made. When in doubt, leave it out.

The small grey labels on the kit canvas ("버튼", "결과 화면" and so on) only name the parts of the kit. They are not part of the UI.

## Colours

| Role | Hex | Used for |
| --- | --- | --- |
| Background | `#0f1630` | Screen background, timer slab, text on yellow |
| Panel | `#1a2342` | Upgrade cards, pause panel, disabled button |
| Raised | `#24305a` | Secondary button, award chips, unselected card border |
| HUD backing | `#0f1630` at 85–92% opacity | Key hints drawn over the game |
| Text | `#ffffff` | Main text |
| Text, secondary | `#c9d1ea` | Descriptions, small timer label, 2nd place slab |
| Text, muted | `#8f9bc0` | Section labels, disabled button text |
| Accent yellow | `#ffd400` | Primary button, timer digits, pop-up numbers, selected card border, 1st place slab, pause title |
| Red | `#e8202a` | Warnings (lost hearts, danger) |
| Keycap edge | `#9aa6c4` | Bottom edge of keycaps |

### Players
Each player always has the same colour **and** shape, so players can be told apart without colour.

| Player | Colour | Shape | Text on it | Light version on dark backgrounds |
| --- | --- | --- | --- | --- |
| 1P | `#d4361f` | ● | white | `#ff8a73` |
| 2P | `#1f66e0` | ▲ | white | `#7fb0ff` |
| 3P | `#117a48` | ■ | white | not in kit |
| 4P | `#ffc400` | ◆ | `#0f1630` | not in kit |

## Fonts

| Font | Weights | Used for |
| --- | --- | --- |
| Black Han Sans | 400 | Player names, button labels, titles, card names, "장외!"-style labels |
| Barlow Condensed, italic | 600, 800 | Scores, timer, pop-up numbers, rank numbers, keycap letters |
| Gothic A1 | 500, 700 | Body text, captions, descriptions, small labels |

All three are free Google Fonts (SIL Open Font License). Keep local copies in the repo, as with Phaser, so the booth works without internet, and list them in `CREDITS.md`.

## Shapes

- **Slanted slab (parallelogram):** the main shape. Both ends slant by 14 px: `clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)`.
- **Joined slabs:** slabs that sit side by side overlap by 6 px (scoreboard, notification, results rows).
- **Plain rectangles:** upgrade cards and the pause panel. No rounded corners anywhere.
- **Keycap:** at least 34 × 34 px, white, navy text, 4 px `#9aa6c4` bottom edge. On a yellow button it flips to a navy keycap with white text and a black edge.

## Components

Sizes are as drawn in the kit, where the game view is 1040 × 585 px. Scale them with the screen.

### In-game HUD
The kit is a style reference, not a list of parts to copy. **Changed 2026-12-22 (user):** the LIVE tag, the game-name tag and the "다시보기" replay captions are removed. They were decoration with no link to the game. In-game, show only what the player uses.
- **Scoreboard (top centre):** 1P slab (shape, name, score) | navy timer slab (yellow time only) | 2P slab (score, name, shape). Scores are 40 px Barlow; names are 20 px Black Han Sans.
- **Pop-up (centre, when something happens):** a big yellow number (96 px Barlow) with a 5 px navy shadow, tilted −6°, above a yellow slab with a short word in navy.
- **Key hints (top right):** keycap + action, each on a HUD-backing strip, right-aligned. They fade out after the first few seconds of a match.

### Game art
The kit covers the menus and HUD. **Chosen 2026-12-22 (user): 굵은 선.** The art inside the games follows JindoBlu's "2 Player Games":
- thick dark outlines (`#1f2433`, 5 px) and flat, saturated colours;
- a lighter shine band on the top of objects and a soft dark shadow below;
- one bold background colour per game;
- very simple shapes with no faces. Players are told apart by colour and shape (1P ● red, 2P ▲ blue).

Colours and drawing helpers: `shared/skins.js`.

### Shared pieces
- **Player tags:** a slab in the player's colour with shape and "1P"–"4P".
- **Buttons:** slabs with the label on the left and a keycap on the right. Primary is yellow with navy text; secondary is `#24305a` with white text; disabled is `#1a2342` with `#8f9bc0` text and no keycap. Labels are 24 px Black Han Sans.
- **Notification:** a slab in the player's colour (shape + player) joined to a white slab with the message in navy.
- **Key guide:** one row per player, the player label in its light colour, then keycaps (1P: W A S D F G; 2P: ↑ ← ↓ → . /).

### Upgrade pick
Three panel cards side by side. Each has a number keycap, a name (22 px Black Han Sans) and a one-line description (14 px, `#c9d1ea`). The selected card has a 4 px yellow border; others have a 4 px `#24305a` border.

### Results
One row per player: a rank slab (1st yellow, 2nd `#c9d1ea`, navy number) joined to a bar in the player's colour with shape, name and score. Award chips sit below on `#24305a` slabs.

### Pause
A panel with a yellow title, then stacked buttons: continue (primary), restart and back to arcade (secondary).

## Not in the kit yet
Arcade screens outside a match (attract screen, game select, lobby, leaderboard and so on) aren't designed yet. They'll be added here once approved.
