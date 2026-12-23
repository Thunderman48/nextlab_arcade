// Keyboard for players 1 and 2 on one shared keyboard (docs/arcade-plan.md).
// Uses KeyboardEvent.code, so keys work the same with the Korean IME switched on.

export const KEYS = {
  1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', action: 'KeyE', special: 'KeyQ' },
  2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', action: 'Period', special: 'Slash' }
}

const LABELS = {
  KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', KeyE: 'E', KeyQ: 'Q',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Period: '.', Slash: '/',
  Enter: 'Enter', Escape: 'Esc', Digit1: '1', Digit2: '2', Digit3: '3'
}
export const label = code => LABELS[code] || code

// Keys the browser would otherwise use (scrolling, Firefox quick find on "/" and "'").
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote', 'Period', 'Tab', 'Backspace'])

const held = new Set()
const downAt = {} // when each held key went down, so the newest of two opposite keys wins
const pressed = new Set()
const listeners = new Set()

const typing = e => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement

addEventListener('keydown', e => {
  if (typing(e)) return
  if (BLOCK.has(e.code)) e.preventDefault()
  if (e.repeat) return
  held.add(e.code)
  downAt[e.code] = performance.now()
  pressed.add(e.code)
  for (const fn of [...listeners]) fn(e.code, e)
})
addEventListener('keyup', e => { held.delete(e.code) })
addEventListener('blur', () => held.clear())
document.addEventListener('visibilitychange', () => { if (document.hidden) held.clear() })

export const input = {
  /** Is this player's action key held? action: up|down|left|right|action|special */
  isDown: (player, action) => held.has(KEYS[player][action]),
  /** Was it pressed since the last flush()? */
  wasPressed: (player, action) => pressed.has(KEYS[player][action]),
  codeDown: code => held.has(code),
  /** -1, 0 or 1 from two opposite actions. When both are held, the one pressed last wins, so a key
   *  whose release got lost (it happens with some keyboards and the 한글 input mode) can't freeze a player. */
  axis(player, neg, pos) {
    const a = KEYS[player][neg], b = KEYS[player][pos]
    const na = held.has(a), pb = held.has(b)
    if (na && pb) return (downAt[b] || 0) > (downAt[a] || 0) ? 1 : -1
    return pb ? 1 : na ? -1 : 0
  },
  codePressed: code => pressed.has(code),
  /** Call once at the end of each game frame. */
  flush: () => pressed.clear(),
  /** Listen for key presses (not repeats). Returns an unsubscribe function. */
  onPress(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  }
}

/** Which player (1 or 2) owns this key, and which action is it? */
export function whoPressed(code) {
  for (const p of [1, 2]) {
    for (const [action, c] of Object.entries(KEYS[p])) if (c === code) return { player: p, action }
  }
  return null
}

// Generic menu keys: either player's direction keys move, Enter or either action key confirms.
export const MENU = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  ok: ['Enter', 'KeyE', 'Period', 'Space'], back: ['Escape']
}
export const menuKey = code => Object.keys(MENU).find(k => MENU[k].includes(code)) || null
