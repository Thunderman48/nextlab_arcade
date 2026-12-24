// Results screen (arcade screen 5). Designs: A1ResultMulti and A1ResultSolo on the design canvas.
import { h, button, SHAPE } from './ui.js'
import { input } from './input.js'
import { sfx, stopMusic } from './sfx.js'

const CSS = `
.results .left { position: absolute; left: 0; right: 0; top: 150px; display: flex; flex-direction: column; align-items: center; gap: 18px; }
.results .left > * { margin-left: 0 !important; }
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
.results .score-line.big { font-size: 40px; color: #fff; margin-top: 30px; }
.results .foot { position: absolute; left: 0; right: 0; bottom: 56px; display: flex; justify-content: center; }
`

/**
 * mode 'versus': players ranked by score, the first one wins.
 * mode 'team':  played together (co-op or solo): the result is the headline and scoreLabel.
 * players: [{ slot, name, score }]. score is the game's own number (versus: round wins and the like).
 * headline: optional banner text (e.g. '도착!' or '침몰…'). lowerWins: the smallest score wins (golf).
 * unit: shown after the score (default '점' for team results, none for versus). A tie in versus shows 무승부.
 */
export function showResults(parent, { mode, players, headline, scoreLabel, lowerWins, unit, onContinue }) {
  if (!document.getElementById('results-css')) document.head.append(h('style', { id: 'results-css' }, CSS))
  stopMusic()

  const scr = h('div', { class: 'screen results' })
  const left = h('div', { class: 'left' })
  const add = (...els) => left.append(...els.flat().filter(Boolean)) // skips missing rows

  if (mode === 'versus') {
    // lowerWins: golf-style, the smallest score wins
    const [w, ...rest] = [...players].sort((a, b) => lowerWins ? a.score - b.score : b.score - a.score)
    const tie = rest.length > 0 && rest[0].score === w.score
    const sc = p => `${p.score}${unit ?? ''}`
    add(
      h('div', { class: 'slab banner bh' }, tie ? '무승부' : headline || '승리!'),
      // on a tie nobody gets the winner's row
      tie ? null : h('div', { class: 'winner' },
        h('span', { class: `slab nm bh p${w.slot}bg` }, SHAPE[w.slot], w.name),
        h('span', { class: 'slab sc num' }, sc(w))),
      ...(tie ? players : rest).map(p => h('div', { class: 'other' },
        h('span', { class: `slab nm bh p${p.slot}bg` }, SHAPE[p.slot], p.name),
        h('span', { class: 'slab sc num' }, sc(p)))))
    sfx.win()
  } else {
    add(
      headline ? h('div', { class: 'slab banner bh' }, headline) : null,
      h('div', { class: 'solo-tags' }, players.map(p => h('span', { class: `slab nm bh p${p.slot}bg` }, `${SHAPE[p.slot]} ${p.name}`))),
      // the game's own final score; it is not saved anywhere
      h('div', { class: 'gainbig' }, h('span', { class: 'n num' }, players[0].score.toLocaleString('ko-KR')), h('span', { class: 'u' }, unit ?? '점')),
      scoreLabel ? h('div', { class: 'score-line' }, scoreLabel) : null)
    sfx.point()
  }

  const go = () => { off(); sfx.select(); onContinue() }
  scr.append(left, h('div', { class: 'foot' }, button('계속', 'Enter', 'primary', go)))
  parent.append(scr)

  // Ignore keys for a moment so a button mashed at the end of the match doesn't skip this screen.
  let ready = false
  setTimeout(() => { ready = true }, 1500)
  // Esc also continues, and isn't held back: nobody mashes Esc during a match
  const off = input.onPress(code => { if (code === 'Escape' || (ready && code === 'Enter')) go() })
  return scr
}
