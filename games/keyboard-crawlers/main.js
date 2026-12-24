// 키보드 크롤러즈: a solo first-person parry roguelike (docs/concepts/keyboard-crawlers.md).
// Enemies come one at a time down an endless corridor. Each attacks from one of four sides:
// press that direction to parry, then hit the weak spot it shows. Everything dies in one hit.
// Drawn at 320×180 into a render texture and scaled ×4 for chunky pixels.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music, tone, noise } from '../../shared/sfx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'
import { h, keycap } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const W = 320, H = 180, PX = 4
const CX = 160, CY = 70 // vanishing point
const DIRS = ['up', 'left', 'down', 'right']
const INK = 0x120c18
const hex = s => parseInt(s.slice(1), 16)
const lerp = (a, b, t) => a + (b - a) * t
const mix = (c1, c2, t) => {
  const r = lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t), g = lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t), b = lerp(c1 & 255, c2 & 255, t)
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)
}
const rand = (a, b) => a + Math.random() * (b - a)
const pickOne = a => a[Math.floor(Math.random() * a.length)]
const ITEM = Object.fromEntries(R.items.map(i => [i.id, i]))
const ICON_PAL = { k: '#120c18', r: '#e8343c', R: '#8a1420', w: '#f4f0e8', g: '#b8c0cc', G: '#6a7080', y: '#ffd23a', Y: '#b88a10', o: '#ff8a1e', b: '#a0643a', B: '#6a3c1e', c: '#3ac8ff', p: '#9a5ad0', e: '#4ec850' }

// a tiny pixel font: digits, a few letters, ×
const FONT = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], x: ['000', '101', '010', '101', '000'],
  W: ['10001', '10001', '10101', '10101', '01010'], A: ['01110', '10001', '11111', '10001', '10001'],
  S: ['01111', '10000', '01110', '00001', '11110'], D: ['11110', '10001', '10001', '10001', '11110']
}
const KEYCHAR = { up: 'W', left: 'A', down: 'S', right: 'D' }
const HUD_ICONS = {
  skull: ['.kkkkkkk.', 'kwwwwwwwk', 'kwkkwkkwk', 'kwkkwkkwk', 'kwwwkwwwk', '.kwwwwwk.', '.kwkwkwk.', '..kkkkk..', '.........'],
  flame: ['....k....', '...kok...', '...kok..k', '..koyokok', '.kooyook.', 'koyyyyook', 'koyywyyok', '.koyyyok.', '..kkkkk..'],
  dice: ['kkkkkkkkk', 'kwwwwwwwk', 'kwkwwwkwk', 'kwwwwwwwk', 'kwwwkwwwk', 'kwwwwwwwk', 'kwkwwwkwk', 'kwwwwwwwk', 'kkkkkkkkk']
}

const SONG = {
  bpm: 112,
  tracks: [
    { notes: 'A1 - A1 - A1 - G1 - F1 - F1 - E1 - E1 -', vol: 0.2, type: 'triangle' },
    { notes: 'A3 C4 E4 A4 E4 C4 A3 C4 F3 A3 C4 F4 E3 G#3 B3 E4', vol: 0.035, type: 'square', len: 0.4 }
  ]
}

const SND = {
  clang: () => { tone({ freq: 1500, to: 700, dur: 0.12, type: 'square', vol: 0.16 }); tone({ freq: 2400, dur: 0.06, type: 'triangle', vol: 0.12 }); noise({ dur: 0.08, vol: 0.18, filter: 4000, type: 'highpass' }) },
  slash: () => { noise({ dur: 0.22, vol: 0.3, filter: 600, sweep: 5000, type: 'bandpass', q: 0.8 }); tone({ freq: 220, to: 90, dur: 0.25, type: 'sawtooth', vol: 0.14 }) },
  hurt: () => { tone({ freq: 180, to: 60, dur: 0.3, type: 'sawtooth', vol: 0.22 }); noise({ dur: 0.25, vol: 0.3, filter: 500 }) },
  whoosh: () => noise({ dur: 0.18, vol: 0.06, filter: 300, sweep: 1500, type: 'bandpass' }),
  feint: () => tone({ freq: 500, to: 900, dur: 0.08, type: 'square', vol: 0.08 }),
  blocked: () => { tone({ freq: 300, dur: 0.1, type: 'square', vol: 0.16 }); tone({ freq: 250, dur: 0.14, type: 'square', vol: 0.12, delay: 0.06 }) },
  rampage: () => { for (let i = 0; i < 5; i++) tone({ freq: 220 * 2 ** (i / 4), dur: 0.14, type: 'sawtooth', vol: 0.12, delay: i * 0.06 }) },
  step: () => noise({ dur: 0.07, vol: 0.08, filter: 400 })
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    const scene = new CrawlScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: '#05030a', pixelArt: true })
    music(SONG)
    return g
  }
})

class CrawlScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('crawl')
    this.players = players
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.rt = this.add.renderTexture(0, 0, W, H).setOrigin(0).setScale(PX)
    this.g = this.make.graphics({}, false)
    this.t = 0
    this.stop = 0
    this.slow = 0
    this.hp = R.player.hp
    this.maxHp = R.player.hp
    this.kills = 0
    this.gold = 0
    this.rage = 0
    this.rageT = 0
    this.items = {}
    this.parts = []
    this.flash = 0
    this.walk = 0
    this.sword = { pose: 'rest', t: 1 }
    this.busy = false
    this.over = false
    for (const it of R.items) this.iconTex(it)
    for (const [id, icon] of Object.entries(HUD_ICONS)) if (Array.isArray(icon)) this.iconTex({ id, icon })
    this.nextEnemy()
  }

  n(id) { return this.items[id] || 0 }

  // ---------- difficulty ----------
  curve([a, b, floor]) { return Math.max(floor, a * b ** this.kills) }
  windupTime(mult = 1) {
    // the floor scales with patterns that need more time (feints), but fast attacks never go under it
    const [a, b, floor] = R.timing.windup
    return Math.max(floor * Math.max(1, mult), a * b ** this.kills * mult) * (1 + 0.08 * this.n('focus')) * (this.rageT > 0 ? R.rampage.slow : 1) * (this.enemy.mercy ? R.timing.mercy : 1)
  }
  openTime() {
    return this.curve(R.timing.open) * (this.enemy.pat.open || 1) * (1 + 0.12 * this.n('open')) * (this.rageT > 0 ? R.rampage.slow : 1) * (this.enemy.stunned ? 2 : 1)
  }
  damage(mult = 1) {
    return Math.min(R.damage.max, R.damage.base + R.damage.perKill * this.kills) * mult * 0.92 ** this.n('thick')
  }

  // ---------- enemies ----------
  nextEnemy() {
    const index = this.kills + 1
    const boss = index % R.rewards.bossEvery === 0
    const tierI = R.tiers.reduce((acc, t, i) => (t.from <= this.kills ? i : acc), 0)
    const tier = boss ? R.bossTier : R.tiers[tierI]
    let pat
    if (boss) pat = { id: 'boss', ...R.boss }
    else {
      const pool = R.patterns.filter(p => p.from <= this.kills)
      let r = Math.random() * pool.reduce((s, p) => s + p.weight, 0)
      pat = pool.find(p => (r -= p.weight) < 0) || pool[0]
    }
    this.enemy = { tier, tierI, boss, pat, key: this.enemyTex(tier, boss), step: 0, queue: [], phase: 'approach', t: 0, dur: R.timing.approach, z: 3.4, hit: 0, lean: 0 }
    this.walk = 0
    SND.step()
    if (boss) this.hud.popup(null, tier.name)
  }

  newQueue() {
    const e = this.enemy
    e.queue = []
    for (let i = 0; i < e.pat.attacks; i++) {
      const prev = e.queue[i - 1]
      e.queue.push(pickOne(DIRS.filter(d => d !== prev)))
    }
    e.step = 0
  }

  startAttack() {
    const e = this.enemy
    if (!e.queue.length) this.newQueue()
    e.dir = e.queue[e.step]
    // a feint shows another side first, then switches
    e.fake = e.pat.feint && (e.step === 0 || Math.random() < 0.4) ? pickOne(DIRS.filter(d => d !== e.dir)) : null
    e.switched = false
    e.no = (e.no || 0) + 1 // counts attacks (tests use it)
    e.phase = 'wind'
    e.t = 0
    e.dur = this.windupTime(e.pat.windup || 1)
    SND.whoosh()
  }

  shownDir() {
    const e = this.enemy
    return e.fake && e.t < e.dur * R.timing.feintAt ? e.fake : e.dir
  }

  startOpening() {
    const e = this.enemy
    e.phase = 'open'
    e.t = 0
    e.weak = pickOne(DIRS.filter(d => d !== e.dir))
    e.shifted = !e.pat.shift
    e.dur = this.openTime()
  }

  // ---------- update ----------
  update(_, ms) {
    let dt = Math.min(0.05, ms / 1000)
    if (this.ctl.paused || this.busy) { this.render(); input.flush(); return }
    if (this.stop > 0) { this.stop -= dt; dt = 0 }
    this.t += dt
    if (!this.over) {
      this.readKeys()
      this.step(dt)
    }
    this.updateParts(dt)
    this.render()
    input.flush()
  }

  readKeys() {
    for (const d of DIRS) {
      if (input.wasPressed(1, d) || input.wasPressed(2, d)) { this.press(d); return }
    }
  }

  step(dt) {
    const e = this.enemy
    this.flash = Math.max(0, this.flash - dt * 3)
    if (this.sword.t < 1) this.sword.t = Math.min(1, this.sword.t + dt / 0.22)
    e.hit = Math.max(0, e.hit - dt * 4)
    // rampage
    if (this.rageT > 0) {
      this.rageT -= dt
      this.rage = R.rampage.max * Math.max(0, this.rageT / R.rampage.seconds)
      if (this.rageT <= 0) this.rage = 0
    } else this.rage = Math.max(0, this.rage - R.rampage.decay * dt)
    e.t += dt
    if (e.phase === 'approach') {
      const k = Math.min(1, e.t / e.dur)
      e.z = lerp(3.4, 1, 1 - (1 - k) ** 2)
      const w = Math.floor(k * 2)
      if (w !== this.walkStep) { this.walkStep = w; if (w === 1) SND.step() }
      this.walk = (k * 2) % 1
      if (k >= 1) { this.walk = 0; this.startAttack() }
    } else if (e.phase === 'wind') {
      if (e.fake && !e.switched && e.t >= e.dur * R.timing.feintAt) { e.switched = true; SND.feint() }
      if (e.t >= e.dur) this.getHit(1)
    } else if (e.phase === 'gap') {
      if (e.t >= e.dur) e.next()
    } else if (e.phase === 'open') {
      if (!e.shifted && e.t >= e.dur * R.timing.shiftAt) { e.shifted = true; e.weak = pickOne(DIRS.filter(d => d !== e.weak)); SND.feint() }
      if (e.t >= e.dur) {
        // too slow: it recovers and attacks again
        this.rage = Math.max(0, this.rage - 10)
        this.newQueue()
        this.startAttack()
      }
    } else if (e.phase === 'hurt') {
      if (e.t >= e.dur) { this.newQueue(); this.startAttack() }
    } else if (e.phase === 'dying') {
      if (e.t >= 0.55) this.afterKill()
    }
  }

  press(d) {
    const e = this.enemy
    if (e.phase === 'wind') {
      const shown = this.shownDir()
      this.swing(d)
      if (d === e.dir && shown === e.dir) this.parry(1 - e.t / e.dur)
      else this.getHit(1)
    } else if (e.phase === 'open') {
      this.swing(d)
      if (d === e.weak) this.kill()
      else { SND.blocked(); this.getHit(R.damage.blocked) }
    }
  }

  swing(d) { this.sword = { pose: d, t: 0 } }

  addRage(v) {
    if (this.rageT > 0) return
    this.rage = Math.min(R.rampage.max, this.rage + v * (1 + 0.25 * this.n('fury')))
    if (this.rage >= R.rampage.max) {
      this.rageT = R.rampage.seconds
      this.heal(this.maxHp * (R.rampage.heal + 0.15 * this.n('blood')))
      this.hud.popup(null, '폭주!')
      SND.rampage()
      this.slow = 0.6
    }
  }

  heal(v) { this.hp = Math.min(this.maxHp, this.hp + v) }

  parry(speed) {
    const e = this.enemy
    SND.clang()
    this.stop = 0.05
    e.hit = 1
    const [sx, sy] = this.sidePoint(e.dir, 1.1)
    this.burst(sx, sy, 10, [0xffffff, 0xffe14a, 0xff9a2a], 80)
    this.cameras.main.shake(70, 0.004)
    this.addRage(lerp(R.rampage.gain[0], R.rampage.gain[1], Math.max(0, speed)))
    if (this.n('stun') && Math.random() < Math.min(0.6, 0.15 * this.n('stun'))) e.stunned = true
    if (this.n('crit') && speed > 0.6 && Math.random() < 0.1 * this.n('crit')) { this.kill(); return }
    e.mercy = false
    e.step++
    e.phase = 'gap'
    e.t = 0
    e.dur = R.timing.gap
    e.next = () => (e.step < e.queue.length ? this.startAttack() : this.startOpening())
  }

  getHit(mult) {
    const e = this.enemy
    const dmg = this.damage(mult)
    this.hp -= dmg
    SND.hurt()
    this.flash = 1
    this.stop = 0.08
    this.cameras.main.shake(220, 0.012)
    this.slash = { dir: e.dir || 'up', t: 0 }
    this.rage = Math.max(0, this.rage - (this.rageT > 0 ? 0 : R.rampage.hurt))
    e.stunned = false
    e.mercy = true
    e.phase = 'hurt'
    e.t = 0
    e.dur = R.player.hurtPause
    if (this.hp <= 0) {
      if (this.n('phoenix')) {
        this.items.phoenix--
        if (!this.items.phoenix) delete this.items.phoenix
        this.hp = this.maxHp * 0.4
        this.hud.popup(null, '부활!')
        sfx.win()
        this.burst(CX, 110, 30, [0xff8a1e, 0xffd23a, 0xffffff], 140)
      } else this.die()
    }
  }

  kill() {
    const e = this.enemy
    SND.slash()
    this.stop = 0.1
    this.cameras.main.shake(160, 0.008)
    this.kills++
    const gold = Math.round(((R.gold.base + R.gold.perTier * e.tierI) * (1 + 0.3 * this.n('coin')) + (e.boss ? R.gold.boss : 0)) * (this.rageT > 0 ? R.rampage.gold : 1))
    this.gold += gold
    this.heal(4 * this.n('vamp'))
    this.addRage(R.rampage.kill)
    this.goldPop = { v: gold, t: 0 }
    // shatter into pixel shards in the enemy's colours
    const cols = [hex(e.tier.body), hex(e.tier.dark), hex(e.tier.eye), INK]
    this.burst(CX, 100, e.boss ? 60 : 36, cols, 130, 160)
    sfx.coin()
    e.phase = 'dying'
    e.t = 0
  }

  async afterKill() {
    const n = this.kills
    this.enemy.phase = 'gone'
    if (n % R.rewards.shopEvery === 0) { this.busy = true; await this.shop(); this.busy = false }
    else if (n % R.rewards.itemEvery === 0) { this.busy = true; await this.pickItem(); this.busy = false }
    if (!this.over) this.nextEnemy()
  }

  die() {
    this.over = true
    this.hp = 0
    sfx.lose()
    this.dying = 0
    const count = Object.values(this.items).reduce((s, v) => s + v, 0)
    this.time.delayedCall(1400, () => this.onEnd({
      mode: 'team', headline: `${this.kills}명 처치`,
      scoreLabel: `골드 ${this.gold} · 아이템 ${count}`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.kills * 100 + this.gold }))
    }))
  }

  // ---------- items and shop ----------
  addItem(id) {
    this.items[id] = this.n(id) + 1
    if (id === 'heart') { this.maxHp += 20; this.heal(20) }
    sfx.select()
  }

  offer(count) {
    const pool = R.items.filter(i => !i.max || this.n(i.id) < i.max)
    return Phaser.Utils.Array.Shuffle([...pool]).slice(0, count)
  }

  async pickItem() {
    const options = this.offer(3)
    const i = await pickUpgrade(this.ui, { slot: 1, name: '', options: options.map(o => ({ name: o.name, desc: o.desc, level: this.n(o.id) + 1, icon: o.url })) })
    this.addItem(options[i].id)
  }

  shop() {
    return new Promise(resolve => {
      if (!document.getElementById('kc-shop-css')) document.head.append(h('style', { id: 'kc-shop-css' }, SHOP_CSS))
      let stock = this.offer(3).map(it => ({ it, sold: false }))
      let rerolls = 0
      let sel = 0
      const el = h('div', { class: 'kc-shop' })
      this.ui.append(el)
      const price = it => it.price + R.shop.priceStep * this.n(it.id)
      const slots = () => [
        ...stock.map(s => ({ kind: 'item', s, cost: price(s.it) })),
        { kind: 'heal', cost: R.shop.heal.price },
        { kind: 'reroll', cost: R.shop.reroll + R.shop.rerollStep * rerolls },
        { kind: 'leave', cost: 0 }
      ]
      const paint = () => {
        const list = slots()
        sel = Math.min(sel, list.length - 1)
        el.replaceChildren(h('div', { class: 'panel' },
          h('div', { class: 'top' }, h('span', { class: 'ttl' }, '상점'), h('span', { class: 'gold num' }, h('i', { class: 'coin' }), String(this.gold))),
          h('div', { class: 'row' }, list.map((x, i) => {
            const cls = `slot${i === sel ? ' sel' : ''}${(x.s?.sold || (x.cost > this.gold && x.kind !== 'leave')) ? ' off' : ''}`
            if (x.kind === 'item') return h('div', { class: cls }, h('img', { src: this.iconURL(x.s.it), class: 'ic' }), h('span', { class: 'nm' }, x.s.it.name), h('span', { class: 'ds' }, x.s.it.desc), this.n(x.s.it.id) ? h('span', { class: 'lv num' }, `×${this.n(x.s.it.id) + 1}`) : null, h('span', { class: 'pr num' }, x.s.sold ? '—' : String(x.cost)))
            if (x.kind === 'heal') return h('div', { class: `${cls} small` }, h('span', { class: 'big' }, '♥'), h('span', { class: 'nm' }, `회복 +${R.shop.heal.amount}`), h('span', { class: 'pr num' }, String(x.cost)))
            if (x.kind === 'reroll') return h('div', { class: `${cls} small` }, h('img', { class: 'ic', src: HUD_ICONS.url.dice }), h('span', { class: 'nm' }, '다시 뽑기'), h('span', { class: 'pr num' }, String(x.cost)))
            return h('div', { class: `${cls} small` }, h('span', { class: 'big' }, '→'), h('span', { class: 'nm' }, '나가기'))
          })),
          h('div', { class: 'keys' }, keycap('A'), keycap('D'), h('span', { class: 'gap' }), keycap('F'), h('span', {}, '사기'), h('span', { class: 'gap' }), keycap('S'), h('span', {}, '나가기'))))
      }
      const buy = () => {
        const x = slots()[sel]
        if (x.kind === 'leave') return close()
        if (x.s?.sold || x.cost > this.gold) { sfx.deny(); return }
        this.gold -= x.cost
        if (x.kind === 'item') { x.s.sold = true; this.addItem(x.s.it.id) }
        else if (x.kind === 'heal') { this.heal(R.shop.heal.amount); sfx.select() }
        else { rerolls++; stock = this.offer(3).map(it => ({ it, sold: false })); sfx.card() }
        sfx.coin()
        paint()
      }
      let ready = false
      setTimeout(() => { ready = true }, 400)
      const off = input.onPress(code => {
        if (!ready || document.querySelector('.pause')) return
        const k = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[code]
        if (k) { sel = (sel + k + slots().length) % slots().length; sfx.move(); paint() }
        else if (code === 'KeyF' || code === 'Enter' || code === 'Period' || code === 'Space') buy()
        else if (code === 'KeyS' || code === 'ArrowDown') close()
      })
      const close = () => { off(); el.remove(); sfx.back(); resolve() }
      sfx.card()
      paint()
    })
  }

  iconTex(it) {
    const c = document.createElement('canvas')
    c.width = c.height = 9
    const x = c.getContext('2d')
    it.icon.forEach((row, j) => [...row].forEach((ch, i) => { if (ICON_PAL[ch]) { x.fillStyle = ICON_PAL[ch]; x.fillRect(i, j, 1, 1) } }))
    this.textures.addCanvas(`ic-${it.id}`, c)
    it.url = c.toDataURL()
    if (HUD_ICONS[it.id]) (HUD_ICONS.url ||= {})[it.id] = it.url
  }
  iconURL(it) { return it.url }

  // ---------- enemy pixel sprites ----------
  enemyTex(tier, boss) {
    const key = `en-${tier.name}`
    if (this.textures.exists(key)) return key
    const w = boss ? 64 : 48, hh = boss ? 84 : 64
    const grid = Array.from({ length: hh }, () => new Array(w).fill(null))
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < hh) grid[y][x] = c }
    const rect = (x, y, rw, rh, c) => { for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) put(x + i, y + j, c) }
    const ell = (cx, cy, rx, ry, c) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / (rx + 0.5)) ** 2 + (j / (ry + 0.5)) ** 2 <= 1) put(cx + i, cy + j, c) }
    const ink = '#120c18'
    const { body, dark, light = body, eye } = tier
    if (tier.kind === 'skeleton') {
      rect(14, 20, 20, 3, body)
      rect(12, 22, 3, 14, body); rect(10, 35, 3, 12, body); rect(33, 22, 3, 14, body); rect(35, 35, 3, 12, body)
      ell(11, 48, 2, 2, body); ell(36, 48, 2, 2, body)
      rect(23, 21, 2, 22, dark)
      for (let y = 24; y <= 36; y += 3) rect(16, y, 16, 2, body)
      rect(17, 42, 14, 5, body); rect(21, 43, 6, 3, dark)
      rect(18, 47, 3, 15, body); rect(27, 47, 3, 15, body)
      rect(16, 61, 6, 3, body); rect(26, 61, 6, 3, body)
      ell(24, 10, 8, 8, body); rect(19, 15, 10, 5, body)
      rect(18, 8, 4, 4, ink); rect(26, 8, 4, 4, ink); put(19, 9, eye); put(20, 10, eye); put(27, 9, eye); put(28, 10, eye)
      put(24, 13, dark); put(23, 13, dark)
      for (let x = 19; x < 29; x += 2) put(x, 18, ink)
      rect(16, 4, 2, 6, light === body ? '#fffbe8' : light)
    } else if (tier.kind === 'horror') {
      for (const s of [-1, 1]) { rect(24 + s * 19 - 3, 26, 6, 4, dark); rect(24 + s * 22 - 2, 29, 4, 12, dark); rect(24 + s * 21 - 2, 40, 5, 4, body) }
      rect(14, 50, 4, 12, dark); rect(22, 50, 4, 14, dark); rect(30, 50, 4, 12, dark)
      ell(24, 30, 18, 22, body)
      ell(24, 42, 15, 9, dark)
      ell(20, 20, 9, 7, light)
      rect(15, 42, 18, 5, ink)
      for (let x = 16; x < 33; x += 3) { put(x, 42, '#f4f0e8'); put(x + 1, 46, '#f4f0e8') }
      for (const [x, y, r] of [[16, 22, 2], [30, 19, 3], [24, 30, 2], [17, 34, 1], [32, 33, 2]]) { ell(x, y, r, r, eye); put(x, y, ink) }
    } else {
      // knight (and the boss: a bigger knight with horns and a cape)
      const k = boss ? 1.3 : 1, ox = boss ? 1 : 0, oy = boss ? 2 : 2
      const R2 = (x, y, rw, rh, c) => rect(ox + x * k, oy + y * k, Math.ceil(rw * k), Math.ceil(rh * k), c)
      const E2 = (x, y, rx, ry, c) => ell(ox + x * k, oy + y * k, Math.round(rx * k), Math.round(ry * k), c)
      if (boss) { R2(8, 22, 32, 40, dark); R2(6, 30, 36, 30, dark) }
      R2(7, 28, 6, 14, body); R2(6, 41, 7, 5, dark); R2(35, 28, 6, 14, body); R2(35, 41, 7, 5, dark)
      R2(17, 46, 6, 13, body); R2(25, 46, 6, 13, body); R2(16, 57, 8, 5, dark); R2(24, 57, 8, 5, dark)
      R2(15, 21, 18, 16, body); R2(16, 22, 4, 13, light); R2(29, 22, 3, 14, dark)
      R2(15, 37, 18, 3, dark); R2(22, 37, 4, 3, light)
      R2(16, 40, 16, 6, body); R2(23, 40, 2, 6, dark)
      E2(12, 23, 7, 5, body); E2(36, 23, 7, 5, body); E2(10, 21, 3, 2, light); E2(34, 21, 3, 2, light)
      R2(20, 18, 8, 3, dark)
      R2(16, 3, 16, 16, body); R2(18, 1, 12, 2, body); R2(17, 4, 2, 13, light); R2(30, 4, 2, 14, dark)
      R2(18, 9, 12, 2, ink); R2(20, 9, 2, 2, eye); R2(26, 9, 2, 2, eye)
      R2(23, 12, 2, 6, dark)
      if (tier.plume) { R2(22, -2, 4, 4, tier.plume); R2(24, -4, 6, 3, tier.plume) }
      if (boss) {
        for (let i = 0; i < 9; i++) { R2(14 - i * 0.7, 3 - i * 0.9, 2, 2, '#e8e0c8'); R2(32 + i * 0.7, 3 - i * 0.9, 2, 2, '#e8e0c8') }
      }
    }
    // outline every shape, then turn the grid into a texture
    const out = grid.map(r => r.slice())
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x]) continue
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx] && grid[y + dy][x + dx] !== ink)) out[y][x] = ink
    }
    const c = document.createElement('canvas')
    c.width = w; c.height = hh
    const x2 = c.getContext('2d')
    out.forEach((row, y) => row.forEach((col, x) => { if (col) { x2.fillStyle = col; x2.fillRect(x, y, 1, 1) } }))
    this.textures.addCanvas(key, c)
    // a white copy for hit flashes
    const cw = document.createElement('canvas')
    cw.width = w; cw.height = hh
    const x3 = cw.getContext('2d')
    out.forEach((row, y) => row.forEach((col, x) => { if (col) { x3.fillStyle = '#ffffff'; x3.fillRect(x, y, 1, 1) } }))
    this.textures.addCanvas(`${key}-w`, cw)
    return key
  }

  // where the enemy's sides are on screen, for markers and sparks
  enemyBox() {
    const e = this.enemy
    const s = this.zScale(e.z) / this.zScale(1)
    const src = this.textures.get(e.key).getSourceImage()
    const ew = src.width * s, eh = src.height * s
    const feet = CY + 115 * this.zScale(e.z)
    return { x: CX, feet, top: feet - eh, w: ew, h: eh, s }
  }
  sidePoint(d, far = 1) {
    const b = this.enemyBox()
    const midY = b.top + b.h * 0.45
    if (d === 'up') return [b.x, b.top - 12 * far]
    if (d === 'down') return [b.x, b.feet + 8 * far]
    if (d === 'left') return [b.x - b.w / 2 - 12 * far, midY]
    return [b.x + b.w / 2 + 12 * far, midY]
  }
  bodyPoint(d) {
    const b = this.enemyBox()
    if (d === 'up') return [b.x, b.top + b.h * 0.14]
    if (d === 'down') return [b.x, b.feet - b.h * 0.16]
    if (d === 'left') return [b.x - b.w * 0.26, b.top + b.h * 0.42]
    return [b.x + b.w * 0.26, b.top + b.h * 0.42]
  }

  // ---------- particles ----------
  burst(x, y, n, cols, sp, grav = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rand(sp * 0.3, sp)
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - grav * 0.3, life: rand(0.3, 0.7), col: cols[i % cols.length], size: Math.random() < 0.3 ? 2 : 1, grav })
    }
  }
  updateParts(dt) {
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.vx *= Math.exp(-2 * dt); p.life -= dt }
    this.parts = this.parts.filter(p => p.life > 0)
  }

  // ---------- drawing ----------
  zScale(z) { return 1 / (1 + 0.7 * Math.max(0, z)) }
  frame(z) {
    const s = this.zScale(z), bob = this.bob || 0
    return { l: CX - 230 * s, r: CX + 230 * s, t: CY - 115 * s + bob, b: CY + 115 * s + bob }
  }

  render() {
    const g = this.g
    const rt = this.rt
    rt.clear()
    this.bob = Math.round(Math.sin(this.walk * Math.PI * 2) * 1.5)
    g.clear()
    this.drawCorridor(g)
    rt.draw(g, 0, 0)
    g.clear()
    const e = this.enemy
    if (e && e.phase !== 'gone') {
      const b = this.enemyBox()
      const fog = Math.min(1, Math.max(0, (3.4 - e.z) / 1.6))
      const dying = e.phase === 'dying' ? Math.min(1, e.t / 0.4) : 0
      const breathe = Math.round(Math.sin(this.t * 3) * 1)
      let ox = 0
      if (e.phase === 'wind') { const d = this.shownDir(); const k = Math.min(1, e.t / e.dur); ox = d === 'left' ? -3 * k : d === 'right' ? 3 * k : 0 }
      if (e.phase === 'open') ox = Math.round(Math.sin(this.t * 30) * (e.t < 0.15 ? 2 : 0))
      // shadow on the floor
      g.fillStyle(0x000000, 0.45 * fog).fillEllipse(CX, b.feet, b.w * 0.9, 6 * b.s)
      rt.draw(g, 0, 0)
      g.clear()
      if (e.phase === 'wind' || e.phase === 'gap') this.drawWeapon(g, e, b, true)
      rt.draw(g, 0, 0); g.clear()
      if (dying < 1) {
        rt.stamp(e.key, null, Math.round(CX + ox), Math.round(b.feet + breathe * (e.phase === 'approach' ? 0 : 1)), { originX: 0.5, originY: 1, scale: b.s, alpha: fog * (1 - dying) })
        if (e.hit > 0) rt.stamp(`${e.key}-w`, null, Math.round(CX + ox), Math.round(b.feet), { originX: 0.5, originY: 1, scale: b.s, alpha: e.hit * 0.8 })
      }
      if (e.phase === 'wind') this.drawWeapon(g, e, b, false)
      this.drawMarkers(g, e)
    }
    this.drawSword(g)
    for (const p of this.parts) g.fillStyle(p.col, Math.min(1, p.life * 3)).fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
    this.drawSlash(g)
    // rampage edges, hurt flash, death fade
    if (this.rageT > 0) {
      const a = 0.25 + Math.sin(this.t * 10) * 0.1
      g.fillStyle(0xff2a1a, a).fillRect(0, 0, W, 4).fillRect(0, H - 4, W, 4).fillRect(0, 0, 4, H).fillRect(W - 4, 0, 4, H)
    }
    if (this.flash > 0) g.fillStyle(0xd01020, this.flash * 0.45).fillRect(0, 0, W, H)
    if (this.over) { this.dying = Math.min(1, (this.dying || 0) + 1 / 60); g.fillStyle(0x000000, this.dying * 0.7).fillRect(0, 0, W, H) }
    this.drawHud(g)
    rt.draw(g, 0, 0)
  }

  drawCorridor(g) {
    const N = 8
    const stone = 0x4a4458, floorC = 0x2c2834, ceil = 0x1c1824, fogC = 0x05030a
    const torchLight = 0.75 + Math.sin(this.t * 13) * 0.06 + Math.sin(this.t * 7.3) * 0.05
    g.fillStyle(fogC).fillRect(0, 0, W, H)
    for (let i = N - 1; i >= 0; i--) {
      const z0 = Math.max(0, i - this.walk), z1 = i + 1 - this.walk
      const a = this.frame(z0), b = this.frame(z1)
      const f = Math.min(1, ((z0 + z1) / 2) / 6.5)
      const lit = this.rageT > 0 ? 0.08 : 0
      const shade = c => mix(c, fogC, Math.min(1, f * torchLight * 1.2 - lit))
      // ceiling and floor
      g.fillStyle(shade(ceil)).fillPoints([{ x: a.l, y: a.t }, { x: a.r, y: a.t }, { x: b.r, y: b.t }, { x: b.l, y: b.t }], true)
      g.fillStyle(shade(floorC)).fillPoints([{ x: a.l, y: a.b }, { x: a.r, y: a.b }, { x: b.r, y: b.b }, { x: b.l, y: b.b }], true)
      // walls
      g.fillStyle(shade(stone)).fillPoints([{ x: a.l, y: a.t }, { x: b.l, y: b.t }, { x: b.l, y: b.b }, { x: a.l, y: a.b }], true)
      g.fillStyle(shade(mix(stone, 0x000000, 0.12))).fillPoints([{ x: a.r, y: a.t }, { x: b.r, y: b.t }, { x: b.r, y: b.b }, { x: a.r, y: a.b }], true)
      // mortar lines: brick rows on the walls, a seam at each tile, floor slabs, ceiling beams
      const line = shade(0x24202e)
      g.lineStyle(1, line)
      for (let k = 1; k < 6; k++) {
        const ya = a.t + (a.b - a.t) * k / 6, yb = b.t + (b.b - b.t) * k / 6
        g.lineBetween(a.l, ya, b.l, yb); g.lineBetween(a.r, ya, b.r, yb)
        const zm = (z0 + z1) / 2, m = this.frame(zm)
        if (k % 2) {
          const ym0 = m.t + (m.b - m.t) * k / 6, ym1 = m.t + (m.b - m.t) * (k + 1) / 6
          g.lineBetween(m.l, ym0, m.l, ym1); g.lineBetween(m.r, ym0, m.r, ym1)
        }
      }
      g.lineBetween(b.l, b.t, b.l, b.b); g.lineBetween(b.r, b.t, b.r, b.b)
      g.lineBetween(b.l, b.b, b.r, b.b)
      g.lineStyle(2, shade(0x120e18)).lineBetween(b.l, b.t, b.r, b.t)
      for (const fx of [-0.5, 0, 0.5]) { g.lineStyle(1, line).lineBetween(CX + (a.r - CX) * fx, a.b, CX + (b.r - CX) * fx, b.b) }
      // torches on every other tile
      if (i % 2 === 1 && z0 > 0.2) {
        const s = this.zScale(z0)
        for (const side of [-1, 1]) {
          const x = CX + side * 228 * s, y = CY - 30 * s + (this.bob || 0)
          const fl = Math.sin(this.t * 14 + i + side) * 0.5 + 0.5
          g.fillStyle(0xff8a1e, 0.12 * (1 - f)).fillCircle(x, y, 26 * s * 2)
          g.fillStyle(0x6a3c1e).fillRect(x - 2 * s * 3, y, Math.max(1, 4 * s * 3), Math.max(2, 10 * s * 3))
          g.fillStyle(0xff8a1e).fillCircle(x, y - 2 * s * 3, Math.max(1, (5 + fl * 2) * s * 3 * 0.5))
          g.fillStyle(0xffe14a).fillCircle(x, y - 3 * s * 3, Math.max(1, (2.5 + fl) * s * 3 * 0.5))
        }
      }
    }
  }

  drawWeapon(g, e, b, behind) {
    const d = this.shownDir()
    const k = e.phase === 'gap' ? 1 : Math.min(1, e.t / e.dur) ** 0.6
    const s = b.s
    const cx = CX, cy = b.top + b.h * 0.45
    const POSE = { rest: [[18, 10], [30, -26]], up: [[6, -26], [-2, -62]], left: [[-22, -6], [-58, -26]], right: [[22, -6], [58, -26]], down: [[-14, 20], [-50, 34]] }
    const [h0, t0] = POSE.rest, [h1, t1] = POSE[d]
    const hx = cx + lerp(h0[0], h1[0], k) * s, hy = cy + lerp(h0[1], h1[1], k) * s
    const tx = cx + lerp(t0[0], t1[0], k) * s, ty = cy + lerp(t0[1], t1[1], k) * s
    if (behind !== (d === 'up')) return // a raised weapon is drawn behind the head, others in front
    const wp = e.tier.weapon
    const dx = tx - hx, dy = ty - hy, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux
    const bar = (x1, y1, x2, y2, w, c) => { g.lineStyle(w + 2, INK).lineBetween(x1, y1, x2, y2); g.lineStyle(w, c).lineBetween(x1, y1, x2, y2) }
    const S2 = Math.max(1, s)
    if (wp === 'bone') {
      bar(hx, hy, tx, ty, 3 * S2, 0xe8e0c8)
      for (const [x, y] of [[hx, hy], [tx, ty]]) { g.fillStyle(INK).fillCircle(x, y, 4 * S2); g.fillStyle(0xe8e0c8).fillCircle(x, y, 3 * S2) }
    } else if (wp === 'claw') {
      for (const o of [-4, 0, 4]) bar(hx + nx * o * s, hy + ny * o * s, tx + nx * o * 1.6 * s, ty + ny * o * 1.6 * s, 2, 0xc8ff3a)
    } else if (wp === 'halberd') {
      bar(hx - ux * 10 * s, hy - uy * 10 * s, tx, ty, 2 * S2, 0x8a5a30)
      const ax = tx - ux * 8 * s, ay = ty - uy * 8 * s
      const head = [{ x: ax - ux * 6 * s, y: ay - uy * 6 * s }, { x: ax + nx * 11 * s - ux * 8 * s, y: ay + ny * 11 * s - uy * 8 * s }, { x: ax + nx * 12 * s + ux * 6 * s, y: ay + ny * 12 * s + uy * 6 * s }, { x: ax + ux * 6 * s, y: ay + uy * 6 * s }]
      g.fillStyle(INK).fillPoints(head.map(p => ({ x: p.x + (p.x - ax) * 0.25, y: p.y + (p.y - ay) * 0.25 })), true)
      g.fillStyle(0xc8d0dc).fillPoints(head, true)
      bar(tx, ty, tx + ux * 8 * s, ty + uy * 8 * s, 2, 0xc8d0dc)
    } else {
      const wide = wp === 'great' ? 6 : 4
      bar(hx + ux * 6 * s, hy + uy * 6 * s, tx, ty, wide * S2, 0xc8d0dc)
      g.lineStyle(1, 0xf4f8ff).lineBetween(hx + ux * 8 * s + nx, hy + uy * 8 * s + ny, tx + nx, ty + ny)
      bar(hx + ux * 6 * s - nx * 7 * s, hy + uy * 6 * s - ny * 7 * s, hx + ux * 6 * s + nx * 7 * s, hy + uy * 6 * s + ny * 7 * s, 3, 0xd4a020)
      bar(hx, hy, hx + ux * 6 * s, hy + uy * 6 * s, 3, 0x6a3c1e)
    }
    // a red glow on the attacking side warns of the hit
    const glow = (0.25 + 0.25 * Math.sin(this.t * 20)) * (e.phase === 'wind' ? 1 : 0)
    g.fillStyle(0xff2a1a, glow).fillCircle(tx, ty, 7 * s)
  }

  drawMarkers(g, e) {
    const pulse = Math.sin(this.t * 14) > 0
    if (e.phase === 'wind') {
      const d = this.shownDir()
      const [x, y] = this.sidePoint(d)
      this.arrowBox(g, x, y, d, 0xff2a1a, pulse)
      this.timerBar(g, 1 - e.t / e.dur, 0xff2a1a)
    } else if (e.phase === 'open') {
      const [bx, by] = this.bodyPoint(e.weak)
      const r = pulse ? 5 : 4
      g.fillStyle(INK).fillPoints([{ x: bx, y: by - r - 1 }, { x: bx + r + 1, y: by }, { x: bx, y: by + r + 1 }, { x: bx - r - 1, y: by }], true)
      g.fillStyle(0xffd23a).fillPoints([{ x: bx, y: by - r }, { x: bx + r, y: by }, { x: bx, y: by + r }, { x: bx - r, y: by }], true)
      g.fillStyle(0xffffff).fillRect(bx - 1, by - 1, 2, 2)
      const [x, y] = this.sidePoint(e.weak)
      this.arrowBox(g, x, y, e.weak, 0xffd23a, pulse)
      this.timerBar(g, 1 - e.t / e.dur, 0xffd23a)
    }
  }

  // a box with a pixel arrow pointing the way to press; the first few enemies also show the key letter
  arrowBox(g, x, y, d, col, pulse) {
    x = Math.round(x); y = Math.round(y)
    const r = 9
    g.fillStyle(INK).fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2)
    g.fillStyle(pulse ? col : mix(col, 0x000000, 0.35)).fillRect(x - r, y - r, r * 2, r * 2)
    g.fillStyle(INK).fillRect(x - r + 2, y - r + 2, r * 2 - 4, r * 2 - 4)
    const v = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[d]
    const px = -v[1], py = v[0]
    g.fillStyle(col)
    if (this.kills < 3) { this.text(g, KEYCHAR[d], x - 5, y - 5, col, 2); return }
    g.fillTriangle(x + v[0] * 5, y + v[1] * 5, x + px * 4 - v[0] * 0.5, y + py * 4 - v[1] * 0.5, x - px * 4 - v[0] * 0.5, y - py * 4 - v[1] * 0.5)
    g.fillRect(Math.min(x - v[0] * 4, x) - (v[0] ? 0 : 1), Math.min(y - v[1] * 4, y) - (v[1] ? 0 : 1), v[0] ? 4 : 3, v[1] ? 4 : 3)
  }

  timerBar(g, k, col) {
    const w = 60, x = CX - w / 2, y = 166
    g.fillStyle(INK).fillRect(x - 1, y - 1, w + 2, 5)
    g.fillStyle(0x2a2433).fillRect(x, y, w, 3)
    g.fillStyle(col).fillRect(x, y, Math.max(0, Math.round(w * k)), 3)
  }

  drawSword(g) {
    const P = { rest: [[262, 186], [236, 124]], up: [[214, 160], [176, 62]], left: [[196, 170], [104, 112]], right: [[262, 170], [306, 96]], down: [[226, 186], [146, 150]] }
    const sw = this.sword
    const k = sw.t < 0.35 ? sw.t / 0.35 : 1 - (sw.t - 0.35) / 0.65
    const [h0, t0] = P.rest, [h1, t1] = P[sw.pose] || P.rest
    const e = Math.max(0, k) ** 0.7
    const hx = lerp(h0[0], h1[0], e), hy = lerp(h0[1], h1[1], e) + (this.bob || 0)
    const tx = lerp(t0[0], t1[0], e), ty = lerp(t0[1], t1[1], e) + (this.bob || 0)
    const dx = tx - hx, dy = ty - hy, l = Math.hypot(dx, dy) || 1
    const gx = hx + dx / l * 14, gy = hy + dy / l * 14
    g.lineStyle(9, INK).lineBetween(gx, gy, tx, ty)
    g.lineStyle(7, 0xc8d0dc).lineBetween(gx, gy, tx, ty)
    g.lineStyle(2, 0xf4f8ff).lineBetween(gx - dy / l * 2, gy + dx / l * 2, tx - dy / l * 2, ty + dx / l * 2)
    const nx = -dy / l * 12, ny = dx / l * 12
    g.lineStyle(7, INK).lineBetween(gx - nx, gy - ny, gx + nx, gy + ny)
    g.lineStyle(5, 0xd4a020).lineBetween(gx - nx, gy - ny, gx + nx, gy + ny)
    g.lineStyle(8, INK).lineBetween(hx, hy, gx, gy)
    g.lineStyle(6, 0x6a3c1e).lineBetween(hx, hy, gx, gy)
    g.fillStyle(INK).fillCircle(hx + dx / l * 6, hy + dy / l * 6, 9)
    g.fillStyle(0xe0a878).fillCircle(hx + dx / l * 6, hy + dy / l * 6, 7)
  }

  drawSlash(g) {
    const s = this.slash
    if (!s) return
    s.t += 1 / 60
    if (s.t > 0.25) { this.slash = null; return }
    const k = s.t / 0.25
    const ang = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[s.dir]
    g.lineStyle(4, 0xffffff, 1 - k)
    g.beginPath()
    g.arc(CX + Math.cos(ang) * 30, 90 + Math.sin(ang) * 30, 70 + k * 20, ang + Math.PI * 0.6, ang + Math.PI * 1.4)
    g.strokePath()
  }

  text(g, str, x, y, col, s = 1) {
    let cx = x
    for (const ch of String(str)) {
      const f = FONT[ch]
      if (!f) { cx += 2 * s; continue }
      g.fillStyle(col)
      f.forEach((row, j) => [...row].forEach((b, i) => { if (b === '1') g.fillRect(cx + i * s, y + j * s, s, s) }))
      cx += (f[0].length + 1) * s
    }
    return cx
  }
  textW(str, s = 1) { return [...String(str)].reduce((w, ch) => w + ((FONT[ch]?.[0].length ?? 1) + 1) * s, 0) - s }

  drawHud(g) {
    // health: a heart and a bar
    g.fillStyle(INK).fillRect(3, 3, 96, 11)
    this.stampIcon('heart', 4, 4)
    g.fillStyle(0x3a1018).fillRect(15, 6, 82, 5)
    g.fillStyle(this.hp / this.maxHp < 0.3 && Math.sin(this.t * 12) > 0 ? 0xff7a7a : 0xe8343c).fillRect(15, 6, Math.max(0, Math.round(82 * this.hp / this.maxHp)), 5)
    g.fillStyle(0xff9a9a).fillRect(15, 6, Math.max(0, Math.round(82 * this.hp / this.maxHp)), 1)
    // kills, in the middle
    const ks = String(this.kills), kw = this.textW(ks, 2)
    g.fillStyle(INK).fillRect(CX - kw / 2 - 16, 2, kw + 20, 14)
    this.stampIcon('skull', CX - kw / 2 - 14, 4)
    this.text(g, ks, CX - kw / 2 + 1, 4, 0xf4f0e8, 2)
    // gold, top right
    const gs = String(this.gold), gw = this.textW(gs, 1)
    g.fillStyle(INK).fillRect(W - gw - 18, 3, gw + 15, 11)
    this.stampIcon('coin', W - gw - 17, 4)
    this.text(g, gs, W - gw - 5, 6, 0xffd23a, 1)
    if (this.goldPop) {
      this.goldPop.t += 1 / 60
      if (this.goldPop.t > 0.8) this.goldPop = null
      else this.text(g, this.goldPop.v, W - 14, 16 + this.goldPop.t * 6, 0xffd23a, 1)
    }
    // rampage gauge
    const rw = 100, rx = CX - rw / 2, ry = 174
    g.fillStyle(INK).fillRect(rx - 13, ry - 4, 12, 11)
    this.stampIcon('flame', rx - 12, ry - 3)
    g.fillStyle(INK).fillRect(rx - 1, ry - 1, rw + 2, 5)
    g.fillStyle(0x2a1410).fillRect(rx, ry, rw, 3)
    const hot = this.rageT > 0 && Math.sin(this.t * 16) > 0
    g.fillStyle(hot ? 0xffe14a : 0xff6a1a).fillRect(rx, ry, Math.round(rw * this.rage / R.rampage.max), 3)
    // items, bottom left, Risk of Rain style: icon and stack count
    let ix = 3
    for (const it of R.items) {
      const c = this.n(it.id)
      if (!c) continue
      g.fillStyle(INK).fillRect(ix - 1, 168, 11, 11)
      this.stampIcon(it.id, ix, 169)
      if (c > 1) { g.fillStyle(INK).fillRect(ix + 5, 174, this.textW(c) + 2, 7); this.text(g, c, ix + 6, 175, 0xf4f0e8, 1) }
      ix += 13
    }
  }

  stampIcon(id, x, y) {
    this.pendingIcons = this.pendingIcons || []
    this.pendingIcons.push([id, x, y])
  }
}

