// "닉네임은?" pop-up for one player.
import { h, ptag, button } from './ui.js'
import { sfx } from './sfx.js'

export const MAX_NAME = 8

/**
 * Ask player `slot` for a nickname. Resolves to the name, or null if cancelled with Esc.
 * taken: names already used by other players on this computer.
 */
export function askNickname(parent, slot, { taken = [], value = '' } = {}) {
  return new Promise(resolve => {
    const field = h('input', { maxlength: MAX_NAME, value, autocomplete: 'off', spellcheck: 'false', 'aria-label': `${slot}P 닉네임` })
    const err = h('div', { class: 'err' })
    const box = h('div', { class: 'modal' },
      h('div', { class: 'head' }, ptag(slot), h('h1', { class: 'bh' }, '닉네임은?')),
      field, err,
      button('확인', 'Enter', 'primary', () => submit()))
    const dim = h('div', { class: 'dim' }, box)
    parent.append(dim)
    setTimeout(() => field.focus(), 0)

    const fail = msg => {
      err.textContent = msg
      sfx.deny()
      box.classList.remove('shake')
      void box.offsetWidth
      box.classList.add('shake')
      field.focus()
    }
    function submit() {
      const name = field.value.trim().replace(/\s+/g, ' ')
      if (!name) return fail('')
      if (taken.includes(name)) return fail('이미 쓰는 닉네임')
      sfx.select()
      close(name)
    }
    function close(result) {
      dim.remove()
      resolve(result)
    }
    field.addEventListener('keydown', e => {
      e.stopPropagation()
      // Enter while the Korean IME is still composing a syllable only finishes the syllable.
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Enter') { e.preventDefault(); submit() }
      if (e.key === 'Escape') { e.preventDefault(); sfx.back(); close(null) }
    })
    field.addEventListener('input', () => { err.textContent = '' })
    // Clicking outside the field must not lose the keyboard focus.
    dim.addEventListener('pointerdown', e => { if (e.target !== field) { e.preventDefault(); field.focus() } })
  })
}
