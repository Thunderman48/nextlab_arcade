// 드릴을 지켜라 (Hold the Drill, game-options #5).
// Defend the drill through 8 waves of bugs, call strikes with arrow codes, then run for the shuttle.
// Friendly fire is always on.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'
import { StrikePad, strikeTexts } from '../../shared/strikes.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const A = R.arena
const PL = R.player
const DR = { x: (A.x0 + A.x1) / 2, y: (A.y0 + A.y1) / 2 + 10 }
const SONG = {
  bpm: 140,
  tracks: [
    { notes: 'E2 E2 E3 E2 D2 D2 D3 D2 C2 C2 C3 C2 D2 D2 D3 B1', vol: 0.17, type: 'triangle' },
    { notes: 'E4 - G4 - A4 - B4 - D5 - B4 - A4 - G4 - E4 - G4 - B4 - E5 - D5 - B4 - A4 - - -', vol: 0.045, len: 0.6 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const BUG = { ant: 0x5b3b8c, spitter: 0x3c9a4a, tank: 0x8c2f3b }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '쏘기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '지원' }] })))
    const scene = new DrillScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.orange })
    music(SONG)
    return g
  }
})

class DrillScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('drill')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: DR.x + (i ? 90 : -90), y: DR.y + 80, vx: 0, vy: 0, face: [0, -1], cool: 0, hearts: PL.hearts, max: PL.hearts, down: false, pod: null, hurtT: 0, ups: {} }))
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundL = bakedLayer(this)
    this.Pg = painter(this.groundL.g, S)
    this.zoneG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.ui2 = this.add.graphics().setDepth(55)
    this.Pui = painter(this.ui2, S)
    this.fx = new Fx(this, S)
    for (const p of this.players) { p.pad = new StrikePad(R.strikes.map(s => ({ ...s }))); p.texts = strikeTexts(this, R.strikes.length, S.c.ink) }
    this.t = 0
    this.score = 0
    this.wave = 0
    this.drill = { hp: R.drill.hp, spin: 0, hurtT: 0 }
    this.bugs = []; this.shots = []; this.spits = []; this.beacons = []; this.turrets = []; this.mines = []
    this.burrows = [[A.x0 + 40, A.y0 + 40], [DR.x, A.y0 + 20], [A.x1 - 40, A.y0 + 40], [A.x0 + 30, DR.y], [A.x1 - 30, DR.y], [A.x0 + 40, A.y1 - 40], [DR.x, A.y1 - 20], [A.x1 - 40, A.y1 - 40]]
    this.drawGround()
    this.phase = 'rest'
    this.restT = 1
    this.hud.progress(0)
  }

  drawGround() {
    const g = this.groundL.g
    const P = this.Pg
    g.clear()
    g.fillStyle(C.orange).fillRect(0, 0, 1280, 720)
    P.rect(A.x0, A.y0, A.x1 - A.x0, A.y1 - A.y0, 0xf0a35c, { r: 30 })
    g.fillStyle(0xe8954a)
    for (let i = 0; i < 70; i++) g.fillCircle(A.x0 + 40 + ((i * 173) % (A.x1 - A.x0 - 80)), A.y0 + 30 + ((i * 97) % (A.y1 - A.y0 - 60)), 6 + (i % 4) * 5)
    for (const [x, y] of this.burrows) { g.fillStyle(C.ink).fillCircle(x, y, 32); g.fillStyle(0x2a1d14).fillCircle(x, y, 26); g.fillStyle(0x4a3424).fillEllipse(x, y - 10, 40, 14) }
    this.groundL.commit()
  }

  alive() { return this.players.filter(p => !p.down) }
  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); if (x != null) this.fx.text(x, y - 24, `+${n}`, S.c.accent, 22) }

  // ---------- waves ----------
  startWave() {
    this.wave++
    const W = R.wave
    this.toSpawn = Math.round((W.base + W.per * (this.wave - 1)) * (this.solo ? W.soloFactor : 1))
    this.spawnT = 0
    this.phase = 'wave'
    this.hud.popup(`${this.wave}/${R.waves}`, '웨이브')
    this.hud.setClock(`${this.wave}/${R.waves}`)
    sfx.go()
  }

  spawnBug() {
    const [bx, by] = Phaser.Utils.Array.GetRandom(this.burrows)
    const r = Math.random()
    const kind = this.wave >= 5 && r < 0.12 ? 'tank' : this.wave >= 2 && r < 0.38 ? 'spitter' : 'ant'
    const d = R.bugs[kind]
    this.bugs.push({ kind, x: bx, y: by, vx: 0, vy: 0, hp: d.hp, r: d.radius, t: Math.random() * 6, spitT: d.every || 0, biteT: 0, flash: 0 })
    this.fx.burst(bx, by, { n: 6, color: [0x4a3424, 0x2a1d14], speed: [40, 140], size: [4, 8] })
  }

  async waveCleared() {
    this.phase = 'between'
    this.addScore(R.score.wave, DR.x, DR.y - 70)
    this.hud.progress(this.wave / R.waves)
    sfx.win()
    if (this.wave >= R.waves) return this.startEscape()
    this.hud.popup(null, '웨이브 클리어!')
    if (R.upgradeAfter.includes(this.wave)) {
      await new Promise(r => setTimeout(r, 900))
      this.picking = true
      for (const p of this.players) {
        const options = Phaser.Utils.Array.Shuffle([...R.upgrades]).slice(0, 3)
        const i = await pickUpgrade(this.ui, { slot: p.slot, name: p.name, options: options.map(o => ({ name: o.name, desc: o.desc, level: (p.ups[o.id] || 0) + 1 })) })
        const u = options[i].id
        p.ups[u] = (p.ups[u] || 0) + 1
        if (u === 'armor') { p.max++; p.hearts = Math.min(p.max, p.hearts + 1) }
        if (u === 'cool') for (const s of p.pad.strikes) s.cooldown *= 0.7
      }
      this.picking = false
    }
    this.phase = 'rest'
    this.restT = R.wave.rest
  }

  startEscape() {
    this.phase = 'escape'
    const side = Math.random() < 0.5 ? -1 : 1
    this.shuttle = { x: side < 0 ? A.x0 + 110 : A.x1 - 110, y: A.y0 + 120 + Math.random() * 300, land: 1.5, t: R.escape }
    this.toSpawn = 999
    this.spawnT = 0
    this.hud.popup(null, '탈출선 도착!')
    sfx.go()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'rest' && (this.restT -= dt) <= 0) this.startWave()
    if (this.phase === 'wave' || this.phase === 'escape') {
      this.spawnT -= dt
      if (this.spawnT <= 0 && this.toSpawn > 0) { this.spawnT = R.wave.spawnEvery * (this.phase === 'escape' ? 1.6 : 1); this.toSpawn--; this.spawnBug() }
      if (this.phase === 'wave' && this.toSpawn <= 0 && !this.bugs.length) this.waveCleared()
    }
    if (this.phase === 'escape') this.updateEscape(dt)
    if (this.phase !== 'done') {
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateBugs(dt)
      this.updateShots(dt)
      this.updateStrikes(dt)
      this.drill.spin += dt * 8
      if (this.drill.hurtT > 0) this.drill.hurtT -= dt
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    if (p.hurtT > 0) p.hurtT -= dt
    if (p.aboard) return
    const s = p.slot
    if (p.down) {
      // aim your own drop pod
      const pod = p.pod
      pod.t -= dt
      const ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      const iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      pod.x = Phaser.Math.Clamp(pod.x + ix * 320 * dt, A.x0 + 40, A.x1 - 40)
      pod.y = Phaser.Math.Clamp(pod.y + iy * 320 * dt, A.y0 + 40, A.y1 - 40)
      if (pod.t <= 0) this.podLands(p)
      return
    }
    const call = p.pad.update(s, dt)
    if (call) this.throwBeacon(p, call)
    let ix = 0, iy = 0
    const firing = input.isDown(s, 'action') && !p.pad.open
    if (!p.pad.open) {
      ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; if (!firing) p.face = [ix, iy] }
    }
    const sp = PL.speed * (1 + 0.2 * (p.ups.speed || 0))
    p.vx = approach(p.vx, ix * sp, 14, dt)
    p.vy = approach(p.vy, iy * sp, 14, dt)
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, A.x0 + PL.radius, A.x1 - PL.radius)
    p.y = Phaser.Math.Clamp(p.y + p.vy * dt, A.y0 + PL.radius, A.y1 - PL.radius)
    // the drill is solid
    const dx = p.x - DR.x, dy = p.y - DR.y, d = Math.hypot(dx, dy), min = R.drill.radius + PL.radius
    if (d < min && d > 0) { p.x = DR.x + dx / d * min; p.y = DR.y + dy / d * min }
    p.cool -= dt
    if (firing && p.cool <= 0) {
      p.cool = PL.cooldown * Math.pow(0.7, p.ups.rate || 0)
      const n = p.ups.spread ? 3 : 1
      const base = Math.atan2(p.face[1], p.face[0])
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * 0.15
        this.shots.push({ x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 24, vx: Math.cos(a) * PL.bullet, vy: Math.sin(a) * PL.bullet, dmg: PL.damage + (p.ups.dmg || 0), from: p, life: 0.9 })
      }
      sfx.shoot()
    }
  }

  hurtPlayer(p, n = 1) {
    if (p.down || p.hurtT > 0 || p.aboard || this.phase === 'done') return
    p.hearts -= n
    p.hurtT = PL.hurtSafe
    sfx.hit()
    this.fx.shake(140, 0.007)
    this.fx.burst(p.x, p.y, { n: 10, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 7] })
    if (p.hearts <= 0) {
      p.down = true
      p.pod = { x: DR.x, y: DR.y + 120, t: this.solo ? 1.5 : PL.podAim }
      this.fx.burst(p.x, p.y, { n: 18, color: [pcol(p.slot), C.ink], shape: 'square', speed: [100, 280], size: [5, 9] })
      sfx.fall()
    }
  }

  podLands(p) {
    const pod = p.pod
    p.down = false
    p.x = pod.x; p.y = pod.y
    p.hearts = p.max
    p.hurtT = PL.hurtSafe
    p.pod = null
    this.blast(pod.x, pod.y, 70, 20, null)
    this.fx.ring(pod.x, pod.y, { color: pcol(p.slot), r0: 20, r1: 100, width: 12 })
  }

  // ---------- strikes ----------
  throwBeacon(p, call) {
    const x = Phaser.Math.Clamp(p.x + p.face[0] * 170, A.x0 + 40, A.x1 - 40)
    const y = Phaser.Math.Clamp(p.y + p.face[1] * 170, A.y0 + 40, A.y1 - 40)
    const delay = call.id === 'air' ? 1.8 : 1.2
    this.beacons.push({ id: call.id, x, y, t: delay, max: delay, from: p })
    if (call.wrong) this.fx.text(p.x, p.y - 40, '앗, 틀렸다!', S.c.white, 22)
  }

  updateStrikes(dt) {
    for (const b of this.beacons) {
      b.t -= dt
      if (b.t > 0) continue
      b.done = true
      if (b.id === 'air') {
        for (let i = 0; i < 3; i++) this.time.delayedCall(i * 160, () => this.blast(b.x + Math.cos(i * 2.1) * 50, b.y + Math.sin(i * 2.1) * 50, 110, 10, b.from))
      } else if (b.id === 'turret') {
        this.turrets.push({ x: b.x, y: b.y, a: -Math.PI / 2, cool: 0, life: 15 })
        this.fx.ring(b.x, b.y, { color: C.white, r0: 10, r1: 60 }); sfx.bump()
      } else if (b.id === 'supply') {
        this.fx.ring(b.x, b.y, { color: C.green, r0: 10, r1: 140, width: 10 })
        this.fx.burst(b.x, b.y, { n: 16, color: [C.green, C.white], shape: 'tri', speed: [80, 240], size: [4, 8] })
        for (const p of this.alive()) if (Math.hypot(p.x - b.x, p.y - b.y) < 140) { p.hearts = Math.min(p.max, p.hearts + 2) }
        if (Math.hypot(DR.x - b.x, DR.y - b.y) < 220) this.drill.hp = Math.min(R.drill.hp, this.drill.hp + 15)
        sfx.point()
      } else if (b.id === 'mines') {
        for (let i = 0; i < 6; i++) this.mines.push({ x: b.x + Math.cos(i * 1.05) * 70, y: b.y + Math.sin(i * 1.05) * 70, arm: 0.6 })
        sfx.card()
      }
    }
    this.beacons = this.beacons.filter(b => !b.done)
    for (const t of this.turrets) {
      t.life -= dt
      t.cool -= dt
      const target = this.bugs.reduce((best, bug) => { const d = Math.hypot(bug.x - t.x, bug.y - t.y); return d < 380 && (!best || d < best.d) ? { bug, d } : best }, null)
      if (target) {
        t.a += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(Math.atan2(target.bug.y - t.y, target.bug.x - t.x) - t.a), -6 * dt, 6 * dt)
        if (t.cool <= 0) {
          t.cool = 0.16
          // it shoots whatever is in front of it — teammates included
          this.shots.push({ x: t.x + Math.cos(t.a) * 26, y: t.y + Math.sin(t.a) * 26, vx: Math.cos(t.a) * 760, vy: Math.sin(t.a) * 760, dmg: 1, from: null, life: 0.6 })
          sfx.shoot()
        }
      }
    }
    this.turrets = this.turrets.filter(t => t.life > 0)
    for (const m of this.mines) {
      if (m.arm > 0) { m.arm -= dt; continue }
      const hit = this.bugs.some(b => Math.hypot(b.x - m.x, b.y - m.y) < b.r + 12) || this.alive().some(p => Math.hypot(p.x - m.x, p.y - m.y) < PL.radius + 10)
      if (hit) { m.done = true; this.blast(m.x, m.y, 75, 6, null) }
    }
    this.mines = this.mines.filter(m => !m.done)
  }

  blast(x, y, r, dmg, by) {
    this.fx.ring(x, y, { color: C.yellow, r0: 10, r1: r, width: 16, life: 0.35 })
    this.fx.burst(x, y, { n: 18, color: [C.yellow, C.orange, C.red, C.white], speed: [120, 340], size: [5, 11] })
    this.fx.shake(160, 0.01)
    sfx.boom()
    for (const b of this.bugs) if (Math.hypot(b.x - x, b.y - y) < r + b.r) this.damageBug(b, dmg)
    for (const p of this.alive()) if (Math.hypot(p.x - x, p.y - y) < r) this.hurtPlayer(p, 2)
    if (Math.hypot(DR.x - x, DR.y - y) < r + R.drill.radius) this.hurtDrill(5)
    void by
  }

  // ---------- bugs ----------
  updateBugs(dt) {
    for (const b of this.bugs) {
      const d0 = R.bugs[b.kind]
      b.t += dt
      if (b.flash > 0) b.flash -= dt
      // go for a nearby player, otherwise the drill
      let tx = DR.x, ty = DR.y, tr = R.drill.radius, target = null
      for (const p of this.alive()) if (!p.aboard && Math.hypot(p.x - b.x, p.y - b.y) < 150) { tx = p.x; ty = p.y; tr = PL.radius; target = p }
      if (this.phase === 'escape' && this.alive().length) { const p = this.alive().reduce((a, q) => Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? q : a); if (!p.aboard) { tx = p.x; ty = p.y; tr = PL.radius; target = p } }
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1
      const stop = b.kind === 'spitter' ? d0.range : tr + b.r - 4
      const want = d > stop ? d0.speed : 0
      b.vx = approach(b.vx, dx / d * want + Math.cos(b.t * 5) * 20, 6, dt)
      b.vy = approach(b.vy, dy / d * want + Math.sin(b.t * 5) * 20, 6, dt)
      b.x += b.vx * dt; b.y += b.vy * dt
      if (b.kind === 'spitter') {
        b.spitT -= dt
        if (b.spitT <= 0 && d < d0.range + 60) { b.spitT = d0.every; this.spits.push({ x: b.x, y: b.y, vx: dx / d * 280, vy: dy / d * 280, life: 2.5 }); sfx.card() }
      } else if (d <= tr + b.r + 2) {
        if (target) { b.biteT -= dt; if (b.biteT <= 0) { b.biteT = 1; this.hurtPlayer(target) } } else this.hurtDrill(d0.bite * dt)
      }
    }
    // bugs push apart a little
    for (let i = 0; i < this.bugs.length; i++) for (let j = i + 1; j < this.bugs.length; j++) {
      const a = this.bugs[i], c = this.bugs[j]
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), min = a.r + c.r
      if (d < min && d > 0) { const push = (min - d) / 2; a.x -= dx / d * push; a.y -= dy / d * push; c.x += dx / d * push; c.y += dy / d * push }
    }
    for (const s of this.spits) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      for (const p of this.alive()) if (Math.hypot(p.x - s.x, p.y - s.y) < PL.radius + 8) { this.hurtPlayer(p); s.life = 0 }
      if (s.life > 0 && Math.hypot(DR.x - s.x, DR.y - s.y) < R.drill.radius) { this.hurtDrill(3); s.life = 0 }
    }
    this.spits = this.spits.filter(s => s.life > 0)
  }

  hurtDrill(n) {
    if (this.phase === 'done' || this.phase === 'escape') return
    this.drill.hp -= n
    if (this.drill.hurtT <= 0) { this.drill.hurtT = 0.4; sfx.bump() }
    if (this.drill.hp <= 0) this.end(false)
  }

  damageBug(b, n) {
    b.hp -= n
    b.flash = 0.08
    if (b.hp > 0 || b.dead) return
    b.dead = true
    this.addScore(R.bugs[b.kind].score, b.x, b.y)
    this.fx.burst(b.x, b.y, { n: b.kind === 'tank' ? 24 : 10, color: [BUG[b.kind], C.green, C.white], speed: [80, 260], size: [3, 8] })
    if (b.kind === 'tank') this.fx.shake(140, 0.008)
    sfx.hit()
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      if (s.x < A.x0 || s.x > A.x1 || s.y < A.y0 || s.y > A.y1) s.life = 0
      if (s.life <= 0) continue
      for (const b of this.bugs) if (!b.dead && Math.hypot(b.x - s.x, b.y - s.y) < b.r + 4) { this.damageBug(b, s.dmg); s.life = 0; break }
      if (s.life <= 0) continue
      for (const p of this.alive()) {
        if (p === s.from || p.aboard) continue
        if (Math.hypot(p.x - s.x, p.y - s.y) < PL.radius + 3) { this.hurtPlayer(p); s.life = 0; if (s.from) this.fx.text(p.x, p.y - 40, '아군 사격!', S.c.white, 20); break }
      }
    }
    this.shots = this.shots.filter(s => s.life > 0)
    this.bugs = this.bugs.filter(b => !b.dead)
  }

  updateEscape(dt) {
    const sh = this.shuttle
    if (sh.land > 0) { sh.land -= dt; return }
    sh.t -= dt
    this.hud.setClock(clockText(sh.t), sh.t < 8)
    for (const p of this.alive()) if (!p.aboard && Math.hypot(p.x - sh.x, p.y - sh.y) < 70) { p.aboard = true; this.fx.ring(sh.x, sh.y, { color: pcol(p.slot), r0: 20, r1: 90 }); sfx.point() }
    if (sh.t <= 0 || this.players.every(p => p.aboard)) this.end(true)
  }

  end(won) {
    if (this.phase === 'done') return
    this.phase = 'done'
    const aboard = this.players.filter(p => p.aboard)
    if (won) { this.score += aboard.length * R.score.escape; this.hud.setScore('team', this.score); this.hud.popup(`${aboard.length}/${this.players.length}`, '탈출!'); sfx.win() } else { this.hud.popup(null, '드릴 파괴…'); sfx.lose() }
    this.onEnd({
      mode: 'team', headline: won ? '탈출 성공!' : '드릴 파괴…',
      scoreLabel: `웨이브 ${won ? R.waves : this.wave - 1}/${R.waves}${won && aboard.length < this.players.length ? ' · 낙오자 있음' : ''}`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.score, points: p.aboard || !won ? this.score : Math.round(this.score * 0.6) }))
    })
  }

  // ---------- drawing ----------
  render() {
    const z = this.zoneG
    z.clear()
    for (const b of this.beacons) {
      const k = 1 - b.t / b.max
      const r = b.id === 'air' ? 150 : b.id === 'mines' ? 90 : 60
      const col = b.id === 'supply' ? C.green : C.red
      z.fillStyle(col, 0.12 + k * 0.18).fillCircle(b.x, b.y, r)
      z.lineStyle(4, col).strokeCircle(b.x, b.y, r)
      z.fillStyle(col, 0.5).fillRect(b.x - 4, A.y0, 8, b.y - A.y0)
    }
    for (const p of this.players) if (p.down && p.pod) {
      const k = 1 - p.pod.t / (this.solo ? 1.5 : PL.podAim)
      z.lineStyle(5, pcol(p.slot)).strokeCircle(p.pod.x, p.pod.y, 70 - k * 30)
      z.fillStyle(pcol(p.slot), 0.2).fillCircle(p.pod.x, p.pod.y, 70)
    }
    const g = this.g
    const P = this.P
    g.clear()
    for (const m of this.mines) { P.circle(m.x, m.y, 10, 0x59627a, { shadow: false }); g.fillStyle(m.arm > 0 ? C.yellow : C.red).fillCircle(m.x, m.y, 4) }
    this.drawDrill()
    if (this.shuttle) this.drawShuttle()
    for (const t of this.turrets) { P.rect(t.x - 18, t.y - 18, 36, 36, 0x9aa6c4, { r: 8 }); P.stick(t.x, t.y, t.x + Math.cos(t.a) * 28, t.y + Math.sin(t.a) * 28, 9, C.ink, { shadow: false }); g.fillStyle(C.red).fillCircle(t.x, t.y, 5) }
    for (const b of this.bugs) this.drawBug(b)
    for (const p of this.players) this.drawPlayer(p)
    for (const s of this.shots) { g.fillStyle(C.ink).fillCircle(s.x, s.y, 6); g.fillStyle(s.from ? pcol(s.from.slot) : C.white).fillCircle(s.x, s.y, 3.5) }
    for (const s of this.spits) P.circle(s.x, s.y, 9, 0x8ef060, { shadow: false, shine: true })
    this.fx.draw(g)
    this.ui2.clear()
    for (const p of this.players) p.pad.draw(this.ui2, this.Pui, p.texts, p.x, p.y, C)
  }

  drawDrill() {
    const P = this.P
    const g = this.g
    const d = this.drill
    const col = d.hurtT > 0 && Math.floor(d.hurtT * 20) % 2 ? C.white : C.slate
    P.rect(DR.x - 44, DR.y - 44, 88, 88, col, { r: 14, shine: true })
    const a = d.spin
    P.poly([0, 1, 2].map(i => ({ x: DR.x + Math.cos(a + i * 2.094) * 26, y: DR.y + Math.sin(a + i * 2.094) * 26 })), C.yellow, { shadow: false })
    g.fillStyle(C.ink).fillCircle(DR.x, DR.y, 8)
    const f = Math.max(0, d.hp / R.drill.hp)
    g.lineStyle(8, C.ink, 0.35).strokeCircle(DR.x, DR.y, 60)
    g.lineStyle(8, f > 0.35 ? C.green : C.red).beginPath().arc(DR.x, DR.y, 60, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f).strokePath()
  }

  drawShuttle() {
    const sh = this.shuttle
    const P = this.P
    const z = sh.land > 0 ? sh.land * 200 : 0
    this.g.fillStyle(0x000000, 0.25).fillEllipse(sh.x, sh.y + 40, 150, 40)
    P.rect(sh.x - 70, sh.y - 50 - z, 140, 100, C.white, { r: 40, shine: true })
    P.rect(sh.x - 30, sh.y - 30 - z, 60, 30, C.cyan, { r: 10, shadow: false })
    if (sh.land <= 0) this.g.lineStyle(5, C.yellow, 0.5 + Math.sin(this.t * 8) * 0.4).strokeCircle(sh.x, sh.y, 80)
  }

  drawBug(b) {
    const P = this.P
    const g = this.g
    const col = b.flash > 0 ? C.white : BUG[b.kind]
    const a = Math.atan2(b.vy, b.vx)
    const leg = Math.sin(b.t * 18) * 5
    g.lineStyle(4, C.ink)
    for (let i = -1; i <= 1; i++) for (const s of [-1, 1]) {
      const bx = b.x + Math.cos(a) * i * b.r * 0.5, by = b.y + Math.sin(a) * i * b.r * 0.5
      g.lineBetween(bx, by, bx - Math.sin(a) * s * (b.r + 8) + Math.cos(a) * leg * s, by + Math.cos(a) * s * (b.r + 8) + Math.sin(a) * leg * s)
    }
    if (b.kind === 'tank') P.ellipse(b.x, b.y, b.r * 2.2, b.r * 2, col, { shine: true })
    else P.ellipse(b.x, b.y, b.r * 2.3, b.r * 1.6, col, { shine: true })
    if (b.kind === 'spitter') g.fillStyle(0x8ef060).fillCircle(b.x - Math.cos(a) * 8, b.y - Math.sin(a) * 8, 8)
  }

  drawPlayer(p) {
    if (p.aboard || p.down) return
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    const [fx, fy] = p.face
    // a faint aiming laser: teammates can see where you'll shoot
    g.lineStyle(3, col, 0.35).lineBetween(p.x + fx * 26, p.y + fy * 26, p.x + fx * 320, p.y + fy * 320)
    g.fillStyle(0x000000, 0.22).fillEllipse(p.x, p.y + 15, 34, 12)
    if (p.hurtT > 0 && Math.floor(p.hurtT * 14) % 2) return
    P.stick(p.x, p.y, p.x + fx * 28, p.y + fy * 28, 9, C.ink, { shadow: false, outline: false })
    if (p.slot === 1) P.circle(p.x, p.y, PL.radius, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 21 }, { x: p.x + 20, y: p.y + 14 }, { x: p.x - 20, y: p.y + 14 }], col, { shadow: false, shine: true })
    for (let i = 0; i < p.max; i++) { const x = p.x - (p.max - 1) * 6 + i * 12; g.fillStyle(C.ink).fillCircle(x, p.y - 32, 5.5); g.fillStyle(i < p.hearts ? C.red : 0x59627a).fillCircle(x, p.y - 32, 3.5) }
  }
}
