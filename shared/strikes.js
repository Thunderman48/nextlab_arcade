// Strike codes (Helldivers-style): hold the special key, then type arrows with the movement keys.
// A finished code calls that strike. A wrong arrow calls a random different strike — on purpose.
import { input } from './input.js'
import { sfx } from './sfx.js'

const ARROW = { up: '↑', down: '↓', left: '←', right: '→' }

export class StrikePad {
  /** strikes: [{ id, name, code: ['up','right',...] , cooldown }] */
  constructor(strikes) {
    this.strikes = strikes
    this.seq = []
    this.open = false
    this.cool = {}
  }

  /** Call every frame for one player. Returns { id, wrong } when a strike is called, else null. */
  update(slot, dt) {
    for (const k of Object.keys(this.cool)) if (this.cool[k] > 0) this.cool[k] -= dt
    const held = input.isDown(slot, 'special')
    if (!held) { this.open = false; this.seq = []; return null }
    this.open = true
    const dir = ['up', 'down', 'left', 'right'].find(d => input.wasPressed(slot, d))
    if (!dir) return null
    this.seq.push(dir)
    sfx.move()
    const ready = this.strikes.filter(s => !(this.cool[s.id] > 0))
    const match = ready.filter(s => this.seq.every((d, i) => s.code[i] === d))
    if (!match.length) {
      // a typo: something else arrives
      const other = this.strikes[Math.floor(Math.random() * this.strikes.length)]
      this.seq = []
      sfx.deny()
      return this.fire(other, true)
    }
    const done = match.find(s => s.code.length === this.seq.length)
    if (done) { this.seq = []; return this.fire(done, false) }
    return null
  }

  fire(s, wrong) {
    this.cool[s.id] = s.cooldown
    sfx.select()
    return { id: s.id, wrong }
  }

  /** Draw the code list beside a player while the key is held. */
  draw(g, P, texts, x, y, C) {
    for (const t of texts) t.setVisible(false)
    if (!this.open) return
    const rowH = 34, w = 210
    const x0 = Math.min(1280 - w - 10, x + 34), y0 = Math.max(110, y - this.strikes.length * rowH / 2)
    P.rect(x0, y0 - 8, w, this.strikes.length * rowH + 16, C.ink, { r: 10, shadow: false, outline: false })
    this.strikes.forEach((s, i) => {
      const ry = y0 + i * rowH
      const cool = this.cool[s.id] > 0
      const matching = !cool && this.seq.every((d, j) => s.code[j] === d)
      const t = texts[i]
      t.setText(s.name).setPosition(x0 + 12, ry + 4).setVisible(true).setAlpha(cool ? 0.35 : matching ? 1 : 0.5)
      s.code.forEach((d, j) => {
        const cx = x0 + 96 + j * 26
        const typed = matching && j < this.seq.length
        g.fillStyle(typed ? C.yellow : cool ? 0x59627a : C.white, cool ? 0.5 : 1).fillRoundedRect(cx, ry + 5, 22, 22, 4)
        texts[this.strikes.length + i * 6 + j]?.setText(ARROW[d]).setPosition(cx + 11, ry + 16).setVisible(true).setAlpha(cool ? 0.4 : 1)
      })
    })
  }
}

/** Text objects StrikePad.draw needs: one per strike name plus up to 6 arrows each. */
export function strikeTexts(scene, count, ink) {
  const names = Array.from({ length: count }, () => scene.add.text(0, 0, '', { fontFamily: 'Black Han Sans', fontSize: '18px', color: '#ffffff' }).setDepth(60))
  const arrows = Array.from({ length: count * 6 }, () => scene.add.text(0, 0, '', { fontFamily: 'Gothic A1', fontStyle: '700', fontSize: '16px', color: ink }).setOrigin(0.5).setDepth(61))
  return [...names, ...arrows]
}
