// Total arcade points per nickname, shared by every game.
// Saved on this computer (localStorage) until the cloud leaderboard service is chosen.
import { local } from './storage.js'
import { h } from './ui.js'

const KEY = 'nextlab.leaderboard.v1' // { [nickname]: points }

export function ranking() {
  return Object.entries(local.get(KEY, {}))
    .map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'ko'))
}

export function addPoints(name, points) {
  // a player who scored 0 is still listed, so they can find themselves on the board
  if (!name || !(points >= 0)) return
  const all = local.get(KEY, {})
  all[name] = (all[name] || 0) + Math.round(points)
  local.set(KEY, all)
}

const fmt = n => n.toLocaleString('ko-KR')

/**
 * The leaderboard list: title slab and up to `rows` rows.
 * highlight: [{ name, slot, gain }] rows to colour as this run's players. A highlighted
 * player below the visible rows still gets their own row, with their real rank.
 */
export function boardElement({ rows = 8, highlight = [], titleClass = '' } = {}) {
  const list = ranking()
  const mine = new Map(highlight.map(p => [p.name, p]))
  const rankOf = name => list.findIndex(r => r.name === name)
  const below = highlight.filter(p => rankOf(p.name) >= rows).sort((a, b) => rankOf(a.name) - rankOf(b.name))
  const topCount = below.length ? rows - below.length - 1 : rows
  const shown = list.slice(0, topCount).map((r, i) => ({ ...r, rank: i + 1 }))
  if (below.length) shown.push({ gap: true }, ...below.map(p => ({ ...list[rankOf(p.name)], rank: rankOf(p.name) + 1 })))

  const el = h('div', { class: 'board' }, h('h2', { class: `slab bh ${titleClass}` }, '순위'))
  for (let i = 0; i < rows; i++) {
    const r = shown[i]
    if (r?.gap) { el.append(h('div', { class: 'brow gap' }, '⋮')); continue }
    const p = r && mine.get(r.name)
    const rankClass = r ? (r.rank <= 3 ? `r${r.rank}` : '') : ''
    el.append(h('div', { class: `brow${p ? ` me p${p.slot}` : ''}` },
      h('span', { class: `slab rank num ${rankClass}` }, r ? String(r.rank) : ''),
      h('span', { class: 'slab who' },
        h('span', {}, r ? r.name : ''),
        r ? h('span', { class: 'pts num' }, fmt(r.points), p?.gain ? h('span', { class: 'gain' }, `+${fmt(p.gain)}`) : '') : '')))
  }
  return el
}
