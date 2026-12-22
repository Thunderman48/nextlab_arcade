// Pause panel: 계속하기 / 처음부터 / 아케이드로 (docs/ui-style.md "Pause").
import { h, button, menu } from './ui.js'
import { input } from './input.js'
import { sfx } from './sfx.js'

export class Pause {
  constructor(parent, { onResume, onRestart, onExit }) {
    this.parent = parent
    this.handlers = { onResume, onRestart, onExit }
    this.el = null
  }

  get isOpen() { return !!this.el }

  toggle() { this.isOpen ? this.close(true) : this.open() }

  open() {
    if (this.el) return
    sfx.back()
    const pick = fn => () => { this.close(false); fn() }
    const buttons = [
      button('계속하기', 'Esc', 'primary', () => this.close(true)),
      button('처음부터', null, 'secondary', pick(this.handlers.onRestart)),
      button('아케이드로', null, 'secondary', pick(this.handlers.onExit))
    ]
    this.el = h('div', { class: 'dim' }, h('div', { class: 'pause' }, h('h1', { class: 'bh' }, '작전 타임'), buttons))
    this.parent.append(this.el)
    // Escape also closes the panel; start listening after this key press is done.
    setTimeout(() => {
      if (!this.el) return
      this.menu = menu(buttons)
      this.offEsc = input.onPress(code => { if (code === 'Escape') this.close(true) })
    }, 0)
  }

  close(resume) {
    if (!this.el) return
    this.menu?.destroy()
    this.offEsc?.()
    this.el.remove()
    this.el = null
    if (resume) { sfx.select(); this.handlers.onResume() }
  }
}
