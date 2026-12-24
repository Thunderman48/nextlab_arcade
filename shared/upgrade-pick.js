// Upgrade pick: three cards, one player chooses (docs/ui-style.md "Upgrade pick").
import { h, ptag, keycap } from './ui.js'
import { input, KEYS } from './input.js'
import { sfx } from './sfx.js'

const CSS = `
.upick { position: absolute; inset: 0; background: rgba(8, 12, 30, .72); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px; }
.upick .who { display: flex; align-items: center; gap: 14px; }
.upick .who .ptag { font-size: 28px; padding: 10px 34px; }
.upick .cards { display: flex; gap: 22px; }
.upick .card { width: 250px; min-height: 170px; background: var(--panel); border: 4px solid var(--raised); padding: 20px 22px; display: flex; flex-direction: column; gap: 12px; cursor: pointer; transition: transform .1s; }
.upick .card.sel { border-color: var(--yellow); transform: translateY(-8px); }
.upick .card .kc { align-self: flex-start; }
.upick .card .top { display: flex; justify-content: space-between; align-items: flex-start; }
.upick .card .ic { width: 54px; height: 54px; image-rendering: pixelated; }
.upick .card .nm { font-family: 'Black Han Sans'; font-size: 22px; }
.upick .card .ds { font-size: 14px; color: var(--text2); font-weight: 700; line-height: 1.4; }
.upick .card .lv { font-size: 22px; color: var(--yellow); margin-top: auto; }
`

/** options: [{ name, desc, level, icon? }] (icon: an image URL, drawn pixelated). Resolves with the chosen index. */
export function pickUpgrade(parent, { slot, name, options }) {
  if (!document.getElementById('upick-css')) document.head.append(h('style', { id: 'upick-css' }, CSS))
  return new Promise(resolve => {
    let sel = 1
    const cards = options.map((o, i) => h('div', { class: 'card', onclick: () => choose(i), onpointerenter: () => { sel = i; paint() } },
      h('div', { class: 'top' }, keycap(String(i + 1)), o.icon ? h('img', { class: 'ic', src: o.icon }) : null),
      h('span', { class: 'nm' }, o.name),
      h('span', { class: 'ds' }, o.desc),
      o.level > 1 ? h('span', { class: 'lv num' }, `Lv.${o.level}`) : null))
    const el = h('div', { class: 'upick' }, h('div', { class: 'who' }, ptag(slot, `${slot}P ${name}`)), h('div', { class: 'cards' }, cards))
    parent.append(el)
    const paint = () => cards.forEach((c, i) => c.classList.toggle('sel', i === sel))
    paint()
    sfx.card()
    // Only the picking player's keys work, so the winner can't choose for them.
    const k = KEYS[slot]
    let ready = false
    setTimeout(() => { ready = true }, 400)
    const off = input.onPress(code => {
      if (!ready || document.querySelector('.pause')) return // keys belong to the pause menu while it's open
      if (code === k.left) { sel = (sel + 2) % 3; sfx.move(); paint() }
      else if (code === k.right) { sel = (sel + 1) % 3; sfx.move(); paint() }
      else if (code === k.action) choose(sel)
      else if (/^Digit[123]$/.test(code)) choose(+code.slice(5) - 1)
    })
    function choose(i) {
      off()
      sel = i
      paint()
      sfx.select()
      setTimeout(() => { el.remove(); resolve(i) }, 250)
    }
  })
}
