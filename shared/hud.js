// In-game broadcast HUD (docs/ui-style.md "In-game HUD").
import { h, keycap, SHAPE } from './ui.js'

export class Hud {
  constructor(parent, title) {
    this.el = h('div', { class: 'layer hud' })
    this.el.append(h('div', { class: 'hud-tl' },
      h('span', { class: 'slab live' }, '● 생방송'),
      h('span', { class: 'slab gname bh' }, title)))
    parent.append(this.el)
    this.scores = {}
  }

  /** 1P | clock | 2P scoreboard for versus games. players: [{ slot, name }] */
  versus(players) {
    const [a, b] = players
    const side = (p, right) => {
      const sc = h('span', { class: 'sc num' }, '0')
      this.scores[p.slot] = sc
      const parts = [h('span', { class: 'nm' }, `${SHAPE[p.slot]} ${p.name}`), sc]
      return h('div', { class: `slab side p${p.slot}bg` }, ...(right ? parts.reverse() : parts))
    }
    this.clock = h('div', { class: 'slab clock' }, h('span', { class: 't num' }, ''), h('span', { class: 'sub' }, ''))
    this.el.append(h('div', { class: 'scoreboard' }, side(a, false), this.clock, side(b, true)))
  }

  /** Team scoreboard for co-op games: names | clock | team score. */
  team(players) {
    const names = h('div', { class: 'slab side', style: { background: 'var(--raised)', gap: '18px' } },
      ...players.map(p => h('span', { class: 'nm', style: { color: p.slot === 1 ? 'var(--p1-light)' : 'var(--p2-light)' } }, `${SHAPE[p.slot]} ${p.name}`)))
    const sc = h('span', { class: 'sc num' }, '0')
    this.scores.team = sc
    this.clock = h('div', { class: 'slab clock' }, h('span', { class: 't num' }, ''), h('span', { class: 'sub' }, ''))
    this.el.append(h('div', { class: 'scoreboard' }, names, this.clock,
      h('div', { class: 'slab side', style: { background: 'var(--yellow)', color: 'var(--bg)' } }, sc)))
  }

  setScore(key, value) {
    const el = this.scores[key]
    if (el) el.textContent = typeof value === 'number' ? value.toLocaleString('ko-KR') : value
  }

  setClock(time, sub = '') {
    if (!this.clock) return
    this.clock.children[0].textContent = time
    this.clock.children[1].textContent = sub
  }

  /** Big yellow number over a short word, e.g. popup('+1', '장외!'). */
  popup(big, word) {
    this.popEl?.remove()
    this.popEl = h('div', { class: 'popup show' },
      big ? h('div', { class: 'big num' }, big) : null,
      word ? h('div', { class: 'slab word bh' }, word) : null)
    this.el.append(this.popEl)
    const el = this.popEl
    setTimeout(() => el.remove(), 1700)
  }

  /** "다시보기" caption at the bottom left. */
  caption(text, ms = 3500) {
    this.capEl?.remove()
    this.capEl = h('div', { class: 'caption joined show' },
      h('span', { class: 'slab tag bh' }, '다시보기'),
      h('span', { class: 'slab txt' }, text))
    this.el.append(this.capEl)
    const el = this.capEl
    clearTimeout(this.capTimer)
    this.capTimer = setTimeout(() => el.remove(), ms)
  }

  /** Key hints at the top right, one strip per player. rows: [{ slot, items: [{ keys: ['E'], label: '분사' }] }] */
  keyHints(rows) {
    this.hintsEl?.remove()
    this.hintsEl = h('div', { class: 'keyhints' }, rows.map(r => h('div', { class: 'slab kh' },
      r.slot ? h('span', { class: 'who', style: { color: r.slot === 1 ? 'var(--p1-light)' : 'var(--p2-light)' } }, `${r.slot}P`) : null,
      r.items.map(it => h('span', { class: 'it' }, it.keys.map(k => keycap(k)), it.label)))))
    this.el.append(this.hintsEl)
  }

  /** Hearts under the scoreboard (e.g. the boat's hull). */
  hearts(n, max) {
    if (!this.heartsEl) {
      this.heartsEl = h('div', { class: 'slab hearts' })
      this.el.append(this.heartsEl)
    }
    this.heartsEl.replaceChildren(...Array.from({ length: max }, (_, i) => {
      const s = h('span', { class: i < n ? 'on' : 'off' })
      s.innerHTML = HEART
      return s
    }))
  }

  hide(on = true) { this.el.classList.toggle('hidden', on) }
  destroy() { this.el.remove() }
}

const HEART = '<svg viewBox="0 0 24 22" width="26" height="24" aria-hidden="true"><path d="M12 21 2.5 11.5A6 6 0 0 1 12 3.8a6 6 0 0 1 9.5 7.7z"/></svg>'

export const clockText = sec => {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
