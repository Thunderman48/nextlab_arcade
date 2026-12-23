# 케이크 배달 (Cake Run, option #15)

**References:** Moving Out (heavy items need two movers; carrying together is slow and needs coordination), 2 Player Games' simple top-down look.

## Core
- Top-down festival street, scrolling up to the stage. One delivery, about 2–3 minutes (map shortened 2026-12-23, user).
- 2 players: each holds one end of a rigid cake board. The cake sits in the middle, so it goes where both ends are pulled: walk in step or it twists and drags.
- **The cake starts huge and loses layers** (changed 2026-12-23, user): 20 layers (solo 14). Nothing adds layers; the goal is to arrive with as many as possible.
- **Wobble:** the layers lean with the cake's acceleration, and each layer is drawn further along the lean. A tall stack is top-heavy: it sways more and, past half the limit, starts tipping on its own. Past the limit, a layer slides off and splats. As layers fall the cake gets steadier.
- Hold action to grip: you move slower but the cake steadies faster.
- Bumping a wall only jolts the cake on a real impact, not while leaning on it.

## Course
A fixed run of sections (`data/rules.json` "course"); only their details are random:
- **Crowd:** wandering people, a puddle (slippery), a tent.
- **Gate:** tents from both sides leave a gap narrower than the board: turn it end-on (one player in front, one behind) to pass.
- **Spikes:** two rows of spike plates across the street, about 420 px apart so the cake can wait safely between them (was three rows 210 px apart, too close; 2026-12-23, user). They rise in a wave (red flash first); spikes under the cake knock a layer off, spikes under a carrier make them stumble.
- **Food trucks:** three lanes of trucks driving across; a hit shoves the cake sideways hard.
- **Kids:** kids dashing across, speed bumps.
- **Mix:** a gate, a spike row and a truck lane in a row before the stage.

## Points
Layers delivered × 100 + time bonus.
