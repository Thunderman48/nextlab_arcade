// 바보 왕 호위대 (Escort the Idiot King, game-options #18).
// The king marches straight at anything shiny, and shiny things sit next to danger.
// Shove him, carry him, throw him — and don't hurt him too much, or you'll be banished.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, hex } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const HALF = R.width / 2
const KG = R.king
const GD = R.guard
const DMG = R.damage
const SONG = {
  bpm: 118,
  tracks: [
    { notes: 'C3 - G2 - C3 - G2 - F2 - C3 - G2 - D3 -', vol: 0.15, type: 'triangle' },
    { notes: 'C5 - E5 G5 C6 - G5 - A5 - F5 - G5 - - - E5 - C5 - D5 - G4 - C5 - - - - - - -', vol: 0.05, len: 0.6 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '들기·던지기' }] })))
    const scene = new KingScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.green })
    music(SONG)
    return g
  }
})

class KingScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('king')
    this.players = players
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
    this.stage = 0
    this.dignity = KG.dignity
    this.shiny = 0
    this.grudge = Object.fromEntries(players.map(p => [p.slot, 0]))
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundG = this.add.graphics()
    this.Pground = painter(this.groundG, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.bubble = this.add.text(0, 0, '', { fontFamily: 'Black Han Sans', fontSize: '22px', color: S.c.ink, backgroundColor: '#ffffff', padding: { x: 12, y: 6 } }).setOrigin(0.5, 1).setDepth(45).setVisible(false)
    this.bang = this.add.text(0, 0, '!', { fontFamily: 'Black Han Sans', fontSize: '34px', color: S.c.yellow, stroke: S.c.ink, strokeThickness: 7 }).setOrigin(0.5).setDepth(44)
    this.t = 0
    this.startStage()
  }

  startStage() {
    this.def = R.stages[this.stage]
    this.stage++
    this.len = this.def.length
    this.done = false
    this.stageDone = false
    this.king = { x: 0, y: -60, vx: 0, vy: 0, state: 'walk', fall: 0, air: 0, carriedBy: null, stun: 0, walk: 0, lastHit: null, lastHitAt: -9, safe: { x: 0, y: -60 }, quoteT: 3 }
    this.guards = this.players.map((p, i) => ({ slot: p.slot, x: (i ? 1 : -1) * 70, y: 40, vx: 0, vy: 0, carry: false, stun: 0, face: [0, -1], shoveAt: -9, walk: 0 }))
    this.generate()
    this.cameras.main.centerOn(0, -200)
    this.hud.setScore('team', this.dignity)
    this.hud.hearts(this.dignity, KG.dignity)
    this.hud.popup(`${this.stage}/3`, this.def.name)
  }

  generate() {
    const rnd = mulberry(Math.floor(Math.random() * 1e9))
    this.pits = []
    this.muds = []
    this.rakes = []
    this.hives = []
    this.bees = []
    this.carts = []
    this.shinies = []
    const mix = this.def.mix
    let k = 0
    for (let y = -480; y > -this.len + 400; y -= R.every) {
      const kind = mix[k++ % mix.length]
      const x = (rnd() * 2 - 1) * (HALF - 220)
      // each hazard has a shiny thing just past it, lined up so the king walks straight in
      if (kind === 'pit') {
        const w = 240 + rnd() * 160
        this.pits.push({ kind: 'rect', x: x - w / 2, y: y - 50, w, h: 100 })
        this.shinies.push({ x: x + (rnd() - 0.5) * 60, y: y - 180 })
      } else if (kind === 'river') {
        const bx = (rnd() * 2 - 1) * (HALF - 140)
        this.pits.push({ kind: 'rect', x: -HALF, y: y - 55, w: bx - 60 + HALF, h: 110, water: true })
        this.pits.push({ kind: 'rect', x: bx + 60, y: y - 55, w: HALF - bx - 60, h: 110, water: true })
        this.bridges = (this.bridges || []).concat([{ x: bx - 60, y: y - 60, w: 120, h: 120 }])
        this.shinies.push({ x: bx > 0 ? bx - 300 : bx + 300, y: y - 190 })
      } else if (kind === 'manhole') {
        for (let i = 0; i < 3; i++) this.pits.push({ kind: 'circle', x: x + (i - 1) * 120, y: y + (i % 2) * 60, r: 32 })
        this.shinies.push({ x, y: y - 130 })
      } else if (kind === 'mud') {
        this.muds.push({ x, y, rx: 150, ry: 80 })
        this.shinies.push({ x: x + 20, y: y - 140 })
      } else if (kind === 'rake') {
        for (let i = 0; i < 4; i++) this.rakes.push({ x: x + (i - 1.5) * 50, y: y + (i % 2) * 30, a: rnd() * 6, flip: 0 })
        this.shinies.push({ x, y: y - 120 })
      } else if (kind === 'hive') {
        const hx = rnd() < 0.5 ? -HALF + 70 : HALF - 70
        const hv = { x: hx, y }
        this.hives.push(hv)
        for (let i = 0; i < 4; i++) this.bees.push({ hive: hv, x: hx, y, vx: 0, vy: 0, t: rnd() * 6, chase: false, rest: 0, stingAt: -9 })
        this.shinies.push({ x: hx * 0.5, y: y - 60 })
      } else if (kind === 'cart') {
        this.carts.push({ y, x: -HALF + 40, dir: 1, speed: 230 + rnd() * 80 })
        this.shinies.push({ x: (rnd() * 2 - 1) * 200, y: y - 120 })
      }
    }
    this.bridges = this.bridges || []
    for (const s of this.shinies) s.kind = ['coin', 'crown', 'cake'][Math.floor(rnd() * 3)]
  }

  // ---------- helpers ----------
  inPit(x, y) {
    if (this.bridges.some(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)) return null
    return this.pits.find(p => p.kind === 'rect' ? (x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h) : Math.hypot(x - p.x, y - p.y) < p.r)
  }
  inMud(x, y) { return this.muds.some(m => ((x - m.x) / m.rx) ** 2 + ((y - m.y) / m.ry) ** 2 < 1) }

  say(text) {
    this.bubble.setText(text).setVisible(true)
    this.bubbleT = 1.6
  }

  hurtKing(n, why, by) {
    if (this.done) return
    this.dignity = Math.max(0, this.dignity - n)
    this.hud.hearts(this.dignity, KG.dignity)
    this.hud.setScore('team', this.dignity)
    const k = this.king
    this.fx.burst(k.x, k.y, { n: 10, color: [C.yellow, C.white, C.purple], shape: 'tri', speed: [80, 220], size: [4, 8] })
    this.fx.text(k.x, k.y - 60, `-${n}`, S.c.red, 30)
    sfx.hit()
    this.say(Phaser.Utils.Array.GetRandom(R.quotes.slice(0, 4)))
    // whoever touched him last gets the blame
    const culprit = by ?? (this.t - k.lastHitAt < 1.5 ? k.lastHit : null)
    if (culprit) this.grudge[culprit] += why === 'fall' ? R.grudge.drop : R.grudge.shove
    if (this.dignity <= 0) this.end(false)
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      this.hud.setClock(clockText(this.t))
      for (const gd of this.guards) this.updateGuard(gd, dt)
      this.updateKing(dt)
      this.updateHazards(dt)
      const total = R.stages.reduce((s, d) => s + d.length, 0)
      const before = R.stages.slice(0, this.stage - 1).reduce((s, d) => s + d.length, 0)
      this.hud.progress((before + Math.min(this.len, -this.king.y)) / total)
    }
    if (this.bubbleT > 0 && (this.bubbleT -= dt) <= 0) this.bubble.setVisible(false)
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateGuard(gd, dt) {
    const s = gd.slot
    if (gd.stun > 0) { gd.stun -= dt; gd.vx *= 0.9; gd.vy *= 0.9 }
    let ix = 0, iy = 0
    if (gd.stun <= 0) {
      ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; gd.face = [ix, iy] }
    }
    const max = GD.speed * (gd.carry ? GD.carrySpeed : 1) * (this.inMud(gd.x, gd.y) ? 0.5 : 1)
    const dvx = ix * max - gd.vx, dvy = iy * max - gd.vy, dl = Math.hypot(dvx, dvy)
    if (dl > 0) { const st = Math.min(dl, GD.accel * dt); gd.vx += dvx / dl * st; gd.vy += dvy / dl * st }
    gd.x += gd.vx * dt
    gd.y += gd.vy * dt
    gd.x = Phaser.Math.Clamp(gd.x, -HALF + GD.radius, HALF - GD.radius)
    gd.y = Math.min(gd.y, 120)
    gd.walk += Math.hypot(gd.vx, gd.vy) * dt * 0.06
    // guards fall in too: back out a little behind
    if (this.inPit(gd.x, gd.y) && !gd.carry) {
      this.fx.burst(gd.x, gd.y, { n: 8, color: C.white, speed: [60, 160], size: [3, 6] })
      gd.y += 140; gd.stun = 0.8; sfx.fall()
      while (this.inPit(gd.x, gd.y)) gd.y += 40
    }
    const k = this.king
    if (input.wasPressed(s, 'action') && gd.stun <= 0) {
      if (gd.carry) this.release(gd)
      else if (k.state === 'walk' && Math.hypot(k.x - gd.x, k.y - gd.y) < 62) {
        gd.carry = true
        k.state = 'carried'
        k.carriedBy = gd
        k.lastHit = s; k.lastHitAt = this.t
        sfx.card()
        if (Math.random() < 0.5) this.say('내려놓아라!')
      }
    }
    // shoving: walking into the king pushes him
    if (!gd.carry && k.state === 'walk') {
      const dx = k.x - gd.x, dy = k.y - gd.y, d = Math.hypot(dx, dy), min = GD.radius + KG.radius
      if (d < min && d > 0) {
        const ux = dx / d, uy = dy / d
        k.x = gd.x + ux * min; k.y = gd.y + uy * min
        const into = gd.vx * ux + gd.vy * uy
        if (into > 100) {
          k.vx = ux * GD.shove; k.vy = uy * GD.shove
          k.stun = 0.35
          k.lastHit = s; k.lastHitAt = this.t
          if (this.t - gd.shoveAt > 0.8) { gd.shoveAt = this.t; this.grudge[s] += R.grudge.shove; sfx.bump(); if (Math.random() < 0.3) this.say(R.quotes[Math.floor(Math.random() * 3)]) }
        }
      }
    }
    if (gd.carry) { k.x = gd.x; k.y = gd.y - 6 }
  }

  release(gd) {
    const k = this.king
    gd.carry = false
    k.carriedBy = null
    const sp = Math.hypot(gd.vx, gd.vy)
    if (sp > 120) {
      // thrown!
      k.state = 'air'
      k.air = GD.throwTime
      k.vx = gd.face[0] * GD.throw; k.vy = gd.face[1] * GD.throw
      k.thrownBy = gd.slot
      this.grudge[gd.slot] += R.grudge.throw
      sfx.shoot()
      this.say('으아아!')
    } else {
      k.state = 'walk'
      k.x = gd.x + gd.face[0] * 40; k.y = gd.y + gd.face[1] * 40
      k.vx = k.vy = 0
      sfx.bump()
    }
  }

  target() {
    const k = this.king
    let best = null, bd = Infinity
    for (const s of this.shinies) {
      if (s.got || s.y > k.y + 20 || k.y - s.y > KG.see) continue
      const d = Math.hypot(s.x - k.x, s.y - k.y)
      if (d < bd) { bd = d; best = s }
    }
    return best
  }

  updateKing(dt) {
    const k = this.king
    if ((k.quoteT -= dt) <= 0) { k.quoteT = 6 + Math.random() * 5; if (k.state === 'walk') this.say(Phaser.Utils.Array.GetRandom(R.quotes)) }
    if (k.state === 'carried') { k.walk += dt * 4; return }
    if (k.state === 'fall') {
      k.fall -= dt
      if (k.fall <= 0) { k.state = 'walk'; k.x = k.safe.x; k.y = k.safe.y; k.vx = k.vy = 0; this.fx.ring(k.x, k.y, { color: C.white, r0: 10, r1: 50 }) }
      return
    }
    if (k.state === 'air') {
      k.air -= dt
      k.x += k.vx * dt; k.y += k.vy * dt
      k.x = Phaser.Math.Clamp(k.x, -HALF + KG.radius, HALF - KG.radius)
      if (k.air <= 0) {
        k.state = 'walk'
        k.vx = k.vy = 0
        this.fx.burst(k.x, k.y + 10, { n: 10, color: C.white, speed: [60, 160], size: [4, 7] })
        this.fx.shake(100, 0.005)
        if (!this.inPit(k.x, k.y)) this.hurtKing(DMG.throw, 'throw', k.thrownBy)
      }
      return
    }
    // walking: straight at the shiny thing, or up the road
    const tg = this.target()
    k.tg = tg
    let tx = tg ? tg.x : k.x * 0.97, ty = tg ? tg.y : k.y - 100
    const dx = tx - k.x, dy = ty - k.y, d = Math.hypot(dx, dy) || 1
    const sp = (this.solo ? KG.soloSpeed : KG.speed) * (this.inMud(k.x, k.y) ? 0.4 : 1)
    if (k.stun > 0) { k.stun -= dt; k.vx *= Math.exp(-5 * dt); k.vy *= Math.exp(-5 * dt) } else { k.vx = approach(k.vx, dx / d * sp, 6, dt); k.vy = approach(k.vy, dy / d * sp, 6, dt) }
    k.x += k.vx * dt
    k.y += k.vy * dt
    k.x = Phaser.Math.Clamp(k.x, -HALF + KG.radius, HALF - KG.radius)
    k.y = Math.min(k.y, 60)
    k.walk += Math.hypot(k.vx, k.vy) * dt * 0.06
    if (tg && Math.hypot(tg.x - k.x, tg.y - k.y) < 30) {
      tg.got = true
      this.shiny++
      this.fx.text(tg.x, tg.y - 30, `+${R.score.shiny}`, S.c.accent, 26)
      this.fx.burst(tg.x, tg.y, { n: 12, color: [C.yellow, C.white], shape: 'tri', speed: [80, 220], size: [4, 7] })
      sfx.coin()
      this.say('반짝반짝!')
    }
    const pit = this.inPit(k.x, k.y)
    if (pit) {
      k.state = 'fall'
      k.fall = 1
      k.fallX = k.x; k.fallY = k.y
      // climb back out a little behind
      let sx = k.x, sy = k.y + 150
      while (this.inPit(sx, sy)) sy += 40
      k.safe = { x: sx, y: sy }
      sfx.fall()
      if (pit.water) sfx.splash()
      this.hurtKing(DMG.fall, 'fall')
      return
    }
    if (this.inMud(k.x, k.y) && Math.random() < dt * 0.4) this.say('신발이…')
    // the gate at the end of the stage
    if (-k.y >= this.len && !this.stageDone) this.stageClear()
  }

  updateHazards(dt) {
    const k = this.king
    const kingDown = k.state === 'walk'
    for (const r of this.rakes) {
      if (r.flip > 0) { r.flip -= dt; continue }
      if (kingDown && Math.hypot(k.x - r.x, k.y - r.y) < 26) { r.flip = 1; k.stun = 0.6; k.vy = 120; this.hurtKing(DMG.rake, 'rake'); this.say('아야!') }
      for (const gd of this.guards) if (Math.hypot(gd.x - r.x, gd.y - r.y) < 22) { r.flip = 1; gd.stun = 0.6; sfx.bump() }
    }
    for (const b of this.bees) {
      b.t += dt
      if (b.rest > 0) b.rest -= dt
      const near = kingDown || k.state === 'carried' ? Math.hypot(k.x - b.hive.x, k.y - b.hive.y) < 300 : false
      b.chase = near && b.rest <= 0
      const tx = b.chase ? k.x : b.hive.x + Math.cos(b.t * 2) * 50, ty = b.chase ? k.y : b.hive.y + Math.sin(b.t * 3) * 30
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1
      b.vx = approach(b.vx, dx / d * (b.chase ? 170 : 90) + Math.cos(b.t * 9) * 60, 4, dt)
      b.vy = approach(b.vy, dy / d * (b.chase ? 170 : 90) + Math.sin(b.t * 11) * 60, 4, dt)
      b.x += b.vx * dt; b.y += b.vy * dt
      if (b.chase && d < 26 && this.t - b.stingAt > 1.3) { b.stingAt = this.t; this.hurtKing(DMG.sting, 'sting'); this.say('벌이다!') }
      // guards running through scatter the bees
      for (const gd of this.guards) if (Math.hypot(gd.x - b.x, gd.y - b.y) < 30 && Math.hypot(gd.vx, gd.vy) > 120) { b.rest = 5; b.vx = (b.x - gd.x) * 8; b.vy = (b.y - gd.y) * 8; sfx.card() }
    }
    for (const c of this.carts) {
      if (Math.abs(c.y - k.y) > 800) continue
      c.x += c.dir * c.speed * dt
      if (c.x > HALF - 40 || c.x < -HALF + 40) c.dir = -c.dir
      if (kingDown && Math.abs(k.x - c.x) < 50 && Math.abs(k.y - c.y) < 40 && !(k.cartAt > this.t - 1)) {
        k.cartAt = this.t
        k.vx = c.dir * 300; k.vy = 0; k.stun = 0.6
        this.hurtKing(DMG.cart, 'cart')
        this.fx.shake(150, 0.008)
      }
      for (const gd of this.guards) if (Math.abs(gd.x - c.x) < 46 && Math.abs(gd.y - c.y) < 36) { gd.vx = c.dir * 400; gd.stun = 0.5 }
    }
  }

  stageClear() {
    this.stageDone = true
    this.hud.popup(null, '통과!')
    sfx.win()
    for (const gd of this.guards) if (gd.carry) { gd.carry = false }
    if (this.stage >= R.stages.length) return this.end(true)
    this.time.delayedCall(1500, () => { this.fx.clear(); this.startStage() })
  }

  end(won) {
    if (this.done) return
    this.done = true
    const bonus = won ? Math.max(0, Math.round((R.score.par - this.t) * R.score.perSecond)) : 0
    const total = this.dignity * R.score.dignity + this.shiny * R.score.shiny + bonus
    this.hud.setScore('team', total)
    let label = `품위 ${this.dignity} · 반짝이 ${this.shiny}`
    if (!this.solo) {
      const [a, b] = this.players
      const worst = this.grudge[a.slot] === this.grudge[b.slot] ? null : (this.grudge[a.slot] > this.grudge[b.slot] ? a : b)
      label = worst ? `추방: ${SHAPE[worst.slot]} ${worst.name}` : '추방 없음'
    }
    if (won) { this.hud.popup(null, '대관식!'); sfx.win() } else { this.hud.popup(null, '대관식 취소…'); sfx.lose() }
    this.onEnd({
      mode: 'team', headline: won ? '대관식!' : '대관식 취소…', scoreLabel: label,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total }))
    })
  }

  // ---------- drawing ----------
  render() {
    const k = this.king
    const cam = this.cameras.main
    cam.scrollX = approach(cam.scrollX, k.x * 0.4 - 640, 4, 1 / 60)
    cam.scrollY = approach(cam.scrollY, k.y - 430, 4, 1 / 60)
    const top = cam.scrollY - 100, bottom = cam.scrollY + 820
    this.drawGround(top, bottom)
    const g = this.g
    g.clear()
    const things = []
    for (const s of this.shinies) if (!s.got && s.y > top && s.y < bottom) things.push({ y: s.y, f: () => this.drawShiny(s) })
    for (const r of this.rakes) if (r.y > top && r.y < bottom) things.push({ y: r.y, f: () => this.drawRake(r) })
    for (const c of this.carts) if (c.y > top && c.y < bottom) things.push({ y: c.y, f: () => this.drawCart(c) })
    for (const gd of this.guards) things.push({ y: gd.y, f: () => this.drawGuard(gd) })
    if (k.state !== 'carried') things.push({ y: k.y, f: () => this.drawKing() })
    things.sort((a, b) => a.y - b.y).forEach(t => t.f())
    if (k.state === 'carried') this.drawKing()
    for (const b of this.bees) if (b.y > top && b.y < bottom) this.drawBee(b)
    // the king's target: a dotted line and "!"
    if (k.state === 'walk' && k.tg) {
      for (let f = 0.15; f < 1; f += 0.12) g.fillStyle(C.yellow, 0.9).fillCircle(k.x + (k.tg.x - k.x) * f, k.y + (k.tg.y - k.y) * f, 4)
    }
    this.bang.setPosition(k.x + 28, k.y - 60 + Math.sin(this.t * 8) * 3).setVisible(k.state === 'walk' && !!k.tg)
    this.bubble.setPosition(k.x, k.y - 70)
    this.fx.draw(g)
  }

  drawGround(top, bottom) {
    const g = this.groundG
    const P = this.Pground
    g.clear()
    const left = this.cameras.main.scrollX - 100, right = left + 1480
    g.fillStyle(C[this.def.bg]).fillRect(left, top, right - left, bottom - top)
    g.fillStyle(hex(this.def.ground)).fillRect(-HALF, top, R.width, bottom - top)
    g.fillStyle(shade(hex(this.def.ground), -0.05))
    for (let y = Math.floor(top / 100) * 100; y < bottom; y += 100) for (let x = -HALF; x < HALF; x += 100) if (((x + y) / 100) % 2 === 0) g.fillRect(x, y, 100, 100)
    g.lineStyle(6, C.ink).lineBetween(-HALF, top, -HALF, bottom).lineBetween(HALF, top, HALF, bottom)
    for (let y = Math.floor(top / 110) * 110; y < bottom; y += 110) for (const side of [-1, 1]) P.circle(side * (HALF + 50 + hash(y + side) * 60), y, 30, C.leaf, { shine: true })
    // the gate at the end
    const gy = -this.len
    if (gy > top - 200 && gy < bottom) {
      P.rect(-160, gy - 120, 60, 140, C.slate, { r: 8, shine: true })
      P.rect(100, gy - 120, 60, 140, C.slate, { r: 8, shine: true })
      P.rect(-170, gy - 150, 340, 50, C.red, { r: 10, shine: true })
      g.fillStyle(C.yellow).fillTriangle(-20, gy - 150, 20, gy - 150, 0, gy - 185)
    }
    for (const p of this.pits) {
      if (p.y > bottom || (p.kind === 'rect' ? p.y + p.h : p.y + p.r) < top) continue
      if (p.kind === 'rect') {
        g.fillStyle(C.ink).fillRect(p.x - 5, p.y - 5, p.w + 10, p.h + 10)
        g.fillStyle(p.water ? C.water : 0x1a1d2b).fillRect(p.x, p.y, p.w, p.h)
        if (p.water) { g.lineStyle(4, C.waterLight, 0.8); for (let x = p.x + 20; x < p.x + p.w - 20; x += 60) g.lineBetween(x, p.y + 30 + Math.sin(this.t * 2 + x) * 4, x + 26, p.y + 30 + Math.sin(this.t * 2 + x) * 4) } else { g.fillStyle(0x2c3144).fillRect(p.x, p.y, p.w, 18) }
      } else {
        g.fillStyle(C.ink).fillCircle(p.x, p.y, p.r + 5)
        g.fillStyle(0x1a1d2b).fillCircle(p.x, p.y, p.r)
        g.fillStyle(0x8a93a8).fillEllipse(p.x + p.r + 10, p.y + 10, 36, 22)
      }
    }
    for (const b of this.bridges) {
      if (b.y > bottom || b.y + b.h < top) continue
      P.rect(b.x, b.y, b.w, b.h, C.wood, { r: 6, shine: true })
      g.lineStyle(4, shade(C.wood, -0.25))
      for (let y = b.y + 20; y < b.y + b.h; y += 22) g.lineBetween(b.x + 6, y, b.x + b.w - 6, y)
    }
    for (const m of this.muds) if (m.y > top - 100 && m.y < bottom + 100) { g.fillStyle(C.brown).fillEllipse(m.x, m.y, m.rx * 2, m.ry * 2); g.fillStyle(shade(C.brown, 0.2)).fillCircle(m.x - 40, m.y - 10, 10).fillCircle(m.x + 50, m.y + 20, 8) }
    for (const h of this.hives) if (h.y > top - 100 && h.y < bottom + 100) {
      P.ellipse(h.x, h.y, 60, 74, C.yellow, { shine: true })
      g.lineStyle(5, shade(C.yellow, -0.35)).lineBetween(h.x - 26, h.y - 10, h.x + 26, h.y - 10).lineBetween(h.x - 26, h.y + 12, h.x + 26, h.y + 12)
      g.fillStyle(C.ink).fillCircle(h.x, h.y + 22, 7)
    }
  }

  drawShiny(s) {
    const P = this.P
    const g = this.g
    const bob = Math.sin(this.t * 4 + s.x) * 4
    const x = s.x, y = s.y + bob
    if (s.kind === 'coin') P.ellipse(x, y, 10 + 16 * Math.abs(Math.sin(this.t * 3 + s.y)), 26, C.yellow, { shine: true })
    else if (s.kind === 'crown') P.poly([{ x: x - 16, y: y + 10 }, { x: x - 16, y: y - 10 }, { x: x - 8, y: y }, { x, y: y - 14 }, { x: x + 8, y }, { x: x + 16, y: y - 10 }, { x: x + 16, y: y + 10 }], C.yellow, { shine: true })
    else { P.circle(x, y, 16, 0xffd1dc, { shine: true }); g.fillStyle(C.red).fillCircle(x, y - 4, 5) }
    const a = this.t * 3 + s.x
    g.fillStyle(C.white).fillCircle(x + Math.cos(a) * 22, y + Math.sin(a) * 22, 3)
  }

  drawRake(r) {
    const flip = r.flip > 0 ? Math.sin(r.flip * Math.PI) : 0
    const P = this.P
    const len = 34 * (1 - flip * 0.5)
    P.stick(r.x, r.y, r.x + Math.cos(r.a) * len, r.y + Math.sin(r.a) * len - flip * 30, 6, C.wood, {})
    P.rect(r.x - 10, r.y - 5, 20, 10, 0x9aa6c4, { r: 3, shadow: false })
  }

  drawCart(c) {
    const P = this.P
    P.rect(c.x - 46, c.y - 30, 92, 60, C.wood, { r: 8, shine: true })
    for (const dx of [-30, 30]) for (const dy of [-34, 34]) P.circle(c.x + dx, c.y + dy, 9, C.ink, { shadow: false })
    P.circle(c.x - 12, c.y - 6, 12, C.red, { shadow: false, shine: true })
    P.circle(c.x + 14, c.y + 4, 12, C.orange, { shadow: false, shine: true })
  }

  drawBee(b) {
    const g = this.g
    const flap = Math.sin(this.t * 30) * 5
    g.fillStyle(C.white, 0.85).fillEllipse(b.x - 5, b.y - 8 + flap * 0.3, 10, 7 + flap).fillEllipse(b.x + 5, b.y - 8 + flap * 0.3, 10, 7 + flap)
    g.fillStyle(C.ink).fillEllipse(b.x, b.y, 18, 13)
    g.fillStyle(C.yellow).fillEllipse(b.x, b.y, 14, 10)
    g.fillStyle(C.ink).fillRect(b.x - 1, b.y - 5, 3, 10)
  }

  drawGuard(gd) {
    const P = this.P
    const g = this.g
    const bob = Math.abs(Math.sin(gd.walk)) * 3
    const col = pcol(gd.slot)
    g.fillStyle(0x000000, 0.22).fillEllipse(gd.x, gd.y + 16, 36, 12)
    const y = gd.y - bob
    if (gd.slot === 1) P.circle(gd.x, y, 20, col, { shadow: false, shine: true })
    else P.poly([{ x: gd.x, y: y - 24 }, { x: gd.x + 22, y: y + 16 }, { x: gd.x - 22, y: y + 16 }], col, { shadow: false, shine: true })
    // a guard's spear, held upright
    P.stick(gd.x + 20, y + 8, gd.x + 20, y - 34, 5, C.wood, { shadow: false })
    P.poly([{ x: gd.x + 20, y: y - 48 }, { x: gd.x + 27, y: y - 34 }, { x: gd.x + 13, y: y - 34 }], 0xdde3ef, { shadow: false })
    if (gd.stun > 0) for (let i = 0; i < 3; i++) { const a = this.t * 7 + i * 2.1; g.fillStyle(C.yellow).fillCircle(gd.x + Math.cos(a) * 20, y - 30 + Math.sin(a) * 6, 4) }
  }

  drawKing() {
    const k = this.king
    const P = this.P
    const g = this.g
    let s = 1, x = k.x, y = k.y
    if (k.state === 'fall') {
      const f = 1 - k.fall
      s = Math.max(0.05, 1 - f * 1.2)
      if (s <= 0.06) return
    }
    const z = k.state === 'air' ? Math.sin((1 - k.air / GD.throwTime) * Math.PI) * 60 : k.state === 'carried' ? 34 : 0
    const bob = k.state === 'walk' ? Math.abs(Math.sin(k.walk * 1.5)) * 3 : 0
    g.fillStyle(0x000000, 0.22).fillEllipse(k.x, k.y + 20, 50 * s, 16 * s)
    y = y - z - bob
    // robe, fur trim, crown
    P.circle(x, y, (KG.radius + 4) * s, C.purple, { shadow: false, shine: true })
    g.lineStyle(7 * s, C.white).strokeCircle(x, y, (KG.radius + 1) * s)
    const cs = s * (1 + (k.stun > 0 ? Math.sin(this.t * 30) * 0.08 : 0))
    P.poly([
      { x: x - 18 * cs, y: y - 4 * cs }, { x: x - 18 * cs, y: y - 26 * cs }, { x: x - 9 * cs, y: y - 14 * cs }, { x, y: y - 30 * cs },
      { x: x + 9 * cs, y: y - 14 * cs }, { x: x + 18 * cs, y: y - 26 * cs }, { x: x + 18 * cs, y: y - 4 * cs }
    ], C.yellow, { shadow: false, shine: true })
    g.fillStyle(C.red).fillCircle(x, y - 12 * cs, 4 * cs)
  }
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
