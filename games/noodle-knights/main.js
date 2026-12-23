// 국수 기사단 (Noodle Knights, game-options #16).
// Wobbly knights with weapons far too heavy for them. Wind up, whip the weapon round,
// knock the other knight off the platform — without flinging yourself off too.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, mix, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const C = S.n
const K = R.knight
const W = R.swing
const CX = 640, CY = 415
const SONG = {
  bpm: 132,
  tracks: [
    { notes: 'D3 - D3 F3 G3 - A3 - C4 - A3 G3 F3 - D3 -', vol: 0.15, type: 'triangle' },
    { notes: 'D5 - F5 - A5 G5 F5 - E5 - C5 - D5 - - - A4 - C5 D5 F5 - E5 D5 C5 - A4 - D5 - - -', vol: 0.05, len: 0.5 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.versus(players)
    hud.keyHints([
      { slot: 1, items: [{ keys: ['W', 'A', 'S', 'D'], label: '이동' }, { keys: ['F'], label: '휘두르기' }, { keys: ['G'], label: '점프' }] },
      { slot: 2, items: [{ keys: ['↑', '←', '↓', '→'], label: '이동' }, { keys: ['.'], label: '휘두르기' }, { keys: ['/'], label: '점프' }] }
    ])
    const scene = new SumoScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.sand })
    music(SONG)
    return g
  }
})

class SumoScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('sumo')
    this.players = players
    this.hud = hud
    this.onEnd = onEnd
    this.score = { 1: 0, 2: 0 }
    this.round = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.bgL = bakedLayer(this)
    this.Pbg = painter(this.bgL.g, S)
    this.under = this.add.graphics()
    this.arenaG = this.add.graphics()
    this.Parena = painter(this.arenaG, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.labels = {}
    this.wlabels = {}
    for (const p of this.players) {
      this.labels[p.slot] = this.add.text(0, 0, `${p.slot}P`, worldText(S, S.c[`p${p.slot}`], 20)).setOrigin(0.5).setDepth(40)
      this.wlabels[p.slot] = this.add.text(0, 0, '', worldText(S, '#ffffff', 18)).setOrigin(0.5).setDepth(40)
    }
    this.startRound()
  }

  // ---------- rounds ----------
  startRound() {
    this.round++
    const a = R.arenas[(this.round - 1) % R.arenas.length]
    this.arena = { ...a, r: a.r, w: a.w, h: a.h }
    this.time0 = 0
    this.over = false
    this.intro = this.round === 1 ? 0 : 0.8
    this.labelT = 2.6
    this.cakes = []
    if (a.cakes) {
      for (let i = 0; i < a.cakes; i++) {
        const ang = (i / a.cakes) * Math.PI * 2 + 0.4
        const d = i % 2 ? a.r * 0.55 : a.r * 0.32
        this.cakes.push({ x: CX + Math.cos(ang) * d, y: CY + Math.sin(ang) * d, a: ang + 1.2, r: 20 })
      }
    }
    const spread = a.shape === 'rect' ? a.w * 0.28 : a.r * 0.55
    this.knights = this.players.map((p, i) => {
      const wp = R.weapons[Math.floor(Math.random() * R.weapons.length)]
      const face = i === 0 ? 0 : Math.PI
      return {
        slot: p.slot, x: CX + (i === 0 ? -spread : spread), y: CY, vx: 0, vy: 0, face,
        w: wp, th: face + 0.9, om: 0, charge: 0, charging: false, swingT: 0, hit: false,
        air: 0, stun: 0, fall: 0, out: false, squash: 0, flash: 0
      }
    })
    for (const k of this.knights) this.wlabels[k.slot].setText(k.w.name)
    this.drawBackground()
    this.hud.setClock(clockText(R.roundSeconds))
  }

  drawBackground() {
    const g = this.bgL.g
    const a = this.arena
    g.clear()
    const bg = C[a.bg]
    g.fillStyle(bg).fillRect(0, 0, 1280, 720)
    g.fillStyle(shade(bg, 0.1))
    for (let i = -4; i < 30; i++) g.fillPoints([{ x: i * 80, y: 0 }, { x: i * 80 + 40, y: 0 }, { x: i * 80 - 260, y: 720 }, { x: i * 80 - 300, y: 720 }], true)
    if (a.id === 'pan') {
      // pan handle sticking out
      this.Pbg.rect(CX + a.r - 10, CY - 26, 300, 52, 0x3a3f4f, { r: 20 })
    }
    if (a.id === 'fan') {
      // the giant fan sits in the corner
      this.Pbg.circle(140, 600, 120, 0xdde3ef, { shine: true })
      g.fillStyle(C.ink).fillCircle(140, 600, 22)
    }
    this.bgL.commit()
  }

  // ---------- platform ----------
  onPlatform(x, y, margin = 0) {
    const a = this.arena
    if (a.shape === 'circle') return (x - CX) ** 2 + (y - CY) ** 2 < (a.r + margin) ** 2
    const hw = a.w / 2 + margin, hh = a.h / 2 + margin
    return Math.abs(x - CX) < hw && Math.abs(y - CY) < hh
  }

  shrink(dt) {
    const a = this.arena
    const d = R.shrinkPerSecond * dt
    if (a.shape === 'circle') a.r = Math.max(R.minSize, a.r - d)
    else { a.w = Math.max(R.minSize * 2, a.w - d * 2); a.h = Math.max(R.minSize, a.h - d * 2) }
    this.cakes = this.cakes.filter(c => this.onPlatform(c.x, c.y, -c.r))
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.labelT > 0) this.labelT -= dt
    if (this.intro > 0 && (this.intro -= dt) <= 0) { this.hud.popup(null, '시작!'); sfx.go() }
    const live = !this.over && this.intro <= 0
    if (live) {
      this.time0 += dt
      const left = R.roundSeconds - this.time0
      this.hud.setClock(clockText(left), left < 6)
      if (left <= 0) this.shrink(dt)
    }
    if (this.over && this.nextIn != null && (this.nextIn -= dt) <= 0) { this.nextIn = null; this.fx.clear(); this.startRound() }
    for (const k of this.knights) this.updateKnight(k, dt, live)
    this.collideKnights()
    this.weaponHits()
    this.checkFalls(dt)
    // weather: wind particles, road stripes
    const a = this.arena
    if (a.wind && Math.random() < dt * 40) {
      const ang = this.windAngle()
      this.fx.burst(CX - Math.cos(ang) * 700 + (Math.random() - 0.5) * 900 * Math.sin(ang), CY - Math.sin(ang) * 500 + (Math.random() - 0.5) * 900 * Math.cos(ang), { n: 1, color: C.white, vx: Math.cos(ang) * 700, vy: Math.sin(ang) * 700, speed: [0, 1], size: [2, 4], life: [1, 1.5], drag: 0, alpha: 0.7 })
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  windAngle() { return -0.6 + Math.sin(this.t * 0.35) * 1.1 }

  updateKnight(k, dt, live) {
    if (k.out) return
    k.squash = approach(k.squash, 0, 10, dt)
    if (k.flash > 0) k.flash -= dt
    if (k.fall) { k.fall += dt; k.x += k.vx * dt * 0.3; k.y += k.vy * dt * 0.3; k.th += k.om * dt; return }
    const p = k.slot
    const a = this.arena
    const control = live && k.stun <= 0
    if (k.stun > 0) k.stun -= dt
    let ix = 0, iy = 0
    if (control) {
      ix = (input.isDown(p, 'right') ? 1 : 0) - (input.isDown(p, 'left') ? 1 : 0)
      iy = (input.isDown(p, 'down') ? 1 : 0) - (input.isDown(p, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; k.face = Math.atan2(iy, ix) }
      if (input.wasPressed(p, 'special') && k.air <= 0) { k.air = K.jump; k.squash = -1; sfx.card() }
    }
    // wind-up while the button is held; release to swing
    const holding = control && input.isDown(p, 'action') && k.swingT <= 0
    if (holding) {
      if (!k.charging) { k.charging = true; k.charge = 0 }
      k.charge = Math.min(W.maxCharge, k.charge + dt)
      if (k.charge >= W.maxCharge && !k.full) { k.full = true; k.flash = 0.15; sfx.coin() }
    } else if (k.charging) {
      k.charging = false
      k.full = false
      const power = k.charge / W.maxCharge
      k.om = -(W.base + W.extra * power) / Math.sqrt(k.w.mass)
      k.swingT = W.time
      k.hit = false
      k.squash = 0.6
      sfx.shoot()
    }
    const slow = k.charging ? K.windSlow : 1
    const speed = K.speed * slow / Math.sqrt(0.6 + k.w.mass * 0.4)
    const ax = ix * K.accel, ay = iy * K.accel
    const prevVx = k.vx, prevVy = k.vy
    k.vx += ax * dt
    k.vy += ay * dt
    const sp = Math.hypot(k.vx, k.vy)
    if ((ix || iy) && sp > speed) { k.vx *= speed / sp; k.vy *= speed / sp }
    // forces from the arena
    if (a.sway && live) k.vy += Math.sin(this.t * 1.15) * Math.sin(this.t * 0.37 + 1) * a.sway * dt * 2
    if (a.wind && live) {
      const ang = this.windAngle(), gust = 0.6 + 0.4 * Math.sin(this.t * 0.9)
      k.vx += Math.cos(ang) * a.wind * gust * dt
      k.vy += Math.sin(ang) * a.wind * gust * dt
    }
    const fr = a.ice ? K.iceFriction : (ix || iy) ? K.friction * 0.3 : K.friction
    if (k.air <= 0) { const f = Math.exp(-fr * dt); k.vx *= f; k.vy *= f }
    // the swing drags its owner outward while it spins
    if (k.swingT > 0) {
      const L = k.w.length
      const pull = k.w.mass * k.om * k.om * (L / 2) * W.pull
      k.vx += Math.cos(k.th) * pull * dt
      k.vy += Math.sin(k.th) * pull * dt
    }
    k.x += k.vx * dt
    k.y += k.vy * dt
    if (k.air > 0 && (k.air -= dt) <= 0) {
      k.squash = 1
      this.fx.burst(k.x, k.y + 16, { n: 6, color: C.white, speed: [40, 120], size: [4, 7], life: [0.2, 0.35] })
    }
    // rice cakes block bodies
    for (const c of this.cakes) {
      const dx = k.x - c.x, dy = k.y - c.y, d = Math.hypot(dx, dy), min = c.r + K.radius
      if (d < min && d > 0 && k.air <= 0) {
        k.x = c.x + dx / d * min; k.y = c.y + dy / d * min
        const vn = k.vx * dx / d + k.vy * dy / d
        if (vn < 0) { k.vx -= 1.5 * vn * dx / d; k.vy -= 1.5 * vn * dy / d }
      }
    }
    // the weapon: a spring pulls it toward where it is held; moving makes it lag behind
    const accX = (k.vx - prevVx) / Math.max(dt, 1e-4), accY = (k.vy - prevVy) / Math.max(dt, 1e-4)
    const lag = (accX * Math.sin(k.th) - accY * Math.cos(k.th)) / (k.w.length * 0.5) * 0.35
    const inertia = 0.6 + k.w.mass * 0.6
    if (k.swingT > 0) {
      k.swingT -= dt
      k.om *= Math.exp(-1.4 * dt)
    } else {
      const target = k.face + 0.9 + (k.charging ? 1.5 * (k.charge / W.maxCharge) : 0)
      const alpha = (W.spring * wrap(target - k.th) - W.damping * k.om) / inertia + lag
      k.om += alpha * dt
    }
    k.th += k.om * dt
  }

  holdPoint(k) { return { x: k.x + Math.cos(k.th) * K.radius * 0.7, y: k.y + Math.sin(k.th) * K.radius * 0.7 } }
  tip(k) { const h = this.holdPoint(k); return { x: h.x + Math.cos(k.th) * k.w.length, y: h.y + Math.sin(k.th) * k.w.length } }

  weaponHits() {
    const [a, b] = this.knights
    if (!a || !b) return
    // clash: two swings meeting bounce apart
    if (a.swingT > 0 && b.swingT > 0 && !a.fall && !b.fall && segHit(this.holdPoint(a), this.tip(a), this.holdPoint(b), this.tip(b))) {
      a.om = -a.om * 0.6; b.om = -b.om * 0.6
      a.swingT = b.swingT = 0
      const m = this.tip(a)
      this.fx.burst(m.x, m.y, { n: 16, color: [C.yellow, C.white], shape: 'tri', speed: [150, 380], size: [4, 8] })
      this.fx.hitstop(0.06)
      sfx.hit()
      return
    }
    for (const [att, vic] of [[a, b], [b, a]]) {
      if (att.fall || vic.fall || vic.out || vic.air > 0) continue
      const h = this.holdPoint(att), t = this.tip(att)
      const c = closest(h, t, vic)
      const reach = K.radius + att.w.width / 2
      if (c.d > reach) continue
      const spin = Math.abs(att.om)
      const u = c.u * att.w.length + K.radius * 0.7
      const dirSign = Math.sign(att.om) || 1
      const px = -Math.sin(att.th) * dirSign, py = Math.cos(att.th) * dirSign
      if (att.swingT > 0 && spin > W.minSpin && !att.hit) {
        att.hit = true
        // hits further along the weapon push harder (u), and the tip a touch more on top (tipBonus)
        const impulse = W.hit * spin * u * att.w.mass * (1 + W.tipBonus * c.u)
        vic.vx += px * impulse; vic.vy += py * impulse
        vic.stun = att.w.stun ?? W.stun
        vic.squash = 1
        att.vx -= px * impulse * 0.1; att.vy -= py * impulse * 0.1
        const power = Math.min(1, impulse / 900)
        this.fx.hitstop(0.04 + power * 0.08)
        this.fx.shake(120 + power * 120, 0.004 + power * 0.01)
        this.fx.ring(c.x, c.y, { color: C.white, r0: 10, r1: 40 + power * 60, width: 8 })
        this.fx.burst(c.x, c.y, { n: 8 + Math.round(power * 14), color: [pcol(att.slot), C.yellow, C.white], shape: 'square', speed: [120, 260 + power * 300], size: [4, 9] })
        if (att.w.id === 'hammer') sfx.coin()
        sfx.hit()
      } else if (c.d < reach - 2) {
        // a resting weapon just nudges
        const nx = (vic.x - c.x) / (c.d || 1), ny = (vic.y - c.y) / (c.d || 1)
        vic.x += nx * (reach - c.d) * 0.5; vic.y += ny * (reach - c.d) * 0.5
      }
    }
  }

  collideKnights() {
    const [a, b] = this.knights
    if (!a || !b || a.fall || b.fall || (a.air > 0) !== (b.air > 0)) return
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = K.radius * 2
    if (d >= min || d === 0) return
    const ux = dx / d, uy = dy / d, push = (min - d) / 2
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
    if (rel < 0) {
      a.vx += rel * ux; a.vy += rel * uy; b.vx -= rel * ux; b.vy -= rel * uy
      if (rel < -120) { sfx.bump(); a.squash = b.squash = 0.6 }
    }
  }

  checkFalls(dt) {
    for (const k of this.knights) {
      if (!k.fall && !k.out && k.air <= 0 && !this.onPlatform(k.x, k.y)) { k.fall = dt; sfx.fall() }
      if (k.fall > 0.7 && !k.out) {
        k.out = true
        this.fx.ring(k.x, k.y, { color: C.white, r0: 10, r1: 70 })
        this.fx.shake(140, 0.006)
      }
    }
    if (this.over) return
    const fallen = this.knights.filter(k => k.fall)
    if (!fallen.length) return
    if (!this.fallAt) this.fallAt = this.t
    if (this.t - this.fallAt < 0.45) return
    this.fallAt = null
    this.over = true
    if (fallen.length === 2) {
      this.hud.popup(null, '무승부')
      sfx.lose()
    } else {
      const w = this.knights.find(k => k !== fallen[0])
      this.score[w.slot]++
      this.hud.setScore(w.slot, this.score[w.slot])
      this.hud.popup('+1', null)
      this.fx.text(w.x, w.y - 60, '+1', S.c[`p${w.slot}`], 44)
      this.fx.burst(w.x, w.y, { n: 18, color: [pcol(w.slot), C.yellow, C.white], shape: 'tri', speed: [150, 380], size: [5, 10] })
      sfx.point()
      if (this.score[w.slot] >= R.winScore) {
        this.fx.slowmo(0.35, 1.2)
        this.onEnd({ mode: 'versus', players: this.players.map(p => ({ ...p, score: this.score[p.slot], points: this.score[p.slot] * R.pointsPerScore })) })
        return
      }
    }
    this.nextIn = 2
  }

  // ---------- drawing ----------
  render() {
    this.drawArena()
    const g = this.g
    g.clear()
    const order = [...this.knights].sort((a, b) => (b.fall > 0) - (a.fall > 0) || a.y - b.y)
    for (const k of order) this.drawKnight(k)
    this.fx.draw(g)
    for (const k of this.knights) {
      const show = this.labelT > 0 && !k.fall
      this.labels[k.slot].setPosition(k.x, k.y - 52).setVisible(show).setAlpha(Math.min(1, this.labelT))
      this.wlabels[k.slot].setPosition(k.x, k.y + 46).setVisible(show).setAlpha(Math.min(1, this.labelT))
    }
  }

  drawArena() {
    const g = this.arenaG
    const P = this.Parena
    const a = this.arena
    g.clear()
    if (a.id === 'bus') {
      // road rushing past under the bus
      g.fillStyle(0x4a5266).fillRect(0, CY - 260, 1280, 520)
      g.fillStyle(C.white)
      const off = (this.t * 600) % 160
      for (let x = -160; x < 1440; x += 160) { g.fillRect(x - off, CY - 236, 80, 10); g.fillRect(x - off, CY + 226, 80, 10) }
    }
    const intro = this.intro > 0 ? easeBack(Math.min(1, 1 - this.intro / 0.8)) : 1
    if (a.shape === 'circle') {
      const r = a.r * intro
      if (a.id === 'pan') {
        P.circle(CX, CY, r + 18, 0x3a3f4f, {})
        P.circle(CX, CY, r, 0xe8532a, { outline: false, shadow: false })
        g.fillStyle(0xf47a45)
        for (let i = 0; i < 9; i++) {
          const ang = i * 2.4, d = (i * 47) % (r * 0.85)
          const s = 8 + 5 * Math.sin(this.t * 3 + i)
          g.fillCircle(CX + Math.cos(ang) * d, CY + Math.sin(ang) * d, Math.max(2, s))
        }
      } else if (a.ice) {
        P.circle(CX, CY, r, 0xdff6ff, { shine: true })
        g.lineStyle(3, 0xa9dcf2)
        for (let i = 0; i < 6; i++) { const an = i * 1.05 + 0.3; g.lineBetween(CX + Math.cos(an) * r * 0.2, CY + Math.sin(an) * r * 0.2, CX + Math.cos(an + 0.2) * r * 0.8, CY + Math.sin(an + 0.2) * r * 0.8) }
      } else {
        P.circle(CX, CY, r, 0xf4dfaa, {})
        g.lineStyle(14, 0xc9a35a).strokeCircle(CX, CY, r - 22)
        g.lineStyle(6, C.white).lineBetween(CX - 40, CY - 30, CX - 40, CY + 30).lineBetween(CX + 40, CY - 30, CX + 40, CY + 30)
      }
    } else {
      const w = a.w * intro, h = a.h * intro
      const col = a.id === 'bus' ? C.yellow : 0xe9e4ff
      P.rect(CX - w / 2, CY - h / 2, w, h, col, { r: 24, shine: a.id === 'bus' })
      if (a.id === 'bus') {
        g.fillStyle(shade(C.yellow, -0.15))
        for (let i = -2; i <= 2; i++) g.fillRoundedRect(CX + i * w * 0.18 - 30, CY - 22, 60, 44, 10)
      } else {
        g.lineStyle(4, 0xc9c0f2)
        for (let x = -w / 2 + 70; x < w / 2; x += 70) g.lineBetween(CX + x, CY - h / 2 + 8, CX + x, CY + h / 2 - 8)
      }
    }
    for (const c of this.cakes) {
      const ca = Math.cos(c.a), sa = Math.sin(c.a)
      const pts = [[-30, -c.r * 0.75], [30, -c.r * 0.75], [30, c.r * 0.75], [-30, c.r * 0.75]].map(([x, y]) => ({ x: c.x + x * ca - y * sa, y: c.y + x * sa + y * ca }))
      P.poly(pts, 0xfff6ea, { shine: true })
    }
    if (a.id === 'fan') {
      // the fan's blades spin and point the way the wind blows
      const ang = this.windAngle()
      for (let i = 0; i < 4; i++) {
        const b = this.t * 14 + i * Math.PI / 2
        g.fillStyle(0x9aa6c4).fillEllipse(140 + Math.cos(b) * 60, 600 + Math.sin(b) * 60, 70, 40)
      }
      g.fillStyle(C.ink).fillCircle(140, 600, 22)
      g.lineStyle(10, C.ink).lineBetween(140, 600, 140 + Math.cos(ang) * 100, 600 + Math.sin(ang) * 100)
    }
  }

  drawKnight(k) {
    if (k.out) return
    const g = this.g
    const P = this.P
    let s = 1
    if (k.fall) s = Math.max(0.05, 1 - k.fall / 0.7)
    if (this.intro > 0) s *= easeBack(Math.min(1, 1 - this.intro / 0.8))
    const z = k.air > 0 ? Math.sin((1 - k.air / K.jump) * Math.PI) * 24 : 0
    const r = K.radius * s * (1 + k.squash * 0.12)
    const x = k.x, y = k.y - z
    if (!k.fall) g.fillStyle(0x000000, 0.2).fillEllipse(k.x, k.y + r * 0.6, r * 2.2, r * 1)
    // charge ring
    if (k.charging) {
      const f = k.charge / W.maxCharge
      g.lineStyle(7, C.ink, 0.3).beginPath().arc(x, y, r + 14, 0, Math.PI * 2).strokePath()
      g.lineStyle(7, f >= 1 ? C.yellow : C.white).beginPath().arc(x, y, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f).strokePath()
    }
    this.drawWeapon(k, s, z)
    const col = k.flash > 0 ? C.white : mix(pcol(k.slot), C.ink, k.fall ? Math.min(0.6, k.fall) : 0)
    P.circle(x, y, r, col, { shadow: false, shine: true })
    // helmet slit facing forward, and the player's shape on top
    const fx = Math.cos(k.face), fy = Math.sin(k.face)
    g.lineStyle(5 * s, shade(pcol(k.slot), -0.4)).lineBetween(x + fx * r * 0.55 - fy * r * 0.35, y + fy * r * 0.55 + fx * r * 0.35, x + fx * r * 0.55 + fy * r * 0.35, y + fy * r * 0.55 - fx * r * 0.35)
    if (k.slot === 1) g.fillStyle(C.white).fillCircle(x - fx * r * 0.1, y - fy * r * 0.1, r * 0.28)
    else {
      const pts = [0, 1, 2].map(i => ({ x: x - fx * r * 0.1 + Math.cos(k.face + i * 2.094) * r * 0.38, y: y - fy * r * 0.1 + Math.sin(k.face + i * 2.094) * r * 0.38 }))
      g.fillStyle(C.white).fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y)
    }
    if (k.stun > 0 && !k.fall) {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 7 + i * 2.1
        g.fillStyle(C.yellow).fillCircle(x + Math.cos(a) * 22, y - 30 + Math.sin(a) * 7, 4)
      }
    }
  }

  drawWeapon(k, s, z) {
    const P = this.P
    const g = this.g
    const w = k.w
    const h = this.holdPoint(k)
    const ca = Math.cos(k.th), sa = Math.sin(k.th)
    // local frame: u along the weapon from the hand, v across it
    const pt = (u, v) => ({ x: h.x + (ca * u - sa * v) * s, y: h.y - z + (sa * u + ca * v) * s })
    const L = w.length, Wd = w.width
    const rect = (u0, u1, half, color, opt = {}) => P.poly([pt(u0, -half), pt(u1, -half), pt(u1, half), pt(u0, half)], color, { shadow: false, ...opt })
    // swing blur
    if (k.swingT > 0 && Math.abs(k.om) > W.minSpin) {
      for (let i = 1; i <= 3; i++) {
        const th = k.th - k.om * 0.018 * i
        g.lineStyle(Wd * s, C.white, 0.18).lineBetween(h.x, h.y - z, h.x + Math.cos(th) * L * s, h.y - z + Math.sin(th) * L * s)
      }
    }
    switch (w.id) {
      case 'baguette': {
        P.poly(capsule(pt, 0, L, Wd / 2), C.wood, { shadow: false, shine: true })
        g.lineStyle(3 * s, shade(C.wood, 0.35))
        for (let u = L * 0.25; u < L; u += L * 0.22) { const a = pt(u - 8, -Wd * 0.3), b = pt(u + 8, Wd * 0.3); g.lineBetween(a.x, a.y, b.x, b.y) }
        break
      }
      case 'fish': {
        const body = [pt(8, 0), pt(L * 0.35, -Wd / 2), pt(L * 0.8, -Wd * 0.35), pt(L, 0), pt(L * 0.8, Wd * 0.35), pt(L * 0.35, Wd / 2)]
        P.poly([pt(0, -Wd * 0.45), pt(14, 0), pt(0, Wd * 0.45)], shade(0x7fb6d6, -0.15), { shadow: false })
        P.poly(body, 0x7fb6d6, { shadow: false, shine: true })
        g.fillStyle(C.white, 0.6).fillCircle(pt(L * 0.55, -Wd * 0.15).x, pt(L * 0.55, -Wd * 0.15).y, 3 * s)
        break
      }
      case 'cone': {
        rect(0, L - 30, 4, 0x9aa6c4)
        P.poly([pt(L - 40, -Wd * 1.4), pt(L + 6, 0), pt(L - 40, Wd * 1.4)], C.orange, { shadow: false })
        const a = pt(L - 26, -Wd * 0.9), b = pt(L - 26, Wd * 0.9)
        g.lineStyle(5 * s, C.white).lineBetween(a.x, a.y, b.x, b.y)
        break
      }
      case 'walker': {
        rect(0, L, 4, 0xa7b0c4)
        rect(L * 0.15, L * 0.25, Wd / 2, 0xa7b0c4)
        rect(L - 8, L, Wd / 2, 0xa7b0c4)
        for (const v of [-Wd / 2, Wd / 2]) { const c = pt(L, v); P.circle(c.x, c.y, 8 * s, 0xc8e64a, { shadow: false }) }
        break
      }
      case 'onion': {
        P.poly(capsule(pt, 0, L * 0.45, Wd / 2), 0xf5f5ea, { shadow: false })
        P.poly(capsule(pt, L * 0.42, L, Wd / 2), C.green, { shadow: false, shine: true })
        P.poly([pt(L - 20, -2), pt(L + 18, -Wd), pt(L - 6, 2)], C.green, { shadow: false })
        break
      }
      case 'hammer': {
        rect(0, L - 14, 4, C.yellow)
        rect(L - 24, L + 4, Wd / 2 + 6, C.red, { shine: true })
        const a = pt(L - 10, -Wd / 2 - 6), b = pt(L - 10, Wd / 2 + 6)
        g.lineStyle(5 * s, C.yellow).lineBetween(a.x, a.y, b.x, b.y)
        break
      }
    }
    // the hand
    P.circle(h.x, h.y - z, 9 * s, shade(pcol(k.slot), -0.2), { shadow: false })
  }
}

function capsule(pt, u0, u1, half) {
  const out = []
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; out.push(pt(u1 - half + Math.cos(a) * half, Math.sin(a) * half)) }
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 + (i / 6) * Math.PI; out.push(pt(u0 + half + Math.cos(a) * half, Math.sin(a) * half)) }
  return out
}

function closest(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
  const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  const x = a.x + dx * u, y = a.y + dy * u
  return { u, x, y, d: Math.hypot(p.x - x, p.y - y) }
}

function segHit(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d)
  return d1 * d2 < 0 && d3 * d4 < 0
}

function easeBack(t) {
  const c = 1.7
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}
