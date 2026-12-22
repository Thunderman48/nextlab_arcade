// Results screen (arcade screen 5). Designs: A1ResultMulti and A1ResultSolo on the design canvas.
import { h, button, SHAPE } from './ui.js'
import { input } from './input.js'
import { sfx, stopMusic } from './sfx.js'
import { addPoints, boardElement } from './leaderboard.js'

const CSS = `
.results .left { position: absolute; left: 0; top: 96px; display: flex; flex-direction: column; align-items: flex-start; gap: 18px; }
.results .banner { background: var(--yellow); color: var(--bg); font-size: 64px; padding: 6px 60px 6px 58px; margin-left: -14px; }
.results .winner { display: flex; align-items: stretch; height: 100px; margin-left: -14px; }
.results .winner .nm { font-size: 54px; padding: 0 50px 0 64px; display: flex; align-items: center; gap: 18px; color: #fff; max-width: 560px; white-space: nowrap; }
.results .winner .sc { background: #fff; color: var(--bg); font-size: 70px; padding: 0 34px; display: flex; align-items: center; margin-left: 8px; }
.results .other { display: flex; align-items: stretch; height: 56px; margin-left: 56px; }
.results .other .nm { font-size: 30px; padding: 0 30px; display: flex; align-items: center; gap: 12px; color: #fff; white-space: nowrap; }
.results .other .sc { background: var(--raised); font-size: 40px; padding: 0 22px; display: flex; align-items: center; margin-left: 8px; }
.results .solo-tags { display: flex; gap: 10px; margin-top: 24px; }
.results .solo-tags .nm { font-size: 40px; padding: 12px 54px 12px 60px; margin-left: -14px; color: #fff; white-space: nowrap; }
.results .gainbig { display: flex; align-items: baseline; gap: 12px; margin-left: 60px; }
.results .gainbig .n { font-size: 170px; color: var(--yellow); text-shadow: 8px 8px 0 #000; line-height: 1; }
.results .gainbig .u { font-family: 'Black Han Sans'; font-size: 40px; }
.results .score-line { margin-left: 64px; font-family: 'Black Han Sans'; font-size: 28px; color: var(--text2); display: flex; gap: 14px; align-items: baseline; }
.results .score-line .num { font-size: 40px; color: #fff; }
.results .board { position: absolute; right: 48px; top: 56px; width: 400px; }
.results .board h2 { background: var(--raised); color: #fff; }
.results .foot { position: absolute; left: 56px; bottom: 56px; }
`

/**
 * mode 'versus': players ranked by score, the first one wins.
 * mode 'team':  everyone gets the same points (co-op).
 * players: [{ slot, name, score, points }]. score is the game's own number; points go on the leaderboard.
 * headline: optional banner text (e.g. '도착!' or '침몰…'). lowerWins: the smallest score wins (golf).
 */
export function showResults(parent, { mode, players, headline, scoreLabel, lowerWins, onContinue }) {
  if (!document.getElementById('results-css')) document.head.append(h('style', { id: 'results-css' }, CSS))
  stopMusic()
  for (const p of players) addPoints(p.name, p.points)

  const scr = h('div', { class: 'screen results' })
  const left = h('div', { class: 'left' })
  const fmt = n => n.toLocaleString('ko-KR')

  if (mode === 'versus') {
    // lowerWins: golf-style, the smallest score wins
    const [w, ...rest] = [...players].sort((a, b) => lowerWins ? a.score - b.score : b.score - a.score)
    left.append(
      h('div', { class: 'slab banner bh' }, headline || '승리!'),
      h('div', { class: 'winner' },
        h('span', { class: `slab nm bh p${w.slot}bg` }, SHAPE[w.slot], w.name),
        h('span', { class: 'slab sc num' }, String(w.score))),
      ...rest.map(p => h('div', { class: 'other' },
        h('span', { class: `slab nm bh p${p.slot}bg` }, SHAPE[p.slot], p.name),
        h('span', { class: 'slab sc num' }, String(p.score)))))
    sfx.win()
  } else {
    left.append(
      headline ? h('div', { class: 'slab banner bh' }, headline) : null,
      h('div', { class: 'solo-tags' }, players.map(p => h('span', { class: `slab nm bh p${p.slot}bg` }, `${SHAPE[p.slot]} ${p.name}`))),
      h('div', { class: 'gainbig' }, h('span', { class: 'n num' }, `+${fmt(players[0].points)}`), h('span', { class: 'u' }, '점')),
      scoreLabel ? h('div', { class: 'score-line' }, scoreLabel) : null)
    sfx.point()
  }

  const go = () => { off(); sfx.select(); onContinue() }
  scr.append(left,
    boardElement({ highlight: players.map(p => ({ name: p.name, slot: p.slot, gain: p.points })) }),
    h('div', { class: 'foot' }, button('계속', 'Enter', 'primary', go)))
  parent.append(scr)

  // Ignore keys for a moment so a button mashed at the end of the match doesn't skip this screen.
  let ready = false
  setTimeout(() => { ready = true }, 1500)
  const off = input.onPress(code => { if (ready && code === 'Enter') go() })
  return scr
}
