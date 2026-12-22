// 로켓 의자 (Rocket Office Chairs, game-options #17).
// Each chair's only engine is a fire extinguisher: aim, blast, fly backwards, push the rival off the roof.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, hiss, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { COLOR, LIGHT, SHAPE, fill } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const SONG = {
  bpm: 150,
  tracks: [
    { notes: 'A2 A2 E3 A2 G2 G2 D3 G2 F2 F2 C3 F2 E2 E2 B2 E2', vol: 0.18, type: 'triangle' },
    { notes: 'A4 - C5 E5 - D5 C5 - G4 - B4 D5 - C5 B4 - F4 - A4 C5 - B4 A4 - E4 G#4 B4 - E5 - - -', vol: 0.06, len: 0.6 }
  ]
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.versus(players)
    hud.keyHints([
      { slot: 1, items: [{ keys: ['A', 'D'], label: '조준' }, { keys: ['E'], label: '분사' }] },
      { slot: 2, items: [{ keys: ['←', '→'], label: '조준' }, { keys: ['.'], label: '분사' }] }
    ])
    const scene = new ChairScene(players, hud, onEnd)
    const g = phaserGame(view, scene)
    music(SONG)
    return { ...g, destroy() { scene.cleanup(); g.destroy() } }
  }
})

class ChairScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('chairs')
    this.players = players
    this.hud = hud
    this.onEnd = onEnd
    this.score = { 1: 0, 2: 0 }
    this.round = 0
    this.hiss = hiss(0.08)
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.bg = this.add.graphics()
    this.foamG = this.add.graphics()
    this.g = this.add.graphics()
    this.labels = {}
    for (const p of this.players) {
      this.labels[p.slot] = this.add.text(0, 0, `${p.slot}P`, { fontFamily: 'Black Han Sans', fontSize: '18px', color: LIGHT[p.slot], stroke: '#0f1630', strokeThickness: 5 }).setOrigin(0.5)
    }
    this.floaters = []
    this.startRound()
  }

  cleanup() { this.hiss.stop() }

  startRound() {
    this.round++
    const arena = R.arenas[(this.round - 1) % R.arenas.length]
    const [x, y, w, h] = arena.roof
    this.roof = { x, y, w, h }
    this.blocks = arena.blocks.map(([bx, by, bw, bh]) => ({ x: bx, y: by, w: bw, h: bh }))
    this.time0 = 0
    this.elapsed = 0
    this.over = false
    this.foam = []
    this.spray = []
    this.pickup = null
    this.pickupTimer = R.pickups.every
    const cy = y + h / 2
    this.chairs = this.players.map(p => ({
      slot: p.slot, name: p.name,
      x: p.slot === 1 ? x + w * 0.22 : x + w * 0.78, y: cy,
      vx: 0, vy: 0,
      // aim = where the nozzle points; the chair flies the other way
      aim: p.slot === 1 ? Math.PI : 0,
      fuel: R.chair.fuel, empty: false,
      mass: 1, power: {}, falling: 0, out: false,
      lastHitBy: null, lastHitAt: -99
    }))
    this.drawRoof()
    this.hud.setClock(clockText(R.roundSeconds), `라운드 ${this.round} · ${R.winScore}점 선취`)
    if (this.round > 1) this.hud.popup(null, arena.name)
  }

  // ---------- drawing ----------
  drawRoof() {
    const g = this.bg
    const { x, y, w, h } = this.roof
    g.clear()
    // the schoolyard far below
    g.fillStyle(0x1d3b2c).fillRect(0, 0, 1280, 720)
    g.fillStyle(0x24503a)
    for (let i = 0; i < 14; i++) g.fillCircle((i * 97) % 1280, (i * 263) % 720, 18 + (i % 3) * 6)
    g.lineStyle(3, 0x3f7a58).strokeRect(60, 40, 1160, 640)
    // the roof
    g.fillStyle(0x000000, 0.35).fillRect(x + 14, y + 16, w, h)
    g.fillStyle(0x6b7690).fillRect(x, y, w, h)
    g.lineStyle(1, 0x5d6782)
    for (let gx = x + 60; gx < x + w; gx += 60) g.lineBetween(gx, y, gx, y + h)
    for (let gy = y + 60; gy < y + h; gy += 60) g.lineBetween(x, gy, x + w, gy)
    // hazard edge
    const s = 10
    for (let i = 0; i < (w + h) * 2 / 24; i++) {
      g.fillStyle(i % 2 ? 0x0f1630 : 0xffd400)
      const d = i * 24
      if (d < w) g.fillRect(x + d, y, Math.min(24, w - d), s), g.fillRect(x + d, y + h - s, Math.min(24, w - d), s)
      if (d < h) g.fillRect(x, y + d, s, Math.min(24, h - d)), g.fillRect(x + w - s, y + d, s, Math.min(24, h - d))
    }
    // AC units
    for (const b of this.blocks) {
      g.fillStyle(0x000000, 0.35).fillRect(b.x + 8, b.y + 10, b.w, b.h)
      g.fillStyle(0xc9d1ea).fillRect(b.x, b.y, b.w, b.h)
      g.lineStyle(3, 0x8f9bc0).strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6)
      g.fillStyle(0x8f9bc0).fillCircle(b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.3)
    }
  }

  drawChair(g, c) {
    const s = c.falling ? Math.max(0.05, 1 - c.falling / 0.7) : 1
    const r = R.chair.radius * s * (c.mass > 1 ? 1.12 : 1)
    const col = Phaser.Display.Color.HexStringToColor(COLOR[c.slot]).color
    // wheel base
    g.lineStyle(5 * s, 0x0f1630)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3
      g.lineBetween(c.x, c.y, c.x + Math.cos(a) * r * 1.25, c.y + Math.sin(a) * r * 1.25)
    }
    // extinguisher nozzle
    const nx = Math.cos(c.aim), ny = Math.sin(c.aim)
    g.lineStyle(10 * s, 0xe8202a).lineBetween(c.x, c.y, c.x + nx * r * 1.7, c.y + ny * r * 1.7)
    g.lineStyle(5 * s, 0x0f1630).lineBetween(c.x + nx * r * 1.5, c.y + ny * r * 1.5, c.x + nx * r * 1.9, c.y + ny * r * 1.9)
    // seat: 1P circle, 2P triangle (players can be told apart without colour)
    g.fillStyle(col).lineStyle(4 * s, 0xffffff)
    if (c.slot === 1) {
      g.fillCircle(c.x, c.y, r).strokeCircle(c.x, c.y, r)
    } else {
      const pts = [0, 1, 2].map(i => ({ x: c.x + Math.cos(-Math.PI / 2 + i * 2.094) * r * 1.25, y: c.y + Math.sin(-Math.PI / 2 + i * 2.094) * r * 1.25 }))
      g.fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y)
      g.strokePoints(pts, true)
    }
    if (c.mass > 1) { // textbooks on the seat
      g.fillStyle(0xffd400).fillRect(c.x - 12 * s, c.y - 6 * s, 24 * s, 6 * s)
      g.fillStyle(0x7fb0ff).fillRect(c.x - 10 * s, c.y, 20 * s, 6 * s)
    }
    // fuel gauge
    if (!c.falling) {
      const f = c.power.freeFuel ? 1 : c.fuel / R.chair.fuel
      g.lineStyle(5, 0x0f1630, 0.6).beginPath().arc(c.x, c.y, r + 14, Math.PI * 0.75, Math.PI * 2.25).strokePath()
      g.lineStyle(5, c.empty ? 0xe8202a : 0xffffff).beginPath().arc(c.x, c.y, r + 14, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * f)).strokePath()
    }
  }

  drawPickup(g, p) {
    const bob = Math.sin(this.elapsed * 5) * 3
    g.fillStyle(0x000000, 0.3).fillEllipse(p.x, p.y + 16, 34, 12)
    g.fillStyle(0xffd400).fillCircle(p.x, p.y + bob, 22)
    g.lineStyle(3, 0x0f1630).strokeCircle(p.x, p.y + bob, 22)
    if (p.type.id === 'big') { g.fillStyle(0xe8202a).fillRect(p.x - 7, p.y - 13 + bob, 14, 26); g.fillStyle(0x0f1630).fillRect(p.x - 3, p.y - 18 + bob, 6, 6) }
    if (p.type.id === 'blower') { g.fillStyle(0x0f1630).fillCircle(p.x, p.y + bob, 12); g.fillStyle(0xffd400); for (let i = 0; i < 3; i++) { g.beginPath(); g.slice(p.x, p.y + bob, 10, i * 2.1 + this.elapsed * 8, i * 2.1 + 1 + this.elapsed * 8); g.fillPath() } }
    if (p.type.id === 'books') { g.fillStyle(0xd4361f).fillRect(p.x - 12, p.y + 2 + bob, 24, 7); g.fillStyle(0x1f66e0).fillRect(p.x - 10, p.y - 5 + bob, 20, 7); g.fillStyle(0x117a48).fillRect(p.x - 12, p.y - 12 + bob, 24, 7) }
  }

  floatText(x, y, text, color = '#ffd400') {
    const t = this.add.text(x, y, text, { fontFamily: 'Black Han Sans', fontSize: '26px', color, stroke: '#0f1630', strokeThickness: 6 }).setOrigin(0.5)
    this.floaters.push({ t, life: 1.2 })
  }

  // ---------- simulation ----------
  update(_, deltaMs) {
    const dt = Math.min(0.033, deltaMs / 1000)
    if (this.ctl.paused) { this.hiss.set(false); this.render(); input.flush(); return }
    this.elapsed += dt
    if (this.over && !this.ended && this.nextRoundIn != null) {
      this.nextRoundIn -= dt
      if (this.nextRoundIn <= 0) { this.nextRoundIn = null; this.startRound() }
    }
    if (!this.over) {
      this.time0 += dt
      const left = R.roundSeconds - this.time0
      this.hud.setClock(left > 0 ? clockText(left) : '0:00', left > 0 ? `라운드 ${this.round} · ${R.winScore}점 선취` : '옥상 붕괴 중!')
      if (left <= 0) this.collapse(dt)
    }
    let anyBlast = false
    for (const c of this.chairs) anyBlast = this.updateChair(c, dt) || anyBlast
    this.hiss.set(anyBlast)
    this.collideChairs()
    this.updateSpray(dt)
    this.updateFoam(dt)
    this.updatePickup(dt)
    this.checkFalls(dt)
    this.render()
    input.flush()
  }

  collapse(dt) {
    const d = R.collapsePerSecond * dt
    const r = this.roof
    if (r.w < 220 || r.h < 160) return
    r.x += d; r.y += d; r.w -= d * 2; r.h -= d * 2
    this.blocks = this.blocks.filter(b => b.x > r.x && b.y > r.y && b.x + b.w < r.x + r.w && b.y + b.h < r.y + r.h)
    this.drawRoof()
  }

  updateChair(c, dt) {
    if (c.falling || c.out) {
      if (c.falling) c.falling += dt
      c.x += c.vx * dt * 0.3
      c.y += c.vy * dt * 0.3
      return false
    }
    for (const k of Object.keys(c.power)) if (c.power[k + 'T'] !== undefined) { c.power[k + 'T'] -= dt; if (c.power[k + 'T'] <= 0) { delete c.power[k]; delete c.power[k + 'T'] } }
    const ch = R.chair
    const p = c.slot
    if (!this.over) {
      if (input.isDown(p, 'left')) c.aim -= ch.turnSpeed * dt
      if (input.isDown(p, 'right')) c.aim += ch.turnSpeed * dt
    }
    let blasting = false
    if (!this.over && input.isDown(p, 'action') && !c.empty) {
      blasting = true
      const thrust = ch.thrust * (c.power.thrust || 1) / c.mass
      c.vx -= Math.cos(c.aim) * thrust * dt
      c.vy -= Math.sin(c.aim) * thrust * dt
      if (!c.power.freeFuel) c.fuel -= ch.fuelUse * dt
      if (c.fuel <= 0) { c.fuel = 0; c.empty = true }
      this.emitSpray(c, dt)
    } else {
      c.fuel = Math.min(ch.fuel, c.fuel + ch.fuelRegen * dt)
      if (c.empty && c.fuel >= ch.fuelRestart) c.empty = false
    }
    // friction: foam makes the floor slippery
    const onFoam = this.foam.some(f => (f.x - c.x) ** 2 + (f.y - c.y) ** 2 < (R.foam.radius + 6) ** 2)
    const damp = onFoam ? ch.foamDamping : ch.damping
    const k = Math.exp(-damp * dt)
    c.vx *= k
    c.vy *= k
    const sp = Math.hypot(c.vx, c.vy)
    if (sp > ch.maxSpeed) { c.vx *= ch.maxSpeed / sp; c.vy *= ch.maxSpeed / sp }
    c.x += c.vx * dt
    c.y += c.vy * dt
    this.collideBlocks(c)
    return blasting
  }

  emitSpray(c, dt) {
    const s = R.spray
    c.sprayAcc = (c.sprayAcc || 0) + s.rate * dt
    const r = R.chair.radius
    while (c.sprayAcc >= 1) {
      c.sprayAcc--
      const a = c.aim + (Math.random() - 0.5) * s.spread * 2
      const sp = s.speed * (0.8 + Math.random() * 0.4)
      this.spray.push({ x: c.x + Math.cos(c.aim) * r * 1.9, y: c.y + Math.sin(c.aim) * r * 1.9, vx: Math.cos(a) * sp + c.vx * 0.3, vy: Math.sin(a) * sp + c.vy * 0.3, life: s.life, from: c.slot, push: s.push * (c.power.push || 1) })
    }
  }

  updateSpray(dt) {
    for (const s of this.spray) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      for (const c of this.chairs) {
        if (c.slot === s.from || c.falling || c.out) continue
        if ((c.x - s.x) ** 2 + (c.y - s.y) ** 2 < (R.chair.radius + 6) ** 2) {
          c.vx += (s.vx / R.spray.speed) * s.push / c.mass
          c.vy += (s.vy / R.spray.speed) * s.push / c.mass
          c.lastHitBy = s.from
          c.lastHitAt = this.elapsed
          s.life = 0
        }
      }
      if (s.life <= 0 && this.onRoof(s.x, s.y, 0)) {
        this.foam.push({ x: s.x, y: s.y, life: R.foam.life })
      }
    }
    this.spray = this.spray.filter(s => s.life > 0)
    if (this.foam.length > R.foam.max) this.foam.splice(0, this.foam.length - R.foam.max)
  }

  updateFoam(dt) {
    for (const f of this.foam) f.life -= dt
    this.foam = this.foam.filter(f => f.life > 0 && this.onRoof(f.x, f.y, 0))
  }

  updatePickup(dt) {
    if (this.over) return
    if (!this.pickup) {
      this.pickupTimer -= dt
      if (this.pickupTimer <= 0) {
        this.pickupTimer = R.pickups.every
        const type = Phaser.Utils.Array.GetRandom(R.pickups.types)
        for (let tries = 0; tries < 20; tries++) {
          const x = this.roof.x + 80 + Math.random() * (this.roof.w - 160)
          const y = this.roof.y + 80 + Math.random() * (this.roof.h - 160)
          if (this.blocks.some(b => x > b.x - 40 && x < b.x + b.w + 40 && y > b.y - 40 && y < b.y + b.h + 40)) continue
          if (this.chairs.some(c => Math.hypot(c.x - x, c.y - y) < 90)) continue
          this.pickup = { x, y, type }
          break
        }
      }
      return
    }
    const p = this.pickup
    if (!this.onRoof(p.x, p.y, 0)) { this.pickup = null; return }
    for (const c of this.chairs) {
      if (c.falling || c.out || Math.hypot(c.x - p.x, c.y - p.y) > R.chair.radius + 24) continue
      const t = p.type
      if (t.thrust) { c.power.thrust = t.thrust; c.power.thrustT = t.seconds }
      if (t.freeFuel) { c.power.freeFuel = true; c.power.freeFuelT = t.seconds; c.fuel = R.chair.fuel; c.empty = false }
      if (t.push) { c.power.push = t.push; c.power.pushT = t.seconds }
      if (t.mass) c.mass = t.mass
      this.floatText(c.x, c.y - 50, t.name, LIGHT[c.slot])
      sfx.coin()
      this.pickup = null
      break
    }
  }

  collideBlocks(c) {
    const r = R.chair.radius
    for (const b of this.blocks) {
      const nx = Phaser.Math.Clamp(c.x, b.x, b.x + b.w)
      const ny = Phaser.Math.Clamp(c.y, b.y, b.y + b.h)
      const dx = c.x - nx, dy = c.y - ny
      const d2 = dx * dx + dy * dy
      if (d2 >= r * r) continue
      const d = Math.sqrt(d2) || 0.01
      const ux = d2 ? dx / d : 1, uy = d2 ? dy / d : 0
      c.x = nx + ux * r
      c.y = ny + uy * r
      const vn = c.vx * ux + c.vy * uy
      if (vn < 0) {
        c.vx -= 1.6 * vn * ux
        c.vy -= 1.6 * vn * uy
        if (vn < -150) sfx.bump()
      }
    }
  }

  collideChairs() {
    const [a, b] = this.chairs
    if (!a || !b || a.falling || b.falling || a.out || b.out) return
    const r = R.chair.radius * 2
    const dx = b.x - a.x, dy = b.y - a.y
    const d = Math.hypot(dx, dy)
    if (d >= r || d === 0) return
    const ux = dx / d, uy = dy / d
    const overlap = r - d
    const total = a.mass + b.mass
    a.x -= ux * overlap * (b.mass / total); a.y -= uy * overlap * (b.mass / total)
    b.x += ux * overlap * (a.mass / total); b.y += uy * overlap * (a.mass / total)
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
    if (rel >= 0) return
    const e = 0.95
    const j = (-(1 + e) * rel) / (1 / a.mass + 1 / b.mass)
    a.vx -= (j / a.mass) * ux; a.vy -= (j / a.mass) * uy
    b.vx += (j / b.mass) * ux; b.vy += (j / b.mass) * uy
    // remember who shoved whom, for the replay caption
    const aSpeed = Math.hypot(a.vx, a.vy), bSpeed = Math.hypot(b.vx, b.vy)
    const hitter = Math.abs(rel) > 60 ? (aSpeed < bSpeed ? a : b) : null
    if (hitter) {
      const victim = hitter === a ? b : a
      victim.lastHitBy = hitter.slot
      victim.lastHitAt = this.elapsed
    }
    if (-rel > 120) { sfx.bump(); this.cameras.main.shake(90, 0.004) }
  }

  onRoof(x, y, margin) {
    const r = this.roof
    return x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin
  }

  checkFalls(dt) {
    for (const c of this.chairs) {
      if (!c.falling && !c.out && !this.onRoof(c.x, c.y, 0)) {
        c.falling = dt
        sfx.fall()
      }
      if (c.falling > 0.7 && !c.out) c.out = true
    }
    if (this.over) return
    const fallen = this.chairs.filter(c => c.falling)
    if (!fallen.length) return
    // wait a moment: the other chair may follow it off the edge
    if (!this.fallAt) this.fallAt = this.elapsed
    if (this.elapsed - this.fallAt < 0.5) return
    this.fallAt = null
    this.over = true
    this.hiss.set(false)
    const name = slot => `${SHAPE[slot]} ${this.players.find(p => p.slot === slot).name}`
    if (fallen.length === 2) {
      this.hud.popup(null, '무승부')
      this.hud.caption(Phaser.Utils.Array.GetRandom(R.captions.both))
      sfx.lose()
    } else {
      const loser = fallen[0]
      const winner = this.chairs.find(c => c !== loser)
      this.score[winner.slot]++
      this.hud.setScore(winner.slot, this.score[winner.slot])
      const pushed = loser.lastHitBy === winner.slot && this.elapsed - loser.lastHitAt < 3
      const tpl = Phaser.Utils.Array.GetRandom(pushed ? R.captions.push : R.captions.self)
      this.hud.popup('+1', '장외!')
      this.hud.caption(fill(tpl, { w: name(winner.slot), l: name(loser.slot) }))
      sfx.point()
      if (this.score[winner.slot] >= R.winScore) {
        this.ended = true
        this.onEnd({
          mode: 'versus',
          players: this.players.map(p => ({ ...p, score: this.score[p.slot], points: this.score[p.slot] * R.pointsPerScore }))
        })
        return
      }
    }
    this.nextRoundIn = 2.2
  }

  render() {
    const g = this.g
    g.clear()
    const fg = this.foamG
    fg.clear()
    for (const f of this.foam) {
      fg.fillStyle(0xeaf6ff, Math.min(0.55, f.life / R.foam.life))
      fg.fillCircle(f.x, f.y, R.foam.radius)
    }
    if (this.pickup) this.drawPickup(g, this.pickup)
    for (const s of this.spray) {
      g.fillStyle(0xffffff, 0.9).fillCircle(s.x, s.y, 5 + (R.spray.life - s.life) * 14)
    }
    for (const c of [...this.chairs].sort((a, b) => b.falling - a.falling)) this.drawChair(g, c)
    for (const c of this.chairs) {
      const l = this.labels[c.slot]
      l.setPosition(c.x, c.y - R.chair.radius - 30).setVisible(!c.falling)
    }
    const dt = this.game.loop.delta / 1000
    for (const f of this.floaters) {
      f.life -= dt
      f.t.y -= 30 * dt
      f.t.setAlpha(Math.min(1, f.life * 2))
      if (f.life <= 0) f.t.destroy()
    }
    this.floaters = this.floaters.filter(f => f.life > 0)
  }
}
