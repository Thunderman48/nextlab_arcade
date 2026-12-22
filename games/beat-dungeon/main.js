// 비트 던전 (Beat Dungeon, game-options #22).
// A grid dungeon where everyone moves on the music's beat. Timing is forgiving; only good timing builds the combo.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music, musicBeats } from '../../shared/sfx.js'
import { currentSkin, painter, shade, mix, hex, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const CELL = R.cell, COLS = R.cols, ROWS = R.rows, X0 = R.x0, Y0 = R.y0
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const cx = c => X0 + c * CELL + CELL / 2
const cy = r => Y0 + r * CELL + CELL / 2

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동·공격' }] })))
    const scene = new BeatScene(players, hud, onEnd)
    return phaserGame(view, scene, { backgroundColor: S.c.navy })
  }
})

class BeatScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('beat')
    this.players = players.map((p, i) => ({ ...p, c: 1, r: Math.floor(ROWS / 2) - 1 + i, dx: 0, dy: 0, moved: -9, queue: null, combo: 0, hop: 0, hurtBeat: -9, flash: 0 }))
    this.hud = hud
    this.onEnd = onEnd
    this.floor = 0
    this.room = 0
    this.score = 0
    this.hearts = R.hearts
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.floorG = this.add.graphics()
    this.wallL = bakedLayer(this)
    this.Pwall = painter(this.wallL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.comboText = this.players.map(p => this.add.text(0, 0, '', worldText(S, S.c[`p${p.slot}`], 22)).setOrigin(0.5).setDepth(40))
    this.t = 0
    this.hud.hearts(this.hearts, R.hearts)
    this.startFloor()
  }

  // ---------- the beat clock ----------
  beatLen() { return 60 / this.fdef.bpm }
  beats() {
    const m = musicBeats()
    if (m != null) return m
    // no audio (muted browser): fall back to the frame clock
    return (this.t - this.fallback0) / this.beatLen()
  }

  startFloor() {
    this.fdef = R.floors[this.floor]
    this.floor++
    this.room = 0
    music({ bpm: this.fdef.bpm, tracks: this.fdef.song })
    this.fallback0 = this.t
    this.lastBeat = -1
    this.hud.popup(`${this.floor}층`, null)
    this.startRoom()
  }

  startRoom() {
    this.room++
    const f = this.fdef
    const isBoss = f.boss && this.room > f.rooms
    // walls: border plus a few pillars
    this.grid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => (r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1) ? '#' : '.'))
    const mid = Math.floor(ROWS / 2)
    this.door = { c: COLS - 1, r0: mid - 1, r1: mid, open: false }
    const rnd = Math.random
    if (!isBoss) {
      for (let k = 0; k < 5 + Math.floor(rnd() * 3); k++) {
        const w = 1 + Math.floor(rnd() * 2), h = 1 + Math.floor(rnd() * 2)
        const c = 4 + Math.floor(rnd() * (COLS - 10)), r = 2 + Math.floor(rnd() * (ROWS - 5))
        for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.grid[r + j][c + i] = '#'
      }
    }
    this.players.forEach((p, i) => { p.c = 1; p.r = mid - 1 + i; p.dx = cx(p.c); p.dy = cy(p.r); p.queue = null; this.grid[p.r][p.c] = '.' })
    for (let r = mid - 2; r <= mid + 1; r++) for (let c = 1; c <= 3; c++) this.grid[r][c] = '.'
    this.enemies = []
    this.items = []
    this.marks = []
    if (isBoss) {
      this.boss = { c: COLS - 5, r: mid - 1, hp: R.boss.hp * (this.players.length > 1 ? 1.4 : 1), max: 0, step: 0, flash: 0 }
      this.boss.max = this.boss.hp
    } else {
      this.boss = null
      const n = f.enemies[Math.min(this.room - 1, f.enemies.length - 1)]
      for (let k = 0; k < n; k++) {
        for (let tries = 0; tries < 40; tries++) {
          const c = 7 + Math.floor(rnd() * (COLS - 9)), r = 1 + Math.floor(rnd() * (ROWS - 2))
          if (this.grid[r][c] !== '.' || this.occupied(c, r)) continue
          const kind = f.mix[Math.floor(rnd() * f.mix.length)]
          this.enemies.push({ kind, c, r, dx: cx(c), dy: cy(r), hp: R.enemies[kind].hp, phase: Math.floor(rnd() * 2), up: rnd() < 0.5, hop: 0, flash: 0 })
          break
        }
      }
    }
    this.drawWalls()
    this.hud.setClock(`${this.floor}-${this.room}`)
  }

  drawWalls() {
    const g = this.wallL.g
    g.clear()
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c] !== '#') continue
        if (c === this.door.c && r >= this.door.r0 && r <= this.door.r1) continue
        this.Pwall.rect(X0 + c * CELL + 1, Y0 + r * CELL - 4, CELL - 2, CELL - 2, C.slate, { r: 6, shine: true, shadow: false })
      }
    }
    this.wallL.commit()
  }

  // ---------- grid helpers ----------
  free(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false
    if (c === this.door.c && r >= this.door.r0 && r <= this.door.r1) return this.door.open
    return this.grid[r][c] !== '#'
  }
  bossAt(c, r) { const b = this.boss; return b && b.hp > 0 && c >= b.c && c <= b.c + 1 && r >= b.r && r <= b.r + 1 }
  enemyAt(c, r) { return this.enemies.find(e => e.hp > 0 && e.c === c && e.r === r) }
  playerAt(c, r) { return this.players.find(p => p.c === c && p.r === r) }
  occupied(c, r) { return !!(this.enemyAt(c, r) || this.playerAt(c, r) || this.bossAt(c, r)) }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    this.t += real
    if (this.ctl.paused || this.over) {
      this.lastBeat = Math.floor(this.beats())
      this.render(real)
      input.flush()
      return
    }
    const b = this.beats()
    // a new beat: buffered moves first, then the dungeon moves
    const n = Math.floor(b)
    if (n > this.lastBeat) {
      this.lastBeat = n
      this.onBeat(n)
    }
    for (const p of this.players) this.readInput(p, b)
    this.fx.update(real)
    this.render(real)
    input.flush()
  }

  readInput(p, b) {
    const dir = Object.keys(DIRS).find(d => input.wasPressed(p.slot, d))
    if (!dir) return
    const n = Math.round(b)
    const off = Math.abs(b - n) * this.beatLen()
    if (off <= R.window) {
      if (p.moved === n) { this.miss(p); return }
      p.moved = n
      if (off <= R.goodWindow) p.combo++
      this.movePlayer(p, dir)
    } else {
      // between beats: wait for the next one, and the combo breaks
      this.miss(p, true)
      p.queue = dir
    }
  }

  miss(p, quiet) {
    if (p.combo >= 8) this.fx.text(p.dx, p.dy - 40, '콤보 끊김', S.c.white, 20)
    p.combo = 0
    p.flash = 0.15
    if (!quiet) sfx.deny()
  }

  mult(p) { return (R.combo.find(([n]) => p.combo >= n) || [0, 1])[1] }

  movePlayer(p, dir) {
    const [dx, dy] = DIRS[dir]
    const c = p.c + dx, r = p.r + dy
    p.hop = 1
    p.face = dx
    const e = this.enemyAt(c, r)
    if (e) return this.attack(p, e)
    if (this.bossAt(c, r)) return this.hitBoss(p)
    if (!this.free(c, r) || this.playerAt(c, r)) { sfx.bump(); return }
    p.c = c
    p.r = r
    sfx.move()
    // pick-ups
    for (const it of this.items) {
      if (it.c !== c || it.r !== r || it.got) continue
      it.got = true
      if (it.kind === 'coin') { this.addScore(R.score.coin, cx(c), cy(r)); sfx.coin() }
      else if (this.hearts < R.hearts) { this.hearts++; this.hud.hearts(this.hearts, R.hearts); sfx.point() }
    }
    // the door
    if (this.door.open && c === this.door.c) this.nextRoom()
  }

  attack(p, e) {
    e.hp--
    e.flash = 0.15
    sfx.hit()
    this.fx.burst(cx(e.c), cy(e.r), { n: 8, color: [C.white, pcol(p.slot)], shape: 'square', speed: [80, 220], size: [3, 7] })
    if (e.hp > 0) return
    const m = this.mult(p)
    this.addScore(R.enemies[e.kind].score * m, cx(e.c), cy(e.r))
    this.fx.ring(cx(e.c), cy(e.r), { color: C.white, r0: 8, r1: 46, width: 8 })
    this.fx.burst(cx(e.c), cy(e.r), { n: 14, color: [this.enemyColor(e.kind), C.white], speed: [100, 260], size: [4, 8] })
    if (Math.random() < 0.5) this.items.push({ kind: Math.random() < 0.15 ? 'heart' : 'coin', c: e.c, r: e.r })
    this.checkCleared()
  }

  hitBoss(p) {
    const b = this.boss
    b.hp--
    b.flash = 0.15
    sfx.hit()
    this.fx.burst(cx(b.c) + CELL / 2, cy(b.r) + CELL / 2, { n: 10, color: [C.white, C.cyan], shape: 'square', speed: [100, 260], size: [4, 8] })
    this.fx.shake(80, 0.004)
    if (b.hp <= 0) {
      this.addScore(R.boss.score * this.mult(p), cx(b.c) + CELL / 2, cy(b.r))
      this.fx.ring(cx(b.c) + CELL / 2, cy(b.r) + CELL / 2, { color: C.cyan, r0: 20, r1: 200, width: 14, life: 0.6 })
      this.fx.burst(cx(b.c) + CELL / 2, cy(b.r) + CELL / 2, { n: 40, color: [C.white, C.cyan, C.pink, C.yellow], shape: 'tri', speed: [150, 450], size: [5, 11] })
      this.fx.slowmo(0.3, 1)
      for (const e of this.enemies) e.hp = 0
      this.marks = []
      this.end(true)
    }
  }

  checkCleared() {
    if (this.enemies.some(e => e.hp > 0) || this.boss) return
    if (this.door.open) return
    this.door.open = true
    this.addScore(R.score.room, cx(this.door.c) - 40, cy(this.door.r0))
    this.hud.popup(null, '문 열림!')
    sfx.win()
    this.drawWalls()
  }

  nextRoom() {
    this.fx.clear()
    if (this.room >= this.fdef.rooms + (this.fdef.boss ? 1 : 0)) this.startFloor()
    else this.startRoom()
  }

  addScore(n, x, y) {
    this.score += n
    this.hud.setScore('team', this.score)
    this.fx.text(x, y - 26, `+${n}`, S.c.accent, 24)
  }

  // ---------- what happens on every beat ----------
  onBeat(n) {
    this.beatFlash = 1
    for (const p of this.players) {
      if (p.queue) { const d = p.queue; p.queue = null; p.moved = n; this.movePlayer(p, d) }
    }
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      e.hop = 1
      if (e.kind === 'slime') {
        // hops up and down every other beat
        if ((n + e.phase) % 2 === 0) { this.enemyStep(e, 0, e.up ? -1 : 1, n) || (e.up = !e.up); e.up = !e.up }
      } else if (e.kind === 'bat') {
        const d = Object.values(DIRS)[Math.floor(Math.random() * 4)]
        this.enemyStep(e, d[0], d[1], n)
      } else if (e.kind === 'skeleton') {
        // raises its arms one beat, steps toward the nearest player the next
        if ((n + e.phase) % 2 === 0) e.raise = true
        else if (e.raise) {
          e.raise = false
          const p = this.nearest(e.c, e.r)
          const dx = p.c - e.c, dy = p.r - e.r
          if (Math.abs(dx) >= Math.abs(dy)) this.enemyStep(e, Math.sign(dx), 0, n) || this.enemyStep(e, 0, Math.sign(dy), n)
          else this.enemyStep(e, 0, Math.sign(dy), n) || this.enemyStep(e, Math.sign(dx), 0, n)
        }
      }
    }
    if (this.boss && this.boss.hp > 0) this.bossBeat(n)
    this.enemies = this.enemies.filter(e => e.hp > 0)
    this.items = this.items.filter(i => !i.got)
  }

  nearest(c, r) {
    return this.players.reduce((a, p) => (Math.abs(p.c - c) + Math.abs(p.r - r) < Math.abs(a.c - c) + Math.abs(a.r - r) ? p : a))
  }

  enemyStep(e, dx, dy, n) {
    if (!dx && !dy) return false
    const c = e.c + dx, r = e.r + dy
    const p = this.playerAt(c, r)
    if (p) { this.hurt(p, n); return true }
    if (!this.free(c, r) || this.occupied(c, r) || c === this.door.c) return false
    e.c = c
    e.r = r
    return true
  }

  bossBeat(n) {
    const b = this.boss
    b.hop = 1
    const step = b.step++ % 8
    if (step < 4) {
      // drift up and down
      const dir = step < 2 ? -1 : 1
      const nr = b.r + dir
      if (nr >= 1 && nr + 1 <= ROWS - 2 && ![0, 1].some(i => this.playerAt(b.c + i, nr + (dir > 0 ? 1 : 0)))) b.r = nr
    } else if (step === 4) {
      // light up the rows of each player: two beats of warning
      for (const p of this.players) for (let c = 1; c < b.c; c++) this.marks.push({ c, r: p.r, at: n + 2 })
      sfx.card()
    } else if (step === 7 && this.enemies.length < 4) {
      for (const dr of [-1, 2]) {
        const r = b.r + dr, c = b.c
        if (this.free(c, r) && !this.occupied(c, r)) this.enemies.push({ kind: 'bat', c, r, dx: cx(c), dy: cy(r), hp: 1, phase: 0, hop: 0, flash: 0 })
      }
    }
    for (const m of this.marks) {
      if (m.at !== n) continue
      m.done = true
      this.fx.burst(cx(m.c), cy(m.r), { n: 2, color: [C.cyan, C.white], speed: [40, 120], size: [4, 7] })
      const p = this.playerAt(m.c, m.r)
      if (p) this.hurt(p, n)
    }
    if (this.marks.some(m => m.done)) { sfx.boom(); this.fx.shake(120, 0.006) }
    this.marks = this.marks.filter(m => !m.done)
  }

  hurt(p, n) {
    if (p.hurtBeat === n) return
    p.hurtBeat = n
    this.hearts--
    this.hud.hearts(Math.max(0, this.hearts), R.hearts)
    p.combo = 0
    p.flash = 0.4
    sfx.hit()
    this.fx.hitstop(0.06)
    this.fx.shake(150, 0.008)
    this.fx.burst(p.dx, p.dy, { n: 12, color: [pcol(p.slot), C.white], speed: [100, 260], size: [4, 8] })
    if (this.hearts <= 0) this.end(false)
  }

  end(won) {
    if (this.over) return
    this.over = true
    if (won) { this.score += this.hearts * R.score.heart; this.hud.setScore('team', this.score); this.hud.popup(null, '클리어!'); sfx.win() } else { this.hud.popup(null, '쓰러짐…'); sfx.lose() }
    this.onEnd({
      mode: 'team',
      headline: won ? '던전 클리어!' : '쓰러짐…',
      scoreLabel: `${this.floor}층 ${this.room}번째 방`,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.score, points: this.score }))
    })
  }

  // ---------- drawing ----------
  enemyColor(kind) { return kind === 'slime' ? C.green : kind === 'bat' ? C.purple : 0xf2f0e6 }

  render(dt) {
    const b = this.beats()
    const frac = b - Math.floor(b)
    const pulse = Math.max(0, 1 - frac * 2.5)
    this.drawFloor(b, frac)
    const g = this.g
    const P = this.P
    g.clear()
    // boss warning tiles
    for (const m of this.marks) {
      const left = m.at - b
      g.fillStyle(C.cyan, 0.25 + 0.35 * (Math.sin(this.t * 20) * 0.5 + 0.5)).fillRect(X0 + m.c * CELL + 3, Y0 + m.r * CELL + 3, CELL - 6, CELL - 6)
      if (left < 1) g.lineStyle(4, C.white).strokeRect(X0 + m.c * CELL + 6, Y0 + m.r * CELL + 6, CELL - 12, CELL - 12)
    }
    // the door
    const d = this.door
    const dxp = X0 + d.c * CELL, dyp = Y0 + d.r0 * CELL
    if (d.open) {
      P.rect(dxp + 4, dyp + 4, CELL - 8, CELL * 2 - 8, C.yellow, { r: 8, shine: true, shadow: false })
      g.fillStyle(C.ink).fillTriangle(dxp + 16, dyp + CELL - 16, dxp + 34, dyp + CELL, dxp + 16, dyp + CELL + 16)
    } else {
      P.rect(dxp + 4, dyp + 4, CELL - 8, CELL * 2 - 8, C.brown, { r: 8, shadow: false })
      g.lineStyle(5, shade(C.brown, -0.3)).lineBetween(dxp + 16, dyp + 10, dxp + 16, dyp + CELL * 2 - 10).lineBetween(dxp + 32, dyp + 10, dxp + 32, dyp + CELL * 2 - 10)
    }
    for (const it of this.items) {
      const x = cx(it.c), y = cy(it.r) + Math.sin(this.t * 4 + it.c) * 3
      if (it.kind === 'coin') P.circle(x, y, 9, C.yellow, { shine: true, shadow: false })
      else P.poly([{ x, y: y + 12 }, { x: x - 13, y: y - 2 }, { x: x - 7, y: y - 11 }, { x, y: y - 5 }, { x: x + 7, y: y - 11 }, { x: x + 13, y: y - 2 }], C.red, { shine: true, shadow: false })
    }
    const k = Math.min(1, dt * 18)
    for (const e of this.enemies) {
      e.dx += (cx(e.c) - e.dx) * k; e.dy += (cy(e.r) - e.dy) * k
      e.hop = approach(e.hop, 0, 10, dt)
      if (e.flash > 0) e.flash -= dt
      this.drawEnemy(e, pulse)
    }
    if (this.boss && this.boss.hp > 0) this.drawBoss(pulse, dt)
    this.players.forEach((p, i) => {
      p.dx += (cx(p.c) - p.dx) * k; p.dy += (cy(p.r) - p.dy) * k
      p.hop = approach(p.hop, 0, 9, dt)
      if (p.flash > 0) p.flash -= dt
      const lift = Math.sin(p.hop * Math.PI) * 12
      const sq = pulse * 0.12
      g.fillStyle(0x000000, 0.25).fillEllipse(p.dx, p.dy + 16, 34, 12)
      const col = p.flash > 0 && Math.floor(p.flash * 30) % 2 ? C.white : pcol(p.slot)
      if (p.slot === 1) P.ellipse(p.dx, p.dy - lift, 36 * (1 + sq), 36 * (1 - sq), col, { shadow: false, shine: true })
      else P.poly([{ x: p.dx, y: p.dy - lift - 22 * (1 - sq) }, { x: p.dx + 20 * (1 + sq), y: p.dy - lift + 16 }, { x: p.dx - 20 * (1 + sq), y: p.dy - lift + 16 }], col, { shadow: false, shine: true })
      const m = this.mult(p)
      this.comboText[i].setText(m > 1 ? `×${m}` : '').setPosition(p.dx, p.dy - 44)
    })
    this.fx.draw(g)
    this.drawBeatBar(b, frac, pulse)
  }

  drawFloor(b, frac) {
    const g = this.floorG
    g.clear()
    const f = this.fdef
    const a = hex(f.floor[0]), c2 = hex(f.floor[1]), lit = hex(f.lit)
    const parity = Math.floor(b) % 2
    const glow = Math.max(0, 1 - frac * 1.6) * 0.45
    g.fillStyle(C.navy).fillRect(0, 0, 1280, 720)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const on = (r + c) % 2 === parity
        g.fillStyle(on ? mix(c2, lit, glow) : a).fillRect(X0 + c * CELL, Y0 + r * CELL, CELL, CELL)
      }
    }
  }

  drawEnemy(e, pulse) {
    const P = this.P
    const g = this.g
    const x = e.dx, y = e.dy - Math.sin(e.hop * Math.PI) * 8
    const col = e.flash > 0 ? C.white : this.enemyColor(e.kind)
    g.fillStyle(0x000000, 0.25).fillEllipse(e.dx, e.dy + 16, 32, 10)
    if (e.kind === 'slime') {
      P.ellipse(x, y + 4, 38 * (1 + pulse * 0.15), 30 * (1 - pulse * 0.15), col, { shadow: false, shine: true })
    } else if (e.kind === 'bat') {
      const flap = Math.sin(this.t * 18) * 8
      P.poly([{ x: x - 24, y: y - 6 + flap }, { x: x - 8, y: y - 4 }, { x: x - 8, y: y + 6 }], shade(col, -0.2), { shadow: false })
      P.poly([{ x: x + 24, y: y - 6 + flap }, { x: x + 8, y: y - 4 }, { x: x + 8, y: y + 6 }], shade(col, -0.2), { shadow: false })
      P.circle(x, y, 13, col, { shadow: false, shine: true })
    } else {
      P.rect(x - 15, y - 18, 30, 36, col, { r: 8, shadow: false, shine: true })
      g.lineStyle(4, C.ink).lineBetween(x - 8, y + 2, x + 8, y + 2).lineBetween(x - 8, y + 9, x + 8, y + 9)
      if (e.raise) {
        P.stick(x - 15, y - 6, x - 24, y - 26, 7, col, { shadow: false })
        P.stick(x + 15, y - 6, x + 24, y - 26, 7, col, { shadow: false })
      }
    }
  }

  drawBoss(pulse, dt) {
    const b = this.boss
    const P = this.P
    const g = this.g
    b.hop = approach(b.hop || 0, 0, 8, dt)
    b.dx = b.dx ?? cx(b.c) + CELL / 2
    b.dy = b.dy ?? cy(b.r) + CELL / 2
    b.dx += (cx(b.c) + CELL / 2 - b.dx) * Math.min(1, dt * 12)
    b.dy += (cy(b.r) + CELL / 2 - b.dy) * Math.min(1, dt * 12)
    if (b.flash > 0) b.flash -= dt
    const x = b.dx, y = b.dy - Math.sin(b.hop * Math.PI) * 10
    const s = 1 + pulse * 0.08
    const col = b.flash > 0 ? C.white : 0xf2f0e6
    g.fillStyle(0x000000, 0.25).fillEllipse(b.dx, b.dy + 44, 90, 22)
    P.rect(x - 44 * s, y - 44 * s, 88 * s, 88 * s, col, { r: 16, shine: true, shadow: false })
    // headphones and a turntable: a DJ
    P.stick(x - 48, y - 10, x - 48, y + 18, 16, C.pink, { shadow: false })
    P.stick(x + 48, y - 10, x + 48, y + 18, 16, C.pink, { shadow: false })
    g.lineStyle(8, C.ink).beginPath().arc(x, y - 6, 50, Math.PI * 1.05, Math.PI * 1.95).strokePath()
    P.rect(x - 30, y + 6, 60, 22, C.ink, { r: 6, shadow: false })
    g.fillStyle(C.cyan).fillCircle(x - 12, y + 17, 7).fillCircle(x + 14, y + 17, 7)
    // health bar
    const f = b.hp / b.max
    P.rect(x - 50, y - 70, 100, 14, C.ink, { r: 6, shadow: false })
    g.fillStyle(C.red).fillRect(x - 46, y - 66, 92 * f, 6)
  }

  drawBeatBar(b, frac, pulse) {
    const g = this.g
    const y = 692
    // markers slide in from both sides and meet the heart on the beat
    for (let k = 0; k < 5; k++) {
      const d = (k + 1 - frac) * 110
      if (d > 520) continue
      const a = Math.min(1, (520 - d) / 120)
      for (const side of [-1, 1]) {
        const x = 640 + side * d
        g.fillStyle(C.ink, a).fillRoundedRect(x - 8, y - 18, 16, 36, 6)
        g.fillStyle(C.white, a).fillRoundedRect(x - 5, y - 15, 10, 30, 4)
      }
    }
    const s = 1 + pulse * 0.35
    this.P.poly([{ x: 640, y: y + 18 * s }, { x: 640 - 22 * s, y: y - 2 * s }, { x: 640 - 12 * s, y: y - 16 * s }, { x: 640, y: y - 8 * s }, { x: 640 + 12 * s, y: y - 16 * s }, { x: 640 + 22 * s, y: y - 2 * s }], C.red, { shadow: false, shine: true })
  }
}
