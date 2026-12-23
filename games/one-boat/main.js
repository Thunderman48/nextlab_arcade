// 한배 탄 사이 (One Boat, Four Oars, game-options #13).
// One button per oar. Each stroke pulls the boat forward and turns it away from that side,
// so going straight means rowing together.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, mix } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const C = S.n
const SONG = {
  bpm: 112,
  tracks: [
    { notes: 'D3 - A2 - D3 - A2 - G2 - D3 - A2 - E3 -', vol: 0.16, type: 'triangle' },
    { notes: 'F#4 - A4 - B4 A4 F#4 - E4 - D4 - E4 F#4 A4 - D5 - C#5 B4 A4 - F#4 - E4 - - -', vol: 0.06, len: 0.7 }
  ]
}
const SEG = 260 // obstacle rows are generated every SEG pixels of river
const SAND = mix(C.bgLight, C.surface, 0.55)
const ZOOM = 1.25 // the camera is zoomed in, so the boat is bigger on screen

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    const solo = players.length === 1
    const oars = solo
      ? { left: { slot: 1, code: 'KeyG' }, right: { slot: 1, code: 'KeyF' } }
      : { left: { slot: 1, code: 'KeyF' }, right: { slot: 2, code: 'Period' } }
    hud.keyHints(solo
      ? [{ slot: 1, items: [{ keys: ['G'], label: '왼쪽 노' }, { keys: ['F'], label: '오른쪽 노' }] }]
      : [{ slot: 1, items: [{ keys: ['F'], label: '왼쪽 노' }] }, { slot: 2, items: [{ keys: ['.'], label: '오른쪽 노' }] }])
    const scene = new RiverScene(players, oars, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.bg })
    music(SONG)
    return g
  }
})

class RiverScene extends Phaser.Scene {
  constructor(players, oars, hud, onEnd) {
    super('river')
    this.players = players
    this.oars = oars
    this.hud = hud
    this.onEnd = onEnd
    this.seed = (Math.random() * 1e9) | 0
    this.wave = [0, 1, 2].map(i => ({ a: 120 + i * 40, f: 1 / (1700 + i * 900), p: rng(this.seed + i)() * 6.28 }))
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.landG = this.add.graphics()
    this.g = this.add.graphics()
    this.topG = this.add.graphics()
    this.P = painter(this.g, S)
    this.Pland = painter(this.landG, S)
    this.Ptop = painter(this.topG, S)
    this.fx = new Fx(this, S)
    const L = R.riverLength
    this.boat = { x: this.center(0), y: 0, vx: 0, vy: 0, a: 0, w: 0, hull: R.hull, hurt: 0, sink: 0, fallen: 0, bob: 0 }
    // per oar: when the last stroke started, and how far through its pull it is
    this.oar = { left: { at: -9, pull: 1, bonus: 1 }, right: { at: -9, pull: 1, bonus: 1 } }
    this.lastStroker = this.oars.left.slot
    this.t = 0
    this.score = 0
    this.done = false
    this.wakeT = 0
    this.items = []
    const rand = rng(this.seed + 99)
    for (let d = 900; d < L - 900; d += SEG) {
      const z = this.zoneAt(d)
      const half = this.width(d) / 2 - 40
      const cx = this.center(d)
      const count = k => Math.floor(k) + (rand() < k % 1 ? 1 : 0)
      const spot = () => cx + (rand() * 2 - 1) * half
      for (let i = count(z.rocks); i--;) this.items.push({ kind: 'rock', x: spot(), y: -d - rand() * SEG, r: 22 + rand() * 20, seed: rand() })
      for (let i = count(z.coins); i--;) this.items.push({ kind: 'coin', x: spot(), y: -d - rand() * SEG })
      if (rand() < z.chests) this.items.push({ kind: 'chest', x: spot(), y: -d - rand() * SEG })
      if (rand() < z.rapids) this.items.push({ kind: 'rapid', y: -d, h: SEG * 1.4, push: (rand() * 2 - 1) * 90 })
      if (rand() < z.crocs) this.items.push({ kind: 'croc', x: cx, y: -d - SEG / 2, base: cx, range: half, speed: 0.7 + rand(), phase: rand() * 6.28, jaw: 0, dir: 1 })
    }
    const rocks = this.items.filter(i => i.kind === 'rock')
    this.items = this.items.filter(i => (i.kind !== 'coin' && i.kind !== 'chest') || !rocks.some(r => Math.hypot(r.x - i.x, r.y - i.y) < r.r + 30))
    this.cameras.main.setZoom(ZOOM).setScroll(this.center(0) - 640, -470)
    this.hud.hearts(R.hull, R.hull)
    this.hud.progress(0)
    this.render(0)
  }

