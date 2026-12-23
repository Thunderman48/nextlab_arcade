// 업그레이드 결투 (Upgrade Duel, game-options #1).
// One hit ends a round. The loser picks an upgrade card; the winner's round adds a trap to the arena.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'
import { currentSkin, painter, shade, mix, drawBackdrop, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const C = S.n
const SONG = {
  bpm: 140,
  tracks: [
    { notes: 'E2 E3 E2 E3 G2 G3 G2 G3 A2 A3 A2 A3 B2 B3 D3 B2', vol: 0.15, type: 'triangle' },
    { notes: 'E4 - G4 - B4 - A4 G4 - - E4 - D4 - E4 - G4 - B4 - D5 - B4 - A4 G4 A4 - - -', vol: 0.05, len: 0.5 }
  ]
}
const playerColor = slot => (slot === 1 ? C.p1 : C.p2)

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.versus(players)
    hud.keyHints([
      { slot: 1, items: [{ keys: ['A', 'D'], label: '이동' }, { keys: ['W'], label: '점프' }, { keys: ['F'], label: '꾹 조준' }, { keys: ['W', 'S'], label: '각도' }] },
      { slot: 2, items: [{ keys: ['←', '→'], label: '이동' }, { keys: ['↑'], label: '점프' }, { keys: ['.'], label: '꾹 조준' }, { keys: ['↑', '↓'], label: '각도' }] }
    ], 15000)
    const scene = new DuelScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.sky[0] })
    music(SONG)
    return g
  }
})

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

class DuelScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('duel')
    this.players = players
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.score = { 1: 0, 2: 0 }
    this.level = { 1: {}, 2: {} } // upgrade id → stack count
    this.hazards = []
    this.round = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.arenaL = bakedLayer(this)
    this.Parena = painter(this.arenaL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.labels = {}
    for (const p of this.players) {
      this.labels[p.slot] = this.add.text(0, 0, `${p.slot}P`, worldText(S, S.c[`p${p.slot}`], 20)).setOrigin(0.5).setDepth(40)
    }
    this.startRound()
    // before the first round, each player picks one upgrade (1P, then 2P)
    this.openingPicks = true
  }

  lv(slot, id) { return this.level[slot][id] || 0 }

  startRound() {
    this.round++
    this.arena = R.arenas[(this.round - 1) % R.arenas.length]
    this.solids = this.arena.solids.map(([x, y, w, h]) => ({ x, y, w, h }))
    const has = id => this.hazards.some(z => z.id === id)
    this.wall = has('wall') ? { x: 625, y: 200, w: 30, h: 200, t: 0 } : null
    this.gravity = R.player.gravity * (has('lowgrav') ? 0.55 : 1)
    this.wind = has('wind') ? (this.round % 2 ? 1 : -1) * 150 : 0
    this.time0 = 0
    this.over = false
    this.bullets = []
    // round 1 starts right after the countdown; later rounds drop the fighters in
    this.intro = this.round === 1 ? 0 : 0.7
    const P = R.player
    this.fighters = this.players.map((p, i) => ({
      slot: p.slot,
      x: this.arena.spawn[i][0] - P.w / 2, y: this.arena.spawn[i][1] - P.h - (this.intro ? 160 : 0), w: P.w, h: P.h,
      vx: 0, vy: 0, face: i === 0 ? 1 : -1, onGround: false, air: 0,
      coyote: 0, buffer: 0, cool: 0, shield: this.lv(p.slot, 'shield'), dead: false,
      flash: 0, safe: this.intro ? P.spawnSafe : 0, sx: 1, sy: 1, walk: 0, kick: 0,
      aim: R.aim.default, charging: false, chargeT: 0
    }))
    this.drawArena()
    this.hud.setClock(clockText(R.roundSeconds))
  }

  drawArena() {
    const g = this.arenaL.g
    g.clear()
    drawBackdrop(g, S, 1280, 720, this.round)
    for (const s of this.solids) {
      const big = s.h > 60 || s.w < 40
      this.Parena.rect(s.x, s.y, s.w, s.h, big ? C.slate : C.yellow, { r: big ? 4 : 10, shine: !big })
    }
    this.arenaL.commit()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.openingPicks && !this.ctl.paused) { this.openingPicks = false; this.openingPick() }
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.intro > 0) this.intro -= dt
    if (!this.over && this.intro <= 0) {
      this.time0 += dt
      const left = R.roundSeconds - this.time0
      this.hud.setClock(clockText(left), left < 6)
      if (left <= 0) this.endRound(null)
    }
    if (this.wall) {
      this.wall.t += dt
      this.wall.y = 260 + Math.sin(this.wall.t * 1.3) * 170
    }
    for (const f of this.fighters) this.updateFighter(f, dt)
    this.updateBullets(dt)
    if (this.wind && Math.random() < dt * 30) {
      this.fx.burst(this.wind > 0 ? -10 : 1290, 140 + Math.random() * 500, { n: 1, color: C.white, vx: this.wind * 3, speed: [0, 1], size: [2, 3], life: [0.8, 1.2], drag: 0, alpha: 0.6 })
    }
    if (this.gravity < R.player.gravity && Math.random() < dt * 8) {
      this.fx.burst(Math.random() * 1280, 700, { n: 1, color: C.white, vy: -80, speed: [0, 10], size: [3, 6], life: [3, 5], drag: 0, alpha: 0.5 })
    }
    if (this.over && this.nextIn != null) {
      this.nextIn -= dt
      if (this.nextIn <= 0) { this.nextIn = null; this.afterRound() }
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  solidsNow() { return this.wall ? [...this.solids, this.wall] : this.solids }

  updateFighter(f, dt) {
    if (f.dead) return
    const P = R.player
    const p = f.slot
    const live = !this.over && this.intro <= 0
    if (f.flash > 0) f.flash -= dt
    if (f.safe > 0 && this.intro <= 0) f.safe -= dt
    f.cool -= dt
    f.kick = approach(f.kick, 0, 14, dt)
    f.sx = approach(f.sx, 1, 12, dt)
    f.sy = approach(f.sy, 1, 12, dt)
        const speed = P.speed * (1 + 0.22 * this.lv(p, 'legs'))
    const dir = live ? input.axis(p, 'left', 'right') : 0
    if (dir) f.face = dir
    // accelerate toward the target speed; stop quickly on the ground, drift a little in the air
    const target = dir * speed
    const rate = dir ? (f.onGround ? P.accel : P.airAccel) : (f.onGround ? P.decel : P.airAccel * 0.5)
    const base = f.vx - this.wind
    const next = base + Math.sign(target - base) * Math.min(Math.abs(target - base), rate * dt)
    if (f.onGround && dir && Math.sign(base) === -dir && Math.abs(base) > 120 && Math.abs(f.vx) > 40) this.dust(f, 3)
    f.vx = next + this.wind
    // jumping: coyote time after leaving a ledge, and a buffered press just before landing
    if (f.onGround) { f.coyote = P.coyote; f.air = this.lv(p, 'double') } else f.coyote -= dt
    // hold the fire key to aim (up/down change the angle), let go to fire; the longer the hold, the stronger
    if (live && input.isDown(p, 'action') && (f.charging || f.cool <= 0)) {
      if (!f.charging) { f.charging = true; f.chargeT = 0 }
      f.chargeT += dt
      f.aim = Phaser.Math.Clamp(f.aim + input.axis(p, 'up', 'down') * R.aim.speed * dt, R.aim.min, R.aim.max)
    } else if (f.charging) {
      f.charging = false
      if (live) this.shoot(f, Math.max(R.bullet.tapPower, Math.min(1, f.chargeT / R.bullet.chargeTime)))
    }
    if (live && !f.charging && input.wasPressed(p, 'up')) f.buffer = P.buffer
    else f.buffer -= dt
    if (f.buffer > 0 && (f.coyote > 0 || f.air > 0)) {
      if (f.coyote > 0) f.coyote = 0
      else { f.air--; this.fx.ring(f.x + f.w / 2, f.y + f.h, { color: C.white, r0: 8, r1: 34, width: 4 }) }
      f.vy = -P.jump * (1 + 0.14 * this.lv(p, 'spring'))
      f.buffer = 0
      f.onGround = false
      f.sx = 0.75; f.sy = 1.3
      this.dust(f, 5)
      sfx.card()
    }
    // short hop when the key is let go early
    if (f.vy < 0 && !input.isDown(p, 'up')) f.vy *= Math.pow(P.jumpCut, dt * 20)
    const g = this.gravity * (f.vy > 0 ? P.fallMult : 1)
    f.vy = Math.min(f.vy + g * dt, P.maxFall)
    f.x += f.vx * dt
    for (const s of this.solidsNow()) {
      if (!overlap(f, s)) continue
      f.x = f.vx > 0 ? s.x - f.w : f.vx < 0 ? s.x + s.w : (f.x + f.w / 2 < s.x + s.w / 2 ? s.x - f.w : s.x + s.w)
      // the wall stops the movement, but the wind's push is not counted as the player's own speed:
      // otherwise wind pinning someone to a wall wiped out their own speed every frame and they couldn't walk away
      f.vx = 0
    }
    const wasGround = f.onGround
    const fallSpeed = f.vy
    f.y += f.vy * dt
    f.onGround = false
    for (const s of this.solidsNow()) {
      if (!overlap(f, s)) continue
      if (f.vy > 0) { f.y = s.y - f.h; f.onGround = true } else f.y = s.y + s.h
      f.vy = 0
    }
    if (f.onGround && !wasGround && fallSpeed > 300) {
      f.sx = 1.3; f.sy = 0.72
      this.dust(f, Math.min(10, fallSpeed / 100))
      if (this.intro > 0) sfx.bump()
    }
    f.walk += Math.abs(f.vx - this.wind) * dt * 0.05
    if (f.y > 780) return this.kill(f, null)
  }

  dust(f, n) {
    this.fx.burst(f.x + f.w / 2, f.y + f.h, { n: Math.round(n), color: C.white, angle: -Math.PI / 2, spread: Math.PI, speed: [40, 140], size: [4, 8], life: [0.25, 0.45], alpha: 0.8 })
  }

  // where a fighter's shot starts and how fast it goes
  muzzle(f, power) {
    const p = f.slot
    const B = R.bullet
    const speed = (B.speedMin + (B.speedMax - B.speedMin) * power) * Math.pow(0.8, this.lv(p, 'giant')) * (1 + 0.25 * this.lv(p, 'fast'))
    const dx = Math.cos(f.aim) * f.face, dy = Math.sin(f.aim)
    const cx = f.x + f.w / 2, cy = f.y + f.h * 0.45
    return { x: cx + dx * (f.w / 2 + 22), y: cy + dy * (f.w / 2 + 22), dx, dy, speed }
  }

  shoot(f, power) {
    const p = f.slot
    const B = R.bullet
    f.cool = R.player.cooldown * Math.pow(0.72, this.lv(p, 'rapid'))
    const n = 1 + 2 * this.lv(p, 'spread')
    const m = this.muzzle(f, power)
    const r = B.radius * (1 + 0.7 * this.lv(p, 'giant')) * (power >= 1 ? 1.25 : 1)
    // strength decides who wins when bullets meet: bigger and fully charged shots break through
    const strength = 1 + this.lv(p, 'giant') + (power >= 1 ? 1 : 0)
    const base = Math.atan2(m.dy, m.dx)
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.12
      this.bullets.push({
        from: p, x: m.x, y: m.y, vx: Math.cos(a) * m.speed, vy: Math.sin(a) * m.speed, r, strength,
        grav: this.bulletGravity(p), bounces: 2 * this.lv(p, 'bounce'), homing: this.lv(p, 'homing'), boom: this.lv(p, 'boom'), giant: this.lv(p, 'giant'), charged: power >= 1, life: B.life, trail: []
      })
    }
    // recoil (a full charge kicks harder) and muzzle flash
    f.vx -= m.dx * R.player.recoil * (1 + power)
    if (!f.onGround) f.vy -= m.dy * R.player.recoil * power
    f.kick = 1
    f.sx = 1.12; f.sy = 0.9
    this.fx.burst(m.x, m.y, { n: 4 + Math.round(power * 6), color: [C.accent, C.white], angle: base, spread: 1.2, speed: [120, 260], size: [3, 6], life: [0.1, 0.2] })
    if (power >= 1) this.fx.shake(60, 0.004)
    sfx.shoot()
  }

  bulletGravity(p) { return R.bullet.gravity * (this.gravity / R.player.gravity) * Math.pow(0.6, this.lv(p, 'fast')) }

  // the dotted arc shown while aiming: the same physics as a real shot, until it hits something
  preview(f) {
    const power = Math.max(R.bullet.tapPower, Math.min(1, f.chargeT / R.bullet.chargeTime))
    const m = this.muzzle(f, power)
    let x = m.x, y = m.y, vx = m.dx * m.speed, vy = m.dy * m.speed
    const grav = this.bulletGravity(f.slot)
    const pts = []
    const step = 1 / 60
    for (let t = 0; t < R.aim.preview; t += step) {
      vx += this.wind * 0.8 * step
      vy += grav * step
      x += vx * step; y += vy * step
      if (this.solidsNow().some(o => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)) break
      pts.push({ x, y })
    }
    return { pts, power }
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      b.life -= dt
      b.trail.unshift({ x: b.x, y: b.y })
      if (b.trail.length > 5) b.trail.pop()
      if (b.homing) {
        const t = this.fighters.find(f => f.slot !== b.from && !f.dead)
        if (t) {
          const want = Math.atan2(t.y + t.h / 2 - b.y, t.x + t.w / 2 - b.x)
          const cur = Math.atan2(b.vy, b.vx)
          const sp = Math.hypot(b.vx, b.vy)
          const na = cur + Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - cur), -1, 1) * 2.2 * b.homing * dt
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp
        }
      }
      b.vx += this.wind * 0.8 * dt
      b.vy += b.grav * dt
      // small steps so fast bullets don't skip through thin platforms
      const steps = Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 8)
      const box = () => ({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })
      for (let s = 0; s < steps && b.life > 0; s++) {
        b.x += (b.vx * dt) / steps
        if (this.solidsNow().some(o => overlap(box(), o))) { if (!this.bounce(b, 'x')) break; b.x += (b.vx * dt) / steps * 2 }
        b.y += (b.vy * dt) / steps
        if (this.solidsNow().some(o => overlap(box(), o))) { if (!this.bounce(b, 'y')) break; b.y += (b.vy * dt) / steps * 2 }
        for (const f of this.fighters) {
          if (f.dead || (f.slot === b.from && b.life > R.bullet.life - 0.15)) continue
          if (overlap(box(), f)) {
            b.life = 0
            if (b.boom) this.explode(b)
            else this.hitFighter(f, b)
            break
          }
        }
      }
      if (b.x < -60 || b.x > 1340 || b.y > 780 || b.y < -600) b.life = 0
    }
    this.intercept()
    this.bullets = this.bullets.filter(b => b.life > 0)
  }

  // bullets from the two players that meet cancel out; the stronger one breaks through, a bit weaker
  intercept() {
    const bs = this.bullets
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i]
      if (a.life <= 0) continue
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j]
        if (b.life <= 0 || b.from === a.from) continue
        if (Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 2) continue
        const m = Math.min(a.strength, b.strength)
        a.strength -= m; b.strength -= m
        const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2
        this.fx.burst(x, y, { n: 12, color: [playerColor(a.from), playerColor(b.from), C.white], shape: 'tri', speed: [120, 320], size: [3, 7], life: [0.15, 0.35] })
        this.fx.ring(x, y, { color: C.white, r0: 6, r1: 34, width: 5, life: 0.2 })
        sfx.bump()
        for (const o of [a, b]) {
          if (o.strength <= 0) { o.life = 0; if (o.boom) this.explode(o) } else { o.r *= 0.8; o.vx *= 0.85; o.vy *= 0.85 }
        }
        if (a.life <= 0) break
      }
    }
  }

  bounce(b, axis) {
    this.fx.burst(b.x, b.y, { n: 5, color: [playerColor(b.from), C.white], speed: [80, 200], size: [2, 5], life: [0.15, 0.3] })
    if (b.bounces > 0) {
      b.bounces--
      if (axis === 'x') b.vx = -b.vx; else b.vy = -b.vy
      sfx.card()
      return true
    }
    b.life = 0
    if (b.boom) this.explode(b)
    return false
  }

  explode(b) {
    // giant bullets (and full charges) blow up bigger
    const big = 1 + 0.45 * (b.giant || 0) + (b.charged ? 0.2 : 0)
    const radius = (50 + 30 * b.boom) * big
    this.fx.ring(b.x, b.y, { color: C.accent, r0: 10, r1: radius, width: 14 * Math.sqrt(big), life: 0.3 + 0.08 * (big - 1) })
    if (big > 1.3) this.fx.ring(b.x, b.y, { color: C.white, r0: 6, r1: radius * 0.6, width: 10, life: 0.25 })
    this.fx.burst(b.x, b.y, { n: Math.round(18 * big), color: [C.accent, C.danger, C.white], speed: [100, 380 * big], size: [5, 10 * Math.sqrt(big)] })
    sfx.boom()
    this.fx.shake(180 + 80 * (big - 1), Math.min(0.03, 0.012 * big))
    for (const f of this.fighters) {
      if (f.dead) continue
      const cx = Phaser.Math.Clamp(b.x, f.x, f.x + f.w), cy = Phaser.Math.Clamp(b.y, f.y, f.y + f.h)
      if (Math.hypot(cx - b.x, cy - b.y) < radius) this.hitFighter(f, b)
    }
  }

  hitFighter(f, b) {
    if (f.safe > 0) return
    if (f.shield > 0) {
      f.shield--
      f.flash = 0.5
      sfx.bump()
      this.fx.burst(f.x + f.w / 2, f.y + f.h / 2, { n: 14, color: [C.waterLight, C.white], speed: [120, 260], size: [3, 6] })
      f.vx += Math.sign(b.vx || 1) * 220
      return
    }
    f.vx = (b.vx > 0 ? 1 : -1) * 300
    this.kill(f, b.from)
  }

  kill(f, by) {
    if (f.dead || this.over) return
    f.dead = true
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2
    const col = playerColor(f.slot)
    this.fx.burst(cx, cy, { n: 22, color: [col, shade(col, -0.3), C.white], shape: f.slot === 1 ? 'circle' : 'tri', speed: [160, 480], size: [5, 11], grav: 900, drag: 1, life: [0.6, 1] })
    this.fx.ring(cx, cy, { color: C.white, r0: 10, r1: 110, width: 10 })
    this.fx.hitstop(0.12)
    this.fx.slowmo(0.3, 0.5)
    this.fx.shake(220, 0.014)
    sfx.hit()
    this.over = true
    // a moment later, in case both go down together
    this.nextIn = 0.35
    this.pendingResult = true
  }

  afterRound() {
    if (this.pendingResult) {
      this.pendingResult = false
      const alive = this.fighters.filter(f => !f.dead)
      return this.endRound(alive.length === 1 ? alive[0] : null)
    }
    if (this.loserPick) return this.doPick()
    this.startRound()
  }

  endRound(winner) {
    this.over = true
    if (!winner) {
      this.hud.popup(null, '무승부')
      this.loserPick = null
      this.nextIn = 1.6
      return
    }
    const loser = this.fighters.find(f => f !== winner)
    this.score[winner.slot]++
    this.hud.setScore(winner.slot, this.score[winner.slot])
    this.hud.popup('+1', null)
    this.fx.text(winner.x + winner.w / 2, winner.y - 30, '+1', S.c[`p${winner.slot}`], 44)
    winner.sy = 1.4; winner.sx = 0.8
    sfx.point()
    if (this.score[winner.slot] >= R.winScore) {
      this.fx.slowmo(0.3, 1.5)
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ ...p, score: this.score[p.slot], points: this.score[p.slot] * R.pointsPerScore })) })
      return
    }
    // the winner's round adds a trap
    const fresh = R.hazards.filter(z => !this.hazards.some(h => h.id === z.id))
    if (fresh.length) {
      const z = Phaser.Utils.Array.GetRandom(fresh)
      this.hazards.push(z)
      if (this.hazards.length > R.maxHazards) this.hazards.shift()
      this.newHazard = z
    }
    this.loserPick = loser.slot
    this.nextIn = 1.5
  }

  async pickFor(slot) {
    const pool = R.upgrades.filter(u => this.lv(slot, u.id) < u.max)
    const options = Phaser.Utils.Array.Shuffle([...pool]).slice(0, 3)
    const i = await pickUpgrade(this.ui, {
      slot, name: this.players.find(p => p.slot === slot).name,
      options: options.map(o => ({ name: o.name, desc: o.desc, level: this.lv(slot, o.id) + 1 }))
    })
    const up = options[i]
    this.level[slot][up.id] = this.lv(slot, up.id) + 1
  }

  async openingPick() {
    this.picking = true
    for (const p of this.players) await this.pickFor(p.slot)
    this.picking = false
    this.fx.clear()
    // set the first round up again so its upgrades (a shield) apply
    this.round = 0
    this.startRound()
  }

  async doPick() {
    const slot = this.loserPick
    this.loserPick = null
    this.picking = true
    await this.pickFor(slot)
    this.picking = false
    this.fx.clear()
    this.startRound()
    if (this.newHazard) {
      this.hud.popup(null, this.newHazard.name)
      this.newHazard = null
    }
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    if (this.wall) {
      const w = this.wall
      P.rect(w.x, w.y, w.w, w.h, C.accent, { depth: S.depth ? 6 : 0, r: 4 })
      g.fillStyle(C.ink)
      for (let y = w.y + 12; y < w.y + w.h - 8; y += 32) g.fillRect(w.x + 3, y, w.w - 6, 12)
    }
    for (const b of this.bullets) {
      const col = playerColor(b.from)
      b.trail.forEach((p, i) => { if (i) g.fillStyle(col, 0.35 * (1 - i / 5)).fillCircle(p.x, p.y, b.r * (1 - i / 7)) })
      P.circle(b.x, b.y, b.r + 2, C.white, { depth: 0, shadow: false })
      g.fillStyle(col).fillCircle(b.x, b.y, b.r)
    }
    for (const f of this.fighters) this.drawFighter(f)
    this.fx.draw(g)
    for (const f of this.fighters) {
      this.labels[f.slot].setPosition(f.x + f.w / 2, f.y - 30).setVisible(!f.dead && (this.intro > 0 || f.safe > 0 || (this.round === 1 && this.time0 < 3)))
    }
  }

  drawFighter(f) {
    if (f.dead) return
    if (f.safe > 0 && this.intro <= 0 && Math.floor(f.safe * 14) % 2) return
    const g = this.g
    const P = this.P
    const col = playerColor(f.slot)
    const cx = f.x + f.w / 2
    const footY = f.y + f.h
    const sx = f.sx, sy = f.sy
    // feet: two little ovals that step while walking
    const moving = f.onGround && Math.abs(f.vx - this.wind) > 30
    const step = moving ? Math.sin(f.walk) * 6 : 0
    const footCol = shade(col, -0.35)
    P.ellipse(cx - 11 * sx + step, footY - 5 - Math.max(0, -step) * 0.5, 19, 11, footCol, { depth: 0 })
    P.ellipse(cx + 11 * sx - step, footY - 5 - Math.max(0, step) * 0.5, 19, 11, footCol, { depth: 0 })
    // body: 1P circle, 2P triangle, squashed and stretched
    const bodyH = 48 * sy, bodyW = 48 * sx
    const by = footY - 6 - bodyH / 2
    if (f.slot === 1) P.ellipse(cx, by, bodyW, bodyH, col, { depth: 0, shine: true })
    else P.poly([{ x: cx, y: by - bodyH * 0.62 }, { x: cx + bodyW * 0.6, y: by + bodyH / 2 }, { x: cx - bodyW * 0.6, y: by + bodyH / 2 }], col, { depth: 0, shine: true })
    // gun, pointing where it aims and pulled back by recoil
    const dx = Math.cos(f.aim) * f.face, dy = Math.sin(f.aim)
    const gx = cx + dx * (10 - f.kick * 7), gy = by + 4 + dy * (10 - f.kick * 7)
    P.stick(gx, gy, gx + dx * 28, gy + dy * 28, 11, C.ink, { shadow: false, outline: false })
    if (f.charging) {
      // the shot's path, and how charged it is
      const { pts, power } = this.preview(f)
      const col = power >= 1 ? C.accent : C.white
      pts.forEach((q, i) => { if (i % 3 === 0) { const r = 6 - i / pts.length * 2.5; g.fillStyle(C.ink).fillCircle(q.x, q.y, r + 2); g.fillStyle(col).fillCircle(q.x, q.y, r) } })
      g.lineStyle(6, C.ink, 0.35).beginPath().arc(cx, by, 36, -Math.PI / 2, Math.PI * 1.5).strokePath()
      g.lineStyle(6, col).beginPath().arc(cx, by, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * power).strokePath()
    }
    if (f.shield > 0) g.lineStyle(4, C.waterLight, 0.8 + Math.sin(this.t * 6) * 0.2).strokeCircle(cx, by, 42)
    if (f.flash > 0) g.lineStyle(8, C.white, f.flash * 2).strokeCircle(cx, by, 50)
  }
}
