// 2인승 탱크 (Two-Seat Tanks, game-options #25, co-op version).
// Two players share one tank: one drives, one works the turret. Roles swap every stage.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input, KEYS } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, mix } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const C = S.n
const T = R.tank
const E = R.enemy
const CELL = R.cell, TOP = R.top
const SONG = {
  bpm: 120,
  tracks: [
    { notes: 'E2 - E2 E3 - E2 G2 - A2 - A2 A3 - A2 B2 -', vol: 0.17, type: 'triangle' },
    { notes: 'E4 - - G4 - A4 B4 - D5 - B4 - A4 G4 E4 - G4 - - A4 - B4 D5 - E5 - D5 - B4 - - -', vol: 0.05, len: 0.6 }
  ]
}
const ENEMY = 0x4c5168
const ENEMY_LIGHT = 0xff5a5a
const down = (slot, a) => input.codeDown(KEYS[slot][a])
const pressed = (slot, a) => input.codePressed(KEYS[slot][a])

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    const scene = new TankScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.sand })
    music(SONG)
    return g
  }
})

class TankScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('tank')
    this.players = players
    this.solo = players.length === 1
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.stage = 0
    this.score = 0
    this.hearts = R.hearts
    this.maxHearts = R.hearts
    this.ups = {}
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundL = bakedLayer(this)
    this.Pground = painter(this.groundL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.hud.hearts(this.hearts, this.maxHearts)
    this.startStage()
  }

  up(id) { return this.ups[id] || 0 }

  // driver and gunner: key slots. Solo: WASD drives, arrows shoot.
  roles() {
    if (this.solo) return { driver: 1, gunner: 2, dCol: C.p1, gCol: C.p1 }
    const d = this.stage % 2 === 1 ? 1 : 2
    const gn = d === 1 ? 2 : 1
    return { driver: d, gunner: gn, dCol: d === 1 ? C.p1 : C.p2, gCol: gn === 1 ? C.p1 : C.p2 }
  }

  startStage() {
    const def = R.stages[this.stage]
    this.stage++
    this.def = def
    this.grid = def.map.map(r => r.split(''))
    this.enemies = []
    this.drones = []
    this.shells = []
    this.bullets = []
    this.marks = []
    this.over = false
    this.clearT = null
    let core = null
    for (let r = 0; r < this.grid.length; r++) {
      for (let c = 0; c < 32; c++) {
        const ch = this.grid[r][c]
        const x = c * CELL + CELL / 2, y = TOP + r * CELL + CELL / 2
        if (ch === 'S') { this.spawn = { x, y }; this.grid[r][c] = '.' }
        else if (ch === 'T') this.enemies.push({ kind: 'turret', x, y, hp: E.turretHp, aim: Math.PI / 2, cool: 1 + Math.random() * E.turretEvery, r: 20 })
        else if (ch === 'M') this.enemies.push({ kind: 'mortar', x, y, hp: E.mortarHp, cool: 1.5 + Math.random() * E.mortarEvery, r: 22 })
        else if (ch === 'N') this.enemies.push({ kind: 'nest', x, y, hp: E.nestHp, cool: 1.5, r: 24, kids: 0 })
        else if (ch === 'G') this.enemies.push({ kind: 'gun', x, y, hp: E.gunHp, aim: Math.PI / 2, cool: 1 + Math.random(), r: 22 })
        else if (ch === 'B') { if (!core) { core = { kind: 'core', x: x + CELL, y: y + CELL, hp: E.coreHp, r: 50 }; this.enemies.push(core) } this.grid[r][c] = 'B' }
        if ('TMNG'.includes(ch)) this.grid[r][c] = '.'
      }
    }
    const ro = this.roles()
    this.tank = { x: this.spawn.x, y: this.spawn.y, a: -Math.PI / 2, ta: -Math.PI / 2, vx: 0, vy: 0, cool: 0, big: 0, hurt: 0, tread: 0, kick: 0, squash: 0 }
    this.drawGround()
    this.hud.setClock(`${this.stage}/${R.stages.length}`)
    this.hud.popup(String(this.stage), def.name)
    this.hud.keyHints(this.solo
      ? [{ slot: 1, items: [{ keys: ['W', 'A', 'S', 'D'], label: '운전' }, { keys: ['←', '→'], label: '포탑' }, { keys: ['.'], label: '발사' }] }]
      : [{ slot: ro.driver, items: [{ keys: ro.driver === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '운전' }] },
         { slot: ro.gunner, items: [{ keys: ro.gunner === 1 ? ['A', 'D'] : ['←', '→'], label: '포탑' }, { keys: [ro.gunner === 1 ? 'F' : '.'], label: '발사' }, { keys: [ro.gunner === 1 ? 'G' : '/'], label: '큰 포탄' }] }], 9000)
  }

  drawGround() {
    const g = this.groundL.g
    const P = this.Pground
    g.clear()
    const bg = C[this.def.bg]
    g.fillStyle(bg).fillRect(0, 0, 1280, 720)
    g.fillStyle(shade(bg, 0.08))
    for (let r = 0; r < 15; r++) for (let c = 0; c < 32; c++) if ((r + c) % 2) g.fillRect(c * CELL, TOP + r * CELL, CELL, CELL)
    for (let r = 0; r < this.grid.length; r++) {
      for (let c = 0; c < 32; c++) {
        const ch = this.grid[r][c]
        const x = c * CELL, y = TOP + r * CELL
        if (ch === '#') P.rect(x + 1, y + 1, CELL - 2, CELL - 2, C.slate, { r: 6, shine: true, shadow: false })
        else if (ch === 'c') {
          P.rect(x + 3, y + 3, CELL - 6, CELL - 6, C.wood, { r: 4, shine: true })
          g.lineStyle(4, shade(C.wood, -0.25)).lineBetween(x + 8, y + 8, x + CELL - 8, y + CELL - 8).lineBetween(x + CELL - 8, y + 8, x + 8, y + CELL - 8)
        }
      }
    }
    this.groundL.commit()
  }

  // ---------- grid helpers ----------
  cellAt(x, y) {
    const c = Math.floor(x / CELL), r = Math.floor((y - TOP) / CELL)
    if (r < 0 || r >= 15 || c < 0 || c >= 32) return { ch: '#', r, c }
    return { ch: this.grid[r][c], r, c }
  }
  solid(ch) { return ch === '#' || ch === 'c' || ch === 'B' }

  pushOut(o, rad) {
    const c0 = Math.floor((o.x - rad) / CELL), c1 = Math.floor((o.x + rad) / CELL)
    const r0 = Math.floor((o.y - rad - TOP) / CELL), r1 = Math.floor((o.y + rad - TOP) / CELL)
    let hit = false
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ch = r < 0 || r >= 15 || c < 0 || c >= 32 ? '#' : this.grid[r][c]
        if (!this.solid(ch)) continue
        const bx = c * CELL, by = TOP + r * CELL
        const nx = Phaser.Math.Clamp(o.x, bx, bx + CELL), ny = Phaser.Math.Clamp(o.y, by, by + CELL)
        const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy)
        if (d >= rad || d === 0) continue
        o.x = nx + dx / d * rad; o.y = ny + dy / d * rad
        const vn = o.vx * dx / d + o.vy * dy / d
        if (vn < 0) { o.vx -= vn * dx / d; o.vy -= vn * dy / d }
        hit = true
      }
    }
    for (const e of this.enemies) {
      if (e.kind === 'core') continue
      const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy), min = rad + e.r
      if (d < min && d > 0) { o.x = e.x + dx / d * min; o.y = e.y + dy / d * min }
    }
    return hit
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.over) {
      this.updateTank(dt)
      this.updateEnemies(dt)
    }
    this.updateShots(dt)
    if (this.clearT != null && (this.clearT -= dt) <= 0) { this.clearT = null; this.nextStage() }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateTank(dt) {
    const k = this.tank
    const { driver, gunner } = this.roles()
    const skates = this.up('skates')
    k.squash = approach(k.squash, 0, 8, dt)
    k.kick = approach(k.kick, 0, 10, dt)
    if (k.hurt > 0) k.hurt -= dt
    const turn = (down(driver, 'right') ? 1 : 0) - (down(driver, 'left') ? 1 : 0)
    const gas = (down(driver, 'up') ? 1 : 0) - (down(driver, 'down') ? 1 : 0)
    k.a += turn * T.turn * dt
    const hx = Math.cos(k.a), hy = Math.sin(k.a)
    let fwd = k.vx * hx + k.vy * hy
    let lat = -k.vx * hy + k.vy * hx
    const max = T.speed * (skates ? 1.45 : 1)
    if (gas) fwd = Phaser.Math.Clamp(fwd + gas * T.accel * dt, -max * 0.6, max)
    else fwd *= Math.exp(-T.friction * dt)
    lat *= Math.exp(-(skates ? 1.2 : 12) * dt)
    k.vx = hx * fwd - hy * lat
    k.vy = hy * fwd + hx * lat
    k.x += k.vx * dt
    k.y += k.vy * dt
    if (this.pushOut(k, T.radius) && Math.hypot(k.vx, k.vy) > 150) sfx.bump()
    k.tread += fwd * dt
    if (Math.abs(fwd) > 60 && Math.random() < dt * 14) this.fx.burst(k.x - hx * 30, k.y - hy * 30, { n: 1, color: shade(C[this.def.bg], -0.2), speed: [10, 40], size: [4, 7], life: [0.4, 0.7] })
    // turret
    const tt = (down(gunner, 'right') ? 1 : 0) - (down(gunner, 'left') ? 1 : 0)
    k.ta += tt * T.turret * (this.up('turret') ? 1.6 : 1) * dt
    k.cool -= dt
    k.big -= dt
    if (down(gunner, 'action') && k.cool <= 0) this.fire(false)
    if (pressed(gunner, 'special') && k.big <= 0) this.fire(true)
  }

  fire(big) {
    const k = this.tank
    k.cool = T.cooldown * (this.up('rapid') ? 0.55 : 1)
    if (big) k.big = T.bigCooldown
    const bigUp = this.up('big')
    const n = this.up('triple') && !big ? 3 : 1
    const mx = k.x + Math.cos(k.ta) * 40, my = k.y + Math.sin(k.ta) * 40
    for (let i = 0; i < n; i++) {
      const a = k.ta + (i - (n - 1) / 2) * 0.16
      const sp = big ? T.bigSpeed : T.shellSpeed
      this.shells.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: big ? 14 : 6 + bigUp * 3, dmg: big ? 4 : 1 + bigUp, big, life: 1.6, bounces: this.up('bounce') ? 2 : 0 })
    }
    k.kick = 1
    k.vx -= Math.cos(k.ta) * (big ? 120 : 30)
    k.vy -= Math.sin(k.ta) * (big ? 120 : 30)
    this.fx.burst(mx, my, { n: big ? 10 : 5, color: [C.yellow, C.white], angle: k.ta, spread: 1, speed: [120, 280], size: [3, 7], life: [0.1, 0.25] })
    if (big) { sfx.boom(); this.fx.shake(120, 0.006) } else sfx.shoot()
  }

  updateEnemies(dt) {
    const k = this.tank
    const guns = this.enemies.filter(e => e.kind === 'gun').length
    for (const e of this.enemies) {
      if (e.flash > 0) e.flash -= dt
      const dx = k.x - e.x, dy = k.y - e.y, dist = Math.hypot(dx, dy)
      if (e.kind === 'turret' || e.kind === 'gun') {
        const want = Math.atan2(dy, dx)
        e.aim += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(want - e.aim), -2 * dt, 2 * dt)
        e.cool -= dt
        if (e.cool <= 0 && dist < E.range) {
          e.cool = e.kind === 'gun' ? 1.4 : E.turretEvery
          const shots = e.kind === 'gun' ? [-0.2, 0, 0.2] : [0]
          for (const o of shots) this.bullets.push({ x: e.x + Math.cos(e.aim + o) * 30, y: e.y + Math.sin(e.aim + o) * 30, vx: Math.cos(e.aim + o) * E.bulletSpeed, vy: Math.sin(e.aim + o) * E.bulletSpeed, r: 9 })
          e.kick = 1
          sfx.card()
        }
        e.kick = approach(e.kick || 0, 0, 10, dt)
      } else if (e.kind === 'mortar') {
        e.cool -= dt
        if (e.cool <= 0 && dist < E.range * 1.3) {
          e.cool = E.mortarEvery
          // aim where the tank is now: a warning circle, then the blast
          this.marks.push({ x: k.x, y: k.y, t: E.mortarDelay, max: E.mortarDelay })
          e.kick = 1
          sfx.shoot()
        }
        e.kick = approach(e.kick || 0, 0, 6, dt)
      } else if (e.kind === 'nest') {
        e.cool -= dt
        if (e.cool <= 0 && e.kids < E.nestMax) {
          e.cool = E.nestEvery
          e.kids++
          this.drones.push({ x: e.x, y: e.y, vx: 0, vy: 0, hp: E.droneHp, nest: e, wob: Math.random() * 6 })
        }
      } else if (e.kind === 'core') {
        e.open = guns === 0
      }
    }
    for (const m of this.marks) {
      m.t -= dt
      if (m.t <= 0) {
        m.done = true
        this.fx.ring(m.x, m.y, { color: C.orange, r0: 10, r1: E.mortarRadius, width: 16, life: 0.35 })
        this.fx.burst(m.x, m.y, { n: 16, color: [C.orange, C.yellow, 0x555b70], speed: [100, 300], size: [5, 10] })
        sfx.boom()
        this.fx.shake(140, 0.008)
        if (Math.hypot(k.x - m.x, k.y - m.y) < E.mortarRadius + T.radius * 0.5) this.hurt()
      }
    }
    this.marks = this.marks.filter(m => !m.done)
    for (const d of this.drones) {
      d.wob += dt * 5
      const dx = k.x - d.x, dy = k.y - d.y, dist = Math.hypot(dx, dy) || 1
      d.vx = approach(d.vx, dx / dist * E.droneSpeed + Math.cos(d.wob) * 40, 3, dt)
      d.vy = approach(d.vy, dy / dist * E.droneSpeed + Math.sin(d.wob) * 40, 3, dt)
      d.x += d.vx * dt
      d.y += d.vy * dt
      if (dist < T.radius + 12) { d.hp = 0; this.killDrone(d); this.hurt() }
    }
    this.drones = this.drones.filter(d => d.hp > 0)
  }

  killDrone(d) {
    d.hp = 0
    if (d.nest) d.nest.kids--
    this.fx.burst(d.x, d.y, { n: 10, color: [ENEMY_LIGHT, C.yellow], speed: [80, 220], size: [3, 6] })
    sfx.hit()
  }

  updateShots(dt) {
    for (const s of this.shells) {
      s.life -= dt
      const steps = Math.ceil(Math.hypot(s.vx, s.vy) * dt / 8)
      for (let i = 0; i < steps && s.life > 0; i++) {
        s.x += s.vx * dt / steps
        s.y += s.vy * dt / steps
        const cell = this.cellAt(s.x, s.y)
        if (this.solid(cell.ch)) {
          if (cell.ch === 'c') { this.breakCrate(cell.r, cell.c); s.life = 0; break }
          if (cell.ch === 'B') { const core = this.enemies.find(e => e.kind === 'core'); if (core) this.damage(core, s.dmg, s.x, s.y); s.life = 0; break }
          if (s.bounces > 0) {
            s.bounces--
            const prevCell = this.cellAt(s.x - s.vx * dt / steps, s.y)
            if (this.solid(prevCell.ch)) s.vy = -s.vy; else s.vx = -s.vx
            s.x -= s.vx * dt / steps * 2 * 0; s.y += 0
            sfx.card()
            continue
          }
          s.life = 0
          this.fx.burst(s.x, s.y, { n: 6, color: [C.white, C.yellow], speed: [60, 180], size: [2, 5] })
          break
        }
        for (const e of this.enemies) {
          if (e.kind === 'core') continue
          if ((s.x - e.x) ** 2 + (s.y - e.y) ** 2 < (e.r + s.r) ** 2) { this.damage(e, s.dmg, s.x, s.y); s.life = 0; break }
        }
        for (const d of this.drones) if (d.hp > 0 && (s.x - d.x) ** 2 + (s.y - d.y) ** 2 < (14 + s.r) ** 2) { this.killDrone(d); this.addScore(R.score.drone, d.x, d.y); if (!s.big) s.life = 0 }
        for (const b of this.bullets) {
          if (b.dead) continue
          if ((s.x - b.x) ** 2 + (s.y - b.y) ** 2 < (b.r + s.r) ** 2) {
            // shots knock enemy shots out of the air
            b.dead = true
            if (!s.big) s.life = 0
            this.fx.burst(b.x, b.y, { n: 8, color: [C.orange, C.white], shape: 'tri', speed: [80, 220], size: [3, 6] })
            sfx.coin()
          }
        }
        if (s.life <= 0) break
      }
    }
    this.shells = this.shells.filter(s => s.life > 0)
    const k = this.tank
    for (const b of this.bullets) {
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (this.solid(this.cellAt(b.x, b.y).ch)) b.dead = true
      if (!this.over && (b.x - k.x) ** 2 + (b.y - k.y) ** 2 < (T.radius + b.r) ** 2) { b.dead = true; this.hurt() }
    }
    this.bullets = this.bullets.filter(b => !b.dead)
  }

  breakCrate(r, c) {
    this.grid[r][c] = '.'
    const x = c * CELL + CELL / 2, y = TOP + r * CELL + CELL / 2
    this.fx.burst(x, y, { n: 12, color: [C.wood, shade(C.wood, -0.3)], shape: 'square', speed: [80, 260], size: [4, 9], grav: 0 })
    this.addScore(R.score.crate, x, y)
    sfx.hit()
    this.drawGround()
  }

  damage(e, dmg, x, y) {
    if (e.kind === 'core' && !e.open) {
      this.fx.ring(x, y, { color: C.cyan, r0: 6, r1: 30, width: 5, life: 0.25 })
      sfx.bump()
      return
    }
    e.hp -= dmg
    e.flash = 0.12
    this.fx.burst(x, y, { n: 6, color: [C.white, C.yellow], speed: [80, 200], size: [3, 6] })
    sfx.hit()
    if (e.hp > 0) return
    // destroyed
    this.enemies = this.enemies.filter(o => o !== e)
    this.fx.ring(e.x, e.y, { color: C.white, r0: 10, r1: e.r * 3, width: 10 })
    this.fx.burst(e.x, e.y, { n: 20, color: [ENEMY, ENEMY_LIGHT, C.yellow], shape: 'square', speed: [120, 340], size: [5, 10] })
    this.fx.shake(150, 0.008)
    this.fx.hitstop(0.05)
    sfx.boom()
    this.addScore(R.score[e.kind], e.x, e.y)
    if (e.kind === 'core') {
      for (let r = 0; r < 15; r++) for (let c = 0; c < 32; c++) if (this.grid[r][c] === 'B') this.grid[r][c] = '.'
      this.drawGround()
      this.fx.slowmo(0.3, 1.5)
    }
    if (e.kind === 'nest') for (const d of this.drones) if (d.nest === e) d.nest = null
    if (!this.enemies.length) this.stageClear()
  }

  addScore(n, x, y) {
    this.score += n
    this.hud.setScore('team', this.score)
    this.fx.text(x, y - 20, `+${n}`, S.c.accent, 24)
  }

  hurt() {
    const k = this.tank
    if (k.hurt > 0 || this.over) return
    this.hearts--
    k.hurt = 1.2
    this.hud.hearts(Math.max(0, this.hearts), this.maxHearts)
    sfx.hit()
    this.fx.hitstop(0.08)
    this.fx.shake(200, 0.012)
    this.fx.burst(k.x, k.y, { n: 14, color: [C.white, C.orange, C.yellow], speed: [120, 300], size: [4, 8] })
    if (this.hearts <= 0) this.end(false)
  }

  stageClear() {
    this.over = true
    for (const d of this.drones) this.killDrone(d)
    this.bullets = []
    this.marks = []
    this.addScore(R.score.stage, this.tank.x, this.tank.y - 30)
    if (this.stage >= R.stages.length) return this.end(true)
    this.hearts = Math.min(this.maxHearts, this.hearts + 1)
    this.hud.hearts(this.hearts, this.maxHearts)
    this.hud.popup(null, '클리어!')
    sfx.win()
    this.clearT = 1.8
  }

  async nextStage() {
    // the gunner of the stage just cleared picks a silly upgrade
    const { gunner } = this.roles()
    const slot = this.solo ? 1 : gunner
    const pool = R.upgrades.filter(u => u.id === 'armor' || !this.ups[u.id])
    const options = Phaser.Utils.Array.Shuffle([...pool]).slice(0, 3)
    this.picking = true
    const i = await pickUpgrade(this.ui, { slot, name: this.players.find(p => p.slot === slot)?.name ?? this.players[0].name, options: options.map(o => ({ name: o.name, desc: o.desc, level: 1 })) })
    const up = options[i]
    this.ups[up.id] = (this.ups[up.id] || 0) + 1
    if (up.id === 'armor') { this.maxHearts += 2; this.hearts += 2; this.hud.hearts(this.hearts, this.maxHearts) }
    this.picking = false
    this.fx.clear()
    this.startStage()
    if (!this.solo) this.hud.popup(null, '자리 바꾸기!')
  }

  end(won) {
    this.over = true
    if (won) {
      this.score += this.hearts * R.score.heart
      this.hud.setScore('team', this.score)
      this.hud.popup(null, '요새 함락!')
      sfx.win()
    } else {
      this.hud.popup(null, '탱크 고장…')
      sfx.lose()
      this.fx.burst(this.tank.x, this.tank.y, { n: 30, color: [C.p1, C.p2, C.ink, C.orange], shape: 'square', speed: [150, 420], size: [5, 11] })
    }
    this.onEnd({
      mode: 'team',
      headline: won ? '요새 함락!' : '탱크 고장…',
      scoreLabel: `${won ? R.stages.length : this.stage - 1}/${R.stages.length} 요새`,
      players: this.players.map(p => ({ ...p, score: this.score, points: this.score }))
    })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    for (const m of this.marks) {
      const k = 1 - m.t / m.max
      g.fillStyle(C.red, 0.15 + k * 0.2).fillCircle(m.x, m.y, E.mortarRadius)
      g.lineStyle(5, C.red, 0.9).strokeCircle(m.x, m.y, E.mortarRadius)
      g.lineStyle(5, C.white).strokeCircle(m.x, m.y, E.mortarRadius * (1 - k) + 6)
    }
    for (const e of this.enemies) this.drawEnemy(e)
    for (const d of this.drones) {
      const s = 1 + Math.sin(d.wob * 2) * 0.1
      P.poly([{ x: d.x, y: d.y - 14 * s }, { x: d.x + 14 * s, y: d.y }, { x: d.x, y: d.y + 14 * s }, { x: d.x - 14 * s, y: d.y }], ENEMY, { shine: true })
      g.fillStyle(ENEMY_LIGHT).fillCircle(d.x, d.y, 5)
    }
    if (!(this.over && this.hearts <= 0)) this.drawTank()
    for (const b of this.bullets) P.circle(b.x, b.y, b.r, C.orange, { shadow: false, shine: true })
    for (const s of this.shells) {
      const col = this.roles().gCol
      P.circle(s.x, s.y, s.r, s.big ? C.ink : C.white, { shadow: false })
      g.fillStyle(col).fillCircle(s.x, s.y, s.r * 0.5)
    }
    this.fx.draw(g)
  }

  drawEnemy(e) {
    const g = this.g
    const P = this.P
    const col = e.flash > 0 ? C.white : ENEMY
    if (e.kind === 'turret' || e.kind === 'gun') {
      P.rect(e.x - 20, e.y - 20, 40, 40, shade(col, 0.15), { r: 8 })
      const kick = (e.kick || 0) * 6
      P.stick(e.x, e.y, e.x + Math.cos(e.aim) * (30 - kick), e.y + Math.sin(e.aim) * (30 - kick), e.kind === 'gun' ? 14 : 10, col, { shadow: false })
      P.circle(e.x, e.y, 14, col, { shadow: false, shine: true })
      g.fillStyle(ENEMY_LIGHT).fillCircle(e.x, e.y, 5)
    } else if (e.kind === 'mortar') {
      P.circle(e.x, e.y, 22, shade(col, 0.15), {})
      P.circle(e.x, e.y, 14 + (e.kick || 0) * 4, col, { shadow: false, shine: true })
      g.fillStyle(C.ink).fillCircle(e.x, e.y, 8)
    } else if (e.kind === 'nest') {
      P.poly([0, 1, 2, 3, 4, 5].map(i => ({ x: e.x + Math.cos(i * 1.047) * 26, y: e.y + Math.sin(i * 1.047) * 26 })), col, { shine: true })
      g.fillStyle(ENEMY_LIGHT).fillCircle(e.x, e.y, 8 + Math.sin(this.t * 6) * 2)
    } else if (e.kind === 'core') {
      P.rect(e.x - 58, e.y - 58, 116, 116, shade(col, 0.1), { r: 14, shine: true })
      P.circle(e.x, e.y, 32, e.open ? ENEMY_LIGHT : col, { shadow: false, shine: true })
      if (!e.open) g.lineStyle(6, C.cyan, 0.7 + Math.sin(this.t * 5) * 0.3).strokeCircle(e.x, e.y, 48)
      else {
        const f = e.hp / E.coreHp
        g.lineStyle(8, C.ink, 0.4).strokeCircle(e.x, e.y, 46)
        g.lineStyle(8, C.yellow).beginPath().arc(e.x, e.y, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f).strokePath()
      }
    }
  }

  drawTank() {
    const k = this.tank
    const g = this.g
    const P = this.P
    if (k.hurt > 0 && Math.floor(k.hurt * 12) % 2) return
    const { dCol, gCol } = this.roles()
    const ca = Math.cos(k.a), sa = Math.sin(k.a)
    const pt = (u, v) => ({ x: k.x + u * ca - v * sa, y: k.y + u * sa + v * ca })
    const s = 1 + k.squash * 0.06
    // treads with moving links
    for (const side of [-1, 1]) {
      P.poly([pt(-30 * s, side * 15), pt(30 * s, side * 15), pt(30 * s, side * 26), pt(-30 * s, side * 26)], C.ink, { shadow: side === 1 })
      g.lineStyle(3, 0x6a7088)
      for (let u = -26; u < 28; u += 9) {
        const uu = -26 + ((u + 26 + k.tread * 0.5) % 54 + 54) % 54
        const a = pt(uu, side * 16), b = pt(uu, side * 25)
        g.lineBetween(a.x, a.y, b.x, b.y)
      }
    }
    // hull in the driver's colour
    P.poly([pt(-26, -16), pt(28, -16), pt(34, 0), pt(28, 16), pt(-26, 16)], dCol, { shadow: false, shine: true })
    // turret and barrel in the gunner's colour
    const kick = k.kick * 7
    const bx = Math.cos(k.ta), by = Math.sin(k.ta)
    P.stick(k.x + bx * 8, k.y + by * 8, k.x + bx * (44 - kick), k.y + by * (44 - kick), 11, shade(gCol, -0.1), { shadow: false })
    P.circle(k.x, k.y, 17, gCol, { shadow: false, shine: true })
    // big-shell reload ring
    if (k.big > 0) {
      g.lineStyle(5, C.ink, 0.25).strokeCircle(k.x, k.y, 44)
      g.lineStyle(5, C.white).beginPath().arc(k.x, k.y, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k.big / T.bigCooldown)).strokePath()
    }
    void mix
  }
}