  // ---------- river shape ----------
  center(d) { return 640 + this.wave.reduce((s, w) => s + w.a * Math.sin(d * w.f + w.p), 0) * Math.min(1, d / 2500) }
  zoneAt(d) { const f = d / R.riverLength; return R.zones.find(z => f <= z.until) || R.zones[R.zones.length - 1] }
  width(d) {
    // blend widths between zones so the banks don't jump
    const f = d / R.riverLength
    const i = R.zones.findIndex(z => f <= z.until)
    const z = R.zones[i < 0 ? R.zones.length - 1 : i]
    const prev = R.zones[Math.max(0, i - 1)]
    const start = i > 0 ? prev.until * R.riverLength : 0
    const k = Math.min(1, (d - start) / 1500)
    return prev.width + (z.width - prev.width) * k
  }
  current(d) {
    let vx = 0, vy = R.current
    for (const r of this.items) if (r.kind === 'rapid' && -d <= r.y && -d >= r.y - r.h) { vy += 150; vx += r.push }
    return { vx, vy }
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(0); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    const b = this.boat
    if (!this.done) {
      this.row(dt)
      this.physics(dt)
      this.collide()
      const d = -b.y
      this.hud.setClock(clockText(this.t))
      this.hud.progress(d / R.riverLength)
      if (d >= R.riverLength) this.finish(true)
    } else {
      if (b.sink) b.sink += dt
      if (b.fallen) { b.fallen += dt; b.y -= 160 * dt }
      for (const side of ['left', 'right']) this.oar[side].pull = Math.min(1, this.oar[side].pull + dt * 2)
    }
    for (const it of this.items) {
      if (it.kind !== 'croc') continue
      const nx = it.base + Math.sin(this.t * it.speed + it.phase) * it.range
      it.dir = nx >= it.x ? 1 : -1
      it.x = nx
      const near = Math.hypot(it.x - b.x, it.y - b.y) < 170
      it.jaw = approach(it.jaw, near ? 1 : 0, 8, dt)
    }
    this.fx.update(dt)
    this.render(dt)
    input.flush()
  }

  row(dt) {
    const B = R.boat
    const b = this.boat
    for (const side of ['left', 'right']) {
      const o = this.oar[side]
      const other = this.oar[side === 'left' ? 'right' : 'left']
      if (input.codePressed(this.oars[side].code) && this.t - o.at >= B.cooldown) {
        o.at = this.t
        o.pull = 0
        o.bonus = 1
        this.lastStroker = this.oars[side].slot
        // in time with the other oar: both strokes get stronger
        if (this.t - other.at < B.syncWindow) {
          o.bonus = other.bonus = B.syncBonus
          sfx.coin()
          this.fx.ring(b.x, b.y, { color: C.accent, r0: 30, r1: 110, width: 8, life: 0.4 })
          this.fx.burst(b.x, b.y, { n: 10, color: [C.accent, C.white], shape: 'tri', speed: [140, 260], size: [4, 8] })
        }
        sfx.stroke()
      }
      if (o.pull < 1) {
        // a stroke pulls for a short moment, strongest in the middle
        const before = o.pull
        o.pull = Math.min(1, o.pull + dt / B.pullTime)
        const amount = (o.pull - before) * Math.PI / 2 * Math.sin(Math.PI * (before + o.pull) / 2)
        const push = B.power * o.bonus * amount * 2
        b.vx += Math.sin(b.a) * push
        b.vy -= Math.cos(b.a) * push
        // rowing on the left turns the boat to the right, and the other way round
        b.w += (side === 'left' ? 1 : -1) * B.turn * amount * 2
        if (before < 0.35 && o.pull >= 0.35) this.splash(side)
      }
    }
  }

