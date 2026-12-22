// 케이크 배달 (Cake Run, game-options #15).
// Two players carry one wobbly cake on a board through a festival crowd to the stage.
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
const CK = R.cake
const EN = R.end
const HALF = R.width / 2
const SONG = {
  bpm: 126,
  tracks: [
    { notes: 'G2 - D3 - G2 - D3 - C3 - G3 - D3 - A2 -', vol: 0.15, type: 'triangle' },
    { notes: 'B4 D5 G5 - F#5 E5 D5 - E5 - C5 - D5 - - - B4 D5 G5 - A5 G5 F#5 - E5 - D5 - G5 - - -', vol: 0.045, len: 0.5 }
  ]
}
const LAYER_COLS = [0xffe0ec, 0xfff4dc, 0xffd1dc, 0xd9f2ff, 0xfff0b3, 0xe6dcff, 0xffe0ec, 0xdcffe4]
const TENT = ['red', 'blue', 'yellow', 'green', 'purple', 'orange', 'pink', 'cyan']
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.length === 1
      ? [{ slot: 1, items: [{ keys: ['W', 'A', 'S', 'D'], label: '이동' }, { keys: ['E'], label: '꽉 잡기' }] }]
      : players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: p.slot === 1 ? '왼쪽 끝' : '오른쪽 끝' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '꽉 잡기' }] })))
    const scene = new CakeScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.pink })
    music(SONG)
    return g
  }
})

class CakeScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('cake')
    this.players = players
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundG = this.add.graphics()
    this.Pground = painter(this.groundG, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.done = false
    const L = this.solo ? 0 : R.board
    this.ends = this.solo
      ? [{ slot: 1, x: 0, y: 0, vx: 0, vy: 0 }]
      : this.players.map((p, i) => ({ slot: p.slot, x: (i ? 1 : -1) * L / 2, y: 0, vx: 0, vy: 0 }))
    this.cake = { x: 0, y: 0, vx: 0, vy: 0, lx: 0, ly: 0, vlx: 0, vly: 0, layers: this.solo ? CK.soloLayers : CK.startLayers, angle: 0 }
    this.splats = []
    this.generate()
    this.cameras.main.centerOn(0, -120)
    this.updateScore()
  }

  generate() {
    const K = R.street
    const rnd = mulberry(Math.floor(Math.random() * 1e9))
    this.walls = []
    this.people = []
    this.kids = []
    this.puddles = []
    this.bumps = []
    this.pickups = []
    for (let y = -600; y > -R.length + 400; y -= K.every) {
      if (rnd() < K.stalls) {
        // a tent sticking out from one side, leaving a gap to pass
        const side = rnd() < 0.5 ? -1 : 1
        const w = 180 + rnd() * 220
        this.walls.push({ x: side < 0 ? -HALF : HALF - w, y: y - 70, w, h: 110, col: TENT[Math.floor(rnd() * TENT.length)] })
      }
      const n = Math.floor(K.people) + (rnd() < K.people % 1 ? 1 : 0)
      for (let i = 0; i < n; i++) this.people.push({ x: (rnd() * 2 - 1) * (HALF - 60), y: y - rnd() * K.every, vx: 0, vy: 0, t: rnd() * 5, col: TENT[Math.floor(rnd() * TENT.length)] })
      if (rnd() < K.kids) this.kids.push({ y: y - rnd() * K.every, x: -HALF - 200, dir: 1, wait: rnd() * 4, run: 0 })
      if (rnd() < K.puddles) this.puddles.push({ x: (rnd() * 2 - 1) * (HALF - 120), y: y - rnd() * K.every, r: 50 + rnd() * 20 })
      if (rnd() < K.bumps) this.bumps.push({ y: y - rnd() * K.every })
      if (rnd() < K.layers) this.pickups.push({ x: (rnd() * 2 - 1) * (HALF - 120), y: y - rnd() * K.every })
    }
    // keep pick-ups out of tents
    this.pickups = this.pickups.filter(p => !this.walls.some(w => p.x > w.x - 40 && p.x < w.x + w.w + 40 && p.y > w.y - 40 && p.y < w.y + w.h + 40))
  }

  updateScore() { this.hud.setScore('team', this.cake.layers * R.score.layer) }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      this.hud.setClock(clockText(this.t))
      this.moveEnds(dt)
      this.moveCrowd(dt)
      this.wobble(dt)
      this.hud.progress(-this.cake.y / R.length)
      if (-this.cake.y >= R.length) this.finish()
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  moveEnds(dt) {
    const cake = this.cake
    const px = cake.x, py = cake.y
    let gripping = false
    for (const e of this.ends) {
      const s = e.slot
      let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l }
      const grip = input.isDown(s, 'action')
      if (grip) gripping = true
      const max = EN.speed * (grip ? EN.gripSpeed : 1) * (this.inPuddle(e) ? 1.2 : 1)
      const tx = ix * max, ty = iy * max
      const rate = this.inPuddle(e) ? EN.accel * 0.25 : EN.accel
      const dvx = tx - e.vx, dvy = ty - e.vy, dl = Math.hypot(dvx, dvy)
      if (dl > 0) { const st = Math.min(dl, rate * dt); e.vx += dvx / dl * st; e.vy += dvy / dl * st }
      e.x += e.vx * dt
      e.y += e.vy * dt
    }
    this.gripping = gripping
    // the board is rigid: keep both ends at its length
    if (this.ends.length === 2) {
      const [a, b] = this.ends
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
      dx /= d; dy /= d
      const L = R.board / 2
      const nax = mx - dx * L, nay = my - dy * L, nbx = mx + dx * L, nby = my + dy * L
      a.vx += (nax - a.x) / dt * 0.5; a.vy += (nay - a.y) / dt * 0.5
      b.vx += (nbx - b.x) / dt * 0.5; b.vy += (nby - b.y) / dt * 0.5
      a.x = nax; a.y = nay; b.x = nbx; b.y = nby
      cake.x = mx; cake.y = my
      cake.angle = Math.atan2(dy, dx)
    } else {
      cake.x = this.ends[0].x; cake.y = this.ends[0].y
    }
    // walls and the street edge push the whole thing back
    const bodies = [{ o: cake, r: CK.radius }, ...this.ends.map(e => ({ o: e, r: EN.radius }))]
    let push = { x: 0, y: 0 }
    for (const { o, r } of bodies) {
      if (o.x < -HALF + r) push.x = Math.max(push.x, -HALF + r - o.x)
      if (o.x > HALF - r) push.x = Math.min(push.x, HALF - r - o.x)
      if (o.y > 200) push.y = Math.min(push.y, 200 - o.y)
      for (const w of this.walls) {
        const nx = Phaser.Math.Clamp(o.x, w.x, w.x + w.w), ny = Phaser.Math.Clamp(o.y, w.y, w.y + w.h)
        const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy)
        if (d < r && d > 0) { push.x += dx / d * (r - d); push.y += dy / d * (r - d) }
      }
    }
    if (push.x || push.y) {
      for (const o of [cake, ...this.ends]) { o.x += push.x; o.y += push.y }
      const hit = Math.hypot(push.x, push.y)
      if (hit > 2) this.jolt(push.x / hit * Math.min(1, hit / 6), push.y / hit * Math.min(1, hit / 6), 0.6)
    }
    cake.vx = (cake.x - px) / Math.max(dt, 1e-4)
    cake.vy = (cake.y - py) / Math.max(dt, 1e-4)
    // speed bumps jolt a cake that crosses them fast
    for (const bm of this.bumps) {
      if (bm.passed) continue
      if (cake.y < bm.y) {
        bm.passed = true
        const sp = Math.hypot(cake.vx, cake.vy)
        if (sp > 110) { this.jolt(0, 1, sp / 200); sfx.bump() }
      }
    }
    // layer pick-ups
    for (const pk of this.pickups) {
      if (pk.got || Math.hypot(pk.x - cake.x, pk.y - cake.y) > CK.radius + 24) continue
      pk.got = true
      if (cake.layers < CK.max) cake.layers++
      this.fx.text(pk.x, pk.y - 30, `+${R.score.layer}`, S.c.accent, 28)
      this.fx.burst(pk.x, pk.y, { n: 14, color: [C.pink, C.white, C.yellow], shape: 'tri', speed: [80, 220], size: [4, 8] })
      sfx.point()
      this.updateScore()
    }
  }

  inPuddle(o) { return this.puddles.some(p => Math.hypot(o.x - p.x, o.y - p.y) < p.r) }

  // the stack leans against the cake's acceleration and springs back
  wobble(dt) {
    const c = this.cake
    const ax = (c.vx - (c.pvx ?? c.vx)) / Math.max(dt, 1e-4)
    const ay = (c.vy - (c.pvy ?? c.vy)) / Math.max(dt, 1e-4)
    c.pvx = c.vx; c.pvy = c.vy
    const sens = 1 + c.layers * 0.12
    c.vlx += (-ax * CK.inertia * sens - c.lx * CK.spring) * dt
    c.vly += (-ay * CK.inertia * sens - c.ly * CK.spring) * dt
    const damp = Math.exp(-(this.gripping ? CK.gripDamp : CK.damp) * dt)
    c.vlx *= damp; c.vly *= damp
    c.lx += c.vlx * dt
    c.ly += c.vly * dt
    const lim = CK.limit - c.layers * CK.perLayer
    const lean = Math.hypot(c.lx, c.ly)
    if (lean > lim && c.layers > 0) this.dropLayer()
  }

  jolt(dx, dy, k) {
    const c = this.cake
    c.vlx += dx * CK.jolt * k * 3
    c.vly += dy * CK.jolt * k * 3
    this.fx.shake(80, 0.003)
  }

  dropLayer() {
    const c = this.cake
    const lean = Math.hypot(c.lx, c.ly) || 1
    const ux = c.lx / lean, uy = c.ly / lean
    c.layers--
    const sx = c.x + ux * 90, sy = c.y + uy * 90
    this.splats.push({ x: sx, y: sy, col: LAYER_COLS[c.layers % LAYER_COLS.length], a: Math.random() * 6 })
    this.fx.burst(sx, sy, { n: 18, color: [LAYER_COLS[c.layers % LAYER_COLS.length], C.white, C.pink], speed: [80, 260], size: [4, 9] })
    this.fx.text(sx, sy - 30, `-${R.score.layer}`, S.c.red, 28)
    this.fx.shake(160, 0.008)
    sfx.splash()
    c.lx *= 0.4; c.ly *= 0.4; c.vlx *= 0.3; c.vly *= 0.3
    this.updateScore()
    if (c.layers <= 0) this.finish()
  }

  moveCrowd(dt) {
    const c = this.cake
    for (const p of this.people) {
      if (Math.abs(p.y - c.y) > 900) continue
      p.t += dt
      // wander slowly
      p.vx = approach(p.vx, Math.sin(p.t * 0.7 + p.y) * 50, 2, dt)
      p.vy = approach(p.vy, Math.cos(p.t * 0.5 + p.x) * 30, 2, dt)
      p.x += p.vx * dt; p.y += p.vy * dt
      p.x = Phaser.Math.Clamp(p.x, -HALF + 30, HALF - 30)
      this.bumpInto(p, 22, 0.5)
    }
    for (const k of this.kids) {
      if (Math.abs(k.y - c.y) > 700) continue
      if (k.wait > 0) { k.wait -= dt; continue }
      k.x += k.dir * 520 * dt
      k.run += dt
      if (Math.abs(k.x) > HALF + 220) { k.dir = -k.dir; k.wait = 2 + Math.random() * 3 }
      this.bumpInto(k, 16, 1.2)
    }
  }

  bumpInto(o, r, k) {
    const c = this.cake
    for (const b of [{ o: c, r: CK.radius }, ...this.ends.map(e => ({ o: e, r: EN.radius }))]) {
      const dx = o.x - b.o.x, dy = o.y - b.o.y, d = Math.hypot(dx, dy), min = r + b.r
      if (d >= min || d === 0) continue
      o.x = b.o.x + dx / d * min; o.y = b.o.y + dy / d * min
      if (!o.hitT || this.t - o.hitT > 0.6) {
        o.hitT = this.t
        this.jolt(-dx / d, -dy / d, k)
        sfx.bump()
      }
    }
  }

  finish() {
    if (this.done) return
    this.done = true
    const c = this.cake
    const arrived = c.layers > 0
    const bonus = arrived ? Math.max(0, Math.round((R.score.par - this.t) * R.score.perSecond)) : 0
    const total = c.layers * R.score.layer + bonus
    this.hud.setScore('team', total)
    if (arrived) { this.hud.popup(`${c.layers}층`, '배달 완료!'); sfx.win() } else { this.hud.popup(null, '케이크 전멸…'); sfx.lose() }
    this.onEnd({
      mode: 'team', headline: arrived ? '배달 완료!' : '케이크 전멸…',
      scoreLabel: `${c.layers}층 · 시간 보너스 ${bonus}`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total }))
    })
  }

  // ---------- drawing ----------
  render() {
    const c = this.cake
    const cam = this.cameras.main
    cam.scrollX = approach(cam.scrollX, c.x * 0.5 - 640, 4, 1 / 60)
    cam.scrollY = approach(cam.scrollY, c.y - 470, 4, 1 / 60)
    const top = cam.scrollY - 100, bottom = cam.scrollY + 820
    this.drawStreet(top, bottom)
    const g = this.g
    g.clear()
    const items = []
    for (const p of this.people) if (p.y > top && p.y < bottom) items.push({ y: p.y, f: () => this.drawPerson(p.x, p.y, p.col, 22, p.t) })
    for (const k of this.kids) if (k.y > top && k.y < bottom && Math.abs(k.x) < HALF + 100) items.push({ y: k.y, f: () => this.drawPerson(k.x, k.y, C.yellow, 15, k.run * 3) })
    items.push({ y: c.y, f: () => this.drawCake() })
    items.sort((a, b) => a.y - b.y).forEach(i => i.f())
    this.fx.draw(g)
  }

  drawStreet(top, bottom) {
    const g = this.groundG
    const P = this.Pground
    g.clear()
    const left = this.cameras.main.scrollX - 100, right = left + 1480
    g.fillStyle(C.pink).fillRect(left, top, right - left, bottom - top)
    // paving tiles on the street
    g.fillStyle(0xffe9f1).fillRect(-HALF, top, R.width, bottom - top)
    g.lineStyle(3, 0xf7cfe0)
    for (let y = Math.floor(top / 80) * 80; y < bottom; y += 80) g.lineBetween(-HALF, y, HALF, y)
    for (let x = -HALF; x <= HALF; x += 90) g.lineBetween(x, top, x, bottom)
    g.lineStyle(6, C.ink).lineBetween(-HALF, top, -HALF, bottom).lineBetween(HALF, top, HALF, bottom)
    // bunting along both sides
    for (let y = Math.floor(top / 60) * 60; y < bottom; y += 60) {
      for (const side of [-1, 1]) {
        const col = C[TENT[Math.abs(Math.floor(y / 60)) % TENT.length]]
        const x = side * (HALF + 30)
        g.fillStyle(col).fillTriangle(x - 14, y, x + 14, y, x, y + 26)
      }
    }
    // the stage at the end
    const sy = -R.length - 60
    if (sy > top - 300) {
      P.rect(-HALF + 60, sy - 260, R.width - 120, 230, C.purple, { r: 18, shine: true })
      g.fillStyle(C.yellow)
      for (let x = -HALF + 100; x < HALF - 80; x += 70) g.fillCircle(x, sy - 240, 10)
    }
    for (const bm of this.bumps) {
      if (bm.y < top || bm.y > bottom) continue
      for (let x = -HALF; x < HALF; x += 60) g.fillStyle(Math.floor((x + HALF) / 60) % 2 ? C.yellow : C.ink).fillRect(x, bm.y - 8, 60, 16)
    }
    for (const p of this.puddles) if (p.y > top - 100 && p.y < bottom + 100) { g.fillStyle(C.water, 0.8).fillEllipse(p.x, p.y, p.r * 2.2, p.r * 1.6); g.fillStyle(C.waterLight, 0.8).fillEllipse(p.x - 10, p.y - 8, p.r * 0.8, p.r * 0.3) }
    for (const s of this.splats) if (s.y > top - 100 && s.y < bottom + 100) {
      g.fillStyle(s.col).fillCircle(s.x, s.y, 34)
      for (let k = 0; k < 6; k++) g.fillCircle(s.x + Math.cos(s.a + k) * 36, s.y + Math.sin(s.a + k) * 30, 10)
    }
    for (const w of this.walls) {
      if (w.y > bottom || w.y + w.h < top) continue
      P.rect(w.x, w.y, w.w, w.h, C[w.col], { r: 10, shine: true })
      g.fillStyle(C.white)
      for (let x = w.x + 14; x < w.x + w.w - 10; x += 34) g.fillTriangle(x, w.y + w.h, x + 17, w.y + w.h, x + 8, w.y + w.h + 14)
    }
    for (const pk of this.pickups) {
      if (pk.got || pk.y < top - 60 || pk.y > bottom + 60) continue
      const bob = Math.sin(this.t * 3 + pk.x) * 4
      P.circle(pk.x, pk.y + bob, 26, 0xffd1dc, { shine: true })
      g.fillStyle(C.red).fillCircle(pk.x, pk.y + bob - 4, 7)
    }
  }

  drawPerson(x, y, col, r, t) {
    const P = this.P
    const bob = Math.abs(Math.sin(t * 6)) * 3
    this.g.fillStyle(0x000000, 0.2).fillEllipse(x, y + r * 0.7, r * 2, r * 0.8)
    P.circle(x, y - bob, r, C[col] ?? col, { shadow: false, shine: true })
  }

  drawCake() {
    const c = this.cake
    const g = this.g
    const P = this.P
    // the board and the carriers
    if (this.ends.length === 2) {
      const [a, b] = this.ends
      const dx = Math.cos(c.angle), dy = Math.sin(c.angle)
      const nx = -dy * 30, ny = dx * 30
      P.poly([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }], C.wood, { shine: true })
      for (const e of this.ends) {
        const col = pcol(e.slot)
        const x = e.x - dx * (e === a ? 26 : -26), y = e.y - dy * (e === a ? 26 : -26)
        g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 14, 34, 12)
        if (e.slot === 1) P.circle(x, y, 18, col, { shadow: false, shine: true })
        else P.poly([{ x, y: y - 21 }, { x: x + 20, y: y + 15 }, { x: x - 20, y: y + 15 }], col, { shadow: false, shine: true })
      }
    } else {
      P.rect(c.x - 52, c.y - 52, 104, 104, 0x9aa6c4, { r: 14, shine: true })
      const y = c.y + 70
      g.fillStyle(0x000000, 0.2).fillEllipse(c.x, y + 14, 34, 12)
      P.circle(c.x, y, 18, C.p1, { shadow: false, shine: true })
    }
    // the stack: each layer shifts further along the lean, so the sway is easy to see
    const lim = CK.limit - c.layers * CK.perLayer
    const danger = Math.min(1, Math.hypot(c.lx, c.ly) / lim)
    for (let i = 0; i < c.layers; i++) {
      const r = CK.radius - i * 4
      const ox = c.lx * (i + 1) * 9, oy = c.ly * (i + 1) * 9
      P.circle(c.x + ox, c.y + oy - i * 4, r, LAYER_COLS[i % LAYER_COLS.length], { shadow: i === 0, shine: i === c.layers - 1 })
    }
    const topX = c.x + c.lx * c.layers * 9, topY = c.y + c.ly * c.layers * 9 - (c.layers - 1) * 4
    if (c.layers > 0) {
      g.fillStyle(C.red).fillCircle(topX, topY - 4, 8)
      g.fillStyle(C.white)
      for (let k = 0; k < 6; k++) g.fillCircle(topX + Math.cos(k) * (CK.radius - c.layers * 4 - 6), topY + Math.sin(k) * (CK.radius - c.layers * 4 - 6), 4)
    }
    // warning ring when it is about to slide
    if (danger > 0.55) g.lineStyle(6, C.red, (danger - 0.55) * 2).strokeCircle(c.x, c.y, CK.radius + 22)
    if (this.gripping) g.lineStyle(4, C.white, 0.8).strokeCircle(c.x, c.y, CK.radius + 12)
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
