// 아군 사격 탈출작전 (Friendly Fire Extraction, game-options #12).
// Cross a robot-held map, steal the vault, carry it to extraction and hold out for the shuttle.
// Friendly fire is always on; strikes are called with arrow codes.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { StrikePad, strikeTexts } from '../../shared/strikes.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const W = R.world
const PL = R.player
const EN = R.enemy
const ROBOT = 0x6a7088
const SONG = {
  bpm: 132,
  tracks: [
    { notes: 'G2 G2 D3 G2 F2 F2 C3 F2 D#2 D#2 A#2 D#2 F2 F2 C3 D3', vol: 0.16, type: 'triangle' },
    { notes: 'G4 - A#4 - D5 - C5 A#4 A4 - F4 - G4 - - - D5 - F5 - G5 - F5 D5 C5 - A#4 - G4 - - -', vol: 0.045, len: 0.6 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '쏘기·들기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '지원' }] })))
    const scene = new MissionScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.green })
    music(SONG)
    return g
  }
})

class MissionScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('mission')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: 260 + i * 70, y: 850, vx: 0, vy: 0, face: [1, 0], cool: 0, hearts: PL.hearts, down: false, pod: null, hurtT: 0, carry: false, aboard: false }))
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundL = bakedLayer(this, W.w, W.h)
    this.Pg = painter(this.groundL.g, S)
    this.zoneG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.ui2 = this.add.graphics().setDepth(55)
    this.Pui = painter(this.ui2, S)
    this.fx = new Fx(this, S)
    for (const p of this.players) { p.pad = new StrikePad(R.strikes.map(s => ({ ...s }))); p.texts = strikeTexts(this, R.strikes.length, S.c.ink) }
    this.t = 0
    this.left = R.mission
    this.score = 0
    this.phase = 'go'
    this.enemies = []; this.shots = []; this.ebullets = []; this.beacons = []; this.turrets = []; this.shields = []
    this.build()
    this.cameras.main.setBounds(0, 0, W.w, W.h)
    this.cameras.main.centerOn(this.players[0].x, this.players[0].y - 60)
    this.hud.setScore('team', 0)
  }

  build() {
    const rnd = mulberry(Math.floor(Math.random() * 1e9))
    this.outposts = [[900, 420], [1500, 1260], [2080, 520], [2700, 1300]].map(([x, y]) => ({ x, y, hp: EN.outpost.hp, cool: 2, kids: 0, flash: 0 }))
    this.vault = { x: 2720, y: 820, carrier: null, home: true }
    // the vault base: walls with an opening on the left
    this.walls = [
      { x: 2560, y: 640, w: 320, h: 30 }, { x: 2560, y: 980, w: 320, h: 30 }, { x: 2850, y: 640, w: 30, h: 370 },
      { x: 2560, y: 640, w: 30, h: 110 }, { x: 2560, y: 900, w: 30, h: 110 },
      { x: 1180, y: 700, w: 40, h: 300 }, { x: 1780, y: 820, w: 260, h: 40 }, { x: 600, y: 1150, w: 220, h: 40 }
    ]
    this.rocks = []
    const keep = [[260, 850], ...this.outposts.map(o => [o.x, o.y]), [2720, 820]]
    for (let i = 0; i < 34; i++) {
      const x = 140 + rnd() * (W.w - 280), y = 140 + rnd() * (W.h - 280), r = 20 + rnd() * 24
      if (keep.some(([kx, ky]) => Math.hypot(kx - x, ky - y) < 180)) continue
      if (this.walls.some(w => x > w.x - r - 20 && x < w.x + w.w + r + 20 && y > w.y - r - 20 && y < w.y + w.h + r + 20)) continue
      this.rocks.push({ x, y, r })
    }
    // guards at the vault
    for (const [x, y] of [[2640, 760], [2640, 880], [2780, 820]]) this.spawn('trooper', x, y, null)
    const g = this.groundL.g
    const P = this.Pg
    g.clear()
    g.fillStyle(C.green).fillRect(0, 0, W.w, W.h)
    g.fillStyle(0x58b850)
    for (let i = 0; i < 260; i++) g.fillCircle(rnd() * W.w, rnd() * W.h, 10 + rnd() * 30)
    g.fillStyle(0xc9a35a, 0.6)
    for (let i = 0; i < 40; i++) g.fillEllipse(rnd() * W.w, rnd() * W.h, 120 + rnd() * 160, 60 + rnd() * 80)
    g.lineStyle(10, C.ink).strokeRect(4, 4, W.w - 8, W.h - 8)
    // drop zone
    g.lineStyle(6, C.white, 0.8).strokeCircle(260, 850, 90)
    for (const w of this.walls) P.rect(w.x, w.y, w.w, w.h, C.slate, { r: 6, shine: true })
    for (const r of this.rocks) P.circle(r.x, r.y, r.r, C.rock, { shine: true })
    this.groundL.commit()
  }

  spawn(kind, x, y, from) {
    const d = EN[kind]
    this.enemies.push({ kind, x, y, vx: 0, vy: 0, hp: d.hp, r: d.radius, home: { x, y }, from, aim: 0, aimT: 0, cool: 1 + Math.random(), t: Math.random() * 6, alert: false, flash: 0 })
    if (from) from.kids++
  }

  alive() { return this.players.filter(p => !p.down && !p.aboard) }
  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); if (x != null) this.fx.text(x, y - 24, `+${n}`, S.c.accent, 22) }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase !== 'done') {
      this.left -= dt
      if (this.phase !== 'shuttle') this.hud.setClock(clockText(Math.max(0, this.left)), this.left < 30)
      if (this.left <= 0 && !this.emergency) { this.emergency = true; this.hud.popup(null, '지원 끊김!'); sfx.lose() }
      if (this.left < -120) return this.end(false)
      this.updateCamera(dt)
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateVault(dt)
      this.updateEnemies(dt)
      this.updateShots(dt)
      this.updateStrikes(dt)
      if (this.emergency && Math.random() < dt * 0.5 && this.alive().length) { const p = this.alive()[0]; this.spawn('drone', Phaser.Math.Clamp(p.x + (Math.random() - 0.5) * 1200, 40, W.w - 40), Phaser.Math.Clamp(p.y - 500, 40, W.h - 40), null) }
      if (this.emergency && !this.alive().length && this.players.every(p => p.down)) this.end(false)
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateCamera(dt) {
    const a = this.alive()
    const focus = a.length ? a : this.players
    const mx = focus.reduce((s, p) => s + (p.down && p.pod ? p.pod.x : p.x), 0) / focus.length
    const my = focus.reduce((s, p) => s + (p.down && p.pod ? p.pod.y : p.y), 0) / focus.length
    const cam = this.cameras.main
    cam.scrollX = approach(cam.scrollX, mx - 640, 5, dt)
    cam.scrollY = approach(cam.scrollY, my - 410, 5, dt)
  }

  updatePlayer(p, dt) {
    if (p.hurtT > 0) p.hurtT -= dt
    if (p.aboard) return
    const s = p.slot
    const cam = this.cameras.main
    if (p.down) {
      if (!p.pod) return
      p.pod.t -= dt
      const ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      const iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      p.pod.x = Phaser.Math.Clamp(p.pod.x + ix * 320 * dt, cam.scrollX + 60, cam.scrollX + 1220)
      p.pod.y = Phaser.Math.Clamp(p.pod.y + iy * 320 * dt, cam.scrollY + 160, cam.scrollY + 680)
      if (p.pod.t <= 0) this.podLands(p)
      return
    }
    const call = this.emergency ? null : p.pad.update(s, dt)
    if (call) this.throwBeacon(p, call)
    let ix = 0, iy = 0
    const v = this.vault
    const near = !v.carrier && Math.hypot(v.x - p.x, v.y - p.y) < 56
    const pressed = input.wasPressed(s, 'action')
    if (pressed && p.carry) { p.carry = false; v.carrier = null; v.x = p.x + p.face[0] * 30; v.y = p.y + p.face[1] * 30; sfx.bump() }
    else if (pressed && near && !p.pad.open) { p.carry = true; v.carrier = p; this.pickedUp(); sfx.card() }
    const firing = !p.carry && input.isDown(s, 'action') && !p.pad.open && !near
    if (!p.pad.open) {
      ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; if (!firing) p.face = [ix, iy] }
    }
    const sp = PL.speed * (p.carry ? PL.carrySpeed : 1)
    p.vx = approach(p.vx, ix * sp, 14, dt)
    p.vy = approach(p.vy, iy * sp, 14, dt)
    p.x += p.vx * dt
    p.y += p.vy * dt
    this.collide(p, PL.radius)
    // stay on screen together
    p.x = Phaser.Math.Clamp(p.x, Math.max(30, cam.scrollX + 30), Math.min(W.w - 30, cam.scrollX + 1250))
    p.y = Phaser.Math.Clamp(p.y, Math.max(30, cam.scrollY + 140), Math.min(W.h - 30, cam.scrollY + 700))
    p.cool -= dt
    if (firing && p.cool <= 0) {
      p.cool = PL.cooldown
      this.shots.push({ x: p.x + p.face[0] * 24, y: p.y + p.face[1] * 24, vx: p.face[0] * PL.bullet, vy: p.face[1] * PL.bullet, from: p, life: 0.8 })
      sfx.shoot()
    }
  }

  collide(o, r) {
    for (const w of this.walls) {
      const nx = Phaser.Math.Clamp(o.x, w.x, w.x + w.w), ny = Phaser.Math.Clamp(o.y, w.y, w.y + w.h)
      const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy)
      if (d < r && d > 0) { o.x = nx + dx / d * r; o.y = ny + dy / d * r }
    }
    for (const k of this.rocks) {
      const dx = o.x - k.x, dy = o.y - k.y, d = Math.hypot(dx, dy), min = k.r + r
      if (d < min && d > 0) { o.x = k.x + dx / d * min; o.y = k.y + dy / d * min }
    }
    for (const op of this.outposts) {
      if (op.hp <= 0) continue
      const dx = o.x - op.x, dy = o.y - op.y, d = Math.hypot(dx, dy), min = 50 + r
      if (d < min && d > 0) { o.x = op.x + dx / d * min; o.y = op.y + dy / d * min }
    }
  }

  blocked(x, y) {
    return this.walls.some(w => x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h) || this.rocks.some(k => Math.hypot(x - k.x, y - k.y) < k.r)
  }

  pickedUp() {
    if (this.extract) return
    const spots = [[300, 260], [300, 1450], [1500, 160], [1100, 1500]]
    const [x, y] = spots[Math.floor(Math.random() * spots.length)]
    this.extract = { x, y, r: 130, call: 0 }
    this.phase = 'carry'
    this.hud.popup(null, '탈출 지점 표시!')
    sfx.go()
  }

  updateVault(dt) {
    const v = this.vault
    if (v.carrier) { v.x = v.carrier.x; v.y = v.carrier.y - 8; if (v.carrier.down) { v.carrier.carry = false; v.carrier = null } }
    const ex = this.extract
    if (!ex) return
    const inZone = (x, y) => Math.hypot(x - ex.x, y - ex.y) < ex.r
    if (this.phase === 'carry') {
      // the vault and a player in the zone: the shuttle is called
      if (inZone(v.x, v.y) && this.alive().some(p => inZone(p.x, p.y))) {
        ex.call += dt
        if (ex.call >= R.callTime) { this.phase = 'shuttle'; this.shuttleT = R.shuttle; this.hud.popup(null, '탈출선 호출!'); sfx.go() }
      } else ex.call = Math.max(0, ex.call - dt)
    } else if (this.phase === 'shuttle') {
      this.shuttleT -= dt
      this.hud.setClock(clockText(this.shuttleT), this.shuttleT < 6)
      if (Math.random() < dt * 0.8) { const a = Math.random() * 6.28; this.spawn('drone', Phaser.Math.Clamp(ex.x + Math.cos(a) * 650, 40, W.w - 40), Phaser.Math.Clamp(ex.y + Math.sin(a) * 650, 40, W.h - 40), null) }
      if (this.shuttleT <= 0) {
        for (const p of this.alive()) if (inZone(p.x, p.y)) p.aboard = true
        this.vaultOut = inZone(v.x, v.y)
        this.end(true)
      }
    }
  }

  // ---------- strikes ----------
  throwBeacon(p, call) {
    const x = p.x + p.face[0] * 170, y = p.y + p.face[1] * 170
    const delay = call.id === 'air' ? 1.8 : 1.1
    this.beacons.push({ id: call.id, x, y, t: delay, max: delay })
    if (call.wrong) this.fx.text(p.x, p.y - 40, '앗, 틀렸다!', S.c.white, 22)
  }

  updateStrikes(dt) {
    for (const b of this.beacons) {
      b.t -= dt
      if (b.t > 0) continue
      b.done = true
      if (b.id === 'air') for (let i = 0; i < 3; i++) this.time.delayedCall(i * 160, () => this.blast(b.x + Math.cos(i * 2.1) * 50, b.y + Math.sin(i * 2.1) * 50, 110, 8))
      else if (b.id === 'turret') { this.turrets.push({ x: b.x, y: b.y, a: 0, cool: 0, life: 15 }); sfx.bump() }
      else if (b.id === 'supply') { for (const p of this.alive()) if (Math.hypot(p.x - b.x, p.y - b.y) < 150) p.hearts = Math.min(PL.hearts, p.hearts + 2); this.fx.ring(b.x, b.y, { color: C.green, r0: 10, r1: 150, width: 10 }); sfx.point() }
      else if (b.id === 'shield') { this.shields.push({ x: b.x, y: b.y, r: 120, life: 10 }); sfx.select() }
    }
    this.beacons = this.beacons.filter(b => !b.done)
    for (const t of this.turrets) {
      t.life -= dt; t.cool -= dt
      const tg = this.enemies.reduce((best, e) => { const d = Math.hypot(e.x - t.x, e.y - t.y); return d < 420 && (!best || d < best.d) ? { e, d } : best }, null)
      if (tg) {
        t.a += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(Math.atan2(tg.e.y - t.y, tg.e.x - t.x) - t.a), -6 * dt, 6 * dt)
        if (t.cool <= 0) { t.cool = 0.16; this.shots.push({ x: t.x + Math.cos(t.a) * 26, y: t.y + Math.sin(t.a) * 26, vx: Math.cos(t.a) * 780, vy: Math.sin(t.a) * 780, from: null, life: 0.6 }); sfx.shoot() }
      }
    }
    this.turrets = this.turrets.filter(t => t.life > 0)
    for (const s of this.shields) s.life -= dt
    this.shields = this.shields.filter(s => s.life > 0)
  }

  blast(x, y, r, dmg) {
    this.fx.ring(x, y, { color: C.yellow, r0: 10, r1: r, width: 16, life: 0.35 })
    this.fx.burst(x, y, { n: 18, color: [C.yellow, C.orange, C.red, C.white], speed: [120, 340], size: [5, 11] })
    this.fx.shake(160, 0.01)
    sfx.boom()
    for (const e of this.enemies) if (Math.hypot(e.x - x, e.y - y) < r + e.r) this.damage(e, dmg)
    for (const op of this.outposts) if (op.hp > 0 && Math.hypot(op.x - x, op.y - y) < r + 50) this.hitOutpost(op, dmg)
    for (const p of this.alive()) if (Math.hypot(p.x - x, p.y - y) < r) this.hurtPlayer(p, 2)
  }

  // ---------- players hurt / pods ----------
  hurtPlayer(p, n = 1) {
    if (p.down || p.hurtT > 0 || p.aboard || this.phase === 'done') return
    p.hearts -= n
    p.hurtT = PL.hurtSafe
    sfx.hit()
    this.fx.shake(140, 0.007)
    this.fx.burst(p.x, p.y, { n: 10, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 7] })
    if (p.hearts <= 0) {
      p.down = true
      if (p.carry) { p.carry = false; this.vault.carrier = null }
      p.pod = this.emergency ? null : { x: p.x, y: p.y, t: this.solo ? 1.5 : PL.podAim }
      this.fx.burst(p.x, p.y, { n: 18, color: [pcol(p.slot), C.ink], shape: 'square', speed: [100, 280], size: [5, 9] })
      sfx.fall()
    }
  }

  podLands(p) {
    const pod = p.pod
    p.down = false
    p.x = pod.x; p.y = pod.y
    p.hearts = PL.hearts
    p.hurtT = PL.hurtSafe
    p.pod = null
    this.blast(pod.x, pod.y, 70, 6)
  }

  // ---------- enemies ----------
  updateEnemies(dt) {
    const a = this.alive()
    for (const op of this.outposts) {
      if (op.hp <= 0) continue
      if (op.flash > 0) op.flash -= dt
      const near = a.some(p => Math.hypot(p.x - op.x, p.y - op.y) < EN.outpost.wake)
      if (!near) continue
      op.cool -= dt
      const max = Math.round(EN.outpost.max * (this.solo ? R.soloFactor : 1))
      if (op.cool <= 0 && op.kids < max) { op.cool = EN.outpost.every; this.spawn(Math.random() < 0.3 ? 'drone' : 'trooper', op.x + 60, op.y + 20, op); this.fx.ring(op.x, op.y, { color: C.red, r0: 20, r1: 70 }) }
    }
    for (const e of this.enemies) {
      e.t += dt
      if (e.flash > 0) e.flash -= dt
      const target = a.length ? a.reduce((b, p) => Math.hypot(p.x - e.x, p.y - e.y) < Math.hypot(b.x - e.x, b.y - e.y) ? p : b) : null
      const d = target ? Math.hypot(target.x - e.x, target.y - e.y) : 1e9
      if (e.kind === 'drone') {
        if (!target || d > 900) continue
        const dx = target.x - e.x, dy = target.y - e.y
        e.vx = approach(e.vx, dx / d * EN.drone.speed, 3, dt)
        e.vy = approach(e.vy, dy / d * EN.drone.speed, 3, dt)
        e.x += e.vx * dt; e.y += e.vy * dt
        if (d < e.r + PL.radius) { this.hurtPlayer(target); this.damage(e, 99) }
        continue
      }
      const T = EN.trooper
      if (target && d < T.sight) e.alert = true
      let mx = 0, my = 0
      if (e.alert && target) {
        const dx = target.x - e.x, dy = target.y - e.y
        if (d > T.range) { mx = dx / d; my = dy / d } else if (d < T.range * 0.6) { mx = -dx / d; my = -dy / d }
        // aim with a red laser first, then fire
        if (e.aimT > 0) {
          e.aimT -= dt
          if (e.aimT <= 0) {
            this.ebullets.push({ x: e.x + Math.cos(e.aim) * 22, y: e.y + Math.sin(e.aim) * 22, vx: Math.cos(e.aim) * T.bullet, vy: Math.sin(e.aim) * T.bullet, life: 2 })
            e.cool = T.every
            sfx.card()
          }
        } else {
          e.aim = Math.atan2(dy, dx)
          e.cool -= dt
          if (e.cool <= 0 && d < T.range + 120) e.aimT = T.aim
        }
      } else {
        mx = Math.cos(e.t * 0.6 + e.home.x) * 0.3; my = Math.sin(e.t * 0.5 + e.home.y) * 0.3
      }
      if (e.aimT > 0) { mx = 0; my = 0 }
      e.vx = approach(e.vx, mx * T.speed, 6, dt)
      e.vy = approach(e.vy, my * T.speed, 6, dt)
      e.x += e.vx * dt; e.y += e.vy * dt
      this.collide(e, e.r)
    }
  }

  damage(e, n) {
    e.hp -= n
    e.flash = 0.08
    e.alert = true
    if (e.hp > 0 || e.dead) return
    e.dead = true
    if (e.from) e.from.kids--
    this.addScore(EN[e.kind].score, e.x, e.y)
    this.fx.burst(e.x, e.y, { n: 12, color: [ROBOT, C.red, C.yellow], shape: 'square', speed: [80, 260], size: [3, 8] })
    sfx.hit()
  }

  hitOutpost(op, n) {
    op.hp -= n
    op.flash = 0.08
    if (op.hp > 0) return
    this.addScore(EN.outpost.score, op.x, op.y)
    this.fx.ring(op.x, op.y, { color: C.white, r0: 20, r1: 160, width: 14 })
    this.fx.burst(op.x, op.y, { n: 30, color: [ROBOT, C.red, C.yellow, C.ink], shape: 'square', speed: [120, 380], size: [6, 12] })
    this.fx.shake(220, 0.012)
    sfx.boom()
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (this.blocked(s.x, s.y)) s.life = 0
      if (s.life <= 0) continue
      for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < e.r + 4) { this.damage(e, 1); s.life = 0; break }
      if (s.life <= 0) continue
      for (const op of this.outposts) if (op.hp > 0 && Math.hypot(op.x - s.x, op.y - s.y) < 50) { this.hitOutpost(op, 1); s.life = 0; break }
      if (s.life <= 0) continue
      for (const p of this.alive()) {
        if (p === s.from) continue
        if (Math.hypot(p.x - s.x, p.y - s.y) < PL.radius + 3) { this.hurtPlayer(p); s.life = 0; this.fx.text(p.x, p.y - 40, '아군 사격!', S.c.white, 20); break }
      }
    }
    this.shots = this.shots.filter(s => s.life > 0)
    this.enemies = this.enemies.filter(e => !e.dead)
    for (const b of this.ebullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt
      if (this.blocked(b.x, b.y)) b.life = 0
      if (this.shields.some(sh => Math.hypot(b.x - sh.x, b.y - sh.y) < sh.r)) { b.life = 0; this.fx.burst(b.x, b.y, { n: 3, color: C.cyan, speed: [40, 100], size: [3, 5] }) }
      for (const p of this.alive()) if (b.life > 0 && Math.hypot(p.x - b.x, p.y - b.y) < PL.radius + 7) { this.hurtPlayer(p); b.life = 0 }
    }
    this.ebullets = this.ebullets.filter(b => b.life > 0)
  }

  end(won) {
    if (this.phase === 'done') return
    this.phase = 'done'
    const aboard = this.players.filter(p => p.aboard)
    if (won) {
      if (this.vaultOut) this.score += R.score.vault
      this.score += aboard.length * R.score.aboard
      this.hud.setScore('team', this.score)
      this.hud.popup(this.vaultOut ? `+${R.score.vault}` : null, this.vaultOut ? '금고 탈취!' : '탈출!')
      sfx.win()
    } else { this.hud.popup(null, '작전 실패…'); sfx.lose() }
    this.onEnd({
      mode: 'team', headline: won ? (this.vaultOut ? '작전 성공!' : '탈출!') : '작전 실패…',
      scoreLabel: won ? `탈출 ${aboard.length}/${this.players.length}${this.vaultOut ? ' · 금고' : ''}` : `기지 ${this.outposts.filter(o => o.hp <= 0).length}/${this.outposts.length} 파괴`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.score, points: !won || p.aboard ? this.score : Math.round(this.score * 0.6) }))
    })
  }

  // ---------- drawing ----------
  render() {
    const z = this.zoneG
    z.clear()
    const ex = this.extract
    if (ex) {
      z.fillStyle(C.yellow, 0.18 + Math.sin(this.t * 4) * 0.06).fillCircle(ex.x, ex.y, ex.r)
      z.lineStyle(6, C.yellow).strokeCircle(ex.x, ex.y, ex.r)
      if (ex.call > 0 && this.phase === 'carry') z.lineStyle(10, C.white).beginPath().arc(ex.x, ex.y, ex.r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (ex.call / R.callTime)).strokePath()
    }
    for (const b of this.beacons) {
      const k = 1 - b.t / b.max
      const col = b.id === 'supply' ? C.green : b.id === 'shield' ? C.cyan : C.red
      const r = b.id === 'air' ? 150 : 70
      z.fillStyle(col, 0.12 + k * 0.18).fillCircle(b.x, b.y, r)
      z.lineStyle(4, col).strokeCircle(b.x, b.y, r)
    }
    for (const p of this.players) if (p.down && p.pod) { z.lineStyle(5, pcol(p.slot)).strokeCircle(p.pod.x, p.pod.y, 70 - (1 - p.pod.t / PL.podAim) * 30); z.fillStyle(pcol(p.slot), 0.2).fillCircle(p.pod.x, p.pod.y, 70) }
    for (const sh of this.shields) { z.fillStyle(C.cyan, 0.18).fillCircle(sh.x, sh.y, sh.r); z.lineStyle(5, C.cyan, 0.8).strokeCircle(sh.x, sh.y, sh.r) }
    const g = this.g
    const P = this.P
    g.clear()
    for (const op of this.outposts) this.drawOutpost(op)
    if (!this.vault.carrier) this.drawVault(this.vault.x, this.vault.y)
    for (const t of this.turrets) { P.rect(t.x - 18, t.y - 18, 36, 36, 0x9aa6c4, { r: 8 }); P.stick(t.x, t.y, t.x + Math.cos(t.a) * 28, t.y + Math.sin(t.a) * 28, 9, C.ink, { shadow: false }) }
    for (const e of this.enemies) this.drawEnemy(e)
    for (const p of this.players) this.drawPlayer(p)
    for (const s of this.shots) { g.fillStyle(C.ink).fillCircle(s.x, s.y, 6); g.fillStyle(s.from ? pcol(s.from.slot) : C.white).fillCircle(s.x, s.y, 3.5) }
    for (const b of this.ebullets) P.circle(b.x, b.y, 7, C.red, { shadow: false, shine: true })
    if (this.phase === 'shuttle' && ex) {
      const k = Math.max(0, this.shuttleT / R.shuttle)
      g.fillStyle(0x000000, 0.25).fillEllipse(ex.x, ex.y + 30, 160 * (1 - k * 0.6), 40 * (1 - k * 0.6))
      if (this.shuttleT < 3) P.rect(ex.x - 70, ex.y - 50 - this.shuttleT * 80, 140, 100, C.white, { r: 40, shine: true })
    }
    // an arrow at the screen edge pointing to the next goal
    this.drawPointer()
    this.fx.draw(g)
    this.ui2.clear()
    for (const p of this.players) p.pad.draw(this.ui2, this.Pui, p.texts, p.x, p.y, C)
  }

  drawPointer() {
    const goal = this.extract && (this.vault.carrier || Math.hypot(this.vault.x - this.extract.x, this.vault.y - this.extract.y) < this.extract.r) ? this.extract : this.vault
    const cam = this.cameras.main
    const cx = cam.scrollX + 640, cy = cam.scrollY + 420
    const dx = goal.x - cx, dy = goal.y - cy
    if (Math.abs(dx) < 560 && Math.abs(dy) < 250) return
    const a = Math.atan2(dy, dx)
    const k = Math.min(560 / Math.abs(Math.cos(a) || 1e-6), 250 / Math.abs(Math.sin(a) || 1e-6))
    const x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k
    const pts = [{ x: x + Math.cos(a) * 26, y: y + Math.sin(a) * 26 }, { x: x + Math.cos(a + 2.4) * 22, y: y + Math.sin(a + 2.4) * 22 }, { x: x + Math.cos(a - 2.4) * 22, y: y + Math.sin(a - 2.4) * 22 }]
    this.P.poly(pts, goal === this.vault ? C.yellow : C.white, { shadow: false })
  }

  drawVault(x, y) {
    const P = this.P
    P.rect(x - 24, y - 20, 48, 40, C.yellow, { r: 8, shine: true })
    this.g.fillStyle(C.ink).fillCircle(x, y, 8)
    this.g.lineStyle(3, C.white).strokeCircle(x, y, 13)
  }

  drawOutpost(op) {
    const P = this.P
    const g = this.g
    if (op.hp <= 0) { g.fillStyle(0x3a3f4f).fillCircle(op.x, op.y, 46); return }
    P.rect(op.x - 50, op.y - 50, 100, 100, op.flash > 0 ? C.white : ROBOT, { r: 14, shine: true })
    g.fillStyle(C.red).fillCircle(op.x, op.y - 10, 12 + Math.sin(this.t * 5) * 2)
    g.fillStyle(C.ink).fillRect(op.x - 30, op.y + 18, 60, 10)
    g.fillStyle(C.red).fillRect(op.x - 28, op.y + 20, 56 * (op.hp / EN.outpost.hp), 6)
  }

  drawEnemy(e) {
    const P = this.P
    const g = this.g
    const col = e.flash > 0 ? C.white : ROBOT
    if (e.kind === 'drone') {
      const s = 1 + Math.sin(e.t * 20) * 0.08
      P.poly([{ x: e.x, y: e.y - 15 * s }, { x: e.x + 15 * s, y: e.y }, { x: e.x, y: e.y + 15 * s }, { x: e.x - 15 * s, y: e.y }], col, { shine: true })
      g.fillStyle(C.red).fillCircle(e.x, e.y, 4)
      return
    }
    if (e.aimT > 0) g.lineStyle(3, C.red, 0.85).lineBetween(e.x, e.y, e.x + Math.cos(e.aim) * 700, e.y + Math.sin(e.aim) * 700)
    P.stick(e.x, e.y, e.x + Math.cos(e.aim) * 26, e.y + Math.sin(e.aim) * 26, 8, C.ink, { shadow: false })
    P.rect(e.x - 16, e.y - 16, 32, 32, col, { r: 8, shine: true })
    g.fillStyle(C.red).fillRect(e.x - 9 + Math.cos(e.aim) * 4, e.y - 4 + Math.sin(e.aim) * 4, 18, 6)
  }

  drawPlayer(p) {
    if (p.aboard || p.down) return
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    const [fx, fy] = p.face
    if (!p.carry) g.lineStyle(3, col, 0.35).lineBetween(p.x + fx * 26, p.y + fy * 26, p.x + fx * 320, p.y + fy * 320)
    g.fillStyle(0x000000, 0.22).fillEllipse(p.x, p.y + 15, 34, 12)
    if (p.hurtT > 0 && Math.floor(p.hurtT * 14) % 2) return
    if (!p.carry) P.stick(p.x, p.y, p.x + fx * 28, p.y + fy * 28, 9, C.ink, { shadow: false, outline: false })
    if (p.slot === 1) P.circle(p.x, p.y, PL.radius, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 21 }, { x: p.x + 20, y: p.y + 14 }, { x: p.x - 20, y: p.y + 14 }], col, { shadow: false, shine: true })
    if (p.carry) this.drawVault(p.x, p.y - 36)
    for (let i = 0; i < PL.hearts; i++) { const x = p.x - (PL.hearts - 1) * 6 + i * 12; g.fillStyle(C.ink).fillCircle(x, p.y - (p.carry ? 66 : 32), 5.5); g.fillStyle(i < p.hearts ? C.red : 0x59627a).fillCircle(x, p.y - (p.carry ? 66 : 32), 3.5) }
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