  physics(dt) {
    const B = R.boat
    const b = this.boat
    const c = this.current(-b.y)
    const rvx = b.vx - c.vx * 0.6, rvy = b.vy - c.vy
    const fx = Math.sin(b.a), fy = -Math.cos(b.a)
    const fwd = rvx * fx + rvy * fy
    const side = rvx * -fy + rvy * fx
    const nf = fwd * Math.exp(-B.drag * dt)
    const ns = side * Math.exp(-B.sideDrag * dt)
    b.vx = c.vx * 0.6 + nf * fx + ns * -fy
    b.vy = c.vy + nf * fy + ns * fx
    const sp = Math.hypot(b.vx, b.vy)
    if (sp > B.maxSpeed) { b.vx *= B.maxSpeed / sp; b.vy *= B.maxSpeed / sp }
    b.w *= Math.exp(-B.turnDrag * dt)
    b.a += b.w * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.y = Math.min(b.y, 200)
    b.bob += dt
    if (b.hurt > 0) b.hurt -= dt
    if (this.bankBump > 0) this.bankBump -= dt
    // wake behind the boat
    this.wakeT -= dt
    if (sp > 60 && this.wakeT <= 0) {
      this.wakeT = 0.05
      const sx = b.x - fx * 34, sy = b.y - fy * 34
      this.fx.burst(sx, sy, { n: 2, color: C.waterLight, speed: [10, 40], size: [5, 8], life: [0.6, 1], grow: 14, alpha: 0.7, drag: 3 })
    }
  }

  hullPoints() {
    const b = this.boat
    const fx = Math.sin(b.a), fy = -Math.cos(b.a)
    return [{ x: b.x + fx * 26, y: b.y + fy * 26 }, { x: b.x - fx * 22, y: b.y - fy * 22 }]
  }

  collide() {
    const b = this.boat
    const pts = this.hullPoints()
    const R0 = 20
    for (const p of pts) {
      const d = -p.y
      const cx = this.center(d), half = this.width(d) / 2
      const off = p.x - cx
      if (Math.abs(off) > half - R0) {
        const dir = Math.sign(off)
        const speed = Math.hypot(b.vx, b.vy)
        b.x -= dir * (Math.abs(off) - (half - R0))
        if (b.vx * dir > 0) b.vx = -b.vx * 0.5
        b.w += dir * 0.8
        // banks only bounce the boat: rocks and crocodiles are what break it
        if (speed > 140 && !(this.bankBump > 0)) {
          this.bankBump = 0.4
          sfx.bump()
          this.fx.burst(cx + dir * half, p.y, { n: 6, color: SAND, speed: [40, 140], size: [4, 7] })
        }
      }
    }
    for (const it of this.items) {
      if (it.gone || Math.abs(it.y - b.y) > 120) continue
      if (it.kind === 'rock' || it.kind === 'croc') {
        const rr = it.kind === 'rock' ? it.r : 30
        for (const p of pts) {
          const dx = p.x - it.x, dy = p.y - it.y
          const dist = Math.hypot(dx, dy)
          if (dist < rr + R0) {
            const ux = dx / (dist || 1), uy = dy / (dist || 1)
            b.x += ux * (rr + R0 - dist)
            b.y += uy * (rr + R0 - dist)
            const vn = b.vx * ux + b.vy * uy
            if (vn < 0) { b.vx -= 1.7 * vn * ux; b.vy -= 1.7 * vn * uy }
            b.w += (Math.random() - 0.5) * 2
            this.damage(p.x - ux * R0, p.y - uy * R0)
          }
        }
      } else if (it.kind === 'coin' || it.kind === 'chest') {
        if (pts.some(p => Math.hypot(p.x - it.x, p.y - it.y) < (it.kind === 'chest' ? 42 : 32))) {
          it.gone = true
          const pts2 = R.scoring[it.kind]
          this.score += pts2
          this.hud.setScore('team', this.score)
          this.fx.text(it.x, it.y - 20, `+${pts2}`, S.c.accent, it.kind === 'chest' ? 40 : 28)
          this.fx.burst(it.x, it.y, { n: it.kind === 'chest' ? 18 : 8, color: [C.accent, C.white], shape: 'square', speed: [80, 260], size: [3, 7] })
          if (it.kind === 'chest') { sfx.point(); this.fx.ring(it.x, it.y, { color: C.accent, r0: 20, r1: 90 }) } else sfx.coin()
        }
      }
    }
  }

