// 로켓 의자 (Rocket Office Chairs, game-options #17).
// Each chair's only engine is a fire extinguisher: aim, blast, fly backwards, push the rival off the roof.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, hiss, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, mix, hex, Floaters, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const T = R.tile
const C = S.n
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
      { slot: 1, items: [{ keys: ['A', 'D'], label: '조준' }, { keys: ['F'], label: '분사' }] },
      { slot: 2, items: [{ keys: ['←', '→'], label: '조준' }, { keys: ['.'], label: '분사' }] }
    ])
    const scene = new ChairScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.bg })
    music(SONG)
    return { ...g, destroy() { scene.cleanup(); g.destroy() } }
  }
})

const playerColor = slot => (slot === 1 ? C.p1 : C.p2)
const SPRAY = mix(C.white, C.waterLight, 0.55)
const FOAM = mix(C.white, C.waterLight, 0.35)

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
    this.ground = bakedLayer(this)
    this.groundG = this.ground.g
    this.floatG = this.add.graphics()
    this.roof = bakedLayer(this)
    this.roofG = this.roof.g
    this.warnG = this.add.graphics()
    this.foamG = this.add.graphics()
    this.Pwarn = painter(this.warnG, S)
    this.g = this.add.graphics()
    this.Pground = painter(this.groundG, S)
    this.Proof = painter(this.roofG, S)
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.floaters = new Floaters(S)
    this.t = 0
    this.labels = {}
    for (const p of this.players) {
      this.labels[p.slot] = this.add.text(0, 0, `${p.slot}P`, worldText(S, S.c[`p${p.slot}`], 22)).setOrigin(0.5).setDepth(40)
    }
    this.drawGround()
    this.startRound()
  }

  cleanup() { this.hiss.stop() }

  // ---------- round setup ----------
  startRound() {
    this.round++
    const a = R.arenas[(this.round - 1) % R.arenas.length]
    this.cols = a.cols
    this.rows = a.rows
    this.ox = 640 - (a.cols * T) / 2
    this.oy = 405 - (a.rows * T) / 2
    const holes = new Set(a.holes.map(([i, j]) => `${i},${j}`))
    this.tiles = []
    for (let j = 0; j < a.rows; j++) {
      for (let i = 0; i < a.cols; i++) {
        if (holes.has(`${i},${j}`)) continue
        const d = Math.hypot(i - a.cols / 2, j - a.rows / 2)
        this.tiles.push({ i, j, state: 'ok', warn: 0, pop: this.round === 1 ? 1 : -d * 0.05 })
      }
    }
    this.tileAt = new Map(this.tiles.map(t => [`${t.i},${t.j}`, t]))
    this.roofDirty = true
    this.blocks = a.blocks.map(([i, j, w, h]) => ({ i, j, w, h, x: this.ox + i * T + 6, y: this.oy + j * T + 6, w2: w * T - 12, h2: h * T - 12, fall: 0 }))
    this.falling = [] // tiles and blocks dropping off
    this.time0 = 0
    this.collapseT = 0
    this.over = false
    this.foam = []
    this.spray = []
    this.pickup = null
    this.pickupTimer = R.pickups.every
    this.intro = this.round === 1 ? 0 : 1.1
    this.labelT = 3.5
    const cy = this.oy + (a.rows * T) / 2
    this.chairs = this.players.map(p => ({
      slot: p.slot,
      x: p.slot === 1 ? this.ox + a.cols * T * 0.22 : this.ox + a.cols * T * 0.78, y: cy,
      vx: 0, vy: 0, aim: p.slot === 1 ? Math.PI : 0, aimV: 0,
      fuel: R.chair.fuel, empty: false, mass: 1, power: {},
      fall: 0, out: false, lastHitBy: null, lastHitAt: -99,
      blastT: 0, blasting: false, squash: 0, base: 0, cheer: 0, trail: []
    }))
    this.hud.setClock(clockText(R.roundSeconds))
  }

  // ---------- ground and roof ----------
  drawGround() {
    const g = this.groundG
    g.clear()
    g.fillStyle(C.bg).fillRect(0, 0, 1280, 720)
    // mowed stripes of the schoolyard far below
    g.fillStyle(C.bgLight, 0.25)
    for (let x = -200; x < 1400; x += 160) g.fillPoints([{ x, y: 0 }, { x: x + 80, y: 0 }, { x: x + 280, y: 720 }, { x: x + 200, y: 720 }], true)
    // trees
    const rnd = mulberry(7)
    for (let k = 0; k < 26; k++) {
      const x = rnd() * 1280, y = rnd() * 720, r = 22 + rnd() * 22
      this.Pground.circle(x, y, r, k % 3 ? C.leaf : C.leafDeep, { depth: S.depth ? 6 : 0 })
      g.fillStyle(0xffffff, 0.12).fillCircle(x - r * 0.3, y - r * 0.3, r * 0.45)
    }
    this.ground.commit()
  }

  tileOk(i, j) {
    const t = this.tileAt.get(`${i},${j}`)
    return !!t && t.state !== 'gone'
  }

  onRoof(x, y) {
    return this.tileOk(Math.floor((x - this.ox) / T), Math.floor((y - this.oy) / T))
  }

  // The roof is cached: it is redrawn only while tiles pop in or when one falls.
  // Shaking tiles about to fall are drawn every frame on the moving layer.
  drawRoof(dt) {
    const popping = this.tiles.some(t => t.pop < 1)
    if (!popping && !this.roofDirty) return this.drawWarnTiles()
    this.roofDirty = false
    const g = this.roofG
    const P = this.Proof
    g.clear()
    const shadowCol = mix(C.bg, hex(S.shadow.color), Math.min(0.5, S.shadow.alpha * 1.6))
    const wall = shade(C.surfaceDeep, -0.18)
    const WALL = 24
    const vis = this.tiles.filter(t => t.state === 'ok' && t.pop > 0)
    const box = t => {
      const w = T * easeBack(Math.min(1, t.pop))
      return { x: this.ox + t.i * T + (T - w) / 2, y: this.oy + t.j * T + (T - w) / 2, w, bottom: !this.tileOk(t.i, t.j + 1) }
    }
    // the roof is one slab: shadow on the ground, white rim or ink outline, side wall, top, faint seams
    for (const t of vis) { const b = box(t); g.fillStyle(shadowCol).fillRect(b.x + 16, b.y + 24, b.w, b.w + (b.bottom ? WALL : 0)) }
    const edge = S.rim || S.outline
    if (edge) for (const t of vis) { const b = box(t); g.fillStyle(S.rim ? C.white : C.ink).fillRect(b.x - edge, b.y - edge, b.w + edge * 2, b.w + edge * 2 + (b.bottom ? WALL : 0)) }
    for (const t of vis) { const b = box(t); if (b.bottom) g.fillStyle(wall).fillRect(b.x, b.y + b.w - 2, b.w, WALL + 2) }
    for (const t of vis) { const b = box(t); g.fillStyle(C.surface).fillRect(b.x, b.y, b.w, b.w) }
    g.lineStyle(2, shade(C.surface, -0.08))
    for (const t of vis) {
      if (t.pop < 1) continue
      const x = this.ox + t.i * T, y = this.oy + t.j * T
      if (this.tileOk(t.i - 1, t.j)) g.lineBetween(x, y + 3, x, y + T - 3)
      if (this.tileOk(t.i, t.j - 1)) g.lineBetween(x + 3, y, x + T - 3, y)
    }
    for (const t of this.tiles) if (t.pop < 1) t.pop = Math.min(1, t.pop + dt * 2.6)
    // AC units
    for (const b of this.blocks) {
      if (b.fall) continue
      P.rect(b.x, b.y - 10, b.w2, b.h2, C.metal, { depth: 12 })
      const cx = b.x + b.w2 / 2, cy = b.y - 10 + b.h2 / 2, r = Math.min(b.w2, b.h2) * 0.32
      g.fillStyle(shade(C.metal, -0.25)).fillCircle(cx, cy, r)
      g.fillStyle(shade(C.metal, -0.45))
      for (let k = 0; k < 3; k++) { g.beginPath(); g.slice(cx, cy, r * 0.85, k * 2.09, k * 2.09 + 1.1); g.fillPath() }
    }
    this.roof.commit()
    this.drawWarnTiles()
  }


  drawWarnTiles() {
    this.warnG.clear()
    const P = this.Pwarn
    for (const t of this.tiles) {
      if (t.state !== 'warn') continue
      const x = this.ox + t.i * T + 2 + (Math.random() - 0.5) * 5
      const y = this.oy + t.j * T + 2 + (Math.random() - 0.5) * 5
      P.rect(x, y, T - 4, T - 4, mix(C.surface, C.danger, 0.3 + 0.25 * Math.sin(this.t * 30)), { shadow: false, r: 4, depth: S.depth ? 6 : 0 })
      // cracks
      this.warnG.lineStyle(3, shade(C.surface, -0.35)).lineBetween(x + 8, y + 12, x + T / 2, y + T / 2).lineBetween(x + T / 2, y + T / 2, x + T - 14, y + T - 8).lineBetween(x + T / 2, y + T / 2, x + T - 10, y + 10)
    }
  }

  // ---------- simulation ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.hiss.set(false); this.render(0); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.labelT > 0) this.labelT -= dt
    if (this.intro > 0) {
      this.intro -= dt
      if (this.intro <= 0) { this.hud.popup(null, '시작!'); sfx.go() }
    }
    const live = !this.over && this.intro <= 0
    if (this.over && !this.ended && this.nextRoundIn != null) {
      this.nextRoundIn -= dt
      if (this.nextRoundIn <= 0) { this.nextRoundIn = null; this.fx.clear(); this.startRound() }
    }
    if (live) {
      this.time0 += dt
      const left = R.roundSeconds - this.time0
      this.hud.setClock(clockText(left), left < 6)
      if (left <= 0) this.collapse(dt)
    }
    let anyBlast = false
    for (const c of this.chairs) anyBlast = this.updateChair(c, dt, live) || anyBlast
    this.hiss.set(anyBlast)
    this.collideChairs()
    this.updateSpray(dt)
    this.updatePickup(dt, live)
    this.checkFalls(dt)
    for (const f of this.falling) f.t += dt
    this.falling = this.falling.filter(f => f.t < 0.8)
    this.fx.update(dt)
    this.render(dt)
    input.flush()
  }

  collapse(dt) {
    for (const t of this.tiles) {
      if (t.state !== 'warn') continue
      t.warn -= dt
      if (t.warn <= 0) {
        t.state = 'gone'
        this.roofDirty = true
        this.falling.push({ kind: 'tile', x: this.ox + t.i * T, y: this.oy + t.j * T, t: 0 })
        for (const b of this.blocks) {
          if (!b.fall && t.i >= b.i && t.i < b.i + b.w && t.j >= b.j && t.j < b.j + b.h) {
            b.fall = 1
            this.falling.push({ kind: 'block', x: b.x, y: b.y - 10, w: b.w2, h: b.h2, t: 0 })
          }
        }
        sfx.card()
      }
    }
    this.collapseT -= dt
    if (this.collapseT > 0) return
    this.collapseT = R.collapseEvery
    const ok = this.tiles.filter(t => t.state === 'ok')
    if (ok.length <= R.minTiles) return
    const edge = ok.filter(t => !this.tileOk(t.i - 1, t.j) || !this.tileOk(t.i + 1, t.j) || !this.tileOk(t.i, t.j - 1) || !this.tileOk(t.i, t.j + 1))
    const t = Phaser.Utils.Array.GetRandom(edge.length ? edge : ok)
    t.state = 'warn'
    t.warn = R.collapseWarn
    this.roofDirty = true
  }

  updateChair(c, dt, live) {
    if (c.fall || c.out) {
      if (c.fall) c.fall += dt
      c.x += c.vx * dt * 0.35
      c.y += c.vy * dt * 0.35
      return false
    }
    for (const k of Object.keys(c.power)) {
      if (k.endsWith('T')) continue
      if (c.power[k + 'T'] !== undefined && (c.power[k + 'T'] -= dt) <= 0) { delete c.power[k]; delete c.power[k + 'T'] }
    }
    const ch = R.chair
    const p = c.slot
    const dir = live ? (input.isDown(p, 'right') ? 1 : 0) - (input.isDown(p, 'left') ? 1 : 0) : 0
    // turning speeds up while held, so short taps make fine adjustments
    c.aimV = approach(c.aimV, dir * ch.turnSpeed, dir ? ch.turnAccel * 0.6 : ch.turnAccel * 2, dt)
    c.aim += c.aimV * dt
    const held = live && input.isDown(p, 'action')
    if (live && input.wasPressed(p, 'action') && c.empty) {
      sfx.deny()
      this.fx.burst(c.x + Math.cos(c.aim) * 44, c.y + Math.sin(c.aim) * 44, { n: 3, color: C.white, speed: [20, 60], size: [4, 7] })
    }
    const blasting = held && !c.empty
    const force = (c.power.thrust || 1) / c.mass
    if (blasting && !c.blasting) {
      // the first burst kicks
      c.vx -= Math.cos(c.aim) * ch.kick * force
      c.vy -= Math.sin(c.aim) * ch.kick * force
      if (!c.power.freeFuel) c.fuel -= ch.kickFuel
      c.squash = 1
      this.fx.burst(c.x + Math.cos(c.aim) * 46, c.y + Math.sin(c.aim) * 46, { n: 8, color: C.white, angle: c.aim, spread: 1.2, speed: [120, 320], size: [6, 12], drag: 5 })
    }
    c.blasting = blasting
    if (blasting) {
      c.blastT += dt
      const ramp = Math.min(1, 0.55 + c.blastT * 3)
      c.vx -= Math.cos(c.aim) * ch.thrust * force * ramp * dt
      c.vy -= Math.sin(c.aim) * ch.thrust * force * ramp * dt
      if (!c.power.freeFuel) c.fuel -= ch.fuelUse * dt
      if (c.fuel <= 0) { c.fuel = 0; c.empty = true; sfx.deny() }
      this.emitSpray(c, dt)
    } else {
      c.blastT = 0
      c.fuel = Math.min(ch.fuel, c.fuel + ch.fuelRegen * dt)
      if (c.empty && c.fuel >= ch.fuelRestart) c.empty = false
    }
    const onFoam = this.foam.some(f => (f.x - c.x) ** 2 + (f.y - c.y) ** 2 < (R.foam.radius + 6) ** 2)
    const k = Math.exp(-(onFoam ? ch.foamDamping : ch.damping) * dt)
    c.vx *= k
    c.vy *= k
    const sp = Math.hypot(c.vx, c.vy)
    if (sp > ch.maxSpeed) { c.vx *= ch.maxSpeed / sp; c.vy *= ch.maxSpeed / sp }
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.base += (sp / 40) * dt
    c.squash = approach(c.squash, 0, 9, dt)
    if (c.cheer > 0) c.cheer -= dt
    c.trail.unshift({ x: c.x, y: c.y })
    if (c.trail.length > 7) c.trail.pop()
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
      s.vx *= Math.exp(-1.5 * dt)
      s.vy *= Math.exp(-1.5 * dt)
      s.life -= dt
      for (const c of this.chairs) {
        if (c.slot === s.from || c.fall || c.out) continue
        if ((c.x - s.x) ** 2 + (c.y - s.y) ** 2 < (R.chair.radius + 8) ** 2) {
          c.vx += (s.vx / R.spray.speed) * s.push / c.mass
          c.vy += (s.vy / R.spray.speed) * s.push / c.mass
          c.lastHitBy = s.from
          c.lastHitAt = this.t
          c.squash = Math.max(c.squash, 0.4)
          s.life = 0
        }
      }
      if (s.life <= 0 && this.onRoof(s.x, s.y)) this.foam.push({ x: s.x, y: s.y, life: R.foam.life })
    }
    this.spray = this.spray.filter(s => s.life > 0)
    for (const f of this.foam) f.life -= dt
    this.foam = this.foam.filter(f => f.life > 0 && this.onRoof(f.x, f.y))
    if (this.foam.length > R.foam.max) this.foam.splice(0, this.foam.length - R.foam.max)
  }

  updatePickup(dt, live) {
    if (!live) return
    if (!this.pickup) {
      this.pickupTimer -= dt
      if (this.pickupTimer > 0) return
      this.pickupTimer = R.pickups.every
      const type = Phaser.Utils.Array.GetRandom(R.pickups.types)
      for (let tries = 0; tries < 30; tries++) {
        const t = Phaser.Utils.Array.GetRandom(this.tiles.filter(t => t.state === 'ok'))
        if (!t) return
        const x = this.ox + t.i * T + T / 2, y = this.oy + t.j * T + T / 2
        if (this.blocks.some(b => !b.fall && x > b.x - 30 && x < b.x + b.w2 + 30 && y > b.y - 30 && y < b.y + b.h2 + 30)) continue
        if (this.chairs.some(c => Math.hypot(c.x - x, c.y - y) < 110)) continue
        this.pickup = { x, y, type, age: 0 }
        sfx.card()
        break
      }
      return
    }
    const p = this.pickup
    p.age += dt
    if (!this.onRoof(p.x, p.y)) { this.pickup = null; return }
    for (const c of this.chairs) {
      if (c.fall || c.out || Math.hypot(c.x - p.x, c.y - p.y) > R.chair.radius + 26) continue
      const t = p.type
      if (t.thrust) { c.power.thrust = t.thrust; c.power.thrustT = t.seconds }
      if (t.freeFuel) { c.power.freeFuel = true; c.power.freeFuelT = t.seconds; c.fuel = R.chair.fuel; c.empty = false }
      if (t.push) { c.power.push = t.push; c.power.pushT = t.seconds }
      if (t.mass) c.mass = t.mass
      this.fx.text(c.x, c.y - 56, t.name, S.c.accent, 26)
      this.fx.ring(p.x, p.y, { color: C.accent, r0: 20, r1: 80 })
      this.fx.burst(p.x, p.y, { n: 14, color: [C.accent, C.white], shape: 'square', speed: [100, 300] })
      sfx.coin()
      this.pickup = null
      break
    }
  }

  collideBlocks(c) {
    const r = R.chair.radius
    for (const b of this.blocks) {
      if (b.fall) continue
      const nx = Phaser.Math.Clamp(c.x, b.x, b.x + b.w2)
      const ny = Phaser.Math.Clamp(c.y, b.y, b.y + b.h2)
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
        if (vn < -150) {
          sfx.bump()
          c.squash = 1
          this.fx.burst(nx, ny, { n: 6, color: C.white, speed: [60, 200], size: [3, 6] })
          this.fx.shake(80, 0.003)
        }
      }
    }
  }

  collideChairs() {
    const [a, b] = this.chairs
    if (!a || !b || a.fall || b.fall || a.out || b.out) return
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
    // bumper-car knockback: more than a plain elastic bounce, with a minimum shove even for slow bumps
    const e = 0.95
    const j = ((-(1 + e) * rel) * R.chair.bump + R.chair.bumpMin) / (1 / a.mass + 1 / b.mass)
    a.vx -= (j / a.mass) * ux; a.vy -= (j / a.mass) * uy
    b.vx += (j / b.mass) * ux; b.vy += (j / b.mass) * uy
    // remember who shoved whom: a fall soon after counts as the hitter's point
    const aSpeed = Math.hypot(a.vx, a.vy), bSpeed = Math.hypot(b.vx, b.vy)
    const hitter = aSpeed < bSpeed ? a : b
    const victim = hitter === a ? b : a
    victim.lastHitBy = hitter.slot
    victim.lastHitAt = this.t
    const impact = -rel
    if (impact > 100) {
      const mx = a.x + ux * R.chair.radius, my = a.y + uy * R.chair.radius
      a.squash = b.squash = 1
      sfx.bump()
      this.fx.ring(mx, my, { color: C.white, r0: 10, r1: 40 + impact / 8, width: 8 })
      this.fx.burst(mx, my, { n: Math.min(22, 6 + impact / 40), color: [C.p1, C.p2, C.accent], shape: 'square', speed: [120, 200 + impact * 0.6], size: [4, 8] })
      this.fx.hitstop(Math.min(0.1, impact / 5000))
      this.fx.shake(140, Math.min(0.014, impact / 50000))
    }
  }

  checkFalls(dt) {
    for (const c of this.chairs) {
      if (!c.fall && !c.out && !this.onRoof(c.x, c.y)) {
        c.fall = dt
        sfx.fall()
      }
      if (c.fall > 0.75 && !c.out) {
        c.out = true
        this.fx.burst(c.x, c.y, { n: 16, color: [C.bgLight, C.white], speed: [60, 240], size: [6, 12], drag: 4 })
        this.fx.ring(c.x, c.y, { color: C.white, r0: 10, r1: 70 })
        this.fx.shake(160, 0.006)
      }
    }
    if (this.over) return
    const fallen = this.chairs.filter(c => c.fall)
    if (!fallen.length) return
    // wait a moment: the other chair may follow it off the edge
    if (!this.fallAt) this.fallAt = this.t
    if (this.t - this.fallAt < 0.5) return
    this.fallAt = null
    this.over = true
    this.hiss.set(false)
    if (fallen.length === 2) {
      this.hud.popup(null, '무승부')
      sfx.lose()
    } else {
      const winner = this.chairs.find(c => c !== fallen[0])
      this.score[winner.slot]++
      this.hud.setScore(winner.slot, this.score[winner.slot])
      this.hud.popup('+1', null)
      winner.cheer = 1.2
      this.fx.text(winner.x, winner.y - 60, '+1', S.c[`p${winner.slot}`], 44)
      this.fx.burst(winner.x, winner.y, { n: 18, color: [playerColor(winner.slot), C.accent, C.white], shape: 'tri', speed: [150, 380], size: [5, 10] })
      sfx.point()
      if (this.score[winner.slot] >= R.winScore) {
        this.ended = true
        this.fx.slowmo(0.35, 1.2)
        this.onEnd({
          mode: 'versus',
          players: this.players.map(p => ({ ...p, score: this.score[p.slot], points: this.score[p.slot] * R.pointsPerScore }))
        })
        return
      }
    }
    this.nextRoundIn = 2
  }

  // ---------- drawing ----------
  render(dt) {
    this.floatG.clear()
    this.floaters.draw(this.floatG, dt, C.bgLight)
    this.drawRoof(dt)
    const fg = this.foamG
    fg.clear()
    for (const f of this.foam) fg.fillStyle(FOAM, Math.min(0.6, f.life / R.foam.life)).fillCircle(f.x, f.y, R.foam.radius)
    const g = this.g
    g.clear()
    for (const f of this.falling) this.drawFalling(f)
    if (this.pickup) this.drawPickup(this.pickup)
    // chairs already falling are drawn first (under the roof's edge they fell from)
    for (const c of [...this.chairs].sort((a, b) => b.fall - a.fall)) this.drawChair(c)
    for (const s of this.spray) {
      const k = 1 - s.life / R.spray.life
      g.fillStyle(SPRAY, 0.95 * (1 - k * 0.5)).fillCircle(s.x, s.y, 5 + k * 16)
    }
    this.fx.draw(g)
    for (const c of this.chairs) {
      this.labels[c.slot].setPosition(c.x, c.y - 58).setVisible(this.labelT > 0 && !c.fall).setAlpha(Math.min(1, this.labelT))
    }
  }

  drawFalling(f) {
    const k = f.t / 0.8
    const s = 1 - k * 0.7
    const col = mix(f.kind === 'tile' ? C.surface : C.metal, C.bgDeep, k)
    const w = (f.kind === 'tile' ? T - 6 : f.w) * s, h = (f.kind === 'tile' ? T - 6 : f.h) * s
    const cx = f.x + (f.kind === 'tile' ? T / 2 : f.w / 2), cy = f.y + (f.kind === 'tile' ? T / 2 : f.h / 2) + k * 30
    this.P.rect(cx - w / 2, cy - h / 2, w, h, col, { shadow: false, alpha: 1 - k * 0.5, depth: S.depth ? 4 : 0 })
  }

  drawPickup(p) {
    const P = this.P, g = this.g
    const pop = easeBack(Math.min(1, p.age * 3))
    const bob = Math.sin(this.t * 5) * 4
    const x = p.x, y = p.y - 8 + bob
    P.circle(x, y, 24 * pop, C.accent, { depth: S.depth ? 5 : 0 })
    if (pop < 0.6) return
    const id = p.type.id
    if (id === 'big') {
      P.rect(x - 7, y - 14, 14, 26, C.danger, { shadow: false, depth: 0, r: 5, outline: false, rim: false })
      g.fillStyle(C.ink).fillRect(x - 3, y - 19, 6, 6)
    } else if (id === 'blower') {
      g.fillStyle(C.ink).fillCircle(x, y, 13)
      g.fillStyle(C.accent)
      for (let i = 0; i < 3; i++) { g.beginPath(); g.slice(x, y, 11, i * 2.1 + this.t * 9, i * 2.1 + 1 + this.t * 9); g.fillPath() }
    } else if (id === 'books') {
      for (const [dy, col, w] of [[5, C.p1, 26], [-2, C.p2, 22], [-9, C.leaf, 26]]) P.rect(x - w / 2, y + dy - 3, w, 7, col, { shadow: false, depth: 0, r: 2, outline: false, rim: false })
    }
  }

  drawChair(c) {
    const P = this.P, g = this.g
    const k = c.fall ? Math.min(1, c.fall / 0.75) : 0
    if (c.out) return
    const pop = this.intro > 0 ? easeBack(Math.min(1, 1.1 - this.intro)) : 1
    const cheer = c.cheer > 0 ? Math.abs(Math.sin(c.cheer * 12)) * 0.15 : 0
    const s = (1 - k * 0.65) * (1 + c.squash * 0.14 + cheer) * Math.max(0.01, pop)
    const r = R.chair.radius * s * (c.mass > 1 ? 1.12 : 1)
    const col = mix(playerColor(c.slot), C.bgDeep, k * 0.6)
    const x = c.x, y = c.y
    const spin = c.base + k * 8
    // speed trail
    const sp = Math.hypot(c.vx, c.vy)
    if (sp > 320 && !k) {
      c.trail.forEach((p, i) => { if (i) g.fillStyle(col, 0.18 * (1 - i / c.trail.length)).fillCircle(p.x, p.y, r * (1 - i / 10)) })
    }
    // shadow, then the five-star base with wheels
    if (!k) g.fillStyle(hex(S.shadow.color), S.shadow.alpha).fillCircle(x + S.shadow.dx, y + S.shadow.dy + 4, r * 1.35)
    const legCol = shade(C.ink, 0.25)
    for (let i = 0; i < 5; i++) {
      const a = spin + (i / 5) * Math.PI * 2
      const ex = x + Math.cos(a) * r * 1.3, ey = y + Math.sin(a) * r * 1.3
      P.stick(x, y, ex, ey, 6 * s, legCol, { shadow: false })
      g.fillStyle(C.ink).fillCircle(ex, ey, 5 * s)
    }
    // seat, backrest on the nozzle side, and the player's shape facing where the chair flies
    P.circle(x, y, r, col, { depth: S.depth ? 6 * s : 0, shadow: false })
    const back = []
    for (let i = 0; i <= 8; i++) back.push({ x: x + Math.cos(c.aim - 1 + i * 0.25) * r * 1.08, y: y + Math.sin(c.aim - 1 + i * 0.25) * r * 1.08 })
    for (let i = 8; i >= 0; i--) back.push({ x: x + Math.cos(c.aim - 1 + i * 0.25) * r * 0.7, y: y + Math.sin(c.aim - 1 + i * 0.25) * r * 0.7 })
    P.poly(back, shade(col, -0.2), { shadow: false, depth: 0 })
    const fwd = c.aim + Math.PI
    if (c.slot === 1) g.fillStyle(C.white).fillCircle(x + Math.cos(fwd) * r * 0.12, y + Math.sin(fwd) * r * 0.12, r * 0.36)
    else {
      const pts = [0, 1, 2].map(i => ({ x: x + Math.cos(fwd + i * 2.094) * r * 0.46, y: y + Math.sin(fwd + i * 2.094) * r * 0.46 }))
      g.fillStyle(C.white).fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y)
    }
    if (c.mass > 1) {
      P.rect(x - 11 * s, y - 4 * s, 22 * s, 6 * s, C.accent, { shadow: false, depth: 0, r: 2, outline: false, rim: false })
      P.rect(x - 9 * s, y + 2 * s, 18 * s, 6 * s, C.p2 === col ? C.leaf : C.p2, { shadow: false, depth: 0, r: 2, outline: false, rim: false })
    }
    // the extinguisher
    const jit = c.blasting ? (Math.random() - 0.5) * 3 : 0
    const nx = Math.cos(c.aim), ny = Math.sin(c.aim)
    P.stick(x + nx * r * 0.45 + jit, y + ny * r * 0.45 + jit, x + nx * r * 1.5 + jit, y + ny * r * 1.5 + jit, 13 * s, C.danger, { shadow: false })
    P.stick(x + nx * r * 1.5 + jit, y + ny * r * 1.5 + jit, x + nx * r * 1.95 + jit, y + ny * r * 1.95 + jit, 6 * s, C.ink, { shadow: false, outline: false })
    if (k) return
    // fuel gauge
    const f = c.power.freeFuel ? 1 : c.fuel / R.chair.fuel
    if (f < 0.999 || c.blasting) {
      g.lineStyle(7, C.ink, 0.2).beginPath().arc(x, y, r + 16, Math.PI * 0.75, Math.PI * 2.25).strokePath()
      const blink = c.empty && Math.sin(this.t * 20) > 0
      g.lineStyle(7, c.empty ? (blink ? C.danger : C.ink) : playerColor(c.slot)).beginPath().arc(x, y, r + 16, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0.02, f))).strokePath()
    }
    if (c.power.thrust || c.power.push || c.power.freeFuel) {
      g.lineStyle(4, C.accent)
      for (let i = 0; i < 6; i++) { const a = this.t * 3 + i * 1.047; g.beginPath().arc(x, y, r + 26, a, a + 0.5).strokePath() }
    }
  }
}

function easeBack(t) {
  const c = 1.7
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
