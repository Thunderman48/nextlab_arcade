// 카드 골프 (Card Golf, game-options #24).
// Top-down mini golf over 3 holes (첫 홀, then 2 at random). Every shot can be a card that bends
// the rules, and windmills and sliding walls knock balls around.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'

/* global Phaser */
const [R, HOLES] = await Promise.all([fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json()), fetch('data/holes.json', { cache: 'no-cache' }).then(r => r.json())])
const S = currentSkin()
const C = S.n
const BALL = R.ball
const CELL = R.cell, TOP = R.top
const CARD = Object.fromEntries(R.cards.map(c => [c.id, c]))
const BG = ['blue', 'purple', 'orange', 'cyan', 'pink', 'navy', 'yellow', 'slate', 'red']
const SONG = {
  bpm: 100,
  tracks: [
    { notes: 'C3 - G3 - A3 - E3 - F3 - C3 - G3 - - -', vol: 0.15, type: 'triangle' },
    { notes: 'E5 - G5 - C6 - B5 - A5 - G5 - E5 - - - F5 - A5 - G5 - E5 - D5 - C5 - - -', vol: 0.05, len: 0.8 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const NAMES = { '-3': '앨버트로스', '-2': '이글', '-1': '버디', 0: '파', 1: '보기', 2: '더블 보기' }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    const scene = new GolfScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.blue })
    music(SONG)
    return g
  }
})

class GolfScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('golf')
    this.players = players.map(p => ({ ...p, total: 0, hand: [...R.startHand], sel: 0, aim: 0, ball: null, strokes: 0, done: false }))
    this.solo = players.length === 1
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.hole = 0
    // a round: 첫 홀 first, then holes drawn at random from the rest
    this.round = [HOLES[0], ...Phaser.Utils.Array.Shuffle(HOLES.slice(1)).slice(0, R.holesPerRound - 1)]
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.courseL = bakedLayer(this)
    this.Pc = painter(this.courseL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.ui2 = this.add.graphics().setDepth(20)
    this.Pui = painter(this.ui2, S)
    this.fx = new Fx(this, S)
    this.cardTexts = Array.from({ length: 7 }, () => this.add.text(0, 0, '', { fontFamily: 'Black Han Sans', fontSize: '20px', color: S.c.ink }).setOrigin(0.5).setDepth(21))
    this.t = 0
    // the hand of cards stays put while the course camera zooms to fit each hole
    this.uiCam = this.cameras.add(0, 0, 1280, 720)
    this.uiCam.ignore([this.courseL.rt, this.g])
    this.cameras.main.ignore([this.ui2, ...this.cardTexts])
    this.startHole()
  }

  // ---------- hole setup ----------
  startHole() {
    const def = this.round[this.hole]
    this.hole++
    this.def = def
    this.grid = def.map.map(r => r.split(''))
    this.bumpers = []
    this.windmills = []
    this.doors = []
    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 32; c++) {
        const ch = this.grid[r][c]
        const x = c * CELL + CELL / 2, y = TOP + r * CELL + CELL / 2
        if (ch === 'T') this.tee = { x, y }
        if (ch === 'O') this.cup = { x, y }
        if (ch === 'W') this.windmills.push({ x, y, a: Math.random() * 6, dir: this.windmills.length % 2 ? -1 : 1 })
        if (ch === 'b') this.bumpers.push({ x, y, r: 15, hit: 0 })
        // a vertical run of 'D' cells is the track of one sliding wall
        if (ch === 'D' && this.grid[r - 1]?.[c] !== 'D') {
          let n = 0
          while (this.grid[r + n]?.[c] === 'D') n++
          this.doors.push({ x: c * CELL, y0: TOP + r * CELL, span: n * CELL, h: R.door.height * CELL, phase: this.doors.length * 1.3, y: 0, vy: 0 })
        }
      }
    }
    this.players.forEach((p, i) => {
      p.strokes = 0
      p.done = false
      p.ball = { x: this.tee.x, y: this.tee.y + (this.solo ? 0 : (i ? 14 : -14)), vx: 0, vy: 0, moving: false, sunk: 0, last: null, fx: {} }
      p.aim = Math.atan2(this.cup.y - this.tee.y, this.cup.x - this.tee.x)
      p.sel = 0
    })
    this.turn = 0
    this.phase = 'aim'
    this.keepTurn = false
    this.meter = 0
    this.aimHeld = 0
    this.drawCourse()
    this.fitCamera()
    this.hud.setClock(`${this.hole}/${this.round.length}`)
    this.hud.popup(`PAR ${def.par}`, def.name)
    this.updateScores()
  }

  cell(x, y) {
    const c = Math.floor(x / CELL), r = Math.floor((y - TOP) / CELL)
    if (r < 0 || r >= 15 || c < 0 || c >= 32) return ' '
    return this.grid[r][c]
  }
  course(ch) { return ch !== ' ' }

  drawCourse() {
    const g = this.courseL.g
    const P = this.Pc
    g.clear()
    const bg = C[BG[(this.hole - 1) % BG.length]]
    g.fillStyle(bg).fillRect(0, 0, 1280, 720)
    g.fillStyle(shade(bg, 0.08))
    for (let i = 0; i < 40; i++) g.fillCircle((i * 197) % 1280, 120 + ((i * 89) % 600), 6 + (i % 4) * 4)
    const cells = []
    for (let r = 0; r < 15; r++) for (let c = 0; c < 32; c++) if (this.course(this.grid[r][c])) cells.push([r, c, this.grid[r][c]])
    // one shadow, an outline, then the turf as a single slab
    for (const [r, c] of cells) g.fillStyle(0x000000, 0.18).fillRect(c * CELL, TOP + r * CELL + 10, CELL, CELL)
    for (const [r, c] of cells) g.fillStyle(C.ink).fillRect(c * CELL - 5, TOP + r * CELL - 5, CELL + 10, CELL + 10)
    for (const [r, c] of cells) g.fillStyle((r + c) % 2 ? 0x7bd36e : 0x70c963).fillRect(c * CELL, TOP + r * CELL, CELL, CELL)
    for (const [r, c, ch] of cells) {
      const x = c * CELL, y = TOP + r * CELL
      if (ch === '#') P.rect(x + 1, y - 3, CELL - 2, CELL - 2, C.wood, { r: 6, shine: true, shadow: false })
      else if (ch === '~') {
        g.fillStyle(C.water).fillRect(x, y, CELL, CELL)
        g.lineStyle(3, C.waterLight, 0.8).lineBetween(x + 8, y + 14, x + 20, y + 14).lineBetween(x + 20, y + 28, x + 32, y + 28)
      } else if (ch === 's') {
        g.fillStyle(C.sand).fillRect(x, y, CELL, CELL)
        g.fillStyle(shade(C.sand, -0.12)).fillCircle(x + 10, y + 12, 2).fillCircle(x + 28, y + 26, 2).fillCircle(x + 22, y + 9, 1.5)
      } else if (ch === 'T') {
        P.rect(x + 4, y + 4, CELL - 8, CELL - 8, 0x4fae47, { r: 6, shadow: false, outline: false })
      }
    }
    // the cup
    g.fillStyle(C.ink).fillCircle(this.cup.x, this.cup.y, BALL.holeRadius + 4)
    g.fillStyle(0x0b0e18).fillCircle(this.cup.x, this.cup.y, BALL.holeRadius)
    this.courseL.commit()
  }

  fitCamera() {
    let c0 = 32, c1 = 0, r0 = 15, r1 = 0
    for (let r = 0; r < 15; r++) for (let c = 0; c < 32; c++) if (this.course(this.grid[r][c])) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r) }
    const w = (c1 - c0 + 1) * CELL + 40, h = (r1 - r0 + 1) * CELL + 90
    const z = Math.max(1, Math.min(1.7, 1180 / w, 500 / h))
    const cx = (c0 + c1 + 1) / 2 * CELL, cy = TOP + (r0 + r1 + 1) / 2 * CELL - 30
    this.cameras.main.setZoom(z).centerOn(cx, cy + (360 - 380) / z)
  }

  updateScores() {
    for (const p of this.players) this.hud.setScore(this.solo ? 'team' : p.slot, p.total + p.strokes)
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    const p = this.players[this.turn]
    if (this.phase === 'aim' || this.phase === 'meter') this.controls(p, dt)
    for (const q of this.players) this.updateBall(q, dt)
    this.collideBalls()
    this.updateMovers(dt)
    // a windmill blade or sliding wall can also knock a ball that's sitting still
    for (const q of this.players) if (!q.done && !q.ball.sunk && !q.ball.moving) this.moverBounce(q.ball, {})
    if (this.phase === 'roll' && this.players.every(q => !q.ball.moving)) this.shotOver()
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  controls(p, dt) {
    const s = p.slot
    const dir = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    // aiming starts slow for fine control, then speeds up while held
    this.aimHeld = dir ? this.aimHeld + dt : 0
    p.aim += dir * (this.aimHeld < 0.35 ? R.aim.fineSpeed : R.aim.speed) * dt
    if (this.phase === 'aim') {
      const n = p.hand.length + 1
      if (input.wasPressed(s, 'up')) { p.sel = (p.sel + n - 1) % n; sfx.move() }
      if (input.wasPressed(s, 'down')) { p.sel = (p.sel + 1) % n; sfx.move() }
      if (input.wasPressed(s, 'action')) { this.phase = 'meter'; this.meter = 0; this.meterDir = 1; sfx.select() }
    } else if (this.phase === 'meter') {
      this.meter += this.meterDir * R.meter.speed * dt
      if (this.meter >= 1) { this.meter = 1; this.meterDir = -1 }
      if (this.meter <= 0) { this.meter = 0; this.meterDir = 1 }
      if (input.wasPressed(s, 'action')) this.shoot(p)
    }
  }

  shoot(p) {
    const card = p.sel > 0 ? p.hand[p.sel - 1] : null
    if (card) p.hand.splice(p.sel - 1, 1)
    p.sel = 0
    const b = p.ball
    const power = Math.max(0.05, this.meter)
    const speed = BALL.maxSpeed * power * (card === 'power' ? 1.6 : 1)
    b.vx = Math.cos(p.aim) * speed
    b.vy = Math.sin(p.aim) * speed
    b.moving = true
    b.last = { x: b.x, y: b.y }
    b.fx = { card, hop: card === 'hop' ? speed * 0.45 : 0, hopMax: speed * 0.45 }
    if (card !== 'free') p.strokes++
    this.updateScores()
    this.phase = 'roll'
    this.shooter = p
    sfx.shoot()
    this.fx.burst(b.x, b.y, { n: 8, color: [C.white, 0x9ae08f], angle: p.aim + Math.PI, spread: 1.4, speed: [60, 180], size: [3, 6] })
    if (card) this.fx.text(b.x, b.y - 30, CARD[card].name, S.c.accent, 24)
  }

  updateBall(p, dt) {
    const b = p.ball
    if (b.sunk) { b.sunk += dt; return }
    if (p.done || !b.moving) return
    const f = b.fx
    let sp = Math.hypot(b.vx, b.vy)
    const air = f.hop > 0
    // card effects while rolling
    // a curve bends the ball only until it hits something, and for 1.6 s at most
    // (otherwise it can circle back into a windmill forever and the turn never ends)
    f.age = (f.age || 0) + dt
    if (f.age > 20) { b.vx = b.vy = 0; b.moving = false; return }
    if ((f.card === 'curveL' || f.card === 'curveR') && sp > 80 && !f.bounced && f.age < 1.6) {
      const sgn = f.card === 'curveL' ? -1 : 1
      b.vx += -b.vy / sp * 560 * sgn * dt
      b.vy += b.vx / sp * 560 * sgn * dt
    }
    if (f.card === 'magnet') {
      const dx = this.cup.x - b.x, dy = this.cup.y - b.y, d = Math.hypot(dx, dy)
      if (d < 180 && d > 1) { b.vx += dx / d * 700 * dt; b.vy += dy / d * 700 * dt }
    }
    // rolling resistance; sand stops the ball fast
    const ch = this.cell(b.x, b.y)
    const decel = BALL.rollDecel + sp * BALL.rollDrag + (!air && ch === 's' ? BALL.sandDecel : 0)
    sp = Math.hypot(b.vx, b.vy)
    const ns = Math.max(0, sp - decel * dt)
    if (sp > 0) { b.vx *= ns / sp; b.vy *= ns / sp }
    const steps = Math.ceil(ns * dt / 6) || 1
    for (let i = 0; i < steps; i++) {
      b.x += b.vx * dt / steps
      b.y += b.vy * dt / steps
      if (air) f.hop -= ns * dt / steps
      this.wallBounce(b, f)
      if (!(f.hop > 0)) this.moverBounce(b, f)
    }
    if (air && f.hop <= 0) { this.fx.burst(b.x, b.y, { n: 5, color: C.white, speed: [30, 90], size: [3, 5] }); sfx.bump() }
    if (f.hop > 0) return
    const here = this.cell(b.x, b.y)
    if (here === '~' || here === ' ') {
      // splash: back to where the shot came from, with no penalty stroke
      // (a ball knocked in by the other ball, a bomb or a windmill mustn't cost its owner, which helps the rival)
      this.fx.ring(b.x, b.y, { color: C.waterLight, r0: 6, r1: 40, width: 5 })
      this.fx.burst(b.x, b.y, { n: 10, color: [C.white, C.waterLight], speed: [60, 180], size: [3, 6] })
      sfx.splash()
      b.x = b.last.x; b.y = b.last.y; b.vx = b.vy = 0; b.moving = false
      return
    }
    for (const u of f.card === 'ghost' ? [] : this.bumpers) {
      const dx = b.x - u.x, dy = b.y - u.y, d = Math.hypot(dx, dy), min = u.r + BALL.radius
      if (d < min && d > 0) {
        b.x = u.x + dx / d * min; b.y = u.y + dy / d * min
        const s2 = Math.max(320, Math.hypot(b.vx, b.vy) * BALL.bumper)
        b.vx = dx / d * s2; b.vy = dy / d * s2
        u.hit = 0.2
        sfx.coin()
      }
    }
    // the cup
    const dx = this.cup.x - b.x, dy = this.cup.y - b.y, d = Math.hypot(dx, dy)
    const v = Math.hypot(b.vx, b.vy)
    if (d < BALL.holeRadius) {
      if (v < BALL.sinkSpeed) { this.sink(p); return }
      // too fast: it lips out and is nudged sideways
      b.vx += -dy / (d || 1) * 60; b.vy += dx / (d || 1) * 60
    }
    if (here === '#' && v < 90) {
      // a ghost ball must not stop inside a wall: keep it rolling out the way it was going (or back)
      const a = v > 1 ? Math.atan2(b.vy, b.vx) : Math.atan2(b.last.y - b.y, b.last.x - b.x)
      b.vx = Math.cos(a) * 90; b.vy = Math.sin(a) * 90
      return
    }
    if (v < 8) {
      b.vx = b.vy = 0
      b.moving = false
      if (f.card === 'bomb') this.bomb(b)
    }
  }

  wallBounce(b, f) {
    const rad = BALL.radius
    const c0 = Math.floor((b.x - rad) / CELL), c1 = Math.floor((b.x + rad) / CELL)
    const r0 = Math.floor((b.y - rad - TOP) / CELL), r1 = Math.floor((b.y + rad - TOP) / CELL)
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = r < 0 || r >= 15 || c < 0 || c >= 32 ? ' ' : this.grid[r][c]
        // the edge of the course is always a wall; '#' blocks unless the ball is a ghost or flying
        const wall = ch === ' ' ? !(f.hop > 0) : (ch === '#' && f.card !== 'ghost' && !(f.hop > 0))
        if (!wall) continue
        const bx = c * CELL, by = TOP + r * CELL
        const nx = Phaser.Math.Clamp(b.x, bx, bx + CELL), ny = Phaser.Math.Clamp(b.y, by, by + CELL)
        const dx = b.x - nx, dy = b.y - ny, d = Math.hypot(dx, dy)
        if (d >= rad) continue
        let ux, uy
        if (d === 0) {
          // centre inside the block: leave through the nearest side that isn't another wall
          const sides = [[-1, 0, b.x - bx], [1, 0, bx + CELL - b.x], [0, -1, b.y - by], [0, 1, by + CELL - b.y]]
            .filter(([sx, sy]) => this.grid[r + sy]?.[c + sx] !== '#').sort((p, q) => p[2] - q[2])
          if (!sides.length) continue
          ;[ux, uy] = sides[0]
          b.x = ux ? (ux < 0 ? bx - rad : bx + CELL + rad) : b.x
          b.y = uy ? (uy < 0 ? by - rad : by + CELL + rad) : b.y
        } else {
          ux = dx / d; uy = dy / d
          b.x = nx + ux * rad; b.y = ny + uy * rad
        }
        const vn = b.vx * ux + b.vy * uy
        if (vn < 0) {
          b.vx -= (1 + BALL.bounce) * vn * ux
          b.vy -= (1 + BALL.bounce) * vn * uy
          if (vn < -120) sfx.bump()
          f.bounced = true
        }
      }
    }
  }

  collideBalls() {
    if (this.players.length < 2) return
    const [a, b] = this.players.map(p => p.ball)
    if (a.sunk || b.sunk || a.fx.hop > 0 || b.fx.hop > 0 || a.fx.card === 'ghost' || b.fx.card === 'ghost') return
    if (this.players.some(p => p.done)) return
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = BALL.radius * 2
    if (d >= min || d === 0) return
    const ux = dx / d, uy = dy / d
    a.x -= ux * (min - d) / 2; a.y -= uy * (min - d) / 2; b.x += ux * (min - d) / 2; b.y += uy * (min - d) / 2
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
    if (rel < 0) {
      a.vx += rel * ux; a.vy += rel * uy; b.vx -= rel * ux; b.vy -= rel * uy
      a.moving = b.moving = true
      if (!b.last) b.last = { x: b.x, y: b.y }
      if (!a.last) a.last = { x: a.x, y: a.y }
      sfx.card()
    }
  }

  // windmills spin; sliding walls go up and down their track
  updateMovers(dt) {
    for (const w of this.windmills) w.a += w.dir * R.windmill.speed * dt
    for (const d of this.doors) {
      const k = (Math.sin(this.t * Math.PI * 2 / R.door.period + d.phase) + 1) / 2
      const ny = d.y0 + k * (d.span - d.h)
      d.vy = dt > 0 ? (ny - d.y) / dt : 0
      d.y = ny
    }
  }

  // the ball against windmill blades and sliding walls: bounce off, and get carried by their motion
  moverBounce(b, f) {
    const rad = BALL.radius
    const hit = (nx, ny, d, mvx, mvy) => {
      b.x += nx * d; b.y += ny * d
      const rvx = b.vx - mvx, rvy = b.vy - mvy
      const vn = rvx * nx + rvy * ny
      if (vn < 0) {
        b.vx -= (1 + R.windmill.bounce) * vn * nx
        b.vy -= (1 + R.windmill.bounce) * vn * ny
        if (!b.moving) {
          b.moving = true
          b.last = b.last || { x: b.x, y: b.y }
          b.fx = {}
          // knocked while someone was aiming: when it stops, it's still their turn
          if (this.phase !== 'roll' && this.phase !== 'between') { this.phase = 'roll'; this.shooter = this.players[this.turn]; this.keepTurn = true }
        }
        if (vn < -60) sfx.bump()
        f.bounced = true
      }
    }
    if (f.card === 'ghost') return // a ghost ball passes through every obstacle
    for (const w of this.windmills) {
      const W = R.windmill
      const dx0 = b.x - w.x, dy0 = b.y - w.y
      if (dx0 * dx0 + dy0 * dy0 > (W.blade + rad + 10) ** 2) continue
      for (let k = 0; k < W.blades; k++) {
        const a = w.a + k * Math.PI * 2 / W.blades
        const ux = Math.cos(a), uy = Math.sin(a)
        const u = Math.max(0, Math.min(W.blade, dx0 * ux + dy0 * uy))
        const px = w.x + ux * u, py = w.y + uy * u
        const ex = b.x - px, ey = b.y - py, d = Math.hypot(ex, ey)
        const min = rad + W.width / 2
        if (d >= min || d === 0) continue
        // the blade's speed at that point (it sweeps sideways as it turns)
        const sp = w.dir * W.speed * u
        hit(ex / d, ey / d, min - d, -uy * sp, ux * sp)
      }
      // the hub
      const dh = Math.hypot(dx0, dy0), mh = rad + 14
      if (dh < mh && dh > 0) hit(dx0 / dh, dy0 / dh, mh - dh, 0, 0)
    }
    for (const d of this.doors) {
      const nx = Math.max(d.x, Math.min(b.x, d.x + CELL)), ny = Math.max(d.y, Math.min(b.y, d.y + d.h))
      const ex = b.x - nx, ey = b.y - ny, dist = Math.hypot(ex, ey)
      if (dist >= rad) continue
      if (dist === 0) { hit(b.x < d.x + CELL / 2 ? -1 : 1, 0, rad, 0, d.vy); continue }
      hit(ex / dist, ey / dist, rad - dist, 0, d.vy)
    }
  }

  bomb(b) {
    this.fx.ring(b.x, b.y, { color: C.orange, r0: 10, r1: 130, width: 14 })
    this.fx.burst(b.x, b.y, { n: 18, color: [C.orange, C.yellow, C.white], speed: [120, 320], size: [4, 9] })
    this.fx.shake(150, 0.008)
    sfx.boom()
    for (const p of this.players) {
      const o = p.ball
      if (o === b || o.sunk || p.done) continue
      const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy)
      if (d < 130 && d > 0) { o.vx = dx / d * 380; o.vy = dy / d * 380; o.moving = true; o.last = o.last || { x: o.x, y: o.y }; o.fx = {} }
    }
    b.fx = {}
  }

  sink(p) {
    const b = p.ball
    // every hole costs at least one stroke (a 공짜 샷, or a ball knocked in before its owner shot)
    p.strokes = Math.max(1, p.strokes)
    b.sunk = 0.001
    b.moving = false
    b.x = this.cup.x; b.y = this.cup.y
    p.done = true
    const diff = p.strokes - this.def.par
    const word = p.strokes === 1 ? '홀인원!' : (NAMES[diff] ?? `+${diff}`)
    this.hud.popup(diff <= 0 ? (diff < 0 ? String(diff) : 'PAR') : `+${diff}`, word)
    this.fx.ring(this.cup.x, this.cup.y, { color: pcol(p.slot), r0: 10, r1: 120, width: 10, life: 0.6 })
    this.fx.burst(this.cup.x, this.cup.y, { n: 24, color: [pcol(p.slot), C.yellow, C.white], shape: 'tri', speed: [150, 380], size: [4, 9] })
    diff < 0 || p.strokes === 1 ? sfx.win() : sfx.point()
  }

  shotOver() {
    const p = this.players[this.turn]
    // too many strokes: pick up the ball
    for (const q of this.players) {
      if (!q.done && q.strokes >= R.maxStrokes) {
        q.done = true
        q.strokes = R.maxStrokes + 1
        q.ball.sunk = 0
        this.fx.text(q.ball.x, q.ball.y - 30, '포기', S.c.red, 26)
        this.updateScores()
      }
    }
    if (this.players.every(q => q.done)) return this.holeOver()
    // next turn: the other player if they are still playing
    const others = this.players.filter(q => !q.done && q !== p)
    const next = this.keepTurn || !others.length ? p : others[0]
    this.keepTurn = false
    this.turn = this.players.indexOf(next)
    const nb = next.ball
    next.aim = Math.atan2(this.cup.y - nb.y, this.cup.x - nb.x)
    this.phase = 'aim'
  }

  async holeOver() {
    this.phase = 'between'
    for (const p of this.players) p.total += p.strokes
    for (const p of this.players) p.strokes = 0
    this.updateScores()
    await new Promise(r => setTimeout(r, 1600))
    if (this.hole >= this.round.length) return this.end()
    // everyone picks a new card
    this.picking = true
    for (const p of this.players) {
      const options = Phaser.Utils.Array.Shuffle(R.cards.map(c => c.id)).slice(0, 3)
      const i = await pickUpgrade(this.ui, { slot: p.slot, name: p.name, options: options.map(id => ({ name: CARD[id].name, desc: CARD[id].desc, level: 1 })) })
      p.hand.push(options[i])
      if (p.hand.length > 5) p.hand.shift()
    }
    this.picking = false
    this.fx.clear()
    this.startHole()
  }

  // the result is strokes (fewer is better) and how far over or under par
  end() {
    const par = this.round.reduce((s, h) => s + h.par, 0)
    const vsPar = t => (t === par ? '파' : t < par ? `${t - par}` : `+${t - par}`)
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', headline: vsPar(p.total) === '파' ? '파!' : `파 ${par}`, unit: '타', scoreLabel: vsPar(p.total) === '파' ? null : vsPar(p.total), players: [{ slot: p.slot, name: p.name, score: p.total }] })
    } else {
      this.onEnd({ mode: 'versus', lowerWins: true, unit: '타', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.total })) })
    }
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    // flag
    const wave = Math.sin(this.t * 4) * 4
    g.lineStyle(4, C.ink).lineBetween(this.cup.x, this.cup.y, this.cup.x, this.cup.y - 62)
    P.poly([{ x: this.cup.x, y: this.cup.y - 62 }, { x: this.cup.x + 34, y: this.cup.y - 52 + wave }, { x: this.cup.x, y: this.cup.y - 42 }], C.red, { shadow: false })
    for (const u of this.bumpers) {
      if (u.hit > 0) u.hit -= 1 / 60
      P.circle(u.x, u.y, u.r * (u.hit > 0 ? 1.2 : 1), C.pink, { shine: true })
    }
    for (const d of this.doors) {
      P.rect(d.x + 3, d.y + 2, CELL - 6, d.h - 4, C.orange, { r: 8, shine: true })
      g.fillStyle(shade(C.orange, -0.25))
      for (let yy = d.y + 14; yy < d.y + d.h - 10; yy += 22) g.fillRect(d.x + 10, yy, CELL - 20, 6)
    }
    for (const w of this.windmills) {
      const W = R.windmill
      for (let k = 0; k < W.blades; k++) {
        const a = w.a + k * Math.PI * 2 / W.blades
        const ux = Math.cos(a), uy = Math.sin(a)
        const pts = [[0, -W.width / 2], [W.blade, -W.width / 2 - 4], [W.blade, W.width / 2 + 4], [0, W.width / 2]].map(([u, v]) => ({ x: w.x + ux * u - uy * v, y: w.y + uy * u + ux * v }))
        P.poly(pts, k % 2 ? C.white : C.red, { shadow: k === 0 })
      }
      P.circle(w.x, w.y, 14, C.wood, { shadow: false, shine: true })
    }
    const p = this.players[this.turn]
    // aim guide: dots that shrink with distance
    if (this.phase === 'aim' || this.phase === 'meter') {
      const b = p.ball
      const len = this.phase === 'meter' ? 40 + this.meter * 260 : 160
      for (let d = 26; d < len; d += 22) {
        const x = b.x + Math.cos(p.aim) * d, y = b.y + Math.sin(p.aim) * d
        g.fillStyle(C.ink).fillCircle(x, y, 6 - d / len * 3)
        g.fillStyle(C.white).fillCircle(x, y, 4 - d / len * 2)
      }
      g.lineStyle(4, pcol(p.slot)).strokeCircle(b.x, b.y, 20 + Math.sin(this.t * 6) * 3)
    }
    for (const q of this.players) this.drawBall(q)
    this.fx.draw(g)
    this.drawHand(p)
  }

  drawBall(p) {
    const b = p.ball
    if (p.done && !b.sunk) return
    const g = this.g
    if (b.sunk) {
      const k = Math.min(1, b.sunk / 0.3)
      if (k >= 1) return
      g.fillStyle(C.white).fillCircle(b.x, b.y, BALL.radius * (1 - k))
      return
    }
    const f = b.fx || {}
    const z = f.hop > 0 ? Math.sin((1 - f.hop / f.hopMax) * Math.PI) * 30 : 0
    g.fillStyle(0x000000, 0.25).fillEllipse(b.x + 2, b.y + 5, BALL.radius * 2.2, BALL.radius * 1.2)
    const col = f.card === 'ghost' ? 0xc9d6ff : C.white
    this.P.circle(b.x, b.y - z, BALL.radius * (1 + z / 80), col, { shadow: false, shine: true })
    g.fillStyle(pcol(p.slot)).fillCircle(b.x, b.y - z, BALL.radius * 0.45)
  }

  drawHand(p) {
    const g = this.ui2
    const P = this.Pui
    g.clear()
    for (const t of this.cardTexts) t.setVisible(false)
    if (this.phase === 'between' || this.picking) return
    const ids = [null, ...p.hand]
    const w = 118, h = 62, gap = 12
    const x0 = 640 - (ids.length * (w + gap) - gap) / 2
    ids.forEach((id, i) => {
      const sel = i === p.sel
      const x = x0 + i * (w + gap), y = 650 - (sel ? 12 : 0)
      P.rect(x, y, w, h, sel ? C.yellow : C.white, { r: 10, shine: true })
      if (sel) g.lineStyle(4, pcol(p.slot)).strokeRoundedRect(x - 6, y - 6, w + 12, h + 12, 14)
      const t = this.cardTexts[i]
      t.setText(id ? CARD[id].name : '기본').setPosition(x + w / 2, y + h / 2).setVisible(true)
    })
    // power meter beside the ball
    if (this.phase === 'meter') {
      const b = p.ball
      const x = b.x + 34, y = b.y - 50
      P.rect(x, y, 18, 100, C.ink, { r: 6, shadow: false })
      const f = this.meter
      g.fillStyle(f > 0.85 ? C.red : f > 0.5 ? C.yellow : C.green).fillRect(x + 4, y + 4 + 92 * (1 - f), 10, 92 * f)
    }
  }
}