  damage(x, y) {
    const b = this.boat
    if (b.hurt > 0 || this.done) return
    b.hull--
    b.hurt = 1.3
    sfx.hit()
    this.fx.hitstop(0.07)
    this.fx.shake(220, 0.012)
    this.fx.burst(x, y, { n: 14, color: [C.wood, shade(C.wood, -0.3), C.white], shape: 'square', speed: [120, 320], size: [4, 8] })
    this.fx.ring(x, y, { color: C.white, r0: 10, r1: 60 })
    this.hud.hearts(b.hull, R.hull)
    if (b.hull <= 0) this.finish(false)
  }

  splash(side) {
    const p = this.oarTip(side)
    this.fx.burst(p.x, p.y, { n: 6, color: [C.white, C.waterLight], speed: [40, 140], size: [3, 6], life: [0.25, 0.45] })
    this.fx.ring(p.x, p.y, { color: C.waterLight, r0: 6, r1: 36, width: 4, life: 0.5 })
  }

  oarTip(side) {
    const b = this.boat
    const k = side === 'left' ? -1 : 1
    const sw = this.oarSwing(side)
    const lx = k * 54, ly = -24 + sw * 40
    return { x: b.x + lx * Math.cos(b.a) - ly * Math.sin(b.a), y: b.y + lx * Math.sin(b.a) + ly * Math.cos(b.a) }
  }

  // 0 at rest (blade forward), 1 at the end of the pull (blade back), then it swings forward again
  oarSwing(side) {
    const o = this.oar[side]
    if (o.pull < 1) return o.pull
    return Math.max(0, 1 - (this.t - o.at - R.boat.pullTime) / 0.22)
  }

  finish(arrived) {
    if (this.done) return
    this.done = true
    const b = this.boat
    const S0 = R.scoring
    const meters = Math.round(Math.min(-b.y, R.riverLength) * R.metersPerPixel)
    const far = Math.round(meters * S0.perMeter)
    let total = this.score + far
    let label
    if (arrived) {
      b.fallen = 0.01
      total += S0.finish + b.hull * S0.perHull
      this.hud.popup(`+${S0.finish}`, '도착!')
      this.fx.slowmo(0.4, 1.4)
      sfx.win()
      label = `보물 ${this.score} · 거리 ${far} · 도착 ${S0.finish} · 배 ${b.hull * S0.perHull}`
    } else {
      b.sink = 0.01
      this.hud.popup(null, '침몰…')
      sfx.lose()
      label = `보물 ${this.score} · 거리 ${far} (${meters}m)`
    }
    this.onEnd({
      mode: 'team',
      headline: arrived ? '도착!' : '침몰…',
      scoreLabel: label,
      players: this.players.map(p => ({ ...p, score: total, points: total }))
    })
  }

