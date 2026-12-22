// 탐험선 크루 (Expedition Crew, game-options #3).
// Run between the helm, two cannons, the shield and the repairs to get one ship through three sectors.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const SHIP = { x: 620, y: 440, rx: 360, ry: 140 }
const STATIONS = [
  { id: 'helm', name: '키', x: 330, y: 440 },
  { id: 'gunL', name: '대포', x: 600, y: 340, base: -Math.PI / 2 },
  { id: 'gunR', name: '대포', x: 600, y: 540, base: Math.PI / 2 },
  { id: 'shield', name: '방패', x: 820, y: 440 }
]
const SONG = {
  bpm: 118,
  tracks: [
    { notes: 'D3 - A2 - D3 - F3 - C3 - G2 - A2 - E3 -', vol: 0.15, type: 'triangle' },
    { notes: 'D5 - F5 - A5 - G5 F5 E5 - C5 - D5 - - - A4 - D5 - F5 - E5 D5 C5 - A4 - D5 - - -', vol: 0.045, len: 0.6 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const inHull = (x, y, k = 1) => ((x - SHIP.x) / (SHIP.rx * k)) ** 2 + ((y - SHIP.y) / (SHIP.ry * k)) ** 2 < 1

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동·조작' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '맡기·쏘기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '내리기' }] })), 15000)
    const scene = new ShipScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.cyan })
    music(SONG)
    return g
  }
})

class ShipScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('ship')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: 480 + i * 80, y: 440, vx: 0, vy: 0, station: null, squash: 0 }))
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.maxHull = this.solo ? R.soloHull : R.hull
    this.hull = this.maxHull
    this.score = 0
    this.sector = -1
    this.ups = {}
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.seaG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.signs = STATIONS.map(st => this.add.text(st.x, st.y + 38, st.name, worldText(S, '#ffffff', 16)).setOrigin(0.5).setDepth(20))
    this.t = 0
    this.world = 0
    this.steer = 0
    this.aim = { gunL: -Math.PI / 2, gunR: Math.PI / 2 }
    this.cool = { gunL: 0, gunR: 0 }
    this.shieldA = 0
    this.holes = []
    this.hud.hearts(Math.ceil(this.hull / 5), Math.ceil(this.maxHull / 5))
    this.nextSector()
  }

  nextSector() {
    this.sector++
    this.def = R.sectors[this.sector]
    this.left = this.def.seconds
    this.rocks = []; this.enemies = []; this.shots = []; this.eshots = []; this.tentacles = []
    this.phase = 'sail'
    this.spawnT = 2
    if (this.def.boss) this.kraken = { hp: R.kraken.hp, cool: 2, flash: 0, y: 440 }
    this.hud.popup(`${this.sector + 1}/3`, this.def.name)
  }

  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); if (x != null) this.fx.text(x, y - 30, `+${n}`, S.c.accent, 24) }

  damage(n, x, y) {
    if (this.phase === 'done') return
    this.hull = Math.max(0, this.hull - n)
    this.hud.hearts(Math.ceil(this.hull / 5), Math.ceil(this.maxHull / 5))
    this.fx.shake(150, 0.008)
    this.fx.burst(x, y, { n: 12, color: [C.wood, C.white, C.orange], shape: 'square', speed: [80, 240], size: [4, 8] })
    sfx.hit()
    // a hole where it hit, if it's on the deck
    if (inHull(x, y, 0.9) && this.holes.length < 6) this.holes.push({ x, y, fix: 0 })
    if (this.hull <= 0) this.end(false)
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'sail') {
      this.world += R.speed * dt
      if (!this.def.boss) {
        this.left -= dt
        this.hud.setClock(clockText(this.left), this.left < 10)
        if (this.left <= 0) return this.sectorDone()
      } else this.hud.setClock('보스')
      for (const p of this.players) this.updatePlayer(p, dt)
      this.spawn(dt)
      this.updateThreats(dt)
      this.updateShots(dt)
      for (const h of this.holes) this.hull = Math.max(0, this.hull - R.hole.leak * dt * 0.2)
      if (this.hull <= 0) this.end(false)
      if (this.cool.gunL > 0) this.cool.gunL -= dt
      if (this.cool.gunR > 0) this.cool.gunR -= dt
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    const s = p.slot
    p.squash = approach(p.squash, 0, 8, dt)
    if (p.station) {
      const st = p.station
      p.x = approach(p.x, st.x, 12, dt); p.y = approach(p.y, st.y, 12, dt)
      const lr = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      const ud = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      if (st.id === 'helm') this.steer = Phaser.Math.Clamp(this.steer + ud * R.steer * dt, -260, 260)
      else if (st.id === 'shield') this.shieldA += lr * R.shield.turn * dt
      else {
        this.aim[st.id] += lr * R.cannon.turn * dt
        if (input.isDown(s, 'action') && this.cool[st.id] <= 0) this.fire(st)
      }
      if (input.wasPressed(s, 'special')) { p.station = null; sfx.back() }
      return
    }
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    p.vx = approach(p.vx, l ? ix / l * 250 : 0, 14, dt)
    p.vy = approach(p.vy, l ? iy / l * 250 : 0, 14, dt)
    let nx = p.x + p.vx * dt, ny = p.y + p.vy * dt
    if (!inHull(nx, ny, 0.92)) { nx = p.x; ny = p.y }
    p.x = nx; p.y = ny
    // bumping into each other on deck
    for (const o of this.players) {
      if (o === p) continue
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy)
      if (d < 38 && d > 0) { const push = (38 - d) / 2; p.x -= dx / d * push; p.y -= dy / d * push; if (!o.station && inHull(o.x + dx / d * push, o.y + dy / d * push, 0.92)) { o.x += dx / d * push; o.y += dy / d * push } }
    }
    // repairs: hold action on a hole
    const hole = this.holes.find(h => Math.hypot(h.x - p.x, h.y - p.y) < 34)
    if (hole && input.isDown(s, 'action')) {
      hole.fix += dt * (this.ups.hammer ? 1.8 : 1)
      if (Math.random() < dt * 8) sfx.bump()
      if (hole.fix >= R.hole.fix) { this.holes = this.holes.filter(h => h !== hole); this.hull = Math.min(this.maxHull, this.hull + 1); this.hud.hearts(Math.ceil(this.hull / 5), Math.ceil(this.maxHull / 5)); this.fx.burst(hole.x, hole.y, { n: 8, color: [C.wood, C.white], speed: [60, 160], size: [3, 6] }); sfx.coin() }
      return
    }
    if (input.wasPressed(s, 'action')) {
      const st = STATIONS.find(st => Math.hypot(st.x - p.x, st.y - p.y) < 50 && !this.players.some(o => o.station === st))
      if (st) { p.station = st; p.squash = 1; sfx.select() }
    }
  }

  fire(st) {
    this.cool[st.id] = R.cannon.cooldown * (this.ups.fastgun ? 0.55 : 1)
    const a = this.aim[st.id]
    const big = this.ups.bigshot
    this.shots.push({ x: st.x + Math.cos(a) * 34, y: st.y + Math.sin(a) * 34, vx: Math.cos(a) * R.cannon.speed, vy: Math.sin(a) * R.cannon.speed, r: big ? 13 : 9, dmg: big ? 2 : 1, life: 1.6, from: st, travelled: 0 })
    this.fx.burst(st.x + Math.cos(a) * 40, st.y + Math.sin(a) * 40, { n: 8, color: [C.white, 0xcccccc], angle: a, spread: 1, speed: [60, 200], size: [5, 10] })
    this.fx.shake(60, 0.003)
    sfx.boom()
  }

  // ---------- threats ----------
  toScreen(wx, wy) { return { x: wx - this.world, y: wy - this.steer } }

  spawn(dt) {
    const d = this.def
    this.spawnT -= dt
    if (this.spawnT > 0) return
    this.spawnT = 0.5
    const k = this.solo ? 0.75 : 1
    if (Math.random() < d.rocks * k * 0.5) this.rocks.push({ wx: this.world + 1400, wy: this.steer + (Math.random() - 0.5) * 520, r: 36 + Math.random() * 30 })
    if (Math.random() < d.pirates * k) {
      const side = Math.random() < 0.5 ? -1 : 1
      this.enemies.push({ kind: 'pirate', x: 300 + Math.random() * 700, y: SHIP.y + side * 430, side, hp: R.pirate.hp, cool: 1.5 + Math.random(), flash: 0 })
    }
    if (d.serpents && Math.random() < d.serpents * k) {
      const a = Math.random() * Math.PI * 2
      this.enemies.push({ kind: 'serpent', x: SHIP.x + Math.cos(a) * 470, y: SHIP.y + Math.sin(a) * 260, hp: R.serpent.hp, cool: 1.2, rise: 0, flash: 0 })
    }
  }

  updateThreats(dt) {
    // rocks drift past: steer away from them
    for (const r of this.rocks) {
      const p = this.toScreen(r.wx, r.wy)
      r.sx = p.x; r.sy = p.y
      const dx = (p.x - SHIP.x) / (SHIP.rx + r.r), dy = (p.y - SHIP.y) / (SHIP.ry + r.r)
      if (!r.hit && dx * dx + dy * dy < 1) { r.hit = true; this.damage(3, p.x - r.r * 0.6, p.y); this.fx.shake(250, 0.015) }
      if (p.x < -100) r.gone = true
    }
    this.rocks = this.rocks.filter(r => !r.gone)
    for (const e of this.enemies) {
      if (e.flash > 0) e.flash -= dt
      e.cool -= dt
      if (e.kind === 'pirate') {
        const ty = SHIP.y + e.side * (e.side < 0 ? 230 : 250)
        e.y = approach(e.y, ty, 1.2, dt)
        e.x += Math.sin(this.t * 0.5 + e.side) * 30 * dt
        if (e.cool <= 0) { e.cool = R.pirate.every; this.enemyShot(e.x, e.y, 320) }
      } else if (e.kind === 'serpent') {
        e.rise = Math.min(1, e.rise + dt)
        if (e.cool <= 0 && e.rise >= 1) { e.cool = R.serpent.every; this.enemyShot(e.x, e.y, 280, 2) }
      }
    }
    if (this.def.storm && Math.random() < dt * 0.25) {
      // lightning: a warning circle on the deck, then a strike
      const x = SHIP.x + (Math.random() - 0.5) * SHIP.rx * 1.4, y = SHIP.y + (Math.random() - 0.5) * SHIP.ry * 1.2
      this.tentacles.push({ x, y, t: 1.2, kind: 'bolt' })
    }
    const kr = this.kraken
    if (kr) {
      kr.cool -= dt
      if (kr.flash > 0) kr.flash -= dt
      kr.y = SHIP.y + Math.sin(this.t * 0.6) * 120
      if (kr.cool <= 0) {
        kr.cool = R.kraken.every
        // tentacles slam onto the deck (warned first), or ink shots
        if (Math.random() < 0.6) for (let i = 0; i < 2; i++) this.tentacles.push({ x: SHIP.x + (Math.random() - 0.2) * SHIP.rx, y: SHIP.y + (Math.random() - 0.5) * SHIP.ry * 1.3, t: 1.3, kind: 'tentacle' })
        else for (const o of [-0.3, 0, 0.3]) this.eshots.push({ x: 1160, y: kr.y, vx: Math.cos(Math.PI + o) * 300, vy: Math.sin(Math.PI + o) * 300 + (SHIP.y - kr.y) * 0.4, r: 12, ink: true })
      }
    }
    for (const tn of this.tentacles) {
      tn.t -= dt
      if (tn.t <= 0 && !tn.done) {
        tn.done = true
        this.damage(tn.kind === 'bolt' ? 2 : 3, tn.x, tn.y)
        for (const p of this.players) if (Math.hypot(p.x - tn.x, p.y - tn.y) < 60) { p.station = null; p.vx = (p.x - tn.x) * 8; p.vy = (p.y - tn.y) * 8; p.squash = 1 }
        this.fx.ring(tn.x, tn.y, { color: tn.kind === 'bolt' ? C.yellow : C.purple, r0: 10, r1: 80, width: 12 })
        tn.linger = 0.6
      }
      if (tn.done) tn.linger -= dt
    }
    this.tentacles = this.tentacles.filter(tn => !tn.done || tn.linger > 0)
  }

  enemyShot(x, y, speed, dmg = 1) {
    const a = Math.atan2(SHIP.y - y + (Math.random() - 0.5) * 120, SHIP.x - x + (Math.random() - 0.5) * 300)
    this.eshots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 10, dmg })
    sfx.shoot()
  }

  shieldBlocks(x, y) {
    const d = Math.hypot(x - SHIP.x, y - SHIP.y)
    const arc = R.shield.arc * (this.ups.wide ? 1.5 : 1)
    if (Math.abs(d - R.shield.radius) > 26 && !(d < R.shield.radius + 26 && d > R.shield.radius - 40)) return false
    return Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(y - SHIP.y, x - SHIP.x) - this.shieldA)) < arc
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt
      s.travelled += Math.hypot(s.vx, s.vy) * dt
      // aimed across your own deck: it hits your own ship
      if (s.travelled > 60 && inHull(s.x, s.y, 0.95) && !s.self) { s.self = true; s.life = 0; this.damage(2, s.x, s.y); this.fx.text(s.x, s.y - 30, '아군 포격!', S.c.white, 22) }
      for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - s.x, e.y - s.y) < 46) { s.life = 0; this.hitEnemy(e, s.dmg) }
      for (const r of this.rocks) if (r.sx != null && Math.hypot(r.sx - s.x, r.sy - s.y) < r.r) s.life = 0
      if (this.kraken && Math.hypot(1160 - s.x, this.kraken.y - s.y) < 90) { s.life = 0; this.hitKraken(s.dmg, s.x, s.y) }
    }
    this.shots = this.shots.filter(s => s.life > 0 && s.x > -50 && s.x < 1330 && s.y > 60 && s.y < 780)
    for (const s of this.eshots) {
      s.x += s.vx * dt; s.y += s.vy * dt
      if (this.shieldBlocks(s.x, s.y)) { s.dead = true; this.fx.burst(s.x, s.y, { n: 6, color: [C.cyan, C.white], speed: [60, 160], size: [3, 6] }); sfx.card(); continue }
      if (inHull(s.x, s.y)) { s.dead = true; this.damage(s.dmg || 1, s.x, s.y) }
    }
    this.eshots = this.eshots.filter(s => !s.dead && s.x > -50 && s.x < 1330 && s.y > 60 && s.y < 780)
  }

  hitEnemy(e, n) {
    e.hp -= n
    e.flash = 0.1
    sfx.hit()
    if (e.hp > 0) return
    e.dead = true
    this.addScore(R.score[e.kind], e.x, e.y)
    this.fx.burst(e.x, e.y, { n: 18, color: [C.wood, C.white, C.orange], shape: 'square', speed: [100, 300], size: [5, 10] })
    this.fx.ring(e.x, e.y, { color: C.white, r0: 10, r1: 80 })
    this.enemies = this.enemies.filter(o => !o.dead)
  }

  hitKraken(n, x, y) {
    const kr = this.kraken
    kr.hp -= n
    kr.flash = 0.1
    this.fx.burst(x, y, { n: 6, color: [C.purple, C.white], speed: [60, 180], size: [3, 7] })
    sfx.hit()
    if (kr.hp <= 0) {
      this.addScore(R.score.kraken, 1160, kr.y)
      this.fx.burst(1160, kr.y, { n: 50, color: [C.purple, C.pink, C.white], shape: 'square', speed: [120, 420], size: [6, 12] })
      this.fx.slowmo(0.3, 1.2)
      this.kraken = null
      this.end(true)
    }
  }

  async sectorDone() {
    this.phase = 'between'
    this.addScore(R.score.sector, 640, 300)
    this.hud.popup(null, '통과!')
    sfx.win()
    this.eshots = []; this.tentacles = []
    await new Promise(r => setTimeout(r, 1200))
    // route choice: treasure island (upgrade) or calm sea (repair)
    this.picking = true
    const slot = this.players[this.sector % this.players.length].slot
    const name = this.players.find(p => p.slot === slot).name
    const routes = [{ name: '보물섬', desc: '배 강화 하나' }, { name: '잔잔한 바다', desc: '배 수리 전부' }]
    const i = await pickUpgrade(this.ui, { slot, name, options: routes.map(r => ({ ...r, level: 1 })) })
    if (i === 0) {
      const opts = Phaser.Utils.Array.Shuffle(R.upgrades.filter(u => !this.ups[u.id])).slice(0, 3)
      if (opts.length) { const j = await pickUpgrade(this.ui, { slot, name, options: opts.map(o => ({ name: o.name, desc: o.desc, level: 1 })) }); this.ups[opts[j].id] = 1 }
    } else { this.hull = this.maxHull; this.holes = []; this.hud.hearts(Math.ceil(this.hull / 5), Math.ceil(this.maxHull / 5)) }
    this.picking = false
    this.nextSector()
  }

  end(won) {
    if (this.phase === 'done') return
    this.phase = 'done'
    const total = this.score + Math.round(this.hull) * R.score.hull
    this.hud.setScore('team', total)
    if (won) { this.hud.popup(null, '크라켄 격파!'); sfx.win() } else { this.hud.popup(null, '침몰…'); sfx.lose() }
    this.onEnd({ mode: 'team', headline: won ? '탐험 성공!' : '침몰…', scoreLabel: `${won ? 3 : this.sector + 1}/3 바다`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total })) })
  }

  // ---------- drawing ----------
  render() {
    const sea = this.seaG
    sea.clear()
    const col = C[this.def?.sea ?? 'cyan']
    sea.fillStyle(col).fillRect(0, 0, 1280, 720)
    sea.lineStyle(5, shade(col, 0.25), 0.6)
    const off = this.world % 160
    for (let y = 120 - (this.steer % 120 + 120) % 120; y < 760; y += 120) for (let x = -off; x < 1300; x += 160) sea.lineBetween(x, y + Math.sin(x * 0.01 + this.t) * 6, x + 50, y + Math.sin(x * 0.01 + this.t) * 6)
    if (this.def?.storm) { sea.fillStyle(0x000000, 0.18).fillRect(0, 0, 1280, 720) }
    const g = this.g
    const P = this.P
    g.clear()
    for (const r of this.rocks) if (r.sx != null) { g.lineStyle(5, C.white, 0.6).strokeCircle(r.sx, r.sy, r.r + 8); P.circle(r.sx, r.sy, r.r, C.rock, { shine: true }) }
    // the wake behind the ship
    g.fillStyle(C.white, 0.5)
    for (let i = 0; i < 6; i++) g.fillEllipse(SHIP.x - SHIP.rx - 20 - i * 40 + (this.world % 40), SHIP.y + Math.sin(this.t * 3 + i) * 10, 50 - i * 6, 20 - i * 2)
    this.drawShip()
    for (const e of this.enemies) this.drawEnemy(e)
    if (this.kraken) this.drawKraken()
    for (const tn of this.tentacles) {
      if (!tn.done) { const k = 1 - tn.t / 1.3; g.fillStyle(C.red, 0.2 + k * 0.25).fillCircle(tn.x, tn.y, 60); g.lineStyle(4, C.red).strokeCircle(tn.x, tn.y, 60); g.lineStyle(4, C.white).strokeCircle(tn.x, tn.y, 60 * k) } else if (tn.kind === 'tentacle') { P.ellipse(tn.x, tn.y, 60, 120, C.purple, { shine: true }) } else { g.lineStyle(10, C.yellow).lineBetween(tn.x, tn.y, tn.x + 30, 60) }
    }
    for (const s of this.shots) P.circle(s.x, s.y, s.r, C.ink, { shadow: false, shine: true })
    for (const s of this.eshots) P.circle(s.x, s.y, s.r, s.ink ? C.purple : C.orange, { shadow: false, shine: true })
    for (const p of this.players) this.drawPlayer(p)
    this.fx.draw(g)
  }

  drawShip() {
    const g = this.g
    const P = this.P
    // hull: an ellipse with a pointed bow
    const pts = []
    for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + i / 40 * Math.PI * 2; let x = SHIP.x + Math.cos(a) * SHIP.rx, y = SHIP.y + Math.sin(a) * SHIP.ry; if (Math.cos(a) > 0.6) x += (Math.cos(a) - 0.6) * 140; pts.push({ x, y }) }
    P.poly(pts, C.wood, { shine: false })
    g.fillStyle(0xe0b07a).fillEllipse(SHIP.x - 10, SHIP.y, SHIP.rx * 1.85, SHIP.ry * 1.7)
    g.lineStyle(3, 0xc8955f)
    for (let y = SHIP.y - SHIP.ry + 40; y < SHIP.y + SHIP.ry - 30; y += 34) { const hw = SHIP.rx * 0.9 * Math.sqrt(Math.max(0, 1 - ((y - SHIP.y) / (SHIP.ry * 0.85)) ** 2)); g.lineBetween(SHIP.x - 10 - hw, y, SHIP.x - 10 + hw, y) }
    // masts
    for (const x of [470, 720]) { P.circle(x, SHIP.y, 18, C.brown, { shadow: false }); g.fillStyle(C.white, 0.85).fillEllipse(x + 6, SHIP.y, 40, 150) }
    // shield arc
    const arc = R.shield.arc * (this.ups.wide ? 1.5 : 1)
    g.lineStyle(12, C.cyan, 0.85).beginPath().arc(SHIP.x, SHIP.y, R.shield.radius, this.shieldA - arc, this.shieldA + arc).strokePath()
    // stations
    for (const st of STATIONS) {
      const taken = this.players.find(p => p.station === st)
      P.circle(st.x, st.y, 26, taken ? shade(pcol(taken.slot), 0.3) : 0xf2e6d0, { shadow: false, shine: true })
      if (st.id === 'helm') { g.lineStyle(5, C.brown).strokeCircle(st.x, st.y, 16); for (let i = 0; i < 6; i++) { const a = i * 1.047 + this.steer * 0.01; g.lineBetween(st.x, st.y, st.x + Math.cos(a) * 22, st.y + Math.sin(a) * 22) } }
      else if (st.id === 'shield') { g.fillStyle(C.cyan).fillCircle(st.x, st.y, 12) }
      else { const a = this.aim[st.id]; P.stick(st.x, st.y, st.x + Math.cos(a) * 46, st.y + Math.sin(a) * 46, 16, C.ink, { shadow: false }) }
    }
    for (const h of this.holes) {
      g.fillStyle(C.ink).fillEllipse(h.x, h.y, 40, 26)
      g.fillStyle(C.water).fillEllipse(h.x, h.y, 30, 18)
      if (h.fix > 0) { g.lineStyle(5, C.white).beginPath().arc(h.x, h.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.fix / R.hole.fix).strokePath() }
    }
  }

  drawEnemy(e) {
    const P = this.P
    const g = this.g
    const col = e.flash > 0 ? C.white : null
    if (e.kind === 'pirate') {
      P.ellipse(e.x, e.y, 120, 60, col ?? C.brown, { shine: true })
      g.fillStyle(C.ink).fillEllipse(e.x, e.y, 60, 30)
      g.fillStyle(C.ink).fillTriangle(e.x - 6, e.y - 70, e.x - 6, e.y - 10, e.x + 30, e.y - 30)
    } else {
      const r = 30 * e.rise
      P.circle(e.x, e.y, r, col ?? C.green, { shine: true })
      for (let i = 1; i < 4; i++) P.circle(e.x - i * 26 * Math.sign(e.x - SHIP.x), e.y + Math.sin(this.t * 4 + i) * 10, r * (1 - i * 0.2), shade(C.green, -0.15), { shadow: false })
    }
  }

  drawKraken() {
    const kr = this.kraken
    const P = this.P
    const col = kr.flash > 0 ? C.white : C.purple
    for (let i = 0; i < 4; i++) { const a = Math.PI * 0.6 + i * 0.25; P.stick(1160, kr.y, 1160 + Math.cos(a + Math.sin(this.t * 2 + i) * 0.2) * 160, kr.y + Math.sin(a) * 200 - 100, 20, shade(col, -0.15), { shadow: false }) }
    P.ellipse(1160, kr.y, 170, 200, col, { shine: true })
    this.g.fillStyle(C.yellow).fillCircle(1120, kr.y - 20, 14)
    P.rect(1060, kr.y - 130, 200, 18, C.ink, { r: 6, shadow: false })
    this.g.fillStyle(C.red).fillRect(1064, kr.y - 126, 192 * Math.max(0, kr.hp / R.kraken.hp), 10)
  }

  drawPlayer(p) {
    const P = this.P
    const col = pcol(p.slot)
    const s = 1 + p.squash * 0.15
    this.g.fillStyle(0x000000, 0.2).fillEllipse(p.x, p.y + 15, 32, 10)
    if (p.slot === 1) P.circle(p.x, p.y, 17 * s, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 20 * s }, { x: p.x + 19 * s, y: p.y + 13 }, { x: p.x - 19 * s, y: p.y + 13 }], col, { shadow: false, shine: true })
  }
}
