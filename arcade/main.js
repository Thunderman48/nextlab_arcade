// Arcade page: 1 start → 2 nickname → 3 game gallery → (game page: 4 ready, play, 5 results).
import { fitStage, fontsReady } from '../shared/stage.js'
import { h, button, keycap, people, minutesEl } from '../shared/ui.js'
import { input, menuKey } from '../shared/input.js'
import { sfx } from '../shared/sfx.js'
import { boardElement, BOARD_KEYS } from '../shared/leaderboard.js'
import { askNickname } from '../shared/nickname.js'
import { clearPlayers, setPlayer, getName } from '../shared/session.js'
import { watchIdle } from '../shared/idle.js'
import { local } from '../shared/storage.js'

const stage = fitStage()
let screenOff = null // unsubscribes the current screen's keys

function show(el, keys) {
  screenOff?.()
  screenOff = keys ? input.onPress(keys) : null
  stage.replaceChildren(el)
}

// ---------- 1 · start ----------
function startScreen() {
  clearPlayers()
  let busy = false
  const play = async () => {
    if (busy) return
    busy = true
    sfx.select()
    const name = await askNickname(stage, 1)
    busy = false
    if (!name) return
    setPlayer(1, name)
    galleryScreen()
  }
  show(h('div', { class: 'screen start' },
    h('div', { class: 'slab stripe1' }), h('div', { class: 'slab stripe2' }),
    h('div', { class: 'hero' },
      h('h1', { class: 'slab bh' }, '넥스트랩 오락실'),
      button('시작', 'Enter', 'primary', play)),
    boardElement()),
  code => { if (!busy && (code === 'Enter' || menuKey(code) === 'ok')) play() })
}

// ---------- 3 · game gallery ----------
const SORTS = [
  { key: 'players', label: '인원', fn: (a, b) => b.players[1] - a.players[1] || a.players[0] - b.players[0] || a.title.localeCompare(b.title, 'ko') },
  { key: 'time', label: '시간', fn: (a, b) => minOf(a) - minOf(b) || a.title.localeCompare(b.title, 'ko') },
  { key: 'name', label: '이름', fn: (a, b) => a.title.localeCompare(b.title, 'ko') }
]
const minOf = g => (Array.isArray(g.minutes) ? g.minutes[0] : g.minutes)
const PER_PAGE = 8
let games = []
let sortIndex = local.get('nextlab.gallerySort', 0)
let selected = 0

function galleryScreen() {
  const sorted = () => [...games].sort(SORTS[sortIndex].fn)
  let list = sorted()
  selected = Math.min(selected, list.length - 1)

  const open = g => {
    sfx.select()
    location.href = `games/${g.slug}/`
  }
  const back = () => { sfx.back(); selected = 0; startScreen() }

  const root = h('div', { class: 'screen gallery' })
  function render() {
    const page = Math.floor(selected / PER_PAGE)
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE))
    root.replaceChildren(
      h('h1', { class: 'slab bh' }, '게임 선택'),
      h('div', { class: 'sort' }, keycap('Q'), SORTS.map((s, i) =>
        h('button', { class: `slab chip bh${i === sortIndex ? ' on' : ''}`, onclick: () => setSort(i) }, s.label))),
      h('div', { class: 'grid' }, list.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE).map((g, j) => {
        const i = page * PER_PAGE + j
        return h('button', { class: `card${i === selected ? ' sel' : ''}`, onclick: () => open(g), onpointermove: e => hover(e, i) },
          h('img', { class: 'pic', src: `games/${g.slug}/card.jpg`, alt: '' }),
          h('span', { class: 'name bh' }, g.title),
          h('span', { class: 'meta' }, minutesEl(g.minutes), people(g.players[1], { min: g.players[0] })))
      })),
      h('div', { class: 'dots' }, pages > 1 ? Array.from({ length: pages }, (_, p) => h('span', { class: `slab${p === page ? ' on' : ''}` })) : []),
      h('div', { class: 'back' }, button('뒤로', 'Esc', 'secondary', back)))
  }
  // Hover selects a card only when a mouse really moves over it. Redrawing puts a new card under a resting
  // pointer (or under the last tap on a tablet), and that must not take the selection back from the keys.
  let lastX = null, lastY = null
  function hover(e, i) {
    if (e.pointerType !== 'mouse') return
    const moved = lastX != null && Math.hypot(e.clientX - lastX, e.clientY - lastY) > 3
    lastX = e.clientX; lastY = e.clientY
    if (!moved || selected === i) return
    selected = i
    render()
  }
  function setSort(i) {
    const current = list[selected]
    sortIndex = i
    local.set('nextlab.gallerySort', i)
    list = sorted()
    selected = Math.max(0, list.indexOf(current))
    sfx.move()
    render()
  }
  function move(dx, dy) {
    const col = selected % 4
    let next = selected
    // at the edge of the grid, left/right turn the page (same row)
    if (dx) next = col + dx < 0 ? selected - (PER_PAGE - 3) : col + dx > 3 ? selected + (PER_PAGE - 3) : selected + dx
    if (dy) next = selected + dy * 4
    if (next >= list.length && Math.floor(next / PER_PAGE) > Math.floor(selected / PER_PAGE) && Math.floor((list.length - 1) / PER_PAGE) > Math.floor(selected / PER_PAGE)) next = list.length - 1
    if (next < 0 || next >= list.length) return
    selected = next
    sfx.move()
    render()
  }

  render()
  show(root, code => {
    if (code === 'KeyQ') return setSort((sortIndex + 1) % SORTS.length)
    const k = menuKey(code)
    if (k === 'left') move(-1, 0)
    else if (k === 'right') move(1, 0)
    else if (k === 'up') move(0, -1)
    else if (k === 'down') move(0, 1)
    else if (k === 'ok') open(list[selected])
    else if (k === 'back') back()
  })
}

// Scores saved by a game in another tab of this browser show up on the start screen at once.
addEventListener('storage', e => {
  if (!BOARD_KEYS.includes(e.key)) return
  stage.querySelector('.start .board')?.replaceWith(boardElement())
})

// ---------- boot ----------
async function boot() {
  const [slugs] = await Promise.all([fetch('games.json').then(r => r.json()), fontsReady()])
  games = (await Promise.all(slugs.map(slug => fetch(`games/${slug}/data/game.json`).then(r => r.json()).then(m => ({ ...m, slug })).catch(() => null)))).filter(Boolean)
  // Coming back from a game ends that visitor's turn: the next visitor starts at the start screen.
  // Backing out of a game's getting-ready screen (#gallery=<slug>) returns to the gallery instead.
  const back = /^#gallery=([\w-]+)$/.exec(location.hash)
  history.replaceState(null, '', location.pathname)
  if (back && getName(1)) {
    selected = Math.max(0, [...games].sort(SORTS[sortIndex].fn).findIndex(g => g.slug === back[1]))
    galleryScreen()
  } else startScreen()
  watchIdle(() => { if (!stage.querySelector('.start') || stage.querySelector('.dim')) startScreen() })
}
boot()