  // ---------- drawing ----------
  render(dt) {
    const b = this.boat
    const cam = this.cameras.main
    if (dt) {
      // follow the boat, looking ahead up the river
      cam.scrollY = approach(cam.scrollY, b.y - 440, 5, dt)
      cam.scrollX = approach(cam.scrollX, (this.center(-b.y + 200) - 640) * 0.85 + (b.x - this.center(-b.y)) * 0.3, 3, dt)
    }
    const top = cam.scrollY - 60, bottom = cam.scrollY + 780
    const left = cam.scrollX - 60, right = cam.scrollX + 1340
    this.drawLand(top, bottom, left, right)
    const g = this.g
    g.clear()
    this.drawWater(top, bottom)
    for (const it of this.items) {
      if (it.gone || it.y < top - 80 || it.y > bottom + 80) continue
      if (it.kind === 'rock') this.drawRock(it)
      else if (it.kind === 'coin') this.drawCoin(it)
      else if (it.kind === 'chest') this.drawChest(it)
    }
    this.fx.draw(g)
    this.drawBoat()
    for (const it of this.items) if (it.kind === 'croc' && it.y > top - 80 && it.y < bottom + 80) this.drawCroc(it)
    this.topG.clear()
    this.drawWaterfall(top, bottom)
  }

  drawLand(top, bottom, left, right) {
    const g = this.landG
    g.clear()
    // grass stripes
    g.fillStyle(C.bgLight, 0.22)
    for (let y = Math.floor(top / 160) * 160; y < bottom; y += 160) g.fillRect(left, y, right - left, 80)
    // trees along both banks
    for (let y = Math.floor(top / 90) * 90; y < bottom + 90; y += 90) {
      const d = -y
      const cx = this.center(d), half = this.width(d) / 2
      for (const side of [-1, 1]) {
        const h = hash(y * 0.37 + side)
        const x = cx + side * (half + 60 + h * 90)
        const r = 24 + h * 18
        this.Pland.circle(x, y + side * 20, r, h > 0.5 ? C.leaf : C.leafDeep, { depth: S.depth ? 6 : 0 })
        g.fillStyle(0xffffff, 0.12).fillCircle(x - r * 0.3, y + side * 20 - r * 0.3, r * 0.42)
        if (h > 0.6) this.Pland.circle(x + side * (110 + h * 60), y - 30, r * 0.8, C.leafDeep, { depth: S.depth ? 5 : 0 })
      }
    }
  }

  drawWater(top, bottom) {
    const g = this.g
    const step = 20
    const L = [], Rr = []
    const finishY = -R.riverLength
    const t0 = Math.max(top, finishY)
    for (let y = bottom; y >= t0; y -= step) {
      const d = -y
      const cx = this.center(d), half = this.width(d) / 2
      L.push({ x: cx - half, y }); Rr.push({ x: cx + half, y })
    }
    const last = -t0
    L.push({ x: this.center(last) - this.width(last) / 2, y: t0 }); Rr.push({ x: this.center(last) + this.width(last) / 2, y: t0 })
    const poly = (grow, col, a = 1) => {
      g.fillStyle(col, a).fillPoints([...L.map(p => ({ x: p.x - grow, y: p.y })), ...Rr.map(p => ({ x: p.x + grow, y: p.y })).reverse()], true)
    }
    if (S.outline) poly(16 + S.outline, C.ink)
    poly(16, S.rim ? C.white : SAND)
    poly(0, C.water)
    // deeper water down the middle
    g.fillStyle(C.waterDeep, 0.5).fillPoints([...L.map(p => ({ x: p.x + (Rr[0].x - L[0].x) * 0.28, y: p.y })), ...Rr.map(p => ({ x: p.x - (Rr[0].x - L[0].x) * 0.28, y: p.y })).reverse()], true)
    // flowing streaks
    g.lineStyle(4, C.waterLight, 0.55)
    const shift = (this.t * R.current * 1.5) % 120
    for (let y = Math.floor(top / 120) * 120; y < bottom; y += 120) {
      if (y < finishY) continue
      const d = -y
      const cx = this.center(d), w = this.width(d) / 2
      for (const k of [-0.62, -0.15, 0.3, 0.7]) {
        const x = cx + k * w + hash(y + k) * 30
        g.lineBetween(x, y + shift + k * 40, x, y + shift + k * 40 + 26)
      }
    }
    // rapids: white chevrons rushing down
    g.lineStyle(5, C.white, 0.7)
    for (const it of this.items) {
      if (it.kind !== 'rapid' || it.y < top - it.h || it.y - it.h > bottom) continue
      const off = (this.t * 260) % 50
      for (let y = it.y - 20; y > it.y - it.h; y -= 50) {
        const cx = this.center(-y), w = this.width(-y) / 2
        for (const k of [-0.5, 0, 0.5]) {
          const x = cx + k * w + it.push * 0.15
          g.lineBetween(x - 14, y + off - 12, x, y + off).lineBetween(x + 14, y + off - 12, x, y + off)
        }
      }
    }
  }

