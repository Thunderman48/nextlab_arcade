// Getting-ready screen (arcade screen 4): how to play, joining on this keyboard, and connecting other computers.
// Design: A1Ready on the design canvas.
import { h, ptag, button, keycap, people, minutesEl, SHAPE } from './ui.js'
import { input } from './input.js'
import { sfx } from './sfx.js'

const MONITOR = '<svg viewBox="0 0 24 20" width="26" height="22" aria-hidden="true"><path fill="currentColor" d="M1 1h22v14H1zM3 3v10h18V3zM8 17h8v2H8z"/></svg>'
const monitor = () => { const s = h('span', { style: { display: 'inline-flex' } }); s.innerHTML = MONITOR; return s }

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
.ready .room .code { display: flex; align-items: center; gap: 14px; margin: 18px 0 4px; }
.ready .room .code .lbl { background: var(--raised); padding: 10px 26px; font-size: 24px; display: flex; align-items: center; gap: 10px; }
.ready .room .code .digit { width: 52px; height: 60px; background: #fff; color: var(--bg); font-size: 40px; display: flex; align-items: center; justify-content: center; }
.ready .room .code .digit.empty { background: var(--panel); color: var(--muted); }
.ready .room .code .dot { width: 18px; height: 18px; border-radius: 50%; background: var(--muted); }
.ready .room .code .dot.wait { background: var(--yellow); animation: blink 1s steps(2) infinite; }
.ready .room .code .dot.on { background: #3ad07a; }
.ready .room .code .dot.bad { background: #e8202a; }
@keyframes blink { 50% { opacity: .25 } }
.ready .slot .pc { width: 76px; justify-content: center; padding: 0; background: var(--raised); color: #fff; display: flex; align-items: center; }
.ready .slot.open { cursor: pointer; }
.ready .slot .who .end { margin-left: auto; display: flex; align-items: center; gap: 10px; font-size: 18px; color: var(--muted); }
.ready .foot-l { position: absolute; left: 44px; bottom: 32px; }
.ready .foot-r { position: absolute; right: 44px; bottom: 30px; }
.ready .foot-r .btn { font-size: 34px; padding: 18px 40px; }
`

/**
 * Show the ready screen. meta: the game's data/game.json. Resolves with this keyboard's players
 * [{ slot, name }] when 시작 is pressed. onBack: called for 뒤로.
 * Other computers join by typing the same 4-digit room number (WebRTC through Trystero, see docs/arcade-plan.md).
 */
export function showReady(parent, meta, { onBack }) {
  if (!document.getElementById('ready-css')) document.head.append(h('style', { id: 'ready-css' }, CSS))
  const [minP, maxP] = meta.players
  const scr = h('div', { class: 'screen ready' })
  parent.append(scr)
  const slug = location.pathname.split('/').filter(Boolean).at(-1)
  let redraw = () => {}
  const net = new RoomLink(slug, () => redraw())
  let p2 = false // 2P joined on this keyboard

  return new Promise(resolve => {
    const count = () => (p2 && maxP >= 2 ? 2 : 1)
    function join() { if (maxP < 2 || p2) return; p2 = true; sfx.join(); net.setPlayers(count()); render() }
    function leave() { if (!p2) return; p2 = false; sfx.back(); net.setPlayers(count()); render() }
    function start() {
      if (count() < minP) { sfx.deny(); return }
      sfx.select()
      off(); net.leave(); scr.remove()
      resolve(Array.from({ length: count() }, (_, i) => ({ slot: i + 1, name: `${i + 1}P` })))
    }
    function back() { sfx.back(); off(); net.leave(); onBack() }

    function render() {
      const controls = meta.controls[String(Math.max(count(), minP))] || meta.controls[String(maxP)]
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
          [1, 2].filter(s => s <= maxP).map(s => slotRow(s)),
          codeRow(),
          net.peers().map(pc => pcRow(pc)),
          net.code.length === 4 && !net.peers().length ? waitRow() : null),
        h('div', { class: 'foot-l' }, button('뒤로', 'Esc', 'secondary', back)),
        h('div', { class: 'foot-r' }, count() >= minP
          ? button('시작', 'Enter', 'primary', start)
          : button(`${minP}P 기다리는 중…`, null, 'disabled')))
    }

    // this keyboard's players
    function slotRow(slot) {
      const inGame = slot === 1 || p2
      const who = h('span', { class: 'slab who' })
      // a joined player's row shows their movement keys
      const keys = slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→']
      if (slot === 1) who.append(...keys.map(k => keycap(k)))
      else if (inGame) who.append(...keys.map(k => keycap(k)), h('span', { class: 'end' }, keycap('/', true), '나가기'))
      else who.append(keycap('.'), '참가')
      const row = h('div', { class: `slot ${inGame ? 'filled' : 'open'}` }, ptag(slot), who)
      if (!inGame) row.addEventListener('click', join)
      return row
    }

    // the room number other computers type to join
    function codeRow() {
      const digits = Array.from({ length: 4 }, (_, i) => h('span', { class: `slab digit num${net.code[i] ? '' : ' empty'}` }, net.code[i] || '·'))
      const dot = h('span', { class: `dot ${net.status}` })
      return h('div', { class: 'code' }, h('span', { class: 'slab lbl bh' }, monitor(), '방 번호'), digits, dot)
    }
    function pcRow(pc) {
      return h('div', { class: 'slot filled' }, h('span', { class: 'slab pc' }, monitor()), h('span', { class: 'slab who' }, people(pc.players || 1, { size: 22, color: '#0f1630' })))
    }
    function waitRow() {
      return h('div', { class: 'slot open' }, h('span', { class: 'slab pc' }, monitor()), h('span', { class: 'slab who' }, net.status === 'bad' ? '연결 실패' : '다른 컴퓨터 기다리는 중…'))
    }

    const off = input.onPress(code => {
      const d = /^(?:Digit|Numpad)(\d)$/.exec(code)
      if (d) { net.type(d[1]); sfx.move(); render(); return }
      if (code === 'Backspace') { net.erase(); sfx.back(); render(); return }
      if (code === 'Period') join()
      else if (code === 'Slash') leave()
      else if (code === 'Enter') start()
      else if (code === 'Escape') back()
    })

    redraw = render
    render()
  })
}

// A room shared by computers that typed the same 4-digit number for the same game.
// Computers meet through public Nostr relays (Trystero), then talk directly over WebRTC.
class RoomLink {
  constructor(game, onChange) {
    this.game = game
    this.onChange = onChange
    this.code = ''
    this.status = 'idle' // idle | wait | on | bad
    this.room = null
    this.peerMap = new Map() // peerId → { players }
    this.players = 1
  }
  peers() { return [...this.peerMap.values()] }
  type(d) {
    if (this.code.length >= 4) { this.leave(); this.code = '' }
    this.code += d
    if (this.code.length === 4) this.join()
  }
  erase() { this.leave(); this.code = this.code.slice(0, -1); this.status = 'idle' }
  setPlayers(n) { this.players = n; this.hello?.({ players: n }) }
  async join() {
    this.status = 'wait'
    const code = this.code
    let lib
    try { lib = await import('../vendor/trystero/trystero-nostr.min.js') } catch { this.status = 'bad'; return this.onChange() }
    if (this.code !== code) return // typed something else meanwhile
    const room = lib.joinRoom({ appId: 'nextlab-arcade' }, `${this.game}-${code}`)
    this.room = room
    const act = room.makeAction('hello')
    // this Trystero build gives { send, onMessage } and calls back with { peerId }
    const send = act.send ?? act[0]
    const onMessage = act.onMessage ?? act[1]
    const idOf = x => (typeof x === 'string' ? x : x?.peerId)
    this.hello = data => send(data)
    onMessage((data, from) => { this.peerMap.set(idOf(from), { players: Math.max(1, Math.min(2, data?.players | 0)) }); this.status = 'on'; this.onChange() })
    room.onPeerJoin(p => { this.peerMap.set(idOf(p), { players: 1 }); this.status = 'on'; send({ players: this.players }); sfx.join(); this.onChange() })
    room.onPeerLeave(p => { this.peerMap.delete(idOf(p)); if (!this.peerMap.size) this.status = 'wait'; this.onChange() })
    room.onError?.(err => { if (err?.code === 'relay-failed' && !this.peerMap.size) { this.status = 'bad'; this.onChange() } })
    this.onChange()
  }
  leave() {
    try { this.room?.leave() } catch { /* already gone */ }
    this.room = null
    this.hello = null
    this.peerMap.clear()
    this.status = 'idle'
  }
}

// "먼저 **10점** 내면 승리" → text with the **bold** parts in yellow.
function richText(text) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? h('b', {}, part) : part))
}

