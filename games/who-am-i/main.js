// 누가 나야? (Who Am I?, game-options #9).
// Four identical runners race round a track. Every few seconds the siren sounds and each player
// is moved to a different runner. Whoever drives a runner over the line on its last lap wins.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, mix, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { Track } from '../../shared/track.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const RUN = R.runner
const SONG = {
  bpm: 160,
  tracks: [
    { notes: 'C3 G3 C3 G3 A2 E3 A2 E3 F2 C3 F2 C3 G2 D3 G2 D3', vol: 0.16, type: 'triangle' },
    { notes: 'E5 - G5 E5 C5 - D5 - E5 - C5 - A4 - - - F5 - A5 F5 D5 - E5 - D5 - B4 - G4 - - -', vol: 0.05, len: 0.45 }
  ]
}
const BODY = C.cream
const pcol = slot => (slot === 1 ? C.p1 : C.p2)

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    const solo = players.length === 1
    if (solo) hud.team(players)
    else hud.versus(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '점프' }] })))
    const scene = new RaceScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.green })
    music(SONG)
    return g
  }
})

class RaceScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('race')
    this.players = players.map(p => ({ ...p, wins: 0, body: null, hintT: 0 }))
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
    this.race = 0
    this.points = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundL = bakedLayer(this)
    this.Pground = painter(this.groundL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.top = this.add.graphics().setDepth(30)
    this.fx = new Fx(this, S)
    this.labels = this.players.map(p => this.add.text(0, 0, `${p.slot}P`, worldText(S, S.c[`p${p.slot}`], 20)).setOrigin(0.5).setDepth(40))
    this.startRace()
  }

  // ---------- race setup ----------
  startRace() {
    const def = R.tracks[this.race % R.tracks.length]
    this.race++
    this.def = def
    this.track = new Track(Track.fit(def.points, def.width), def.width)
    const L = this.track.length
    this.obs = def.obstacles.map(o => ({ ...o, s: o.f * L, off: o.off || 0, phase: Math.random() * 6 }))
    this.t = 0
    this.over = false
    this.shuffleT = R.shuffleEvery
    this.sirenBeep = 0
    this.labelT = 3
    // four runners on a 2 × 2 grid behind the line
    this.bodies = [0, 1, 2, 3].map(i => {
      const p = this.track.at(-40 - Math.floor(i / 2) * 46, (i % 2 ? -1 : 1) * def.width * 0.2)
      const n = this.track.nearest(p.x, p.y)
      return { id: i, x: p.x, y: p.y, vx: 0, vy: 0, face: p.angle, air: 0, stun: 0, fall: 0, s: n.s, dist: this.track.delta(0, n.s), done: false, walk: 0, squash: 0 }
    })
    // players start on runners 0 and 1 (front row)
    this.players.forEach((p, i) => { p.body = this.bodies[i]; p.hintT = 0 })
    this.drawGround()
    this.hud.setClock(clockText(0))
  }

  drawGround() {
    const g = this.groundL.g
    const tr = this.track
    g.clear()
    const bg = C[this.def.color] ?? C.green
    g.fillStyle(bg).fillRect(0, 0, 1280, 720)
    g.fillStyle(shade(bg, 0.12))
    for (let y = -40; y < 760; y += 90) g.fillRect(0, y, 1280, 45)
    tr.draw(g, { road: 0x59627a, edge: C.white, line: 0xffffff, ink: C.ink, extra: 8 })
    // start / finish line: a checkered strip across the road
    const w = tr.width / 2
    for (let k = 0; k < 2; k++) {
      for (let j = -w; j < w; j += 14) {
        const a = tr.at(k * 12, j), b = tr.at(k * 12, j + 14), c = tr.at(k * 12 + 12, j + 14), d = tr.at(k * 12 + 12, j)
        g.fillStyle(((j + w) / 14 + k) % 2 < 1 ? 0xffffff : C.ink).fillPoints([a, b, c, d], true)
      }
    }
    for (const o of this.obs) {
      const p = tr.at(o.s, o.off)
      if (o.kind === 'mud') {
        this.Pground.ellipse(p.x, p.y, o.r * 2.2, o.r * 1.7, C.brown, { shadow: false })
        g.fillStyle(shade(C.brown, 0.2)).fillCircle(p.x - o.r * 0.4, p.y - o.r * 0.2, o.r * 0.25).fillCircle(p.x + o.r * 0.35, p.y + o.r * 0.25, o.r * 0.18)
      } else if (o.kind === 'hole') {
        g.fillStyle(C.ink).fillCircle(p.x, p.y, o.r + 5)
        g.fillStyle(0x0b0e18).fillCircle(p.x, p.y, o.r)
        g.fillStyle(0x2a3042).fillEllipse(p.x, p.y - o.r * 0.45, o.r * 1.5, o.r * 0.6)
      } else if (o.kind === 'boost') {
        for (let k = 0; k < 3; k++) {
          const c = tr.at(o.s + k * 22)
          const a1 = tr.at(o.s + k * 22 - 14, 30), a2 = tr.at(o.s + k * 22 - 14, -30)
          g.lineStyle(14, C.ink).lineBetween(a1.x, a1.y, c.x, c.y).lineBetween(a2.x, a2.y, c.x, c.y)
          g.lineStyle(8, C.yellow).lineBetween(a1.x, a1.y, c.x, c.y).lineBetween(a2.x, a2.y, c.x, c.y)
        }
      }
    }
    this.groundL.commit()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    if (!this.over) {
      this.t += dt
      this.hud.setClock(clockText(this.t))
      this.updateShuffle(dt)
    } else if (this.nextIn != null) {
      this.nextIn -= dt
      if (this.nextIn <= 0) { this.nextIn = null; this.fx.clear(); this.startRace() }
    }
    if (this.labelT > 0) this.labelT -= dt
    for (const o of this.obs) if (o.kind === 'bumper') { o.phase += dt * o.speed; o.cur = this.track.at(o.s, Math.sin(o.phase) * o.amp) }
    for (const b of this.bodies) this.updateBody(b, dt)
    this.collideBodies()
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateShuffle(dt) {
    this.shuffleT -= dt
    if (this.shuffleT <= R.sirenSeconds) {
      this.sirenBeep -= dt
      if (this.sirenBeep <= 0) { this.sirenBeep = 0.5; sfx.count() }
    }
    if (this.shuffleT <= 0) {
      this.shuffleT = R.shuffleEvery
      this.sirenBeep = 0
      this.shuffle()
    }
    for (const p of this.players) {
      if (p.hintT > 0 && (p.hintT -= dt) <= 0) {
        const b = p.body
        this.fx.ring(b.x, b.y, { color: pcol(p.slot), r0: 20, r1: 46, width: 8, life: 0.45 })
      }
    }
  }

  shuffle() {
    // smoke covers every runner, so nobody can follow the swap
    for (const b of this.bodies) {
      this.fx.burst(b.x, b.y, { n: 12, color: [C.white, C.surfaceDeep], speed: [40, 140], size: [10, 18], life: [0.4, 0.7], drag: 4 })
      b.squash = 1
    }
    const taken = new Set()
    for (const p of [...this.players].sort(() => Math.random() - 0.5)) {
      const options = this.bodies.filter(b => b !== p.body && !taken.has(b) && !b.done)
      const pick = options.length ? options[Math.floor(Math.random() * options.length)] : p.body
      taken.add(pick)
      p.body = pick
      p.hintT = R.hintAfter
    }
    this.hud.popup(null, '셔플!')
    sfx.boom()
    this.fx.shake(150, 0.006)
  }

  driverOf(b) { return this.players.find(p => p.body === b) }

  updateBody(b, dt) {
    const tr = this.track
    b.squash = approach(b.squash, 0, 8, dt)
    if (b.done) { b.vx *= 0.9; b.vy *= 0.9; return }
    if (b.fall > 0) {
      b.fall -= dt
      if (b.fall <= 0) {
        // back on the road a little behind the hole
        const p = tr.at(b.s - RUN.back)
        b.x = p.x; b.y = p.y; b.vx = b.vy = 0
        this.fx.ring(b.x, b.y, { color: C.white, r0: 10, r1: 40 })
        this.moveProgress(b)
      }
      return
    }
    const driver = this.over ? null : this.driverOf(b)
    let ix = 0, iy = 0
    if (driver && b.stun <= 0) {
      const p = driver.slot
      ix = (input.isDown(p, 'right') ? 1 : 0) - (input.isDown(p, 'left') ? 1 : 0)
      iy = (input.isDown(p, 'down') ? 1 : 0) - (input.isDown(p, 'up') ? 1 : 0)
      const len = Math.hypot(ix, iy)
      if (len) { ix /= len; iy /= len }
      if (input.wasPressed(p, 'action') && b.air <= 0) {
        b.air = RUN.jump
        b.squash = -1
        sfx.card()
      }
    }
    if (b.stun > 0) b.stun -= dt
    const inMud = b.air <= 0 && this.obs.some(o => o.kind === 'mud' && this.inside(b, o, o.r))
    const max = RUN.speed * (inMud ? RUN.mudFactor : 1)
    const tx = ix * max, ty = iy * max
    const rate = (ix || iy) ? RUN.accel : RUN.decel
    const dvx = tx - b.vx, dvy = ty - b.vy, dl = Math.hypot(dvx, dvy)
    const step = Math.min(dl, rate * dt)
    if (dl > 0) { b.vx += dvx / dl * step; b.vy += dvy / dl * step }
    if (ix || iy) b.face = Math.atan2(iy, ix)
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.walk += Math.hypot(b.vx, b.vy) * dt * 0.06
    if (b.air > 0) {
      b.air -= dt
      if (b.air <= 0) { b.squash = 1; this.fx.burst(b.x, b.y + 10, { n: 4, color: C.white, speed: [30, 90], size: [3, 6], life: [0.2, 0.35] }) }
    }
    // keep on the road
    const n = tr.nearest(b.x, b.y)
    const lim = tr.width / 2 - RUN.radius
    if (n.dist > lim) {
      b.x = n.px + n.nx * lim
      b.y = n.py + n.ny * lim
      const vn = b.vx * n.nx + b.vy * n.ny
      if (vn > 0) { b.vx -= vn * n.nx * 1.4; b.vy -= vn * n.ny * 1.4 }
    }
    const prevS = b.s
    this.moveProgress(b)
    this.obstacles(b, prevS, dt)
    // finish
    if (b.dist >= R.laps * tr.length) this.finishLine(b)
  }

  moveProgress(b) {
    const n = this.track.nearest(b.x, b.y)
    b.dist += this.track.delta(b.s, n.s)
    b.s = n.s
    b.lat = n.dist * n.side
  }

  inside(b, o, r) {
    const p = this.track.at(o.s, o.off)
    return (b.x - p.x) ** 2 + (b.y - p.y) ** 2 < r * r
  }

  obstacles(b, prevS, dt) {
    const tr = this.track
    const crossed = s => { const a = tr.delta(s, prevS), c = tr.delta(s, b.s); return a < 0 && c >= 0 }
    for (const o of this.obs) {
      if (o.kind === 'hurdle' && b.air <= 0 && b.stun <= 0 && (crossed(o.s) || (tr.delta(o.s, prevS) > 0 && tr.delta(o.s, b.s) <= 0))) {
        // tripped: bounce back and lie down for a moment
        b.stun = RUN.trip
        const p = tr.at(o.s)
        const back = tr.delta(o.s, prevS) < 0 ? -1 : 1
        b.x = b.x + p.tx * back * 14; b.y = b.y + p.ty * back * 14
        b.vx = p.tx * back * 160; b.vy = p.ty * back * 160
        this.moveProgress(b)
        b.squash = 1
        sfx.bump()
        this.fx.burst(b.x, b.y, { n: 8, color: [C.white, C.danger], shape: 'square', speed: [60, 200], size: [3, 6] })
      } else if (o.kind === 'hole' && b.air <= 0 && this.inside(b, o, o.r - 6)) {
        b.fall = RUN.fall
        const p = tr.at(o.s, o.off)
        b.fallX = p.x; b.fallY = p.y
        b.vx = b.vy = 0
        sfx.fall()
      } else if (o.kind === 'boost' && b.air <= 0 && crossed(o.s)) {
        const p = tr.at(o.s)
        b.vx += p.tx * RUN.boost; b.vy += p.ty * RUN.boost
        sfx.coin()
        this.fx.burst(b.x, b.y, { n: 6, color: C.yellow, angle: Math.atan2(-p.ty, -p.tx), spread: 0.8, speed: [100, 220], size: [3, 6] })
      } else if (o.kind === 'bumper' && o.cur && b.air <= 0) {
        const dx = b.x - o.cur.x, dy = b.y - o.cur.y, d = Math.hypot(dx, dy)
        const min = o.r + RUN.radius
        if (d < min && d > 0) {
          b.x = o.cur.x + dx / d * min; b.y = o.cur.y + dy / d * min
          b.vx = dx / d * 420; b.vy = dy / d * 420
          b.stun = 0.25
          sfx.bump()
          this.fx.ring(o.cur.x, o.cur.y, { color: C.white, r0: o.r, r1: o.r + 24, width: 6, life: 0.25 })
          o.hit = 0.2
        }
      }
    }
    for (const o of this.obs) if (o.hit > 0) o.hit -= dt
  }

  collideBodies() {
    const bs = this.bodies
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j]
        if (a.fall > 0 || b.fall > 0 || (a.air > 0) !== (b.air > 0)) continue
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = RUN.radius * 2
        if (d >= min || d === 0) continue
        const ux = dx / d, uy = dy / d, push = (min - d) / 2
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
        if (rel < 0) {
          a.vx += rel * ux * 0.9; a.vy += rel * uy * 0.9
          b.vx -= rel * ux * 0.9; b.vy -= rel * uy * 0.9
          if (rel < -150) { sfx.bump(); a.squash = b.squash = 0.7 }
        }
      }
    }
  }

  finishLine(b) {
    if (this.over || b.done) return
    b.done = true
    const driver = this.driverOf(b)
    if (!driver) return // pushed over the line with nobody driving: it just sits out
    this.over = true
    this.fx.slowmo(0.35, 1)
    this.fx.ring(b.x, b.y, { color: pcol(driver.slot), r0: 20, r1: 140, width: 12, life: 0.6 })
    this.fx.burst(b.x, b.y, { n: 26, color: [pcol(driver.slot), C.yellow, C.white], shape: 'tri', speed: [150, 420], size: [5, 10] })
    sfx.win()
    if (this.solo) {
      const S0 = R.solo
      const gain = S0.perRace + Math.max(0, Math.round((S0.par - this.t) * S0.perSecond))
      this.points += gain
      this.hud.setScore('team', this.points)
      this.hud.popup(`+${gain}`, null)
      if (this.race >= R.soloRaces) return this.end()
    } else {
      driver.wins++
      this.hud.setScore(driver.slot, driver.wins)
      this.hud.popup('+1', null)
      if (driver.wins >= R.winRaces) return this.end()
    }
    this.nextIn = 3
  }

  end() {
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', scoreLabel: `${this.race}개 경주`, players: [{ slot: p.slot, name: p.name, score: this.points, points: this.points }] })
    } else {
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.wins, points: p.wins * R.pointsPerWin })) })
    }
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    // hurdles: striped bars across the road
    for (const o of this.obs) {
      if (o.kind === 'hurdle') {
        const w = this.track.width / 2 - 4
        const a = this.track.at(o.s, -w), b = this.track.at(o.s, w)
        P.stick(a.x, a.y, b.x, b.y, 12, C.white, { shadow: false })
        for (let k = 0; k < 6; k++) {
          const t0 = (k * 2 + 0.5) / 12, t1 = (k * 2 + 1.5) / 12
          g.lineStyle(12, C.red).lineBetween(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0, a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1)
        }
      } else if (o.kind === 'bumper' && o.cur) {
        const r = o.r * (o.hit > 0 ? 1.15 : 1)
        P.circle(o.cur.x, o.cur.y, r, C.orange, { shine: true })
        g.fillStyle(C.white).fillCircle(o.cur.x, o.cur.y, r * 0.35)
      }
    }
    // runners, back to front
    for (const b of [...this.bodies].sort((a, c) => a.y - c.y)) this.drawRunner(b)
    this.fx.draw(g)
    // lap pips above each runner
    for (const b of this.bodies) {
      if (b.fall > 0) continue
      const laps = Math.max(0, Math.floor(b.dist / this.track.length))
      const z = this.lift(b)
      for (let k = 0; k < R.laps; k++) {
        const x = b.x + (k - (R.laps - 1) / 2) * 12, y = b.y - z - 34
        g.fillStyle(C.ink).fillCircle(x, y, 5.5)
        g.fillStyle(k < laps ? C.yellow : 0x59627a).fillCircle(x, y, 3.5)
      }
    }
    this.players.forEach((p, i) => {
      const b = p.body
      this.labels[i].setPosition(b.x, b.y - this.lift(b) - 52).setVisible(this.labelT > 0).setAlpha(Math.min(1, this.labelT))
    })
    // siren: flashing frame before a shuffle
    const t = this.top
    t.clear()
    if (!this.over && this.shuffleT <= R.sirenSeconds) {
      const on = Math.floor(this.shuffleT * 6) % 2 === 0
      t.lineStyle(22, on ? C.red : C.yellow, 0.9).strokeRect(11, 11, 1258, 698)
    }
  }

  lift(b) {
    if (b.air <= 0) return 0
    const k = 1 - b.air / RUN.jump
    return Math.sin(k * Math.PI) * 26
  }

  drawRunner(b) {
    const g = this.g
    const P = this.P
    let s = 1
    let x = b.x, y = b.y
    if (b.fall > 0) {
      const k = 1 - b.fall / RUN.fall
      s = Math.max(0.05, 1 - k * 1.2)
      x = b.fallX + (x - b.fallX) * (1 - k)
      y = b.fallY + (y - b.fallY) * (1 - k)
      if (s <= 0.06) return
    }
    const z = this.lift(b)
    const r = RUN.radius * s
    // ground shadow
    g.fillStyle(0x000000, 0.22).fillEllipse(x, y + r * 0.7, r * 2.1 * (1 - z / 80), r * 0.9)
    const sq = b.squash
    const sx = 1 + sq * 0.18, sy = 1 - sq * 0.18
    const by = y - z
    // feet stepping in the direction it faces
    const fx = Math.cos(b.face), fy = Math.sin(b.face)
    const moving = Math.hypot(b.vx, b.vy) > 30 && b.air <= 0
    const step = moving ? Math.sin(b.walk * 3) * 6 : 0
    for (const k of [-1, 1]) {
      const ox = -fy * k * r * 0.55 + fx * (step * k + 2), oy = fx * k * r * 0.55 + fy * (step * k + 2)
      P.ellipse(x + ox, by + oy + r * 0.55, r * 0.75, r * 0.5, shade(BODY, -0.35), { shadow: false })
    }
    if (b.stun > 0) {
      // tripped: lying flat with stars
      P.ellipse(x, by, r * 2.4, r * 1.4, BODY, { shadow: false, shine: true })
      for (let k = 0; k < 3; k++) {
        const a = this.t * 6 + k * 2.1
        g.fillStyle(C.yellow).fillCircle(x + Math.cos(a) * 18, by - 18 + Math.sin(a) * 6, 4)
      }
      return
    }
    P.ellipse(x, by, r * 2 * sx, r * 2 * sy, BODY, { shadow: false, shine: true })
  }
}