// icons are textures, so they're stamped after the HUD graphics are drawn
const baseDrawHud = CrawlScene.prototype.drawHud
CrawlScene.prototype.drawHud = function (g) {
  this.pendingIcons = []
  baseDrawHud.call(this, g)
  this.rt.draw(g, 0, 0)
  g.clear()
  for (const [id, x, y] of this.pendingIcons) this.rt.stamp(`ic-${id}`, null, x, y, { originX: 0, originY: 0 })
}

const SHOP_CSS = `
.kc-shop { position: absolute; inset: 0; background: rgba(5, 3, 10, .82); display: flex; align-items: center; justify-content: center; }
.kc-shop .panel { background: #2a2433; border: 6px solid #120c18; box-shadow: inset 0 0 0 4px #4a4458, 0 0 0 4px #120c18; padding: 28px 32px; display: flex; flex-direction: column; gap: 22px; image-rendering: pixelated; }
.kc-shop .top { display: flex; justify-content: space-between; align-items: center; }
.kc-shop .ttl { font-family: 'Black Han Sans'; font-size: 40px; color: #ffd23a; text-shadow: 4px 4px 0 #120c18; }
.kc-shop .gold { font-size: 36px; color: #ffd23a; display: flex; align-items: center; gap: 10px; }
.kc-shop .coin { width: 22px; height: 22px; background: #ffd23a; box-shadow: inset -4px -4px 0 #b88a10, 0 0 0 3px #120c18; display: inline-block; }
.kc-shop .row { display: flex; gap: 14px; }
.kc-shop .slot { width: 190px; min-height: 210px; background: #1c1824; border: 4px solid #4a4458; padding: 14px; display: flex; flex-direction: column; gap: 8px; position: relative; }
.kc-shop .slot.small { width: 120px; align-items: center; justify-content: center; }
.kc-shop .slot.sel { border-color: #ffd23a; transform: translateY(-6px); }
.kc-shop .slot.off { opacity: .45; }
.kc-shop .ic { width: 54px; height: 54px; image-rendering: pixelated; }
.kc-shop .nm { font-family: 'Black Han Sans'; font-size: 22px; color: #f4f0e8; }
.kc-shop .ds { font-size: 14px; font-weight: 700; color: #b8b0c8; line-height: 1.4; }
.kc-shop .lv { position: absolute; top: 12px; right: 14px; font-size: 22px; color: #ffd23a; }
.kc-shop .pr { margin-top: auto; font-size: 28px; color: #ffd23a; }
.kc-shop .slot.small .pr { margin-top: 0; }
.kc-shop .big { font-size: 44px; color: #f4f0e8; line-height: 1; }
.kc-shop .keys { display: flex; align-items: center; gap: 8px; justify-content: center; font-family: 'Black Han Sans'; font-size: 20px; color: #f4f0e8; }
.kc-shop .keys .gap { width: 18px; }
`
