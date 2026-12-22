// Getting-ready screen (arcade screen 4): how to play, and joining. Design: A1Ready on the design canvas.
import { h, ptag, button, keycap, people, minutesEl, SHAPE } from './ui.js'
import { input } from './input.js'
import { sfx } from './sfx.js'
import { askNickname } from './nickname.js'
import { getPlayers, setPlayer } from './session.js'

const CROWN = '<svg viewBox="0 0 24 18" width="24" height="18" aria-hidden="true"><path fill="currentColor" d="M2 16h20v2H2zM2 14 0 3l6 5 6-8 6 8 6-5-2 11z"/></svg>'
const crown = (color = '#ffd400') => { const s = h('span', { class: 'crown', style: { color, display: 'inline-flex' } }); s.innerHTML = CROWN; return s }

const CSS = `
.ready .title { position: absolute; left: 44px; top: 30px; display: flex; align-items: stretch; height: 80px; }
.ready .title h1 { margin: 0; background: var(--yellow); color: var(--bg); font-size: 64px; font-weight: 400; padding: 0 44px; display: flex; align-items: center; }
.ready .title .meta { background: var(--raised); margin-left: 8px; padding: 0 30px; display: flex; align-items: center; font-size: 30px; }
.ready .info { position: absolute; left: 44px; top: 160px; width: 600px; background: var(--panel); padding: 28px 30px 30px; }
.ready .tag { font-weight: 700; font-size: 25px; line-height: 1.45; margin: 0 0 18px; white-space: pre-line; }
.ready .rule { display: flex; align-items: center; gap: 16px; font-weight: 700; font-size: 21px; margin: 10px 0; }
.ready .rule .ic { width: 42px; height: 34px; background: var(--raised); color: var(--yellow); display: flex; align-items: center; justify-content: center; font-size: 18px; flex: none; }
.ready .rule b { color: var(--yellow); font-weight: 700; }
.ready hr { border: 0; border-top: 3px solid var(--raised); margin: 22px 0 18px; }
.ready .ctl { display: flex; align-items: center; gap: 12px; margin: 12px 0; flex-wrap: wrap; }
.ready .ctl .ptag { font-size: 18px; padding: 5px 20px; min-width: 86px; justify-content: center; }
.ready .ctl .lb { font-family: 'Black Han Sans'; font-size: 18px; color: var(--text2); margin-left: 10px; }
.ready .room { position: absolute; left: 672px; top: 160px; width: 564px; display: flex; flex-direction: column; gap: 12px; }
.ready .room .rname { align-self: flex-start; background: var(--raised); padding: 10px 34px; font-size: 24px; display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.ready .slot { display: flex; align-items: stretch; height: 60px; cursor: default; }
.ready .slot .ptag { width: 76px; justify-content: center; padding: 0; font-size: 18px; }
.ready .slot .who { flex: 1; margin-left: -6px; background: var(--panel); display: flex; align-items: center; gap: 12px; padding: 0 28px; font-family: 'Black Han Sans'; font-size: 22px; }
.ready .slot.filled .who { background: #fff; color: var(--bg); }
.ready .slot.open { cursor: pointer; }
.ready .slot .who .end { margin-left: auto; display: flex; align-items: center; gap: 10px; font-size: 18px; color: var(--muted); }
.ready .foot-l { position: absolute; left: 44px; bottom: 32px; }
.ready .foot-r { position: absolute; right: 44px; bottom: 30px; }
.ready .foot-r .btn { font-size: 34px; padding: 18px 40px; }
`

/**
 * Show the ready screen. meta: the game's data/game.json. Resolves with the players
 * [{ slot, name }] when 시작 is pressed. onBack: called for 뒤로 (go to the arcade).
 */
export function showReady(parent, meta, { onBack }) {
  if (!document.getElementById('ready-css')) document.head.append(h('style', { id: 'ready-css' }, CSS))
  const [minP, maxP] = meta.players
  const scr = h('div', { class: 'screen ready' })
  parent.append(scr)
  let busy = false // a nickname pop-up is open

  return new Promise(resolve => {
    const names = () => Object.fromEntries(getPlayers().filter(p => p.slot <= maxP).map(p => [p.slot, p.name]))

    async function ensure1P() {
      if (names()[1]) return true
      busy = true
      const n = await askNickname(scr, 1, { taken: Object.values(names()) })
      busy = false
      if (!n) { onBack(); return false }
      setPlayer(1, n)
      return true
    }

    async function join(slot) {
      if (busy || slot > maxP || names()[slot]) return
      busy = true
      const n = await askNickname(scr, slot, { taken: Object.values(names()) })
      busy = false
      if (n) { setPlayer(slot, n); sfx.join() }
      render()
    }
    function leave(slot) {
      if (busy || !names()[slot]) return
      setPlayer(slot, null)
      sfx.back()
      render()
    }
    function start() {
      if (busy || Object.keys(names()).length < minP) { sfx.deny(); return }
      sfx.select()
      off()
      scr.remove()
      resolve(getPlayers().filter(p => p.slot <= maxP))
    }

    function render() {
      const n = names()
      const count = Object.keys(n).length
      const controls = meta.controls[String(Math.max(count, minP))] || meta.controls[String(maxP)]
      scr.replaceChildren(
        h('div', { class: 'title' },
          h('h1', { class: 'slab bh' }, meta.title),
          h('div', { class: 'slab meta' }, minutesEl(meta.minutes, 34)),
          h('div', { class: 'slab meta' }, people(maxP, { size: 26, min: minP }))),
        h('div', { class: 'info' },
          h('p', { class: 'tag' }, meta.tagline),
          meta.rules.map(r => h('div', { class: 'rule' }, h('span', { class: 'slab ic num' }, r.icon), h('span', {}, ...richText(r.text)))),
          h('hr'),
          controls.map(row => h('div', { class: 'ctl' }, ptag(row.slot),
            row.items.map(it => [h('span', { class: 'lb' }, it.label), it.keys.map(k => keycap(k))])))),
        h('div', { class: 'room' },
          h('div', { class: 'slab rname bh' }, crown(), `${n[1] || '1P'}의 방`),
          [1, 2, 3, 4].filter(s => s <= maxP).map(s => slotRow(s, n[s]))),
        h('div', { class: 'foot-l' }, button('뒤로', 'Esc', 'secondary', () => { sfx.back(); off(); onBack() })),
        h('div', { class: 'foot-r' }, count >= minP
          ? button('시작', 'Enter', 'primary', start)
          : button(`${minP}P 기다리는 중…`, null, 'disabled')))
    }

    function slotRow(slot, name) {
      const who = h('span', { class: 'slab who' })
      if (name) {
        who.append(name)
        if (slot === 1) who.append(crown('#ffd400'))
        else who.append(h('span', { class: 'end' }, keycap('/', true), '나가기'))
      } else {
        who.append(keycap('.'), '참가')
      }
      const row = h('div', { class: `slot ${name ? 'filled' : 'open'}` }, ptag(slot), who)
      if (!name && slot === 2) row.addEventListener('click', () => join(2))
      return row
    }

    const off = input.onPress(code => {
      if (busy) return
      if (code === 'Period') join(2)
      else if (code === 'Slash') leave(2)
      else if (code === 'Enter') start()
      else if (code === 'Escape') { sfx.back(); off(); onBack() }
    })

    render()
    ensure1P().then(ok => ok && render())
  })
}

// "먼저 **10점** 내면 승리" → text with the **bold** parts in yellow.
function richText(text) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? h('b', {}, part) : part))
}

export { SHAPE }
