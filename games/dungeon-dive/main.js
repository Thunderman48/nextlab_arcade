// 던전 다이브 (Dungeon Dive, game-options #20).
// Fast sword fights room by room; pick the next door by its reward; after each boss: escape or go deeper.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, hex, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const RM = R.room
const PL = R.player
const DOORS = [{ x: 440 }, { x: 840 }]
const DANGER = 0xff3b5c
const SONG = {
  bpm: 136,
  tracks: [
    { notes: 'A2 - A2 C3 - A2 E3 - D3 - D3 F3 - D3 A3 -', vol: 0.16, type: 'triangle' },
    { notes: 'A4 - C5 E5 - D5 C5 - B4 - G4 - A4 - - - E5 - G5 A5 - G5 E5 - D5 - C5 - A4 - - -', vol: 0.045, len: 0.6 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const REWARD_NAME = { boon: '힘', gold: '보물', heal: '회복', escape: '탈출', deeper: '더 깊이' }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '베기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '대시' }] })))
    const scene = new DiveScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.navy })
    music(SONG)
    return g
  }
})

class DiveScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('dive')
    this.solo = players.length === 1
    this.players = players.map(p => ({ ...p, x: 0, y: 0, vx: 0, vy: 0, face: [0, -1], hearts: PL.hearts, max: PL.hearts, down: false, revive: 0, hurtT: 0, dashT: 0, dashCool: 0, combo: 0, comboT: 0, swingT: 0, swing: null, boons: {}, kills: 0 }))
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.floorIdx = 0
    this.roomIdx = 0
    this.gold = 0
    this.deeper = false
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.roomL = bakedLayer(this)
    this.Proom = painter(this.roomL.g, S)
    this.zoneG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.doorText = DOORS.map(() => this.add.text(0, 0, '', worldText(S, '#ffffff', 22)).setOrigin(0.5).setDepth(40))
    this.t = 0
    this.startRoom()
  }

  get fdef() { return R.floors[this.floorIdx] }

  startRoom() {
    this.roomIdx++
    const f = this.fdef
    this.isBoss = this.roomIdx > f.rooms
    this.phase = 'fight'
    this.enemies = []; this.shots = []; this.zones = []; this.waves = []; this.spawns = []
    this.doors = null
    this.pillars = []
    const rnd = Math.random
    if (!this.isBoss) {
      for (let k = 0; k < 3 + Math.floor(rnd() * 2); k++) {
        const x = 200 + rnd() * 880, y = 260 + rnd() * 300
        if (Math.abs(x - 640) < 120 && y > 480) continue
        this.pillars.push({ x: x - 32, y: y - 32, w: 64, h: 64 })
      }
    }
    this.players.forEach((p, i) => { p.x = 640 + (this.solo ? 0 : (i ? 40 : -40)); p.y = RM.y1 - 50; p.vx = p.vy = 0; p.down = false; p.hurtT = 1; if (p.hearts <= 0) p.hearts = 1 })
    if (this.isBoss) this.spawnBoss()
    else {
      const n = Math.round(f.enemies[this.roomIdx - 1] * (this.solo ? 0.75 : 1))
      for (let i = 0; i < n; i++) {
        const kind = f.mix[Math.floor(rnd() * f.mix.length)]
        let x, y
        for (let tries = 0; tries < 20; tries++) { x = 160 + rnd() * 960; y = 200 + rnd() * 260; if (!this.inPillar(x, y, 30)) break }
        this.spawns.push({ kind, x, y, t: 0.6 + i * 0.15 })
      }
    }
    this.drawRoom()
    this.hud.setClock(this.isBoss ? `${this.floorIdx + 1}층 보스` : `${this.floorIdx + 1}-${this.roomIdx}`)
    if (this.isBoss) this.hud.popup(null, R.bosses[f.boss].name)
  }

  spawnBoss() {
    const id = this.fdef.boss
    const d = R.bosses[id]
    const hp = d.hp * (this.solo ? 0.7 : 1)
    this.boss = { kind: 'boss', id, x: 640, y: 300, vx: 0, vy: 0, hp, max: hp, r: d.radius, state: 'idle', wait: 1.6, t: 0, step: 0, flash: 0 }
    this.enemies.push(this.boss)
  }

  inPillar(x, y, m = 0) { return this.pillars.some(p => x > p.x - m && x < p.x + p.w + m && y > p.y - m && y < p.y + p.h + m) }

  drawRoom() {
    const g = this.roomL.g
    const P = this.Proom
    g.clear()
    const fl = hex(this.fdef.floor)
    g.fillStyle(C.navy).fillRect(0, 0, 1280, 720)
    // walls
    P.rect(RM.x0 - 34, RM.y0 - 34, RM.x1 - RM.x0 + 68, RM.y1 - RM.y0 + 68, C.slate, { r: 18, shine: true })
    g.fillStyle(fl).fillRect(RM.x0, RM.y0, RM.x1 - RM.x0, RM.y1 - RM.y0)
    g.fillStyle(shade(fl, 0.06))
    for (let x = RM.x0; x < RM.x1; x += 60) for (let y = RM.y0; y < RM.y1; y += 60) if (((x - RM.x0) / 60 + (y - RM.y0) / 60) % 2) g.fillRect(x, y, Math.min(60, RM.x1 - x), Math.min(60, RM.y1 - y))
    for (const d of DOORS) { g.fillStyle(C.ink).fillRect(d.x - 52, RM.y0 - 34, 104, 34) }
    for (const p of this.pillars) P.rect(p.x, p.y, p.w, p.h, C.slate, { r: 8, shine: true })
    this.roomL.commit()
  }

  alive() { return this.players.filter(p => !p.down) }
  addGold(n, x, y) { this.gold += n; this.hud.setScore('team', this.gold); if (x != null) this.fx.text(x, y - 28, `+${n}`, S.c.accent, 22) }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase !== 'done') {
      for (const p of this.players) this.updatePlayer(p, dt)
      for (const s of this.spawns) { s.t -= dt; if (s.t <= 0) { s.done = true; this.spawnEnemy(s.kind, s.x, s.y) } }
      this.spawns = this.spawns.filter(s => !s.done)
      this.updateEnemies(dt)
      this.updateShots(dt)
      this.updateZones(dt)
      if (this.phase === 'fight' && !this.spawns.length && !this.enemies.length) this.roomCleared()
      if (this.phase === 'doors' || this.phase === 'choice') this.checkDoors()
      if (!this.alive().length) this.end('dead')
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  spawnEnemy(kind, x, y) {
    const d = R.enemies[kind]
    this.enemies.push({ kind, x, y, vx: 0, vy: 0, hp: d.hp, r: d.radius, state: 'idle', t: Math.random() * 2, cool: 1 + Math.random(), aimT: 0, flash: 0 })
    this.fx.ring(x, y, { color: C.white, r0: 10, r1: 40 })
  }

  // ---------- players ----------
  updatePlayer(p, dt) {
    if (p.hurtT > 0) p.hurtT -= dt
    if (p.down) {
      const helper = this.players.find(o => o !== p && !o.down && Math.hypot(o.x - p.x, o.y - p.y) < 60)
      p.revive = helper ? p.revive + dt : Math.max(0, p.revive - dt)
      if (p.revive >= PL.revive) { p.down = false; p.hearts = 2; p.hurtT = 1.2; p.revive = 0; sfx.join(); this.fx.ring(p.x, p.y, { color: C.white, r0: 10, r1: 60 }) }
      return
    }
    const s = p.slot
    if (p.dashCool > 0) p.dashCool -= dt
    if (p.comboT > 0) p.comboT -= dt
    if (p.swingT > 0) p.swingT -= dt
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    if (l) { ix /= l; iy /= l; if (p.swingT <= 0) p.face = [ix, iy] }
    if (input.wasPressed(s, 'special') && p.dashCool <= 0) {
      const d = l ? [ix, iy] : p.face
      p.dashT = PL.dashTime; p.dashCool = PL.dashCool
      p.vx = d[0] * PL.dash; p.vy = d[1] * PL.dash
      p.dashHit = new Set()
      sfx.card()
      this.fx.burst(p.x, p.y, { n: 6, color: C.white, speed: [40, 120], size: [4, 7] })
    }
    if (input.wasPressed(s, 'action') && p.swingT <= 0.08) this.swing(p)
    if (p.dashT > 0) {
      p.dashT -= dt
      if (p.boons.dashhit) for (const e of this.enemies) if (!p.dashHit.has(e) && Math.hypot(e.x - p.x, e.y - p.y) < e.r + PL.radius + 6) { p.dashHit.add(e); this.hitEnemy(e, p, PL.damage + (p.boons.power || 0), p.face) }
    } else {
      const sp = PL.speed * (1 + 0.15 * (p.boons.swift || 0)) * (p.swingT > 0 ? 0.45 : 1)
      p.vx = approach(p.vx, ix * sp, 16, dt)
      p.vy = approach(p.vy, iy * sp, 16, dt)
    }
    p.x += p.vx * dt
    p.y += p.vy * dt
    this.keepIn(p, PL.radius)
  }

  keepIn(o, r) {
    const doorOpen = this.phase === 'doors' || this.phase === 'choice'
    const inDoor = doorOpen && DOORS.some(d => Math.abs(o.x - d.x) < 50)
    o.x = Phaser.Math.Clamp(o.x, RM.x0 + r, RM.x1 - r)
    o.y = Phaser.Math.Clamp(o.y, inDoor ? RM.y0 - 30 : RM.y0 + r, RM.y1 - r)
    for (const pl of this.pillars) {
      const nx = Phaser.Math.Clamp(o.x, pl.x, pl.x + pl.w), ny = Phaser.Math.Clamp(o.y, pl.y, pl.y + pl.h)
      const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy)
      if (d < r && d > 0) { o.x = nx + dx / d * r; o.y = ny + dy / d * r; return true }
    }
    return false
  }

  swing(p) {
    p.combo = p.comboT > 0 ? (p.combo % 3) + 1 : 1
    p.comboT = PL.comboReset
    p.swingT = PL.combo
    const big = p.combo === 3
    const reach = PL.reach * (1 + 0.25 * (p.boons.wide || 0)) * (big ? 1.3 : 1)
    const arc = PL.arc * (big ? 1.3 : 1)
    const fa = Math.atan2(p.face[1], p.face[0])
    p.swing = { a: fa, reach, arc, t: 0.14, big, dir: p.combo === 2 ? -1 : 1 }
    p.vx += p.face[0] * 120; p.vy += p.face[1] * 120
    sfx.shoot()
    const dmg = (PL.damage + (p.boons.power || 0)) * (big ? 2 : 1)
    for (const e of this.enemies) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy)
      if (d > reach + e.r) continue
      if (Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - fa)) > arc / 2 + e.r / Math.max(d, 1)) continue
      this.hitEnemy(e, p, dmg, p.face, big)
    }
    if (big && p.boons.wave) this.shots.push({ x: p.x + p.face[0] * 30, y: p.y + p.face[1] * 30, vx: p.face[0] * 620, vy: p.face[1] * 620, r: 20, life: 0.8, from: p, dmg: dmg, wave: true, hit: new Set() })
  }

  hitEnemy(e, p, dmg, dir, big) {
    if (e.dead) return
    e.hp -= dmg
    e.flash = 0.08
    const kb = e.kind === 'boss' ? 60 : big ? 420 : 220
    e.vx += dir[0] * kb; e.vy += dir[1] * kb
    if (e.state === 'charge') { e.state = 'stun'; e.t = 0.6 }
    this.fx.hitstop(big ? 0.07 : 0.035)
    this.fx.burst(e.x, e.y, { n: big ? 12 : 6, color: [C.white, pcol(p.slot)], shape: 'square', speed: [100, 260], size: [3, 7] })
    if (big) this.fx.shake(90, 0.005)
    sfx.hit()
    if (p.boons.spark) {
      const other = this.enemies.filter(o => o !== e && !o.dead).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0]
      if (other && Math.hypot(other.x - e.x, other.y - e.y) < 220) {
        other.hp -= p.boons.spark
        other.flash = 0.08
        this.sparkLine = { x1: e.x, y1: e.y, x2: other.x, y2: other.y, t: 0.12 }
        if (other.hp <= 0) this.killEnemy(other, p)
      }
    }
    if (e.hp <= 0) this.killEnemy(e, p)
  }

  killEnemy(e, p) {
    if (e.dead) return
    e.dead = true
    const gold = e.kind === 'boss' ? R.bosses[e.id].gold : R.enemies[e.kind].gold
    this.addGold(gold, e.x, e.y)
    this.fx.burst(e.x, e.y, { n: e.kind === 'boss' ? 40 : 14, color: [this.enemyColor(e), C.white, C.yellow], speed: [100, 320], size: [4, 10] })
    if (e.kind === 'boss') { this.fx.ring(e.x, e.y, { color: C.yellow, r0: 20, r1: 220, width: 14, life: 0.7 }); this.fx.slowmo(0.3, 1); this.zones = []; this.shots = this.shots.filter(s => s.from) }
    if (p) {
      p.kills++
      if (p.boons.vamp && p.kills % 10 === 0) { p.hearts = Math.min(p.max, p.hearts + p.boons.vamp); this.fx.text(p.x, p.y - 40, '♥', S.c.red, 28) }
    }
    this.enemies = this.enemies.filter(o => !o.dead)
    if (e === this.boss) this.boss = null
  }

  hurt(p, n = 1) {
    if (p.down || p.dashT > 0 || p.hurtT > 0 || this.phase === 'done') return
    p.hearts -= n
    p.hurtT = PL.hurtSafe
    sfx.hit()
    this.fx.shake(140, 0.008)
    this.fx.hitstop(0.05)
    this.fx.burst(p.x, p.y, { n: 10, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 7] })
    if (p.hearts <= 0) { p.down = true; p.revive = 0; sfx.fall() }
  }

  // ---------- enemies ----------
  updateEnemies(dt) {
    const a = this.alive()
    for (const e of this.enemies) {
      if (e.flash > 0) e.flash -= dt
      e.t -= dt
      e.vx *= Math.exp(-6 * dt); e.vy *= Math.exp(-6 * dt)
      const tg = a.length ? a.reduce((b, p) => Math.hypot(p.x - e.x, p.y - e.y) < Math.hypot(b.x - e.x, b.y - e.y) ? p : b) : null
      if (!tg) continue
      const dx = tg.x - e.x, dy = tg.y - e.y, d = Math.hypot(dx, dy) || 1
      if (e.kind === 'boss') { this.updateBoss(e, tg, dt); continue }
      if (e.kind === 'slime') {
        if (e.t <= 0) { e.t = 0.9; e.vx += dx / d * 260; e.vy += dy / d * 260; e.hop = 1 }
        e.hop = approach(e.hop || 0, 0, 5, dt)
      } else if (e.kind === 'archer') {
        const want = d > R.enemies.archer.range ? 1 : d < 200 ? -1 : 0
        e.vx = approach(e.vx, dx / d * want * 90, 4, dt); e.vy = approach(e.vy, dy / d * want * 90, 4, dt)
        if (e.aimT > 0) { e.aimT -= dt; if (e.aimT <= 0) { this.shots.push({ x: e.x, y: e.y, vx: Math.cos(e.aim) * 440, vy: Math.sin(e.aim) * 440, r: 7, life: 2, arrow: true }); e.cool = R.enemies.archer.every; sfx.card() } } else { e.aim = Math.atan2(dy, dx); e.cool -= dt; if (e.cool <= 0) e.aimT = R.enemies.archer.aim }
      } else if (e.kind === 'boar') {
        if (e.state === 'idle') { e.vx = approach(e.vx, dx / d * 70, 3, dt); e.vy = approach(e.vy, dy / d * 70, 3, dt); if (e.t <= 0 && d < 520) { e.state = 'wind'; e.t = R.enemies.boar.wind; e.aim = Math.atan2(dy, dx) } } else if (e.state === 'wind') { if (Math.random() < dt * 30) this.fx.burst(e.x, e.y + 14, { n: 1, color: C.white, speed: [20, 60], size: [3, 6] }); if (e.t <= 0) { e.state = 'charge'; e.t = 1.4 } } else if (e.state === 'charge') { e.vx = Math.cos(e.aim) * R.enemies.boar.charge; e.vy = Math.sin(e.aim) * R.enemies.boar.charge; if (e.t <= 0) { e.state = 'idle'; e.t = 1.5 } } else if (e.state === 'stun' && e.t <= 0) { e.state = 'idle'; e.t = 1.2 }
      } else if (e.kind === 'mage') {
        if (e.t <= 0) {
          e.t = R.enemies.mage.every
          this.fx.burst(e.x, e.y, { n: 8, color: C.purple, speed: [60, 160], size: [4, 7] })
          e.x = 180 + Math.random() * 920; e.y = 200 + Math.random() * 260
          const a0 = Math.atan2(tg.y - e.y, tg.x - e.x)
          for (const o of [-0.25, 0, 0.25]) this.shots.push({ x: e.x, y: e.y, vx: Math.cos(a0 + o) * 190, vy: Math.sin(a0 + o) * 190, r: 11, life: 4 })
          sfx.card()
        }
      }
      e.x += e.vx * dt; e.y += e.vy * dt
      const bumped = this.keepIn(e, e.r) || e.x <= RM.x0 + e.r + 1 || e.x >= RM.x1 - e.r - 1 || e.y <= RM.y0 + e.r + 1 || e.y >= RM.y1 - e.r - 1
      if (e.state === 'charge' && bumped) { e.state = 'stun'; e.t = 1; this.fx.shake(100, 0.005); sfx.bump() }
      if ((e.kind === 'slime' || e.state === 'charge') && d < e.r + PL.radius) this.hurt(tg)
    }
    // enemies don't stack
    for (let i = 0; i < this.enemies.length; i++) for (let j = i + 1; j < this.enemies.length; j++) {
      const p = this.enemies[i], q = this.enemies[j]
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = p.r + q.r
      if (d < min && d > 0) { const k = (min - d) / 2; p.x -= dx / d * k; p.y -= dy / d * k; q.x += dx / d * k; q.y += dy / d * k }
    }
  }

  updateBoss(b, tg, dt) {
    b.x += b.vx * dt; b.y += b.vy * dt
    this.keepIn(b, b.r)
    if (b.state === 'idle') {
      const dx = tg.x - b.x, dy = tg.y - b.y, d = Math.hypot(dx, dy) || 1
      b.vx = approach(b.vx, dx / d * 60, 2, dt); b.vy = approach(b.vy, dy / d * 60, 2, dt)
      b.wait -= dt
      if (b.wait <= 0) this.bossAttack(b, tg)
    } else if (b.state === 'charge') {
      b.vx = Math.cos(b.aim) * 640; b.vy = Math.sin(b.aim) * 640
      const atWall = b.x <= RM.x0 + b.r + 2 || b.x >= RM.x1 - b.r - 2 || b.y <= RM.y0 + b.r + 2 || b.y >= RM.y1 - b.r - 2
      for (const p of this.alive()) if (Math.hypot(p.x - b.x, p.y - b.y) < b.r + PL.radius) this.hurt(p)
      if (atWall || (b.t -= dt) <= 0) { b.vx = b.vy = 0; this.fx.shake(150, 0.01); sfx.bump(); b.charges--; if (b.charges > 0) { b.state = 'wind'; b.t = 0.5; b.aim = Math.atan2(tg.y - b.y, tg.x - b.x) } else { b.state = 'idle'; b.wait = 1.2 } }
    } else if (b.state === 'wind') {
      b.vx *= 0.8; b.vy *= 0.8
      if ((b.t -= dt) <= 0) { b.state = 'charge'; b.t = 1.6 }
    } else if (b.state === 'spin') {
      const dx = tg.x - b.x, dy = tg.y - b.y, d = Math.hypot(dx, dy) || 1
      b.vx = dx / d * 110; b.vy = dy / d * 110
      for (const p of this.alive()) if (Math.hypot(p.x - b.x, p.y - b.y) < 120) this.hurt(p)
      if ((b.t -= dt) <= 0) { b.state = 'idle'; b.wait = 1.2 }
    } else if (b.state === 'wait') {
      b.vx *= 0.9; b.vy *= 0.9
      if ((b.t -= dt) <= 0) { b.state = 'idle'; b.wait = 1 }
    }
  }

  bossAttack(b, tg) {
    const steps = { boar: ['charge', 'summon'], mage: ['ring', 'teleport', 'summon', 'ring'], bull: ['slam', 'charge', 'spin', 'slam'] }[b.id]
    const atk = steps[b.step++ % steps.length]
    b.aim = Math.atan2(tg.y - b.y, tg.x - b.x)
    if (atk === 'charge') {
      b.state = 'wind'; b.t = 0.7; b.charges = b.id === 'boar' ? 3 : 1
      this.zones.push({ kind: 'line', x: b.x, y: b.y, a: b.aim, r: b.r, t: 0, tele: 0.7, follow: b })
    } else if (atk === 'summon') {
      const kind = b.id === 'boar' ? 'slime' : 'archer'
      for (const o of [-1, 1]) this.spawns.push({ kind, x: Phaser.Math.Clamp(b.x + o * 140, 120, 1160), y: Phaser.Math.Clamp(b.y + 60, 200, 600), t: 0.6 })
      b.state = 'wait'; b.t = 1
    } else if (atk === 'ring') {
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; this.shots.push({ x: b.x, y: b.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, r: 12, life: 4 }) }
      sfx.boom(); b.state = 'wait'; b.t = 1.2
    } else if (atk === 'teleport') {
      this.fx.burst(b.x, b.y, { n: 16, color: C.purple, speed: [80, 220], size: [5, 9] })
      b.x = 200 + Math.random() * 880; b.y = 220 + Math.random() * 240
      b.state = 'wait'; b.t = 0.6
    } else if (atk === 'slam') {
      this.zones.push({ kind: 'circle', x: b.x, y: b.y, r: 160, t: 0, tele: 0.9 })
      b.state = 'wait'; b.t = 1.2
    } else if (atk === 'spin') {
      this.zones.push({ kind: 'ring', follow: b, r: 120, t: 0, tele: 0.6 })
      b.state = 'wait'; b.t = 0.6
      this.time.delayedCall(600, () => { if (this.boss === b) { b.state = 'spin'; b.t = 1.6 } })
    }
  }

  updateZones(dt) {
    for (const z of this.zones) {
      z.t += dt
      if (z.follow) { z.x = z.follow.x; z.y = z.follow.y }
      if (z.t >= z.tele) {
        z.dead = true
        if (z.kind === 'circle') {
          this.fx.ring(z.x, z.y, { color: C.white, r0: 20, r1: z.r, width: 14 })
          this.fx.burst(z.x, z.y, { n: 20, color: [C.white, C.orange], speed: [120, 320], size: [5, 10] })
          this.fx.shake(200, 0.012); sfx.boom()
          for (const p of this.alive()) if (Math.hypot(p.x - z.x, p.y - z.y) < z.r) this.hurt(p)
        }
      }
    }
    this.zones = this.zones.filter(z => !z.dead)
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (s.x < RM.x0 || s.x > RM.x1 || s.y < RM.y0 || s.y > RM.y1 || (!s.wave && this.inPillar(s.x, s.y))) s.life = 0
      if (s.life <= 0) continue
      if (s.wave) {
        for (const e of this.enemies) if (!s.hit.has(e) && Math.hypot(e.x - s.x, e.y - s.y) < e.r + s.r) { s.hit.add(e); this.hitEnemy(e, s.from, s.dmg, [s.vx / 620, s.vy / 620]) }
      } else for (const p of this.alive()) if (Math.hypot(p.x - s.x, p.y - s.y) < PL.radius + s.r) { this.hurt(p); s.life = 0 }
    }
    this.shots = this.shots.filter(s => s.life > 0)
  }

  // ---------- doors and choices ----------
  roomCleared() {
    const last = this.isBoss
    if (last && this.floorIdx >= R.floors.length - 1) return this.end('victory')
    this.phase = last ? 'choice' : 'doors'
    const opts = last ? ['escape', 'deeper'] : Phaser.Utils.Array.Shuffle(['boon', 'gold', 'heal']).slice(0, 2)
    this.doors = DOORS.map((d, i) => ({ x: d.x, reward: opts[i] }))
    for (const p of this.players) if (p.down) { p.down = false; p.hearts = 1 }
    this.hud.popup(null, last ? '탈출? 더 깊이?' : '방 클리어!')
    sfx.win()
  }

  checkDoors() {
    for (const p of this.alive()) {
      if (p.y > RM.y0 - 10) continue
      const door = this.doors.find(d => Math.abs(p.x - d.x) < 52)
      if (!door) continue
      this.choose(door.reward)
      return
    }
  }

  async choose(reward) {
    this.phase = 'picking'
    if (reward === 'escape') return this.end('escape')
    if (reward === 'deeper') {
      this.deeper = true
      this.floorIdx++
      this.roomIdx = 0
      this.hud.popup(`${this.floorIdx + 1}층`, null)
      sfx.go()
      this.fx.clear()
      return this.startRoom()
    }
    if (reward === 'gold') this.addGold(R.rewards.gold * (this.floorIdx + 1), 640, 300)
    if (reward === 'heal') { for (const p of this.players) p.hearts = Math.min(p.max, p.hearts + R.rewards.heal); sfx.point() }
    if (reward === 'boon') {
      this.picking = true
      for (const p of this.players) {
        const options = Phaser.Utils.Array.Shuffle([...R.boons]).slice(0, 3)
        const i = await pickUpgrade(this.ui, { slot: p.slot, name: p.name, options: options.map(o => ({ name: o.name, desc: o.desc, level: (p.boons[o.id] || 0) + 1 })) })
        const id = options[i].id
        p.boons[id] = (p.boons[id] || 0) + 1
        if (id === 'heart') { p.max++; p.hearts++ }
      }
      this.picking = false
    }
    this.fx.clear()
    this.startRoom()
  }

  end(how) {
    if (this.phase === 'done') return
    this.phase = 'done'
    let gold = this.gold
    let headline, label
    if (how === 'dead') { gold = Math.round(gold * (1 - R.deeperLoss)); headline = '전멸…'; label = `골드 절반 잃음 · ${this.floorIdx + 1}층`; sfx.lose() } else if (how === 'escape') { headline = '탈출!'; label = `${this.floorIdx + 1}층에서 탈출`; sfx.win() } else { gold += R.victoryBonus; headline = '던전 정복!'; label = `보너스 +${R.victoryBonus}`; sfx.win() }
    this.hud.setScore('team', gold)
    this.hud.popup(null, headline)
    this.onEnd({ mode: 'team', headline, scoreLabel: label, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: gold, points: gold })) })
  }

  // ---------- drawing ----------
  enemyColor(e) { return e.kind === 'boss' ? { boar: C.brown, mage: C.purple, bull: C.red }[e.id] : { slime: C.green, archer: 0xf2f0e6, boar: C.brown, mage: C.purple }[e.kind] }

  render() {
    const z = this.zoneG
    z.clear()
    for (const s of this.spawns) { z.lineStyle(4, C.white, 0.6).strokeCircle(s.x, s.y, 30 * (s.t + 0.3)); z.fillStyle(C.white, 0.15).fillCircle(s.x, s.y, 24) }
    for (const zn of this.zones) {
      const k = Math.min(1, zn.t / zn.tele)
      if (zn.kind === 'circle' || zn.kind === 'ring') { z.fillStyle(DANGER, 0.15 + k * 0.2).fillCircle(zn.x, zn.y, zn.r); z.lineStyle(5, DANGER).strokeCircle(zn.x, zn.y, zn.r); z.lineStyle(4, C.white).strokeCircle(zn.x, zn.y, zn.r * k) }
      else if (zn.kind === 'line') { const ex = zn.x + Math.cos(zn.a) * 1400, ey = zn.y + Math.sin(zn.a) * 1400; z.lineStyle(zn.r * 2, DANGER, 0.12 + k * 0.2).lineBetween(zn.x, zn.y, ex, ey); z.lineStyle(4, DANGER).lineBetween(zn.x, zn.y, ex, ey) }
    }
    for (const e of this.enemies) if (e.kind === 'archer' && e.aimT > 0) z.lineStyle(3, DANGER, 0.8).lineBetween(e.x, e.y, e.x + Math.cos(e.aim) * 700, e.y + Math.sin(e.aim) * 700)
    for (const e of this.enemies) if (e.state === 'wind' && e.kind === 'boar') { const ex = e.x + Math.cos(e.aim) * 600, ey = e.y + Math.sin(e.aim) * 600; z.lineStyle(e.r * 2, DANGER, 0.18).lineBetween(e.x, e.y, ex, ey) }
    const g = this.g
    const P = this.P
    g.clear()
    // the doors and their rewards
    this.doorText.forEach(t => t.setVisible(false))
    if (this.doors) this.doors.forEach((d, i) => {
      P.rect(d.x - 50, RM.y0 - 34, 100, 40, d.reward === 'escape' ? C.green : d.reward === 'deeper' ? C.red : C.yellow, { r: 8, shine: true, shadow: false })
      this.doorText[i].setText(REWARD_NAME[d.reward]).setPosition(d.x, RM.y0 + 30 + Math.sin(this.t * 4) * 3).setVisible(true)
      this.drawReward(d.reward, d.x, RM.y0 - 14)
    })
    for (const e of this.enemies) this.drawEnemy(e)
    for (const p of this.players) this.drawPlayer(p)
    for (const s of this.shots) {
      if (s.wave) { g.lineStyle(10, pcol(s.from.slot), 0.8).beginPath().arc(s.x, s.y, s.r, Math.atan2(s.vy, s.vx) - 1, Math.atan2(s.vy, s.vx) + 1).strokePath(); continue }
      if (s.arrow) { P.stick(s.x, s.y, s.x - s.vx * 0.05, s.y - s.vy * 0.05, 5, C.wood, { shadow: false }); continue }
      P.circle(s.x, s.y, s.r, C.purple, { shadow: false, shine: true })
    }
    if (this.sparkLine && (this.sparkLine.t -= 1 / 60) > 0) g.lineStyle(5, C.yellow).lineBetween(this.sparkLine.x1, this.sparkLine.y1, this.sparkLine.x2, this.sparkLine.y2)
    this.fx.draw(g)
    if (this.boss) {
      P.rect(390, 92, 500, 18, C.ink, { r: 7, shadow: false })
      g.fillStyle(DANGER).fillRect(395, 96, 490 * Math.max(0, this.boss.hp / this.boss.max), 10)
    }
  }

  drawReward(r, x, y) {
    const P = this.P
    if (r === 'gold') P.circle(x, y, 10, C.yellow, { shadow: false, shine: true })
    else if (r === 'heal') P.poly([{ x, y: y + 10 }, { x: x - 11, y: y - 2 }, { x: x - 6, y: y - 9 }, { x, y: y - 4 }, { x: x + 6, y: y - 9 }, { x: x + 11, y: y - 2 }], C.red, { shadow: false })
    else if (r === 'boon') P.poly(Array.from({ length: 10 }, (_, i) => { const rr = i % 2 ? 5 : 11, a = -Math.PI / 2 + i * Math.PI / 5; return { x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr } }), C.white, { shadow: false })
  }

  drawEnemy(e) {
    const P = this.P
    const g = this.g
    const col = e.flash > 0 ? C.white : this.enemyColor(e)
    g.fillStyle(0x000000, 0.22).fillEllipse(e.x, e.y + e.r * 0.7, e.r * 2.2, e.r * 0.8)
    if (e.kind === 'slime') { const h = e.hop || 0; P.ellipse(e.x, e.y - h * 8, e.r * 2.2 * (1 - h * 0.15), e.r * 1.8 * (1 + h * 0.2), col, { shadow: false, shine: true }) }
    else if (e.kind === 'archer') { P.rect(e.x - 15, e.y - 18, 30, 36, col, { r: 8, shadow: false, shine: true }); g.lineStyle(4, C.wood).beginPath().arc(e.x + Math.cos(e.aim) * 14, e.y + Math.sin(e.aim) * 14, 14, e.aim - 1.2, e.aim + 1.2).strokePath() }
    else if (e.kind === 'boar' || (e.kind === 'boss' && e.id === 'boar')) {
      const a = Math.atan2(e.vy, e.vx) || e.aim || 0
      P.ellipse(e.x, e.y, e.r * 2.4, e.r * 1.8, col, { shadow: false, shine: true })
      for (const s of [-1, 1]) P.poly([{ x: e.x + Math.cos(a) * e.r * 0.9 + Math.cos(a + s * 1.5) * 8, y: e.y + Math.sin(a) * e.r * 0.9 + Math.sin(a + s * 1.5) * 8 }, { x: e.x + Math.cos(a) * e.r * 1.5 + Math.cos(a + s * 1.2) * 10, y: e.y + Math.sin(a) * e.r * 1.5 + Math.sin(a + s * 1.2) * 10 }, { x: e.x + Math.cos(a) * e.r * 1.0, y: e.y + Math.sin(a) * e.r * 1.0 }], C.white, { shadow: false })
    } else if (e.kind === 'mage' || (e.kind === 'boss' && e.id === 'mage')) {
      P.poly([{ x: e.x, y: e.y - e.r * 1.6 }, { x: e.x + e.r, y: e.y + e.r * 0.6 }, { x: e.x - e.r, y: e.y + e.r * 0.6 }], col, { shadow: false, shine: true })
      P.circle(e.x, e.y + e.r * 0.4, e.r * 0.7, 0xf2f0e6, { shadow: false })
      g.fillStyle(C.cyan).fillCircle(e.x + e.r, e.y - e.r * 0.4, 6 + Math.sin(this.t * 8) * 2)
    } else if (e.kind === 'boss' && e.id === 'bull') {
      P.circle(e.x, e.y, e.r, col, { shadow: false, shine: true })
      for (const s of [-1, 1]) P.poly([{ x: e.x + s * 22, y: e.y - e.r * 0.7 }, { x: e.x + s * 58, y: e.y - e.r - 20 }, { x: e.x + s * 34, y: e.y - e.r * 0.4 }], C.white, { shadow: false })
      if (e.state === 'spin') g.lineStyle(10, C.white, 0.7).strokeCircle(e.x, e.y, 110 + Math.sin(this.t * 30) * 6)
    }
  }

  drawPlayer(p) {
    const P = this.P
    const g = this.g
    const col = p.down ? 0x9aa6c4 : pcol(p.slot)
    g.fillStyle(0x000000, 0.22).fillEllipse(p.x, p.y + 15, 34, 12)
    if (p.hurtT > 0 && !p.down && Math.floor(p.hurtT * 14) % 2) return
    const [fx, fy] = p.face
    // sword: at rest by your side, swung through an arc when attacking
    if (!p.down) {
      let sa = Math.atan2(fy, fx) + 0.9
      if (p.swingT > 0 && p.swing) { const k = 1 - p.swingT / PL.combo; sa = p.swing.a + p.swing.dir * (p.swing.arc / 2 - p.swing.arc * Math.min(1, k * 2)) }
      P.stick(p.x + Math.cos(sa) * 14, p.y + Math.sin(sa) * 14, p.x + Math.cos(sa) * 46, p.y + Math.sin(sa) * 46, 7, 0xe8ecf4, { shadow: false })
      if (p.swingT > PL.combo - 0.14 && p.swing) {
        const sw = p.swing
        g.lineStyle(sw.big ? 14 : 9, C.white, 0.75).beginPath().arc(p.x, p.y, sw.reach * 0.8, sw.a - sw.arc / 2, sw.a + sw.arc / 2).strokePath()
      }
    }
    if (p.slot === 1) P.circle(p.x, p.y, PL.radius, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 21 }, { x: p.x + 20, y: p.y + 14 }, { x: p.x - 20, y: p.y + 14 }], col, { shadow: false, shine: true })
    if (p.down) { g.lineStyle(6, C.white).beginPath().arc(p.x, p.y, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.revive / PL.revive)).strokePath(); return }
    for (let i = 0; i < p.max; i++) { const x = p.x - (p.max - 1) * 6 + i * 12; g.fillStyle(C.ink).fillCircle(x, p.y - 34, 5.5); g.fillStyle(i < p.hearts ? C.red : 0x59627a).fillCircle(x, p.y - 34, 3.5) }
  }
}
