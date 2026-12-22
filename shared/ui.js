// Small DOM helpers for the kit F pieces (docs/ui-style.md).
import { menuKey, input } from './input.js'
import { sfx } from './sfx.js'

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false && c !== '') el.append(c instanceof Node ? c : String(c))
  return el
}

export const SHAPE = { 1: '●', 2: '▲', 3: '■', 4: '◆' }
export const COLOR = { 1: '#d4361f', 2: '#1f66e0', 3: '#117a48', 4: '#ffc400' }
export const LIGHT = { 1: '#ff8a73', 2: '#7fb0ff', 3: '#5fd39b', 4: '#ffe066' }

export const keycap = (text, dark = false) => h('span', { class: `kc${dark ? ' dark' : ''}` }, text)

/** variant: primary | secondary | disabled. key: keycap label or null. */
export function button(text, key, variant = 'secondary', onclick = null) {
  return h('button', { class: `btn ${variant}`, onclick, tabindex: -1 }, h('span', {}, text), key && variant !== 'disabled' ? keycap(key) : null)
}

export const ptag = (slot, text = `${slot}P`) => h('span', { class: `slab ptag p${slot}bg` }, `${SHAPE[slot]} ${text}`)

const PERSON = '<svg viewBox="0 0 20 22" width="20" height="22" aria-hidden="true"><circle cx="10" cy="6" r="5"/><path d="M1 22c0-6 4-9 9-9s9 3 9 9z"/></svg>'
/** n person icons. Icons past `min` (players that are optional) are faded. */
export function people(n, { size = 20, color = '#fff', min = n } = {}) {
  const wrap = h('span', { class: 'people', style: { display: 'inline-flex', gap: '4px', color } })
  for (let i = 0; i < n; i++) {
    const s = h('span', { style: { display: 'inline-flex', width: `${size}px`, fill: 'currentColor', opacity: i < min ? 1 : 0.35 } })
    s.innerHTML = PERSON.replace('width="20" height="22"', `width="${size}" height="${size * 1.1}"`)
    wrap.append(s)
  }
  return wrap
}

export const minutesText = m => (Array.isArray(m) ? `${m[0]}~${m[1]}분` : `${m}분`)
/** "10분": the number in Barlow, 분 in Black Han Sans (Barlow has no Korean). */
export const minutesEl = (m, size = 22) => h('span', { class: 'mins', style: { display: 'inline-flex', alignItems: 'baseline', gap: '2px' } },
  h('span', { class: 'num', style: { fontSize: `${size}px` } }, Array.isArray(m) ? `${m[0]}~${m[1]}` : String(m)),
  h('span', { class: 'bh', style: { fontSize: `${Math.round(size * 0.72)}px` } }, '분'))

/**
 * Keyboard + mouse menu over a list of buttons. Either player's up/down (or left/right with
 * horizontal: true) moves, Enter/E/. confirms. Returns { destroy, index }.
 */
export function menu(buttons, { horizontal = false, onBack = null, start = 0 } = {}) {
  let i = start
  const paint = () => buttons.forEach((b, j) => b.classList.toggle('sel', j === i))
  buttons.forEach((b, j) => b.addEventListener('pointerenter', () => { i = j; paint() }))
  paint()
  const off = input.onPress(code => {
    const k = menuKey(code)
    const prev = horizontal ? 'left' : 'up'
    const next = horizontal ? 'right' : 'down'
    if (k === prev || k === next) {
      i = (i + (k === next ? 1 : buttons.length - 1)) % buttons.length
      sfx.move()
      paint()
    } else if (k === 'ok') {
      buttons[i].click()
    } else if (k === 'back' && onBack) {
      onBack()
    }
  })
  return { destroy: off, get index() { return i } }
}

// Korean particles after a name: josa('김치전', '을') → '김치전을', josa('막내PD', '을') → '막내PD를'.
const PAIRS = { 을: ['을', '를'], 를: ['을', '를'], 은: ['은', '는'], 는: ['은', '는'], 이: ['이', '가'], 가: ['이', '가'], 과: ['과', '와'], 와: ['과', '와'], 으로: ['으로', '로'], 로: ['으로', '로'] }
const LATIN_CONSONANT = new Set(['L', 'M', 'N', 'R'])
const DIGIT_CONSONANT = new Set(['0', '1', '3', '6', '7', '8'])
function endsInConsonant(word) {
  const c = word.trim().slice(-1)
  const code = c.charCodeAt(0)
  if (code >= 0xac00 && code <= 0xd7a3) return { has: (code - 0xac00) % 28 !== 0, rieul: (code - 0xac00) % 28 === 8 }
  if (/[a-z]/i.test(c)) return { has: LATIN_CONSONANT.has(c.toUpperCase()), rieul: 'LR'.includes(c.toUpperCase()) }
  if (/\d/.test(c)) return { has: DIGIT_CONSONANT.has(c), rieul: '178'.includes(c) }
  return { has: false, rieul: false }
}
export function josa(word, particle) {
  const pair = PAIRS[particle]
  if (!pair) return word + particle
  const { has, rieul } = endsInConsonant(word)
  if (pair[0] === '으로') return word + (has && !rieul ? '으로' : '로')
  return word + (has ? pair[0] : pair[1])
}
/** Fill "{w:이} {l:을} ..." templates: {key} or {key:particle}. */
export const fill = (template, values) => template.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, k, p) => (p ? josa(values[k], p) : values[k]))