  drawRock(it) {
    const g = this.g
    const ring = (this.t * 0.8 + it.seed) % 1
    g.lineStyle(4, C.waterLight, 0.6 * (1 - ring)).strokeCircle(it.x, it.y + 4, it.r + 6 + ring * 18)
    this.P.circle(it.x, it.y, it.r, C.rock, { depth: S.depth ? 8 : 0 })
    g.fillStyle(0xffffff, 0.35).fillCircle(it.x - it.r * 0.3, it.y - it.r * 0.35, it.r * 0.35)
  }

  drawCoin(it) {
    const bob = Math.sin(this.t * 3 + it.x) * 3
    const w = 6 + 18 * Math.abs(Math.sin(this.t * 3.5 + it.y))
    this.P.ellipse(it.x, it.y + bob, w, 24, C.accent, { depth: S.depth ? 4 : 0 })
  }

  drawChest(it) {
    const bob = Math.sin(this.t * 2 + it.x) * 3
    const x = it.x, y = it.y + bob
    this.P.rect(x - 22, y - 14, 44, 30, C.wood, { depth: S.depth ? 6 : 0, r: 6 })
    this.P.rect(x - 22, y - 4, 44, 7, C.accent, { shadow: false, depth: 0, r: 0, outline: false, rim: false })
    this.P.rect(x - 5, y - 8, 10, 12, C.accent, { shadow: false, depth: 0, r: 2, outline: false, rim: false })
  }

  drawCroc(it) {
    const g = this.g
    const P = this.P
    const d = it.dir
    const x = it.x, y = it.y
    const wig = Math.sin(this.t * 8 + it.phase) * 8
    const body = C.leaf
    // tail
    P.poly([{ x: x - d * 40, y: y - 10 }, { x: x - d * 40, y: y + 10 }, { x: x - d * 82, y: y + wig }], shade(body, -0.1), { depth: 0 })
    P.ellipse(x, y, 96, 36, body, { depth: S.depth ? 5 : 0 })
    // bumps on the back
    g.fillStyle(shade(body, -0.2))
    for (let k = -2; k <= 2; k++) g.fillCircle(x + k * 14, y, 5)
    // jaws open when the boat comes close
    const open = it.jaw * 0.45
    const hx = x + d * 46
    P.poly([{ x: hx, y: y - 10 }, { x: hx + d * 40, y: y - 10 - open * 30 }, { x: hx + d * 40, y: y - 2 }], body, { depth: 0, shadow: false })
    P.poly([{ x: hx, y: y + 10 }, { x: hx + d * 40, y: y + 10 + open * 30 }, { x: hx + d * 40, y: y + 2 }], body, { depth: 0, shadow: false })
    if (open > 0.1) {
      g.fillStyle(C.white)
      for (let k = 1; k < 4; k++) {
        const tx = hx + d * k * 10
        g.fillTriangle(tx, y - 4 - open * 8 * k / 3, tx + d * 5, y - 4 - open * 8 * k / 3, tx + d * 2, y + 2)
      }
    }
    g.fillStyle(C.white).fillCircle(x + d * 32, y - 13, 7).fillCircle(x + d * 32, y + 13, 7)
    g.fillStyle(C.ink).fillCircle(x + d * 34, y - 13, 3.5).fillCircle(x + d * 34, y + 13, 3.5)
  }

