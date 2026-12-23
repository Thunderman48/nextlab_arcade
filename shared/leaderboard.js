// Total arcade points per nickname, shared by every game.
// With a Supabase project set in cloud-config.js, every booth computer shares one board. Scores are
// always saved on this computer first and sent when the internet works, so nothing is lost offline.
// Without one, the board is this computer's only.
import { local } from './storage.js'
import { h } from './ui.js'
import { cloud } from './cloud.js'

const KEY = 'nextlab.leaderboard.v1' // this computer's totals { [nickname]: points }
const CACHE = 'nextlab.cloudBoard.v1' // the last board read from the cloud [{ name, points }]
const QUEUE = 'nextlab.cloudQueue.v1' // scores not sent yet [{ name, points, game }]
export const BOARD_KEYS = [KEY, CACHE, QUEUE]
const CHANGED = 'nextlab-board'

export function ranking() {
  let totals
  if (cloud.enabled) {
    totals = Object.fromEntries(local.get(CACHE, []).map(r => [r.name, r.points]))
    for (const q of local.get(QUEUE, [])) totals[q.name] = (totals[q.name] || 0) + q.points
  } else totals = local.get(KEY, {})
  return Object.entries(totals)
    .map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, 'ko'))
}

const gameSlug = () => location.pathname.match(/games\/([\w-]+)/)?.[1] || ''

export function addPoints(name, points, game = gameSlug()) {
  // a player who scored 0 is still listed, so they can find themselves on the board
  if (!name || !(points >= 0)) return
  points = Math.min(20000, Math.round(points))
  const all = local.get(KEY, {})
  all[name] = (all[name] || 0) + points
  local.set(KEY, all)
  if (cloud.enabled) {
    local.set(QUEUE, [...local.get(QUEUE, []), { name, points, game }])
    sync()
  }
}

// Send waiting scores, then read the board. Safe to call often.
let busy = null
let lastRead = 0
export function sync() {
  if (!cloud.enabled) return Promise.resolve()
  if (busy) return busy
  busy = (async () => {
    const queue = local.get(QUEUE, [])
    if (queue.length) {
      await cloud.addScores(queue)
      // count them in the cached board until the next read, then drop them from the queue
      const cache = Object.fromEntries(local.get(CACHE, []).map(r => [r.name, r.points]))
      for (const q of queue) cache[q.name] = (cache[q.name] || 0) + q.points
      local.set(CACHE, Object.entries(cache).map(([name, points]) => ({ name, points })))
      local.set(QUEUE, local.get(QUEUE, []).slice(queue.length))
    }
    const board = await cloud.board()
    if (Array.isArray(board)) local.set(CACHE, board)
    lastRead = Date.now()
    dispatchEvent(new Event(CHANGED))
  })().catch(() => { /* offline: try again later */ }).finally(() => { busy = null })
  return busy
}
if (cloud.enabled) {
  addEventListener('online', () => sync())
  setInterval(() => { if (local.get(QUEUE, []).length) sync() }, 30000)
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
  // when fresh scores arrive from the cloud, redraw this board in place
  if (cloud.enabled) {
    const redraw = () => { removeEventListener(CHANGED, redraw); if (el.isConnected) el.replaceWith(boardElement({ rows, highlight, titleClass })) }
    addEventListener(CHANGED, redraw)
    if (Date.now() - lastRead > 10000) sync()
  }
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
