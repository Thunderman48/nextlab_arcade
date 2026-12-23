// 막타 레이드 (Last Hit Raid, game-options #7).
// Co-op boss fights — but whoever lands the final hit takes all the treasure.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const A = R.arena
const PL = R.player
const BOSS_TIME = 150
const SONG = {
  bpm: 150,
  tracks: [
    { notes: 'D2 D3 D2 D3 F2 F3 F2 F3 G2 G3 G2 G3 A2 A3 C3 A2', vol: 0.16, type: 'triangle' },
    { notes: 'D5 - A4 - F5 - E5 D5 C5 - A4 - C5 - D5 - F5 - G5 - A5 - G5 F5 E5 - C5 - D5 - - -', vol: 0.05, len: 0.5 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const DANGER = 0xff3b5c

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '쏘기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '대시' }] })))
    const scene = new RaidScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.cyan })
    music(SONG)
    return g
  }
})

class RaidScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('raid')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: 420 + i * 120, y: 560, vx: 0, vy: 0, face: [0, -1], cool: 0, dashT: 0, dashCool: 0, stun: 0, hearts: PL.hearts, down: false, downT: 0, revive: 0, hurtT: 0, points: 0, treasure: 0, squash: 0 }))
    this.hud = hud
    this.onEnd = onEnd
    this.bossIdx = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.floorL = bakedLayer(this)
    this.Pfloor = painter(this.floorL.g, S)
    this.zoneG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.qText = this.add.text(640, 112, '???', worldText(S, '#ffffff', 26)).setOrigin(0.5).setDepth(40).setVisible(false)
    this.t = 0
    this.startBoss()
  }

  startBoss() {
    // after the 3 bosses, a tied 2-player match gets a deciding boss (the bosses repeat)
    const def = R.bosses[this.bossIdx % R.bosses.length]
    this.decider = this.bossIdx >= R.bosses.length
    this.bossIdx++
    const hp = def.hp * (this.solo ? 0.7 : 1)
    this.boss = { def, x: 640, y: 300, vx: 0, vy: 0, hp, max: hp, r: def.radius, state: 'idle', wait: 1.5, step: 0, flash: 0, z: 0, squash: 0, angle: 0 }
    this.bullets = []
    this.ebullets = []
    this.zones = []
    this.minions = []
    this.bossT = BOSS_TIME
    this.over = false
    for (const p of this.players) { p.down = false; p.hearts = PL.hearts; p.stun = 0 }
    this.drawFloor()
    this.hud.popup(this.decider ? null : `${this.bossIdx}/${R.bosses.length}`, this.decider ? `결승! ${def.name}` : def.name)
  }

  drawFloor() {
    const g = this.floorL.g
    const P = this.Pfloor
    g.clear()
    const col = C[this.boss.def.floor]
    g.fillStyle(col).fillRect(0, 0, 1280, 720)
    P.rect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0, shade(col, 0.18), { r: 24 })
    g.lineStyle(4, shade(col, 0.05))
    for (let x = A.x0 + 80; x < A.x1; x += 80) g.lineBetween(x, A.y0 + 8, x, A.y1 - 8)
    for (let y = A.y0 + 80; y < A.y1; y += 80) g.lineBetween(A.x0 + 8, y, A.x1 - 8, y)
    this.floorL.commit()
  }

  alive() { return this.players.filter(p => !p.down) }
  nearest(x, y) { const a = this.alive(); return a.length ? a.reduce((b, p) => Math.hypot(p.x - x, p.y - y) < Math.hypot(b.x - x, b.y - y) ? p : b) : this.players[0] }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.over) {
      this.bossT -= dt
      this.hud.setClock(clockText(this.bossT), this.bossT < 15)
      if (this.bossT <= 0) this.bossEscapes()
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateBoss(dt)
      this.updateShots(dt)
      this.updateZones(dt)
      this.updateMinions(dt)
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    p.squash = approach(p.squash, 0, 8, dt)
    if (p.hurtT > 0) p.hurtT -= dt
    if (p.down) {
      const helper = this.players.find(o => o !== p && !o.down && Math.hypot(o.x - p.x, o.y - p.y) < 60)
      if (helper) p.revive += dt; else p.revive = Math.max(0, p.revive - dt)
      p.downT -= dt
      if (p.revive >= PL.reviveTime || p.downT <= 0) {
        p.down = false
        p.hearts = 2
        p.hurtT = PL.hurtSafe
        p.revive = 0
        this.fx.ring(p.x, p.y, { color: C.white, r0: 10, r1: 60 })
        sfx.join()
      }
      return
    }
    const s = p.slot
    if (p.stun > 0) { p.stun -= dt; p.vx *= Math.exp(-6 * dt); p.vy *= Math.exp(-6 * dt) }
    if (p.dashCool > 0) p.dashCool -= dt
    let ix = 0, iy = 0
    const firing = p.stun <= 0 && input.isDown(s, 'action')
    if (p.stun <= 0) {
      ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; if (!firing) p.face = [ix, iy] }
      if (input.wasPressed(s, 'special') && p.dashCool <= 0) {
        const d = l ? [ix, iy] : p.face
        p.dashT = PL.dashTime
        p.dashCool = PL.dashCool
        p.vx = d[0] * PL.dash; p.vy = d[1] * PL.dash
        p.squash = 1
        sfx.card()
        this.fx.burst(p.x, p.y, { n: 6, color: C.white, speed: [40, 120], size: [4, 7] })
      }
    }
    if (p.dashT > 0) {
      p.dashT -= dt
      // dashing into your teammate knocks them away
      for (const o of this.players) {
        if (o === p || o.down) continue
        if (Math.hypot(o.x - p.x, o.y - p.y) < PL.radius * 2 && o.stun <= 0) {
          o.stun = PL.stun
          o.vx = p.vx * 0.9; o.vy = p.vy * 0.9
          sfx.bump()
          this.fx.text(o.x, o.y - 36, '꽈당!', S.c.white, 22)
        }
      }
    } else if (p.stun <= 0) {
      const dvx = ix * PL.speed - p.vx, dvy = iy * PL.speed - p.vy, dl = Math.hypot(dvx, dvy)
      if (dl > 0) { const st = Math.min(dl, PL.accel * dt); p.vx += dvx / dl * st; p.vy += dvy / dl * st }
    }
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, A.x0 + PL.radius, A.x1 - PL.radius)
    p.y = Phaser.Math.Clamp(p.y + p.vy * dt, A.y0 + PL.radius, A.y1 - PL.radius)
    p.cool -= dt
    if (firing && p.cool <= 0) {
      p.cool = PL.cooldown
      const [fx, fy] = p.face
      this.bullets.push({ x: p.x + fx * 24, y: p.y + fy * 24, vx: fx * PL.bullet, vy: fy * PL.bullet, from: p, life: 1.2 })
      sfx.shoot()
    }
  }

  hurt(p) {
    if (p.down || p.dashT > 0 || p.hurtT > 0 || this.over) return
    p.hearts--
    p.hurtT = PL.hurtSafe
    p.squash = 1
    sfx.hit()
    this.fx.hitstop(0.05)
    this.fx.shake(150, 0.008)
    this.fx.burst(p.x, p.y, { n: 12, color: [pcol(p.slot), C.white], speed: [100, 260], size: [4, 8] })
    if (p.hearts <= 0) {
      p.down = true
      p.downT = this.solo ? PL.soloGetUp : PL.getUp
      sfx.fall()
    }
  }

  updateScores() {
    if (this.solo) this.hud.setScore('team', this.players[0].points)
    else for (const p of this.players) this.hud.setScore(p.slot, p.points)
  }

  // ---------- the boss ----------
  updateBoss(dt) {
    const b = this.boss
    if (b.flash > 0) b.flash -= dt
    b.squash = approach(b.squash, 0, 6, dt)
    const enraged = b.hp / b.max < R.hiddenBelow
    if (b.state === 'idle') {
      // drift between attacks, keeping some distance
      const t = this.nearest(b.x, b.y)
      const tx = (t.x + 640) / 2, ty = Math.min(t.y - 160, 420)
      b.vx = approach(b.vx, Math.sign(tx - b.x) * 70, 3, dt)
      b.vy = approach(b.vy, Math.sign(ty - b.y) * 50, 3, dt)
      b.x += b.vx * dt; b.y += b.vy * dt
      this.clampBoss()
      b.wait -= dt * (enraged ? 1.8 : 1)
      if (b.wait <= 0) this.startAttack()
    } else if (b.state === 'act') {
      b.t += dt
      this.runAttack(dt)
    }
  }

  clampBoss() {
    const b = this.boss
    b.x = Phaser.Math.Clamp(b.x, A.x0 + b.r, A.x1 - b.r)
    b.y = Phaser.Math.Clamp(b.y, A.y0 + b.r, A.y1 - b.r)
  }

  startAttack() {
    const b = this.boss
    const list = b.def.attacks
    b.attack = list[b.step++ % list.length]
    b.state = 'act'
    b.t = 0
    b.done = false
    const t = this.nearest(b.x, b.y)
    b.tx = t.x; b.ty = t.y
    b.angle = Math.atan2(t.y - b.y, t.x - b.x)
    switch (b.attack) {
      case 'hop': this.zones.push({ kind: 'circle', x: t.x, y: t.y, r: 115, tele: 1.0, t: 0 }); b.fromX = b.x; b.fromY = b.y; break
      case 'missiles':
        for (const p of this.alive()) this.zones.push({ kind: 'circle', x: p.x, y: p.y, r: 75, tele: 1.1, t: 0 })
        for (let i = 0; i < 2; i++) this.zones.push({ kind: 'circle', x: 200 + Math.random() * 880, y: 220 + Math.random() * 420, r: 75, tele: 1.2, t: 0 })
        break
      case 'tail': this.zones.push({ kind: 'circle', x: b.x, y: b.y, r: 200, tele: 0.9, t: 0, follow: true }); break
      case 'breath': this.zones.push({ kind: 'cone', x: b.x, y: b.y, a: b.angle, spread: 0.5, range: 460, tele: 0.8, t: 0, last: 1.2 }); break
      case 'laser': this.zones.push({ kind: 'beam', a: b.angle, tele: 0.9, t: 0, sweep: (Math.random() < 0.5 ? -1 : 1) * 1.4, last: 1.4 }); break
      case 'charge': this.zones.push({ kind: 'line', x: b.x, y: b.y, a: b.angle, tele: 0.8, t: 0 }); break
    }
  }

  runAttack(dt) {
    const b = this.boss
    const end = d => { if (b.t >= d) { b.state = 'idle'; b.wait = 0.9 + Math.random() * 0.6 } }
    switch (b.attack) {
      case 'hop': {
        // jump to the marked spot and land with a ring of bullets
        const k = Math.min(1, b.t / 1.0)
        b.x = b.fromX + (b.tx - b.fromX) * k; b.y = b.fromY + (b.ty - b.fromY) * k
        b.z = Math.sin(k * Math.PI) * 160
        if (k >= 1 && !b.done) { b.done = true; b.z = 0; b.squash = 1; this.slam(b.x, b.y, 115); this.ringShot(12, 220) }
        this.clampBoss()
        end(1.3)
        break
      }
      case 'ring':
        if (b.t > 0.4 && !b.done) { b.done = true; this.ringShot(16, 200); b.squash = 0.7 }
        if (b.t > 1.0 && !b.done2) { b.done2 = true; this.ringShot(16, 200, 0.2); b.squash = 0.7 }
        if (b.t > 1.0) b.done = b.done2 = b.done2
        end(1.4)
        if (b.state === 'idle') b.done2 = false
        break
      case 'spawn':
        if (b.t > 0.6 && !b.done) {
          b.done = true
          for (let i = 0; i < 3; i++) { const a = i * 2.1; this.minions.push({ kind: 'slime', x: b.x + Math.cos(a) * (b.r + 30), y: b.y + Math.sin(a) * (b.r + 30), hp: 3, r: 18 }) }
          b.squash = 1
          sfx.splash()
        }
        end(1)
        break
      case 'summon':
        if (b.t > 0.6 && !b.done) { b.done = true; for (let i = 0; i < 2; i++) this.minions.push({ kind: 'bat', x: b.x + (i ? 80 : -80), y: b.y, hp: 2, r: 16 }); sfx.card() }
        end(1)
        break
      case 'fireballs':
        if (b.t > 0.4 && !b.done) {
          b.done = true
          const a0 = Math.atan2(b.ty - b.y, b.tx - b.x)
          for (let i = -2; i <= 2; i++) this.ebullets.push({ x: b.x, y: b.y, vx: Math.cos(a0 + i * 0.25) * 300, vy: Math.sin(a0 + i * 0.25) * 300, r: 14, life: 4, fire: true })
          sfx.boom()
        }
        end(1)
        break
      case 'charge': {
        if (b.t > 0.8) {
          // run straight along the warned line until the wall
          if (!b.done) { b.done = true; b.vx = Math.cos(b.angle) * 900; b.vy = Math.sin(b.angle) * 900; sfx.shoot() }
          b.x += b.vx * dt; b.y += b.vy * dt
          const px = b.x, py = b.y
          this.clampBoss()
          for (const p of this.alive()) if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + PL.radius) this.hurt(p)
          if (px !== b.x || py !== b.y || b.t > 2.2) { b.vx = b.vy = 0; b.squash = 1; this.fx.shake(150, 0.01); sfx.bump(); b.state = 'idle'; b.wait = 1 }
        }
        break
      }
      default: {
        // zone attacks (missiles, tail, breath, laser) run on their own
        if (!this.zones.length) { b.state = 'idle'; b.wait = 0.8 }
      }
    }
  }

  slam(x, y, r) {
    this.fx.ring(x, y, { color: C.white, r0: 20, r1: r, width: 14 })
    this.fx.burst(x, y, { n: 18, color: [C.white, shade(C[this.boss.def.floor], -0.2)], speed: [120, 320], size: [5, 10] })
    this.fx.shake(220, 0.012)
    sfx.boom()
    for (const p of this.alive()) if (Math.hypot(p.x - x, p.y - y) < r) this.hurt(p)
  }

  ringShot(n, speed, off = 0) {
    const b = this.boss
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2
      this.ebullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 11, life: 4 })
    }
    sfx.card()
  }

  updateZones(dt) {
    const b = this.boss
    for (const z of this.zones) {
      z.t += dt
      if (z.follow) { z.x = b.x; z.y = b.y }
      const live = z.t >= z.tele
      if (z.kind === 'circle') {
        if (live && !z.fired) {
          z.fired = true
          if (b.attack !== 'hop') this.slam(z.x, z.y, z.r)
          z.dead = true
        }
      } else if (z.kind === 'cone') {
        z.x = b.x; z.y = b.y
        if (live) {
          for (const p of this.alive()) {
            const dx = p.x - z.x, dy = p.y - z.y, d = Math.hypot(dx, dy)
            if (d < z.range && Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - z.a)) < z.spread) this.hurt(p)
          }
          if (Math.random() < dt * 40) { const a = z.a + (Math.random() - 0.5) * z.spread * 2, sp = 300 + Math.random() * 200; this.fx.burst(z.x + Math.cos(z.a) * b.r, z.y + Math.sin(z.a) * b.r, { n: 1, color: [C.orange, C.yellow], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, speed: [0, 1], size: [10, 18], life: [0.5, 0.8], drag: 1 }) }
          if (z.t > z.tele + z.last) z.dead = true
        }
      } else if (z.kind === 'beam') {
        if (live) {
          z.cur = z.a + z.sweep * Math.min(1, (z.t - z.tele) / z.last)
          const ex = b.x + Math.cos(z.cur) * 1400, ey = b.y + Math.sin(z.cur) * 1400
          for (const p of this.alive()) if (segDist(b.x, b.y, ex, ey, p.x, p.y) < 18 + PL.radius) this.hurt(p)
          if (z.t > z.tele + z.last) z.dead = true
        }
      } else if (z.kind === 'line') {
        if (live) z.dead = true
      }
    }
    this.zones = this.zones.filter(z => !z.dead)
  }

  updateMinions(dt) {
    for (const m of this.minions) {
      const t = this.nearest(m.x, m.y)
      const dx = t.x - m.x, dy = t.y - m.y, d = Math.hypot(dx, dy) || 1
      const sp = m.kind === 'bat' ? 150 : 90
      m.x += dx / d * sp * dt + (m.kind === 'bat' ? Math.cos(this.t * 8 + m.y) * 60 * dt : 0)
      m.y += dy / d * sp * dt
      if (d < m.r + PL.radius && !t.down) this.hurt(t)
    }
  }

  updateShots(dt) {
    const b = this.boss
    for (const s of this.bullets) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (s.x < A.x0 || s.x > A.x1 || s.y < A.y0 || s.y > A.y1) s.life = 0
      if (s.life <= 0) continue
      // your teammate is in the way: they get stunned
      for (const o of this.players) {
        if (o === s.from || o.down || o.dashT > 0) continue
        if (Math.hypot(o.x - s.x, o.y - s.y) < PL.radius + 4) {
          s.life = 0
          if (o.stun <= 0) { o.stun = PL.stun; this.fx.text(o.x, o.y - 36, '앗!', S.c.white, 22); sfx.bump() }
          break
        }
      }
      if (s.life <= 0) continue
      for (const m of this.minions) {
        if (Math.hypot(m.x - s.x, m.y - s.y) < m.r + 4) { s.life = 0; m.hp--; if (m.hp <= 0) { m.dead = true; this.fx.burst(m.x, m.y, { n: 10, color: [C.white, C.green], speed: [80, 200], size: [3, 7] }); sfx.hit() } break }
      }
      if (s.life <= 0 || b.z > 30) continue
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.r) {
        s.life = 0
        b.hp--
        b.flash = 0.06
        this.fx.burst(s.x, s.y, { n: 3, color: [C.white, pcol(s.from.slot)], speed: [60, 160], size: [3, 5] })
        if (b.hp <= 0) return this.bossDown(s.from)
      }
    }
    this.bullets = this.bullets.filter(s => s.life > 0)
    this.minions = this.minions.filter(m => !m.dead)
    for (const e of this.ebullets) {
      e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt
      if (e.x < A.x0 || e.x > A.x1 || e.y < A.y0 || e.y > A.y1) e.life = 0
      for (const p of this.alive()) if (Math.hypot(p.x - e.x, p.y - e.y) < PL.radius + e.r) { this.hurt(p); e.life = 0 }
    }
    this.ebullets = this.ebullets.filter(e => e.life > 0)
  }

  bossDown(p) {
    const b = this.boss
    this.over = true
    p.points += R.score.treasure
    p.treasure++
    this.updateScores()
    this.fx.hitstop(0.15)
    this.fx.slowmo(0.3, 1.2)
    this.fx.ring(b.x, b.y, { color: C.yellow, r0: 30, r1: 260, width: 16, life: 0.8 })
    this.fx.burst(b.x, b.y, { n: 40, color: [C[b.def.color] ?? C.grey, C.white, C.yellow], shape: 'square', speed: [150, 480], size: [6, 12] })
    // the treasure flies to whoever got the last hit
    for (let i = 0; i < 24; i++) this.fx.burst(b.x, b.y, { n: 1, color: C.yellow, vx: (p.x - b.x) * 1.6, vy: (p.y - b.y) * 1.6, speed: [40, 160], size: [6, 9], life: [0.6, 0.8], drag: 1, shape: 'circle' })
    this.hud.popup('+1', this.solo ? '보물!' : `막타! ${SHAPE[p.slot]} ${p.name}`)
    sfx.win()
    this.bullets = []; this.ebullets = []; this.zones = []; this.minions = []
    this.time.delayedCall(2600, () => this.next())
  }

  bossEscapes() {
    this.over = true
    this.hud.popup(null, '보스 도망…')
    sfx.lose()
    this.bullets = []; this.ebullets = []; this.zones = []; this.minions = []
    this.time.delayedCall(2200, () => this.next())
  }

  next() {
    const [a, b] = this.players
    const tied = !this.solo && a.points === b.points
    if (this.bossIdx >= R.bosses.length && !tied) return this.end()
    this.fx.clear()
    this.startBoss()
  }

  end() {
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', headline: `보물 ${p.treasure}개`, scoreLabel: `보스 ${p.treasure}/${this.bossIdx}`, players: [{ slot: p.slot, name: p.name, score: p.points, points: p.points }] })
    } else {
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.points, points: p.points })) })
    }
  }

  // ---------- drawing ----------
  render() {
    const z = this.zoneG
    z.clear()
    const b = this.boss
    for (const zn of this.zones) {
      const k = Math.min(1, zn.t / zn.tele)
      const live = zn.t >= zn.tele
      if (zn.kind === 'circle') {
        z.fillStyle(DANGER, 0.18 + k * 0.2).fillCircle(zn.x, zn.y, zn.r)
        z.lineStyle(5, DANGER).strokeCircle(zn.x, zn.y, zn.r)
        z.lineStyle(5, C.white).strokeCircle(zn.x, zn.y, zn.r * k)
      } else if (zn.kind === 'cone') {
        z.fillStyle(live ? C.orange : DANGER, live ? 0.45 : 0.15 + k * 0.2)
        z.slice(zn.x, zn.y, zn.range, zn.a - zn.spread, zn.a + zn.spread).fillPath()
        z.lineStyle(4, DANGER).beginPath().arc(zn.x, zn.y, zn.range * k, zn.a - zn.spread, zn.a + zn.spread).strokePath()
      } else if (zn.kind === 'beam') {
        const a = live ? zn.cur : zn.a
        const ex = b.x + Math.cos(a) * 1400, ey = b.y + Math.sin(a) * 1400
        if (live) { z.lineStyle(36, DANGER, 0.9).lineBetween(b.x, b.y, ex, ey); z.lineStyle(14, C.white).lineBetween(b.x, b.y, ex, ey) } else { z.lineStyle(4 + k * 6, DANGER, 0.5 + k * 0.5).lineBetween(b.x, b.y, ex, ey) }
      } else if (zn.kind === 'line') {
        const ex = zn.x + Math.cos(zn.a) * 1400, ey = zn.y + Math.sin(zn.a) * 1400
        z.lineStyle(b.r * 2, DANGER, 0.15 + k * 0.2).lineBetween(zn.x, zn.y, ex, ey)
        z.lineStyle(4, DANGER).lineBetween(zn.x, zn.y, ex, ey)
      }
    }
    const g = this.g
    const P = this.P
    g.clear()
    for (const m of this.minions) {
      if (m.kind === 'slime') P.ellipse(m.x, m.y, 40, 32, C.green, { shine: true })
      else { const f = Math.sin(this.t * 18) * 8; P.poly([{ x: m.x - 26, y: m.y - 6 + f }, { x: m.x - 8, y: m.y - 3 }, { x: m.x - 8, y: m.y + 6 }], C.purple, { shadow: false }); P.poly([{ x: m.x + 26, y: m.y - 6 + f }, { x: m.x + 8, y: m.y - 3 }, { x: m.x + 8, y: m.y + 6 }], C.purple, { shadow: false }); P.circle(m.x, m.y, 14, C.purple, { shadow: false, shine: true }) }
    }
    if (!this.over || b.hp > 0) this.drawBoss()
    for (const p of [...this.players].sort((a, c) => a.y - c.y)) this.drawPlayer(p)
    for (const s of this.bullets) { g.fillStyle(C.ink).fillCircle(s.x, s.y, 7); g.fillStyle(pcol(s.from.slot)).fillCircle(s.x, s.y, 4.5) }
    for (const e of this.ebullets) P.circle(e.x, e.y, e.r, e.fire ? C.orange : DANGER, { shadow: false, shine: true })
    this.fx.draw(g)
    this.drawBossBar()
  }

  drawBoss() {
    const b = this.boss
    const g = this.g
    const P = this.P
    const col = b.flash > 0 ? C.white : (C[b.def.color] ?? C.grey)
    const sq = b.squash * 0.15
    const y = b.y - b.z
    g.fillStyle(0x000000, 0.25).fillEllipse(b.x, b.y + b.r * 0.7, b.r * 2.2 * (1 - b.z / 400), b.r * 0.7)
    if (b.def.id === 'slime') {
      P.ellipse(b.x, y, b.r * 2.2 * (1 + sq), b.r * 1.8 * (1 - sq), col, { shine: true, shadow: false })
      P.poly([{ x: b.x - 30, y: y - b.r * 0.85 }, { x: b.x - 30, y: y - b.r * 0.85 - 26 }, { x: b.x - 15, y: y - b.r * 0.85 - 12 }, { x: b.x, y: y - b.r * 0.85 - 30 }, { x: b.x + 15, y: y - b.r * 0.85 - 12 }, { x: b.x + 30, y: y - b.r * 0.85 - 26 }, { x: b.x + 30, y: y - b.r * 0.85 }], C.yellow, { shadow: false, shine: true })
    } else if (b.def.id === 'robot') {
      P.stick(b.x, y - b.r, b.x + 10, y - b.r - 34, 6, C.ink, { shadow: false })
      g.fillStyle(DANGER).fillCircle(b.x + 10, y - b.r - 36, 8)
      P.rect(b.x - b.r, y - b.r, b.r * 2, b.r * 2 * (1 - sq), col, { r: 16, shine: true, shadow: false })
      P.rect(b.x - b.r * 0.7, y - b.r * 0.45, b.r * 1.4, 22, C.ink, { r: 8, shadow: false })
      const look = Math.cos(b.angle) * b.r * 0.4
      g.fillStyle(DANGER).fillRoundedRect(b.x - 14 + look, y - b.r * 0.45 + 5, 28, 12, 5)
    } else {
      // dragon: wings, tail, body and horns
      const flap = Math.sin(this.t * 6) * 0.25
      for (const side of [-1, 1]) P.poly([{ x: b.x + side * 30, y: y - 10 }, { x: b.x + side * (b.r + 70), y: y - 60 - flap * 60 }, { x: b.x + side * (b.r + 40), y: y + 20 }], shade(col, -0.15), { shadow: false })
      for (let i = 3; i >= 1; i--) P.circle(b.x - Math.cos(b.angle) * (b.r + i * 22), y - Math.sin(b.angle) * (b.r + i * 22) + Math.sin(this.t * 4 + i) * 6, 24 - i * 4, shade(col, -0.1), { shadow: false })
      P.circle(b.x, y, b.r * (1 + sq * 0.5), col, { shine: true, shadow: false })
      for (const side of [-1, 1]) P.poly([{ x: b.x + side * 26, y: y - b.r * 0.8 }, { x: b.x + side * 40, y: y - b.r - 26 }, { x: b.x + side * 12, y: y - b.r * 0.9 }], C.white, { shadow: false })
      g.fillStyle(C.yellow).fillCircle(b.x + Math.cos(b.angle) * b.r * 0.6, y + Math.sin(b.angle) * b.r * 0.6, 10)
    }
  }

  drawPlayer(p) {
    const g = this.g
    const P = this.P
    const col = p.down ? 0x9aa6c4 : pcol(p.slot)
    const blink = p.hurtT > 0 && !p.down && Math.floor(p.hurtT * 14) % 2
    g.fillStyle(0x000000, 0.22).fillEllipse(p.x, p.y + 16, 36, 12)
    if (!blink) {
      const [fx, fy] = p.face
      P.stick(p.x, p.y, p.x + fx * 30, p.y + fy * 30, 9, C.ink, { shadow: false, outline: false })
      const s = 1 + p.squash * 0.15
      if (p.slot === 1) P.circle(p.x, p.y, PL.radius * s, col, { shadow: false, shine: true })
      else P.poly([{ x: p.x, y: p.y - 22 * s }, { x: p.x + 21 * s, y: p.y + 15 }, { x: p.x - 21 * s, y: p.y + 15 }], col, { shadow: false, shine: true })
    }
    if (p.stun > 0 && !p.down) for (let i = 0; i < 3; i++) { const a = this.t * 8 + i * 2.1; g.fillStyle(C.yellow).fillCircle(p.x + Math.cos(a) * 20, p.y - 28 + Math.sin(a) * 6, 4) }
    if (p.down) {
      g.lineStyle(6, C.ink, 0.4).strokeCircle(p.x, p.y, 34)
      g.lineStyle(6, C.white).beginPath().arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.revive / PL.reviveTime)).strokePath()
    } else {
      for (let i = 0; i < PL.hearts; i++) { g.fillStyle(C.ink).fillCircle(p.x - 14 + i * 14, p.y - 34, 6); g.fillStyle(i < p.hearts ? C.red : 0x59627a).fillCircle(p.x - 14 + i * 14, p.y - 34, 4) }
    }
  }

  drawBossBar() {
    const b = this.boss
    const g = this.g
    const hidden = b.hp / b.max < R.hiddenBelow && b.hp > 0
    this.P.rect(340, 100, 600, 24, C.ink, { r: 10, shadow: false })
    if (hidden) {
      // the health bar is gone: nobody knows which hit is the last
      g.fillStyle(0x59627a).fillRect(346, 106, 588, 12)
      this.qText.setVisible(true).setPosition(640 + Math.sin(this.t * 20) * 2, 112)
    } else {
      this.qText.setVisible(false)
      g.fillStyle(DANGER).fillRect(346, 106, 588 * Math.max(0, b.hp / b.max), 12)
    }
  }
}

function segDist(x1, y1, x2, y2, px, py) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1
  const u = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2))
  return Math.hypot(px - (x1 + dx * u), py - (y1 + dy * u))
}