  drawWaterfall(top, bottom) {
    const fy = -R.riverLength
    if (fy < top - 300 || fy > bottom) return
    const g = this.topG
    const cx = this.center(R.riverLength), half = this.width(R.riverLength) / 2
    // the drop: deep water falling away, with white foam at the lip and mist below
    g.fillStyle(C.waterDeep).fillRect(cx - half - 16, fy - 600, half * 2 + 32, 600)
    g.fillStyle(shade(C.waterDeep, -0.3))
    for (let x = cx - half; x < cx + half; x += 28) g.fillRect(x, fy - 600, 12, 600)
    for (let x = cx - half; x <= cx + half; x += 22) {
      g.fillStyle(C.white).fillCircle(x, fy + Math.sin(this.t * 6 + x) * 4, 15)
    }
    for (let k = 0; k < 14; k++) {
      const mx = cx - half + hash(k) * half * 2
      const my = fy - 40 - ((this.t * 60 + k * 37) % 220)
      g.fillStyle(C.white, 0.5).fillCircle(mx, my, 18 + hash(k + 3) * 18)
    }
  }

  drawBoat() {
    const b = this.boat
    if (b.hurt > 0 && Math.floor(b.hurt * 12) % 2) return
    let s = 1
    if (b.sink) s = Math.max(0.05, 1 - b.sink / 1.2)
    if (b.fallen) s = Math.max(0.05, 1 - b.fallen / 1.1)
    s *= 1 + Math.sin(b.bob * 3) * 0.015
    const cos = Math.cos(b.a), sin = Math.sin(b.a)
    const P = (x, y) => ({ x: b.x + (x * cos - y * sin) * s, y: b.y + (x * sin + y * cos) * s })
    for (const side of ['left', 'right']) {
      const k = side === 'left' ? -1 : 1
      const sw = this.oarSwing(side)
      const handle = P(k * 12, 2)
      const blade = P(k * 54, -24 + sw * 40)
      this.P.stick(handle.x, handle.y, blade.x, blade.y, 6 * s, shade(C.wood, -0.35), { shadow: false })
      this.P.ellipse(blade.x, blade.y, 18 * s, 18 * s, shade(C.wood, 0.15), { shadow: false, depth: 0 })
    }
    const hull = [P(0, -48), P(21, -20), P(23, 26), P(13, 42), P(-13, 42), P(-23, 26), P(-21, -20)]
    this.P.poly(hull, C.wood, { depth: S.depth ? 6 : 0 })
    const inner = [P(0, -36), P(14, -16), P(16, 24), P(9, 34), P(-9, 34), P(-16, 24), P(-14, -16)]
    this.g.fillStyle(shade(C.wood, -0.2)).fillPoints(inner, true)
    const bench = [P(-16, 0), P(16, 0), P(16, 8), P(-16, 8)]
    this.g.fillStyle(shade(C.wood, 0.15)).fillPoints(bench, true)
    const seats = this.players.length === 1 ? [{ slot: 1, at: P(0, 4) }] : [{ slot: 1, at: P(-8, 4) }, { slot: 2, at: P(8, 4) }]
    for (const st of seats) {
      const col = st.slot === 1 ? C.p1 : C.p2
      this.P.token(st.slot, st.at.x, st.at.y, 9 * s, col, { shadow: false, depth: 0, ang: b.a - Math.PI / 2 })
    }
  }
}
