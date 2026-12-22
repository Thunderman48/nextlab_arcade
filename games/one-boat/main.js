// 한배 탄 사이 (One Boat, Four Oars, game-options #13).
// One button per oar. The boat turns away from the side that rows, so steering needs teamwork.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { COLOR, SHAPE, fill } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const SONG = {
  bpm: 112,
  tracks: [
    { notes: 'D3 - A2 - D3 - A2 - G2 - D3 - A2 - E3 -', vol: 0.16, type: 'triangle' },
    { notes: 'F#4 - A4 - B4 A4 F#4 - E4 - D4 - E4 F#4 A4 - D5 - C#5 B4 A4 - F#4 - E4 - - -', vol: 0.06, len: 0.7 }
  ]
}

const SEG = 260 // obstacle rows are generated every SEG pixels of river

// Small seeded random generator, so obstacles don't change while you look at them.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    const solo = players.length === 1
    // left oar / right oar keys
    const oars = solo
      ? { left: { slot: 1, code: 'KeyQ' }, right: { slot: 1, code: 'KeyE' } }
      : { left: { slot: 1, code: 'KeyE' }, right: { slot: 2, code: 'Period' } }
    hud.keyHints(solo
      ? [{ slot: 1, items: [{ keys: ['Q'], label: '왼쪽 노' }, { keys: ['E'], label: '오른쪽 노' }] }]
      : [{ slot: 1, items: [{ keys: ['E'], label: '왼쪽 노' }] }, { slot: 2, items: [{ keys: ['.'], label: '오른쪽 노' }] }])
    const scene = new RiverScene(players, oars, hud, onEnd)
    const g = phaserGame(view, scene)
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
    this.g = this.add.graphics()
    this.fx = []
    const L = R.riverLength
    this.boat = { x: this.center(0), y: 0, vx: 0, vy: 0, a: 0, w: 0, hull: R.hull, hurt: 0, sink: 0, fallen: 0 }
    this.stroke = { left: -9, right: -9 } // time of last stroke per oar
    this.oarAnim = { left: 0, right: 0 }
    this.turnGiven = { left: 0, right: 0 }
    this.lastStroker = this.oars.left.slot
    this.t = 0
    this.score = 0
    this.done = false
    this.zoneShown = -1
    // generate the river's contents
    this.items = []
    const rand = rng(this.seed + 99)
    for (let d = 900; d < L - 900; d += SEG) {
      const z = this.zoneAt(d)
      const half = this.width(d) / 2 - 40
      const cx = this.center(d)
      const count = k => Math.floor(k) + (rand() < k % 1 ? 1 : 0)
      const spot = () => cx + (rand() * 2 - 1) * half
      for (let i = count(z.rocks); i--;) this.items.push({ kind: 'rock', x: spot(), y: -d - rand() * SEG, r: 22 + rand() * 20 })
      for (let i = count(z.coins); i--;) this.items.push({ kind: 'coin', x: spot(), y: -d - rand() * SEG })
      if (rand() < z.chests) this.items.push({ kind: 'chest', x: spot(), y: -d - rand() * SEG })
      if (rand() < z.rapids) this.items.push({ kind: 'rapid', y: -d, h: SEG * 1.4, push: (rand() * 2 - 1) * 90 })
      if (rand() < z.crocs) this.items.push({ kind: 'croc', x: cx, y: -d - SEG / 2, base: cx, range: half, speed: 0.7 + rand(), phase: rand() * 6.28 })
    }
    // keep the start of each rock-free: drop coins sitting on rocks
    const rocks = this.items.filter(i => i.kind === 'rock')
    this.items = this.items.filter(i => i.kind !== 'coin' && i.kind !== 'chest' || !rocks.some(r => Math.hypot(r.x - i.x, r.y - i.y) < r.r + 26))
    this.cameras.main.setScroll(0, -480)
    this.hud.hearts(R.hull, R.hull)
    this.render()
  }

  // ---------- river shape ----------
  center(d) { return 640 + this.wave.reduce((s, w) => s + w.a * Math.sin(d * w.f + w.p), 0) * Math.min(1, d / 2500) }
  zoneAt(d) { const f = d / R.riverLength; return R.zones.find(z => f <= z.until) || R.zones[R.zones.length - 1] }
  width(d) { return this.zoneAt(d).width }
  current(d) {
    let vx = 0, vy = R.current
    for (const r of this.items) if (r.kind === 'rapid' && -d <= r.y && -d >= r.y - r.h) { vy += 150; vx += r.push }
    return { vx, vy }
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const dt = Math.min(0.033, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    this.t += dt
    const b = this.boat
    if (!this.done) {
      this.row(dt)
      this.physics(dt)
      this.collide()
      const d = -b.y
      const zi = R.zones.indexOf(this.zoneAt(d))
      if (zi !== this.zoneShown) { this.zoneShown = zi; if (zi > 0) this.hud.popup(null, R.zones[zi].name) }
      const left = Math.max(0, (R.riverLength - d) * R.metersPerPixel)
      this.hud.setClock(clockText(this.t), `남은 거리 ${left >= 1000 ? (left / 1000).toFixed(1) + 'km' : Math.round(left) + 'm'}`)
      if (d >= R.riverLength) this.finish(true)
    } else {
      if (b.sink) b.sink += dt
      if (b.fallen) { b.fallen += dt; b.y -= 120 * dt }
    }
    for (const f of this.fx) { f.life -= dt; f.y += (f.vy || 0) * dt }
    this.fx = this.fx.filter(f => f.life > 0)
    this.render()
    input.flush()
  }

  row(dt) {
    const B = R.boat
    const b = this.boat
    for (const side of ['left', 'right']) {
      this.oarAnim[side] = Math.max(0, this.oarAnim[side] - dt * 3)
      if (!input.codePressed(this.oars[side].code)) continue
      if (this.t - this.stroke[side] < B.cooldown) continue
      const other = side === 'left' ? 'right' : 'left'
      const sync = this.t - this.stroke[other] < B.syncWindow
      this.stroke[side] = this.t
      this.oarAnim[side] = 1
      this.lastStroker = this.oars[side].slot
      const push = B.stroke * (sync ? B.syncBonus : 1)
      b.vx += Math.sin(b.a) * push
      b.vy -= Math.cos(b.a) * push
      // rowing on the left turns the boat to the right (clockwise), and the other way round.
      // A stroke in time with the other oar cancels that oar's turn: the boat goes straight.
      if (sync) {
        b.w -= this.turnGiven[other]
        this.turnGiven[other] = 0
        this.turnGiven[side] = 0
      } else {
        this.turnGiven[side] = (side === 'left' ? 1 : -1) * B.turn
        b.w += this.turnGiven[side]
      }
      sfx.stroke()
      this.splash(b, side)
    }
  }

  physics(dt) {
    const B = R.boat
    const b = this.boat
    const c = this.current(-b.y)
    // water drag works on the boat's speed relative to the current, more sideways than forward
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
    b.y = Math.min(b.y, 200) // the river behind the start is closed off
    if (b.hurt > 0) b.hurt -= dt
    if (this.bankBump > 0) this.bankBump = Math.max(0, this.bankBump - dt) || null
    for (const it of this.items) if (it.kind === 'croc') it.x = it.base + Math.sin(this.t * it.speed + it.phase) * it.range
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
    // banks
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
        if (speed > 150 && !this.bankBump) { this.bankBump = 0.4; sfx.bump() }
      }
    }
    // obstacles and treasure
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
            this.damage(it.kind)
          }
        }
      } else if (it.kind === 'coin' || it.kind === 'chest') {
        if (pts.some(p => Math.hypot(p.x - it.x, p.y - it.y) < (it.kind === 'chest' ? 40 : 30))) {
          it.gone = true
          const pts2 = R.scoring[it.kind]
          this.score += pts2
          this.hud.setScore('team', this.score)
          this.fx.push({ kind: 'text', x: it.x, y: it.y, text: `+${pts2}`, life: 0.9, vy: -60 })
          if (it.kind === 'chest') { sfx.point(); this.hud.popup(`+${pts2}`, '보물!'); this.caption('chest') } else sfx.coin()
        }
      }
    }
  }

  damage(kind) {
    const b = this.boat
    if (b.hurt > 0 || this.done) return
    b.hull--
    b.hurt = 1.3
    this.hud.hearts(b.hull, R.hull)
    sfx.hit()
    this.cameras.main.shake(200, 0.01)
    this.caption(kind)
    if (b.hull <= 0) this.finish(false)
  }

  caption(kind) {
    const who = `${SHAPE[this.lastStroker]} ${this.players.find(p => p.slot === this.lastStroker).name}`
    this.hud.caption(fill(Phaser.Utils.Array.GetRandom(R.captions[kind]), { who }))
  }

  finish(arrived) {
    if (this.done) return
    this.done = true
    const b = this.boat
    const S = R.scoring
    const meters = Math.round(Math.min(-b.y, R.riverLength) * R.metersPerPixel)
    const far = Math.round(meters * S.perMeter)
    let total = this.score + far
    let label
    if (arrived) {
      b.fallen = 0.01
      total += S.finish + b.hull * S.perHull
      this.hud.popup(`+${S.finish}`, '폭포 도착!')
      sfx.win()
      label = `보물 ${this.score} · 거리 ${far} · 도착 ${S.finish} · 배 ${b.hull * S.perHull}`
    } else {
      b.sink = 0.01
      this.hud.popup(null, '침몰…')
      sfx.lose()
      label = `보물 ${this.score} · 거리 ${far} (${meters}m)`
    }
    this.onEnd({
      mode: 'team',
      headline: arrived ? '폭포 도착!' : '침몰…',
      scoreLabel: label,
      players: this.players.map(p => ({ ...p, score: total, points: total }))
    })
  }

  splash(b, side) {
    const s = side === 'left' ? -1 : 1
    const px = Math.cos(b.a) * 44 * s, py = Math.sin(b.a) * 44 * s
    this.fx.push({ kind: 'splash', x: b.x + px, y: b.y + py, life: 0.4 })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const b = this.boat
    const cam = this.cameras.main
    // keep the boat low on the screen, looking ahead up the river
    if (!this.done || b.fallen) cam.scrollY += ((b.y - 470) - cam.scrollY) * 0.12
    const top = cam.scrollY - 40, bottom = cam.scrollY + 760
    g.clear()
    // banks
    g.fillStyle(0x2f6b45).fillRect(0, top, 1280, bottom - top)
    // water
    g.fillStyle(0x1b4f9c)
    const step = 24
    const left = [], right = []
    for (let y = bottom; y >= top; y -= step) {
      const d = -y
      const cx = this.center(d), half = this.width(d) / 2
      left.push({ x: cx - half, y }); right.push({ x: cx + half, y })
    }
    g.fillPoints([...left, ...right.reverse()], true)
    // flowing streaks
    g.lineStyle(3, 0x3f78c8, 0.7)
    for (let y = Math.floor(top / 90) * 90; y < bottom; y += 90) {
      const d = -y
      const cx = this.center(d)
      const shift = (this.t * R.current) % 90
      for (const k of [-0.6, -0.1, 0.35]) g.lineBetween(cx + k * this.width(d) / 2, y + shift, cx + k * this.width(d) / 2, y + shift + 28)
    }
    // bank trees
    g.fillStyle(0x24503a)
    for (let y = Math.floor(top / 70) * 70; y < bottom; y += 70) {
      const d = -y
      const cx = this.center(d), half = this.width(d) / 2
      const jitter = ((y * 7919) % 50 + 50) % 50
      g.fillCircle(cx - half - 40 - jitter, y, 26)
      g.fillCircle(cx + half + 40 + jitter, y + 30, 26)
    }
    // finish: the waterfall edge
    const fy = -R.riverLength
    if (fy > top - 200 && fy < bottom) {
      const cx = this.center(R.riverLength), half = this.width(R.riverLength) / 2
      g.fillStyle(0x0f1630).fillRect(cx - half, fy - 400, half * 2, 400)
      for (let x = cx - half; x < cx + half; x += 20) g.fillStyle(0xffffff, 0.9).fillCircle(x + 10, fy + Math.sin(this.t * 6 + x) * 4, 14)
    }
    // rapids
    for (const it of this.items) {
      if (it.kind !== 'rapid' || it.y < top - it.h || it.y - it.h > bottom) continue
      g.lineStyle(4, 0xffffff, 0.45)
      for (let y = it.y - 20; y > it.y - it.h; y -= 46) {
        const cx = this.center(-y)
        const off = ((this.t * 220) % 46)
        for (const k of [-0.5, 0, 0.5]) {
          const x = cx + k * this.width(-y) / 2 + it.push * 0.15
          g.lineBetween(x - 12, y + off - 10, x, y + off)
          g.lineBetween(x + 12, y + off - 10, x, y + off)
        }
      }
    }
    for (const it of this.items) {
      if (it.gone || it.y < top - 60 || it.y > bottom + 60) continue
      if (it.kind === 'rock') {
        g.fillStyle(0x0f1630, 0.35).fillCircle(it.x + 6, it.y + 8, it.r)
        g.fillStyle(0x8f9bc0).fillCircle(it.x, it.y, it.r)
        g.fillStyle(0xc9d1ea).fillCircle(it.x - it.r * 0.3, it.y - it.r * 0.3, it.r * 0.4)
      } else if (it.kind === 'coin') {
        const s = Math.abs(Math.sin(this.t * 4 + it.x))
        g.fillStyle(0xffd400).fillEllipse(it.x, it.y, 8 + 14 * s, 22)
      } else if (it.kind === 'chest') {
        g.fillStyle(0x7a4a1f).fillRect(it.x - 20, it.y - 14, 40, 28)
        g.fillStyle(0xffd400).fillRect(it.x - 20, it.y - 3, 40, 6).fillRect(it.x - 4, it.y - 6, 8, 12)
      } else if (it.kind === 'croc') {
        const dir = Math.cos(this.t * it.speed + it.phase) > 0 ? 1 : -1
        g.fillStyle(0x117a48).fillEllipse(it.x, it.y, 92, 30)
        g.fillTriangle(it.x - dir * 46, it.y - 8, it.x - dir * 46, it.y + 8, it.x - dir * 78, it.y)
        g.fillStyle(0xffffff).fillCircle(it.x + dir * 26, it.y - 10, 6).fillCircle(it.x + dir * 26, it.y + 10, 6)
        g.fillStyle(0x0f1630).fillCircle(it.x + dir * 28, it.y - 10, 3).fillCircle(it.x + dir * 28, it.y + 10, 3)
      }
    }
    this.drawBoat(g)
    for (const f of this.fx) {
      if (f.kind === 'splash') {
        g.lineStyle(3, 0xffffff, f.life * 2).strokeCircle(f.x, f.y, 10 + (0.4 - f.life) * 50)
      }
    }
    // floating "+10" numbers are drawn as text objects
    this.texts ??= []
    for (const f of this.fx) {
      if (f.kind !== 'text') continue
      if (!f.obj) f.obj = this.add.text(f.x, f.y, f.text, { fontFamily: 'Barlow Condensed', fontStyle: 'italic 800', fontSize: '30px', color: '#ffd400', stroke: '#0f1630', strokeThickness: 6 }).setOrigin(0.5)
      f.obj.setPosition(f.x, f.y).setAlpha(Math.min(1, f.life * 2))
      if (f.life < 0.05) f.obj.destroy()
    }
  }

  drawBoat(g) {
    const b = this.boat
    let s = 1
    if (b.sink) s = Math.max(0.05, 1 - b.sink / 1.2)
    if (b.fallen) s = Math.max(0.05, 1 - b.fallen / 1.0)
    if (b.hurt > 0 && Math.floor(b.hurt * 12) % 2) return
    const cos = Math.cos(b.a), sin = Math.sin(b.a)
    const P = (x, y) => ({ x: b.x + (x * cos - y * sin) * s, y: b.y + (x * sin + y * cos) * s })
    // oars (draw first, under the hull)
    for (const side of ['left', 'right']) {
      const k = side === 'left' ? -1 : 1
      const swing = this.oarAnim[side]
      const handle = P(k * 14, 0)
      const blade = P(k * 52, 14 - swing * 34)
      g.lineStyle(6 * s, 0x5a3a1a).lineBetween(handle.x, handle.y, blade.x, blade.y)
      const bt = P(k * 52, 14 - swing * 34)
      g.fillStyle(0xc9a26b).fillCircle(bt.x, bt.y, 8 * s)
    }
    // hull
    const hull = [P(0, -46), P(20, -20), P(22, 26), P(12, 40), P(-12, 40), P(-22, 26), P(-20, -20)]
    g.fillStyle(0x0f1630, 0.3).fillPoints(hull.map(p => ({ x: p.x + 6, y: p.y + 8 })), true)
    g.fillStyle(0x8a5a2b).fillPoints(hull, true)
    g.lineStyle(4 * s, 0x5a3a1a).strokePoints(hull, true)
    // rowers: 1P circle on the left seat, 2P triangle on the right seat (solo: 1P in the middle)
    const seats = this.players.length === 1 ? [{ slot: 1, at: P(0, 4) }] : [{ slot: 1, at: P(-8, 4) }, { slot: 2, at: P(8, 4) }]
    for (const st of seats) {
      const col = Phaser.Display.Color.HexStringToColor(COLOR[st.slot]).color
      g.fillStyle(col).lineStyle(3 * s, 0xffffff)
      if (st.slot === 1) g.fillCircle(st.at.x, st.at.y, 10 * s).strokeCircle(st.at.x, st.at.y, 10 * s)
      else {
        const t = [P(8, -6), P(16, 10), P(0, 10)]
        g.fillTriangle(t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y).strokePoints(t, true)
      }
    }
  }
}
