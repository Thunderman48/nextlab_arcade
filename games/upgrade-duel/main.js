// 업그레이드 결투 (Upgrade Duel, game-options #1).
// One hit ends a round. The loser picks an upgrade card; the winner adds a trap to the arena.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { COLOR, LIGHT, SHAPE, fill } from '../../shared/ui.js'
import { pickUpgrade } from '../../shared/upgrade-pick.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const SONG = {
  bpm: 140,
  tracks: [
    { notes: 'E2 E3 E2 E3 G2 G3 G2 G3 A2 A3 A2 A3 B2 B3 D3 B2', vol: 0.15, type: 'triangle' },
    { notes: 'E4 - G4 - B4 - A4 G4 - - E4 - D4 - E4 - G4 - B4 - D5 - B4 - A4 G4 A4 - - -', vol: 0.05, len: 0.5 }
  ]
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.versus(players)
    hud.keyHints([
      { slot: 1, items: [{ keys: ['W'], label: '점프' }, { keys: ['E'], label: '쏘기' }] },
      { slot: 2, items: [{ keys: ['↑'], label: '점프' }, { keys: ['.'], label: '쏘기' }] }
    ])
    const scene = new DuelScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene)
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
    this.bgG = this.add.graphics()
    this.g = this.add.graphics()
    this.labels = {}
    for (const p of this.players) {
      this.labels[p.slot] = this.add.text(0, 0, `${p.slot}P`, { fontFamily: 'Black Han Sans', fontSize: '17px', color: LIGHT[p.slot], stroke: '#0f1630', strokeThickness: 5 }).setOrigin(0.5)
    }
    this.startRound()
  }

  lv(slot, id) { return this.level[slot][id] || 0 }

  startRound() {
    this.round++
    this.arena = R.arenas[(this.round - 1) % R.arenas.length]
    this.solids = this.arena.solids.map(([x, y, w, h]) => ({ x, y, w, h }))
    this.wall = this.hazards.some(z => z.id === 'wall') ? { x: 625, y: 120, w: 30, h: 220, t: 0 } : null
    this.spikes = this.hazards.some(z => z.id === 'spikes')
      ? this.solids.filter(s => s.w > 150 && s.h <= 30).slice(0, 2).map(s => ({ x: s.x + s.w * 0.3, y: s.y - 14, w: s.w * 0.4, h: 14 }))
      : []
    this.gravity = R.player.gravity * (this.hazards.some(z => z.id === 'lowgrav') ? 0.5 : 1)
    this.wind = this.hazards.some(z => z.id === 'wind') ? (this.round % 2 ? 1 : -1) * 140 : 0
    this.time0 = 0
    this.over = false
    this.bullets = []
    this.booms = []
    const P = R.player
    this.fighters = this.players.map((p, i) => ({
      slot: p.slot, name: p.name,
      x: this.arena.spawn[i][0] - P.w / 2, y: this.arena.spawn[i][1] - P.h, w: P.w, h: P.h,
      vx: 0, vy: 0, face: i === 0 ? 1 : -1, onGround: false, jumpsLeft: 0,
      cool: 0, shield: this.lv(p.slot, 'shield'), dead: false, flash: 0
    }))
    this.drawArena()
    this.hud.setClock(clockText(R.roundSeconds), `라운드 ${this.round} · ${R.winScore}점 선취`)
    if (this.round > 1) this.hud.popup(null, this.arena.name)
  }

  drawArena() {
    const g = this.bgG
    g.clear()
    g.fillStyle(0x2b3a66).fillRect(0, 0, 1280, 720)
    g.fillStyle(0x33447a)
    for (let x = 0; x < 1280; x += 160) g.fillRect(x + 40, 120, 80, 520)
    for (const s of this.solids) {
      g.fillStyle(0x0f1630).fillRect(s.x, s.y, s.w, s.h)
      g.fillStyle(0x24305a).fillRect(s.x, s.y, s.w, 6)
    }
    g.fillStyle(0xe8202a)
    for (const s of this.spikes) {
      for (let x = s.x; x < s.x + s.w - 1; x += 14) g.fillTriangle(x, s.y + s.h, x + 7, s.y, x + 14, s.y + s.h)
    }
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const dt = Math.min(0.033, deltaMs / 1000)
    if (this.ctl.paused || this.picking) { this.render(); input.flush(); return }
    if (!this.over) {
      this.time0 += dt
      const left = R.roundSeconds - this.time0
      this.hud.setClock(clockText(Math.max(0, left)), `라운드 ${this.round} · ${R.winScore}점 선취`)
      if (left <= 0) this.endRound(null, 'time')
    }
    if (this.wall) {
      this.wall.t += dt
      this.wall.y = 200 + Math.sin(this.wall.t * 1.3) * 170
    }
    for (const f of this.fighters) this.updateFighter(f, dt)
    this.updateBullets(dt)
    for (const b of this.booms) b.life -= dt
    this.booms = this.booms.filter(b => b.life > 0)
    if (this.over && this.nextIn != null) {
      this.nextIn -= dt
      if (this.nextIn <= 0) { this.nextIn = null; this.afterRound() }
    }
    this.render()
    input.flush()
  }

  solidsNow() { return this.wall ? [...this.solids, this.wall] : this.solids }

  updateFighter(f, dt) {
    if (f.dead) { f.vy += this.gravity * dt; f.y += f.vy * dt; f.x += f.vx * dt; return }
    const P = R.player
    const p = f.slot
    if (f.flash > 0) f.flash -= dt
    f.cool -= dt
    const speed = P.speed * (1 + 0.25 * this.lv(p, 'legs'))
    let dir = 0
    if (!this.over) {
      if (input.isDown(p, 'left')) dir -= 1
      if (input.isDown(p, 'right')) dir += 1
    }
    if (dir) f.face = dir
    f.vx = dir * speed + this.wind
    if (f.onGround) f.jumpsLeft = P.jumps + this.lv(p, 'double')
    if (!this.over && input.wasPressed(p, 'up') && f.jumpsLeft > 0) {
      f.vy = -P.jump * (1 + 0.15 * this.lv(p, 'spring'))
      f.jumpsLeft--
      f.onGround = false
      sfx.card()
    }
    if (!this.over && input.isDown(p, 'action') && f.cool <= 0) this.shoot(f)
    f.vy = Math.min(f.vy + this.gravity * dt, 1100)
    // move on each axis separately and push out of solids
    f.x += f.vx * dt
    for (const s of this.solidsNow()) if (overlap(f, s)) f.x = f.vx > 0 ? s.x - f.w : f.vx < 0 ? s.x + s.w : (f.x + f.w / 2 < s.x + s.w / 2 ? s.x - f.w : s.x + s.w)
    f.y += f.vy * dt
    f.onGround = false
    for (const s of this.solidsNow()) {
      if (!overlap(f, s)) continue
      if (f.vy > 0) { f.y = s.y - f.h; f.onGround = true } else f.y = s.y + s.h
      f.vy = 0
    }
    if (this.spikes.some(s => overlap(f, s))) this.kill(f, null, 'spikes')
    if (f.y > 760) this.kill(f, null, 'fall')
  }

  shoot(f) {
    const p = f.slot
    const B = R.bullet
    f.cool = R.player.cooldown * Math.pow(0.7, this.lv(p, 'rapid'))
    const n = 1 + 2 * this.lv(p, 'spread')
    const speed = B.speed * Math.pow(0.75, this.lv(p, 'giant')) * (1 + 0.3 * this.lv(p, 'fast'))
    const r = B.radius * (1 + 0.8 * this.lv(p, 'giant'))
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.12
      this.bullets.push({
        from: p, x: f.x + f.w / 2 + f.face * (f.w / 2 + r), y: f.y + f.h * 0.4,
        vx: Math.cos(a) * speed * f.face, vy: Math.sin(a) * speed, r,
        bounces: 2 * this.lv(p, 'bounce'), homing: this.lv(p, 'homing'), boom: this.lv(p, 'boom'), life: B.life
      })
    }
    sfx.shoot()
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      b.life -= dt
      if (b.homing) {
        const t = this.fighters.find(f => f.slot !== b.from && !f.dead)
        if (t) {
          const want = Math.atan2(t.y + t.h / 2 - b.y, t.x + t.w / 2 - b.x)
          const cur = Math.atan2(b.vy, b.vx)
          const sp = Math.hypot(b.vx, b.vy)
          const turn = Phaser.Math.Angle.Wrap(want - cur)
          const na = cur + Phaser.Math.Clamp(turn, -1, 1) * 2.2 * b.homing * dt
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp
        }
      }
      b.vx += this.wind * 0.8 * dt
      // small steps so fast bullets don't skip through thin platforms
      const steps = Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 8)
      for (let s = 0; s < steps && b.life > 0; s++) {
        b.x += (b.vx * dt) / steps
        const box = () => ({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })
        let hit = this.solidsNow().find(o => overlap(box(), o))
        if (hit) { if (!this.bounce(b, 'x')) break; b.x += (-b.vx * dt) / steps * 2 }
        b.y += (b.vy * dt) / steps
        hit = this.solidsNow().find(o => overlap(box(), o))
        if (hit) { if (!this.bounce(b, 'y')) break; b.y += (-b.vy * dt) / steps * 2 }
        for (const f of this.fighters) {
          if (f.dead || (f.slot === b.from && b.life > R.bullet.life - 0.15)) continue
          if (overlap(box(), f)) {
            b.life = 0
            if (b.boom) this.explode(b)
            else this.hitFighter(f, b.from, 'kill')
            break
          }
        }
      }
      if (b.x < -50 || b.x > 1330 || b.y > 780 || b.y < -100) b.life = 0
    }
    this.bullets = this.bullets.filter(b => b.life > 0)
  }

  bounce(b, axis) {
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
    const radius = 50 + 30 * b.boom
    this.booms.push({ x: b.x, y: b.y, r: radius, life: 0.35 })
    sfx.boom()
    this.cameras.main.shake(160, 0.01)
    for (const f of this.fighters) {
      if (f.dead) continue
      const cx = Phaser.Math.Clamp(b.x, f.x, f.x + f.w), cy = Phaser.Math.Clamp(b.y, f.y, f.y + f.h)
      if (Math.hypot(cx - b.x, cy - b.y) < radius) this.hitFighter(f, b.from, f.slot === b.from ? 'self' : 'boom')
    }
  }

  hitFighter(f, by, how) {
    if (f.shield > 0) {
      f.shield--
      f.flash = 0.5
      sfx.bump()
      return
    }
    this.kill(f, by, how)
  }

  kill(f, by, how) {
    if (f.dead) return
    f.dead = true
    f.vy = -420
    f.vx = (Math.random() - 0.5) * 300
    sfx.hit()
    this.cameras.main.shake(150, 0.008)
    if (this.over) return
    // wait a moment in case both fall in the same instant
    this.over = true
    this.lastHow = how
    this.nextIn = 0.25
    this.pendingResult = true
  }

  // decide the round once the dust settles
  afterRound() {
    if (this.pendingResult) {
      this.pendingResult = false
      const alive = this.fighters.filter(f => !f.dead)
      if (alive.length === 1) return this.endRound(alive[0], this.lastHow)
      return this.endRound(null, 'draw')
    }
    if (this.loserPick) return this.doPick()
    this.startRound()
  }

  endRound(winner, how) {
    this.over = true
    const name = slot => `${SHAPE[slot]} ${this.players.find(p => p.slot === slot).name}`
    if (!winner) {
      this.hud.popup(null, '무승부')
      this.hud.caption(Phaser.Utils.Array.GetRandom(R.captions[how === 'time' ? 'time' : 'draw']))
      this.loserPick = null
      this.nextIn = 2
      return
    }
    const loser = this.fighters.find(f => f !== winner)
    this.score[winner.slot]++
    this.hud.setScore(winner.slot, this.score[winner.slot])
    this.hud.popup('+1', '명중!')
    this.hud.caption(fill(Phaser.Utils.Array.GetRandom(R.captions[how] || R.captions.kill), { w: name(winner.slot), l: name(loser.slot) }))
    sfx.point()
    if (this.score[winner.slot] >= R.winScore) {
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ ...p, score: this.score[p.slot], points: this.score[p.slot] * R.pointsPerScore })) })
      return
    }
    // the winner's trap
    const fresh = R.hazards.filter(z => !this.hazards.some(h => h.id === z.id))
    if (fresh.length) {
      const z = Phaser.Utils.Array.GetRandom(fresh)
      this.hazards.push({ ...z, by: winner.slot })
      if (this.hazards.length > R.maxHazards) this.hazards.shift()
      this.newHazard = { z, by: winner.slot }
    }
    this.loserPick = loser.slot
    this.nextIn = 2.2
  }

  async doPick() {
    const slot = this.loserPick
    this.loserPick = null
    this.picking = true
    const pool = R.upgrades.filter(u => this.lv(slot, u.id) < u.max)
    const options = Phaser.Utils.Array.Shuffle([...pool]).slice(0, 3)
    const i = await pickUpgrade(this.ui, {
      slot, name: this.players.find(p => p.slot === slot).name,
      options: options.map(o => ({ name: o.name, desc: o.desc, level: this.lv(slot, o.id) + 1 }))
    })
    const up = options[i]
    this.level[slot][up.id] = this.lv(slot, up.id) + 1
    this.picking = false
    this.startRound()
    if (this.newHazard) {
      const { z, by } = this.newHazard
      this.newHazard = null
      this.hud.popup(null, `함정: ${z.name}`)
      this.hud.caption(`${SHAPE[by]} ${this.players.find(p => p.slot === by).name}의 함정, ${z.name}`)
    }
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    g.clear()
    if (this.wall) {
      g.fillStyle(0xffd400).fillRect(this.wall.x, this.wall.y, this.wall.w, this.wall.h)
      g.fillStyle(0x0f1630)
      for (let y = this.wall.y + 10; y < this.wall.y + this.wall.h; y += 30) g.fillRect(this.wall.x, y, this.wall.w, 12)
    }
    if (this.wind) {
      g.lineStyle(2, 0xc9d1ea, 0.35)
      const off = (this.time0 * 300 * Math.sign(this.wind)) % 200
      for (let y = 160; y < 640; y += 70) for (let x = -200; x < 1400; x += 200) g.lineBetween(x + off, y, x + off + 60 * Math.sign(this.wind), y)
    }
    for (const b of this.bullets) {
      const col = Phaser.Display.Color.HexStringToColor(LIGHT[b.from]).color
      g.fillStyle(0xffd400).fillCircle(b.x, b.y, b.r + 2)
      g.fillStyle(col).fillCircle(b.x, b.y, b.r)
    }
    for (const bm of this.booms) {
      g.fillStyle(0xffd400, bm.life * 2).fillCircle(bm.x, bm.y, bm.r * (1 - bm.life))
      g.lineStyle(6, 0xe8202a, bm.life * 2).strokeCircle(bm.x, bm.y, bm.r * (1.2 - bm.life))
    }
    for (const f of this.fighters) this.drawFighter(g, f)
  }

  drawFighter(g, f) {
    const col = Phaser.Display.Color.HexStringToColor(COLOR[f.slot]).color
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2
    // gun
    g.lineStyle(8, 0x0f1630).lineBetween(cx, cy, cx + f.face * 30, cy)
    // body: 1P circle, 2P triangle
    g.fillStyle(col).lineStyle(4, 0xffffff)
    if (f.slot === 1) g.fillCircle(cx, cy, 22).strokeCircle(cx, cy, 22)
    else {
      const pts = [{ x: cx, y: f.y - 4 }, { x: f.x + f.w + 6, y: f.y + f.h }, { x: f.x - 6, y: f.y + f.h }]
      g.fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y).strokePoints(pts, true)
    }
    // eye looking where it faces
    g.fillStyle(0xffffff).fillCircle(cx + f.face * 8, cy - 4, 6)
    g.fillStyle(0x0f1630).fillCircle(cx + f.face * 10, cy - 4, 3)
    if (f.shield > 0 && !f.dead) g.lineStyle(3, 0x7fb0ff, 0.9).strokeCircle(cx, cy, 34)
    if (f.flash > 0) g.lineStyle(6, 0xffffff, f.flash * 2).strokeCircle(cx, cy, 40)
    this.labels[f.slot].setPosition(cx, f.y - 22).setVisible(!f.dead)
  }
}
