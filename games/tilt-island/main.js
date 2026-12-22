// 기우뚱 섬 (Tilt Island, game-options #14).
// The island sails toward whichever side is heaviest. Run around, carry crates, and steer it to the far shore.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const IS = R.island
const RAD = IS.radius
const PL = R.player
const SONG = {
  bpm: 104,
  tracks: [
    { notes: 'F2 - C3 - F2 - C3 - D2 - A2 - C2 - G2 -', vol: 0.16, type: 'triangle' },
    { notes: 'A4 - C5 - F5 - E5 C5 D5 - - - A4 - C5 - D5 - C5 - A4 - G4 - - - F4 - - -', vol: 0.05, len: 0.7 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '잡기·놓기' }] })))
    const scene = new IslandScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.water })
    music(SONG)
    return g
  }
})

class IslandScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('island')
    this.players = players.map((p, i) => ({ ...p, lx: (i ? 40 : -40), ly: 30, vx: 0, vy: 0, carry: null, swim: 0, face: [0, -1], squash: 0, walk: 0 }))
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.sea = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.Psea = painter(this.sea, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.done = false
    this.isl = { x: 0, y: 0, vx: 0, vy: 0, shake: 0 }
    this.items = [{ kind: 'anchor', lx: 0, ly: -60, vx: 0, vy: 0 }]
    for (let i = 0; i < R.startCrates; i++) this.items.push({ kind: 'crate', lx: (i - 0.5) * 70, ly: 90, vx: 0, vy: 0 })
    this.tilt = { x: 0, y: 0 }
    this.generate()
    this.cameras.main.centerOn(0, -40)
    this.updateScore()
  }

  generate() {
    const K = R.course
    this.rocks = []
    this.floaters = []
    this.swells = []
    this.pools = []
    const half = K.width / 2
    const rnd = mulberry(Math.floor(Math.random() * 1e9))
    for (let y = -700; y > -R.length + 500; y -= K.every) {
      const n = Math.floor(K.rocks) + (rnd() < K.rocks % 1 ? 1 : 0)
      for (let i = 0; i < n; i++) this.rocks.push({ x: (rnd() * 2 - 1) * (half - 80), y: y - rnd() * K.every, r: 34 + rnd() * 34, seed: rnd() })
      const m = Math.floor(K.crates) + (rnd() < K.crates % 1 ? 1 : 0)
      for (let i = 0; i < m; i++) this.floaters.push({ x: (rnd() * 2 - 1) * (half - 60), y: y - rnd() * K.every, seed: rnd() })
      if (rnd() < K.swells) this.swells.push({ y0: y - K.every, y1: y, dir: rnd() < 0.5 ? -1 : 1 })
      if (rnd() < K.pools) this.pools.push({ x: (rnd() * 2 - 1) * (half - 300), y: y - K.every / 2, r: 260 })
    }
    // keep floating crates clear of rocks
    this.floaters = this.floaters.filter(f => !this.rocks.some(r => Math.hypot(r.x - f.x, r.y - f.y) < r.r + 40))
  }

  updateScore() {
    this.crates = this.items.filter(i => i.kind === 'crate').length
    this.hud.setScore('team', this.crates * R.score.crate)
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      this.hud.setClock(clockText(this.t))
      this.computeTilt()
      this.moveIsland(dt)
      this.moveThings(dt)
      this.hud.progress(-this.isl.y / R.length)
      if (-this.isl.y >= R.length) this.finish()
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  // everything's weight, measured from the centre, against the island's own heavy base
  computeTilt() {
    let mx = 0, my = 0, m = IS.baseMass
    const add = (x, y, w) => { mx += x * w; my += y * w; m += w }
    for (const p of this.players) if (!p.swim) add(p.lx, p.ly, PL.mass)
    for (const it of this.items) {
      const w = it.kind === 'anchor' ? R.anchorMass : R.crateMass
      if (it.carriedBy) add(it.carriedBy.lx, it.carriedBy.ly, w)
      else if (!it.fall) add(it.lx, it.ly, w)
    }
    this.tilt.x = mx / (RAD * m)
    this.tilt.y = my / (RAD * m)
  }

  moveIsland(dt) {
    const s = this.isl
    const slow = 1 + this.crates * IS.crateSlow
    let ax = this.tilt.x * IS.thrust / slow * 3
    let ay = this.tilt.y * IS.thrust / slow * 3
    // swells push sideways; whirlpools pull you in
    for (const w of this.swells) if (s.y < w.y1 && s.y > w.y0) ax += w.dir * 90
    for (const p of this.pools) {
      const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy)
      if (d < p.r + RAD && d > 1) { ax += dx / d * 140; ay += dy / d * 140; this.slosh = 0.4 }
    }
    const pvx = s.vx, pvy = s.vy
    s.vx += ax * dt
    s.vy += ay * dt
    const f = Math.exp(-IS.drag * dt)
    s.vx *= f; s.vy *= f
    const sp = Math.hypot(s.vx, s.vy), max = IS.maxSpeed / slow
    if (sp > max) { s.vx *= max / sp; s.vy *= max / sp }
    s.x += s.vx * dt
    s.y += s.vy * dt
    // the coast on both sides
    const half = R.course.width / 2 - RAD
    if (Math.abs(s.x) > half) { s.x = Math.sign(s.x) * half; s.vx = -s.vx * 0.5; this.bump(Math.abs(s.vx) + 60) }
    if (s.y > 260) { s.y = 260; s.vy = -Math.abs(s.vy) * 0.5 }
    for (const r of this.rocks) {
      const dx = s.x - r.x, dy = s.y - r.y, d = Math.hypot(dx, dy), min = RAD + r.r
      if (d < min && d > 0) {
        s.x = r.x + dx / d * min; s.y = r.y + dy / d * min
        const vn = s.vx * dx / d + s.vy * dy / d
        if (vn < 0) { s.vx -= 1.5 * vn * dx / d; s.vy -= 1.5 * vn * dy / d; this.bump(-vn) }
      }
    }
    // picking up floating crates: they stick where they touch
    for (const fl of this.floaters) {
      if (fl.got) continue
      const dx = fl.x - s.x, dy = fl.y - s.y, d = Math.hypot(dx, dy)
      if (d < RAD + 14) {
        fl.got = true
        const k = (RAD - 26) / d
        this.items.push({ kind: 'crate', lx: dx * k, ly: dy * k, vx: 0, vy: 0, pop: 1 })
        this.fx.burst(fl.x, fl.y, { n: 10, color: [C.white, C.wood], speed: [60, 180], size: [3, 7] })
        sfx.coin()
        this.updateScore()
      }
    }
    // the island's own acceleration throws things the other way
    this.inertia = { x: -(s.vx - pvx) / Math.max(dt, 1e-4) * 0.5, y: -(s.vy - pvy) / Math.max(dt, 1e-4) * 0.5 }
    if (this.slosh > 0) this.slosh -= dt
    if (s.shake > 0) s.shake -= dt
  }

  bump(v) {
    if (v < 40) return
    this.isl.shake = 0.3
    sfx.bump()
    this.fx.shake(150, Math.min(0.012, v / 9000))
    // everything on board jolts
    for (const o of [...this.items, ...this.players]) {
      if (o.carriedBy || o.swim) continue
      o.vx += (Math.random() - 0.5) * v * 0.8
      o.vy += (Math.random() - 0.5) * v * 0.8
    }
  }

  moveThings(dt) {
    const T = this.tilt, I = this.inertia || { x: 0, y: 0 }
    const sl = R.slide
    // players: walk, but the slope pulls
    for (const p of this.players) {
      if (p.swim > 0) {
        p.swim -= dt
        if (p.swim <= 0) { p.lx = 0; p.ly = 0; p.vx = p.vy = 0; p.squash = 1; this.fx.ring(this.isl.x, this.isl.y, { color: C.white, r0: 10, r1: 40 }) }
        continue
      }
      const s = p.slot
      let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; p.face = [ix, iy] }
      const speed = PL.speed * (p.carry ? (p.carry.kind === 'anchor' ? 0.6 : 0.8) : 1)
      p.vx += (ix * PL.accel + T.x * sl.player * 3 + I.x * 0.3) * dt
      p.vy += (iy * PL.accel + T.y * sl.player * 3 + I.y * 0.3) * dt
      const f = Math.exp(-(l ? 4 : 6) * dt)
      p.vx *= f; p.vy *= f
      const sp = Math.hypot(p.vx, p.vy)
      if (sp > speed * 1.3) { p.vx *= speed * 1.3 / sp; p.vy *= speed * 1.3 / sp }
      p.lx += p.vx * dt
      p.ly += p.vy * dt
      p.walk += sp * dt * 0.08
      p.squash = approach(p.squash, 0, 8, dt)
      if (input.wasPressed(s, 'action')) this.grab(p)
      if (Math.hypot(p.lx, p.ly) > RAD - 6) this.overboard(p)
    }
    for (const it of this.items) {
      if (it.pop > 0) it.pop -= dt * 3
      if (it.carriedBy) { it.lx = it.carriedBy.lx; it.ly = it.carriedBy.ly; continue }
      if (it.fall) { it.fall -= dt; if (it.fall <= 0 && it.kind === 'anchor') { it.fall = 0; it.lx = 0; it.ly = 0; it.vx = it.vy = 0 } continue }
      const k = it.kind === 'anchor' ? sl.anchor : sl.crate
      it.vx += (T.x * k * 3 + I.x * 0.6) * dt
      it.vy += (T.y * k * 3 + I.y * 0.6) * dt
      const f = Math.exp(-sl.friction * dt)
      it.vx *= f; it.vy *= f
      it.lx += it.vx * dt
      it.ly += it.vy * dt
      if (Math.hypot(it.lx, it.ly) > RAD - 4) this.itemOverboard(it)
    }
    this.items = this.items.filter(i => !i.gone)
    // bodies push each other apart
    const bodies = [...this.players.filter(p => !p.swim).map(p => ({ o: p, r: PL.radius })), ...this.items.filter(i => !i.carriedBy && !i.fall).map(i => ({ o: i, r: i.kind === 'anchor' ? 22 : 18 }))]
    for (let a = 0; a < bodies.length; a++) {
      for (let b = a + 1; b < bodies.length; b++) {
        const A = bodies[a], B = bodies[b]
        const dx = B.o.lx - A.o.lx, dy = B.o.ly - A.o.ly, d = Math.hypot(dx, dy), min = A.r + B.r
        if (d >= min || d === 0) continue
        const ux = dx / d, uy = dy / d, push = (min - d) / 2
        A.o.lx -= ux * push; A.o.ly -= uy * push; B.o.lx += ux * push; B.o.ly += uy * push
        const rel = (B.o.vx - A.o.vx) * ux + (B.o.vy - A.o.vy) * uy
        if (rel < 0) { A.o.vx += rel * ux * 0.5; A.o.vy += rel * uy * 0.5; B.o.vx -= rel * ux * 0.5; B.o.vy -= rel * uy * 0.5 }
      }
    }
  }

  grab(p) {
    if (p.carry) {
      const it = p.carry
      it.carriedBy = null
      it.lx = p.lx + p.face[0] * 30
      it.ly = p.ly + p.face[1] * 30
      it.vx = p.vx; it.vy = p.vy
      p.carry = null
      sfx.bump()
      return
    }
    const near = this.items.filter(i => !i.carriedBy && !i.fall).sort((a, b) => Math.hypot(a.lx - p.lx, a.ly - p.ly) - Math.hypot(b.lx - p.lx, b.ly - p.ly))[0]
    if (near && Math.hypot(near.lx - p.lx, near.ly - p.ly) < 50) {
      near.carriedBy = p
      p.carry = near
      p.squash = 0.6
      sfx.card()
    }
  }

  overboard(p) {
    const wx = this.isl.x + p.lx, wy = this.isl.y + p.ly
    this.splash(wx, wy)
    if (p.carry) { this.itemOverboard(p.carry); p.carry.carriedBy = null; p.carry = null }
    p.swim = PL.swim
    p.lx = p.ly = 0
    p.vx = p.vy = 0
  }

  itemOverboard(it) {
    this.splash(this.isl.x + it.lx, this.isl.y + it.ly)
    if (it.kind === 'anchor') { it.fall = 2; it.lx = 0; it.ly = 0 } else { it.gone = true; this.fx.text(this.isl.x + it.lx, this.isl.y + it.ly - 20, `-${R.score.crate}`, S.c.red, 24) }
    this.updateScore()
  }

  splash(x, y) {
    this.fx.ring(x, y, { color: C.white, r0: 10, r1: 50, width: 6 })
    this.fx.burst(x, y, { n: 12, color: [C.white, C.waterLight], speed: [60, 200], size: [4, 8] })
    sfx.splash()
  }

  finish() {
    this.done = true
    this.updateScore()
    const bonus = Math.max(0, Math.round((R.score.par - this.t) * R.score.perSecond))
    const total = this.crates * R.score.crate + bonus
    this.hud.setScore('team', total)
    this.hud.popup(`${this.crates}`, '상자 도착!')
    sfx.win()
    this.onEnd({
      mode: 'team', headline: '도착!',
      scoreLabel: `상자 ${this.crates}개 · 시간 보너스 ${bonus}`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total }))
    })
  }

  // ---------- drawing ----------
  render() {
    const s = this.isl
    const cam = this.cameras.main
    cam.scrollX = approach(cam.scrollX, s.x - 640, 4, 1 / 60)
    cam.scrollY = approach(cam.scrollY, s.y - 420 - Math.max(0, -s.vy) * 0.6, 4, 1 / 60)
    const top = cam.scrollY - 80, bottom = cam.scrollY + 800, left = cam.scrollX - 80, right = cam.scrollX + 1360
    this.drawSea(top, bottom, left, right)
    const g = this.g
    g.clear()
    this.drawIsland()
    this.fx.draw(g)
  }

  drawSea(top, bottom, left, right) {
    const g = this.sea
    const P = this.Psea
    g.clear()
    g.fillStyle(C.water).fillRect(left, top, right - left, bottom - top)
    // wave lines drifting
    g.lineStyle(4, C.waterLight, 0.5)
    for (let y = Math.floor(top / 70) * 70; y < bottom; y += 70) {
      for (let x = Math.floor(left / 160) * 160; x < right; x += 160) {
        const o = hash(x * 0.1 + y) * 80 + Math.sin(this.t + y * 0.01) * 10
        g.lineBetween(x + o, y, x + o + 34, y)
      }
    }
    // the coast on both sides
    const half = R.course.width / 2
    for (const side of [-1, 1]) {
      const x0 = side * half
      g.fillStyle(C.sand).fillRect(side < 0 ? left : x0 - 0, top, side < 0 ? x0 - left : right - x0, bottom - top)
      g.fillStyle(C.green).fillRect(side < 0 ? left : x0 + 60, top, side < 0 ? (x0 - 60) - left : right - x0 - 60, bottom - top)
      g.lineStyle(5, C.ink).lineBetween(x0, top, x0, bottom)
      for (let y = Math.floor(top / 120) * 120; y < bottom; y += 120) {
        const h = hash(y + side)
        P.circle(x0 + side * (110 + h * 120), y + h * 60, 26 + h * 14, C.leaf, { shine: true })
      }
    }
    // the far shore
    const sy = -R.length - RAD - 20
    if (sy > top - 400) {
      g.fillStyle(C.sand).fillRect(left, top, right - left, sy - top)
      g.fillStyle(C.green).fillRect(left, top, right - left, sy - 90 - top)
      g.lineStyle(5, C.ink).lineBetween(left, sy, right, sy)
      for (let x = Math.floor(left / 140) * 140; x < right; x += 140) P.circle(x + hash(x) * 50, sy - 150 - hash(x + 1) * 60, 30, C.leaf, { shine: true })
    }
    for (const w of this.swells) {
      if (w.y1 < top || w.y0 > bottom) continue
      g.lineStyle(6, C.white, 0.55)
      const off = (this.t * 140 * w.dir) % 120
      for (let y = Math.max(w.y0, top); y < Math.min(w.y1, bottom); y += 60) {
        for (let x = -half; x < half; x += 120) {
          const xx = x + off + (y % 120 ? 60 : 0)
          g.lineBetween(xx, y - 12, xx + w.dir * 16, y).lineBetween(xx + w.dir * 16, y, xx, y + 12)
        }
      }
    }
    for (const p of this.pools) {
      if (p.y < top - 300 || p.y > bottom + 300) continue
      g.fillStyle(C.waterDeep).fillCircle(p.x, p.y, p.r * 0.7)
      g.lineStyle(6, C.waterLight, 0.8)
      for (let k = 0; k < 4; k++) {
        const a = this.t * 1.5 + k * Math.PI / 2
        g.beginPath().arc(p.x, p.y, p.r * (0.25 + k * 0.12), a, a + 1.8).strokePath()
      }
    }
    for (const r of this.rocks) {
      if (r.y < top - 100 || r.y > bottom + 100) continue
      const ring = (this.t * 0.6 + r.seed) % 1
      g.lineStyle(5, C.white, 0.6 * (1 - ring)).strokeCircle(r.x, r.y, r.r + 6 + ring * 22)
      P.circle(r.x, r.y, r.r, C.rock, { shine: true })
    }
    for (const f of this.floaters) {
      if (f.got || f.y < top - 60 || f.y > bottom + 60) continue
      const bob = Math.sin(this.t * 2 + f.seed * 10) * 4
      g.lineStyle(4, C.white, 0.6).strokeCircle(f.x, f.y + 6, 26 + Math.sin(this.t * 3 + f.seed) * 3)
      this.crate(P, f.x, f.y + bob, 1)
    }
  }

  crate(P, x, y, s) {
    P.rect(x - 17 * s, y - 17 * s, 34 * s, 34 * s, C.wood, { r: 4, shine: true })
    P.g.lineStyle(4 * s, shade(C.wood, -0.3)).lineBetween(x - 10 * s, y - 10 * s, x + 10 * s, y + 10 * s).lineBetween(x + 10 * s, y - 10 * s, x - 10 * s, y + 10 * s)
  }

  drawIsland() {
    const s = this.isl
    const g = this.g
    const P = this.P
    const T = this.tilt
    const mag = Math.min(1, Math.hypot(T.x, T.y) * 3)
    const ang = Math.atan2(T.y, T.x)
    const jx = s.shake > 0 ? (Math.random() - 0.5) * 8 : 0, jy = s.shake > 0 ? (Math.random() - 0.5) * 8 : 0
    const X = s.x + jx, Y = s.y + jy
    // shadow on the water leans away from the low side
    g.fillStyle(0x0b2a4a, 0.35).fillCircle(X - Math.cos(ang) * mag * 16, Y + 14 - Math.sin(ang) * mag * 16, RAD + 8)
    // foam piles up on the low edge
    if (mag > 0.05) {
      g.lineStyle(10 + mag * 22, C.white, 0.85)
      g.beginPath().arc(X, Y, RAD + 8, ang - 0.6 - mag * 0.5, ang + 0.6 + mag * 0.5).strokePath()
    }
    P.circle(X, Y, RAD, C.sand, { shadow: false })
    g.fillStyle(0x7fd36a).fillCircle(X - Math.cos(ang) * mag * 6, Y - Math.sin(ang) * mag * 6, RAD - 26)
    g.fillStyle(0x6cc45a)
    for (let k = 0; k < 7; k++) g.fillCircle(X + Math.cos(k * 0.9) * RAD * 0.55, Y + Math.sin(k * 1.3) * RAD * 0.5, 16)
    // the tilt arrow: which way the island will go
    if (mag > 0.04) {
      const L = 30 + mag * 120
      const ex = X + Math.cos(ang) * L, ey = Y + Math.sin(ang) * L
      const nx = -Math.sin(ang), ny = Math.cos(ang)
      const head = [{ x: ex + Math.cos(ang) * 26, y: ey + Math.sin(ang) * 26 }, { x: ex + nx * 20, y: ey + ny * 20 }, { x: ex - nx * 20, y: ey - ny * 20 }]
      P.stick(X, Y, ex, ey, 14, C.yellow, { shadow: false })
      P.poly(head, C.yellow, { shadow: false })
    }
    // spirit level: the bubble floats to the high side
    g.fillStyle(C.ink).fillCircle(X, Y, 20)
    g.fillStyle(C.white).fillCircle(X, Y, 16)
    g.fillStyle(C.cyan).fillCircle(X - Math.cos(ang) * mag * 9, Y - Math.sin(ang) * mag * 9, 7)
    // things on the island
    const drawn = []
    for (const it of this.items) if (!it.carriedBy && !it.fall) drawn.push({ y: it.ly, f: () => this.drawItem(it, X + it.lx, Y + it.ly, 1 + (it.pop > 0 ? it.pop * 0.5 : 0)) })
    for (const p of this.players) if (!p.swim) drawn.push({ y: p.ly, f: () => this.drawPlayer(p, X + p.lx, Y + p.ly) })
    drawn.sort((a, b) => a.y - b.y).forEach(d => d.f())
    for (const p of this.players) {
      if (!p.swim) continue
      const k = p.swim / PL.swim
      g.fillStyle(pcol(p.slot)).fillCircle(X, Y - RAD - 40 - (1 - k) * 0, 0)
      this.fx.burst(X + Math.cos(this.t * 3) * (RAD + 30), Y + Math.sin(this.t * 3) * (RAD + 30), { n: 1, color: C.white, speed: [10, 30], size: [3, 5], life: [0.2, 0.3] })
    }
  }

  drawItem(it, x, y, s) {
    if (it.kind === 'crate') return this.crate(this.P, x, y, s)
    const P = this.P
    P.circle(x, y, 22 * s, 0x58607a, { shine: true })
    P.g.lineStyle(6, C.ink).lineBetween(x, y - 12, x, y + 12).lineBetween(x - 10, y - 4, x + 10, y - 4)
    P.g.lineStyle(6, C.ink).beginPath().arc(x, y + 2, 11, 0.3, Math.PI - 0.3).strokePath()
  }

  drawPlayer(p, x, y) {
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    const sq = p.squash * 0.15
    const bob = Math.abs(Math.sin(p.walk)) * 3
    g.fillStyle(0x000000, 0.22).fillEllipse(x, y + 14, 34, 12)
    if (p.slot === 1) P.ellipse(x, y - bob, 36 * (1 + sq), 36 * (1 - sq), col, { shadow: false, shine: true })
    else P.poly([{ x, y: y - bob - 22 }, { x: x + 21, y: y - bob + 16 }, { x: x - 21, y: y - bob + 16 }], col, { shadow: false, shine: true })
    if (p.carry) this.drawItem(p.carry, x, y - 40 - bob, 0.85)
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
