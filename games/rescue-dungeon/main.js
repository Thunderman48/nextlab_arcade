// 구조 던전 (Mystery Dungeon Rescue, game-options #21).
// A turn-based rescue: every step is a turn. Reach floor 5 and bring the lost little squirrel home.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, hex, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const CELL = R.cell, COLS = R.cols, ROWS = R.rows, X0 = R.x0, Y0 = R.y0
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const cx = c => X0 + c * CELL + CELL / 2
const cy = r => Y0 + r * CELL + CELL / 2
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const SONG = {
  bpm: 100,
  tracks: [
    { notes: 'A2 - E3 - A2 - E3 - F2 - C3 - G2 - D3 -', vol: 0.14, type: 'triangle' },
    { notes: 'E5 - - D5 C5 - B4 - C5 - - - A4 - - - F5 - - E5 D5 - C5 - B4 - - - E5 - - -', vol: 0.04, len: 0.8 }
  ]
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동·공격' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '열매' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '폭탄씨' }] })), 15000)
    const scene = new DungeonScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.navy })
    music(SONG)
    return g
  }
})

class DungeonScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('rescue')
    this.solo = players.length === 1
    const PS = R.player
    this.players = players.map(p => ({ ...p, c: 0, r: 0, dx: 0, dy: 0, hp: PS.hp, max: PS.hp, atk: PS.atk, lv: 1, kills: 0, berries: PS.berries, seeds: PS.seeds, face: [1, 0], queued: null, down: false, bump: 0, flash: 0 }))
    this.hud = hud
    this.onEnd = onEnd
    this.floor = 0
    this.score = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.mapL = bakedLayer(this)
    this.Pm = painter(this.mapL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.lvText = this.players.map(p => this.add.text(0, 0, '', worldText(S, S.c[`p${p.slot}`], 22)).setOrigin(0.5).setDepth(40))
    this.invText = Array.from({ length: 4 }, () => this.add.text(0, 0, '', worldText(S, '#ffffff', 22)).setOrigin(0.5).setDepth(40))
    this.t = 0
    this.nextFloor()
  }

  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); if (x != null) this.fx.text(x, y - 30, `+${n}`, S.c.accent, 22) }

  // ---------- floors ----------
  nextFloor() {
    this.floor++
    this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill('#'))
    const rooms = []
    for (let tries = 0; tries < 80 && rooms.length < 6; tries++) {
      const w = 4 + Math.floor(Math.random() * 4), h = 3 + Math.floor(Math.random() * 3)
      const c = 1 + Math.floor(Math.random() * (COLS - w - 2)), r = 1 + Math.floor(Math.random() * (ROWS - h - 2))
      if (rooms.some(o => c < o.c + o.w + 1 && c + w + 1 > o.c && r < o.r + o.h + 1 && r + h + 1 > o.r)) continue
      rooms.push({ c, r, w, h })
    }
    rooms.sort((a, b) => a.c - b.c)
    for (const rm of rooms) for (let j = rm.r; j < rm.r + rm.h; j++) for (let i = rm.c; i < rm.c + rm.w; i++) this.grid[j][i] = '.'
    // L-shaped corridors joining each room to the next
    for (let k = 1; k < rooms.length; k++) {
      const a = rooms[k - 1], b = rooms[k]
      let x = a.c + (a.w >> 1), y = a.r + (a.h >> 1)
      const tx = b.c + (b.w >> 1), ty = b.r + (b.h >> 1)
      while (x !== tx) { this.grid[y][x] = '.'; x += Math.sign(tx - x) }
      while (y !== ty) { this.grid[y][x] = '.'; y += Math.sign(ty - y) }
    }
    this.rooms = rooms
    const start = rooms[0], end = rooms[rooms.length - 1]
    this.players.forEach((p, i) => { p.c = start.c + Math.min(i, start.w - 1); p.r = start.r; p.dx = cx(p.c); p.dy = cy(p.r); p.queued = null; if (p.down) { p.down = false; p.hp = Math.ceil(p.max / 2) } })
    this.stairs = this.floor < R.floors ? { c: end.c + end.w - 1, r: end.r + end.h - 1 } : null
    this.client = this.floor === R.floors ? { c: end.c + end.w - 1, r: end.r + end.h - 1 } : null
    this.enemies = []
    const kinds = Object.entries(R.enemies).filter(([, d]) => d.from <= this.floor).map(([k]) => k)
    const free = () => {
      for (let t = 0; t < 60; t++) {
        const rm = rooms[1 + Math.floor(Math.random() * (rooms.length - 1))]
        const c = rm.c + Math.floor(Math.random() * rm.w), r = rm.r + Math.floor(Math.random() * rm.h)
        if (!this.blocked(c, r) && !(this.stairs && this.stairs.c === c && this.stairs.r === r) && !(this.client && this.client.c === c && this.client.r === r)) return { c, r }
      }
      return null
    }
    const n = Math.round(R.perFloor[this.floor - 1] * (this.solo ? 0.75 : 1))
    for (let i = 0; i < n; i++) {
      const at = free()
      if (!at) continue
      const kind = kinds[Math.floor(Math.random() * kinds.length)]
      const d = R.enemies[kind]
      const hp = d.hp + (this.floor - 1) * 2
      this.enemies.push({ kind, ...at, dx: cx(at.c), dy: cy(at.r), hp, max: hp, atk: d.atk + Math.floor((this.floor - 1) / 2), bump: 0, flash: 0, awake: false })
    }
    this.items = []
    for (let i = 0; i < R.items[this.floor - 1]; i++) { const at = free(); if (at) this.items.push({ ...at, kind: Math.random() < 0.6 ? 'berry' : 'seed' }) }
    this.drawMap()
    this.hud.setClock(`${this.floor}층`)
    this.hud.popup(`${this.floor}층`, null)
    if (this.floor > 1) this.addScore(R.score.floor, cx(this.players[0].c), cy(this.players[0].r))
  }

  drawMap() {
    const g = this.mapL.g
    const [a, b] = R.colors[this.floor - 1].map(hex)
    g.clear()
    g.fillStyle(C.navy).fillRect(0, 0, 1280, 720)
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = X0 + c * CELL, y = Y0 + r * CELL
      if (this.grid[r][c] === '#') {
        // walls only where they touch the floor
        const edge = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]].some(([i, j]) => this.grid[r + j]?.[c + i] === '.')
        if (edge) this.Pm.rect(x + 1, y - 3, CELL - 2, CELL - 2, shade(a, -0.3), { r: 6, shine: true, shadow: false })
      } else g.fillStyle((r + c) % 2 ? a : b).fillRect(x, y, CELL, CELL)
    }
    this.mapL.commit()
  }

  blocked(c, r) { return c < 0 || r < 0 || c >= COLS || r >= ROWS || this.grid[r][c] === '#' }
  enemyAt(c, r) { return this.enemies.find(e => e.hp > 0 && e.c === c && e.r === r) }
  playerAt(c, r) { return this.players.find(p => !p.down && p.c === c && p.r === r) }

  // ---------- turns ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(real); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      for (const p of this.players) {
        if (p.down || p.queued) continue
        const dir = Object.keys(DIRS).find(d => input.wasPressed(p.slot, d))
        if (dir) p.queued = { type: 'move', dir }
        else if (input.wasPressed(p.slot, 'action')) p.queued = { type: 'berry' }
        else if (input.wasPressed(p.slot, 'special')) p.queued = { type: 'seed' }
        if (p.queued && this.waitT == null) this.waitT = R.wait
      }
      const active = this.players.filter(p => !p.down)
      if (this.waitT != null) this.waitT -= dt
      // a turn: when everyone has chosen, or shortly after the first one did
      if (active.some(p => p.queued) && (active.every(p => p.queued) || this.waitT <= 0)) this.turn()
    }
    this.fx.update(dt)
    this.render(dt)
    input.flush()
  }

  turn() {
    this.waitT = null
    for (const p of this.players) {
      if (p.down || !p.queued) continue
      const q = p.queued
      p.queued = null
      if (q.type === 'move') this.step(p, q.dir)
      else if (q.type === 'berry') { if (p.berries > 0 && p.hp < p.max) { p.berries--; p.hp = Math.min(p.max, p.hp + 8); this.fx.text(p.dx, p.dy - 30, '+8', S.c.green, 24); sfx.point() } else sfx.deny() }
      else if (q.type === 'seed') this.throwSeed(p)
      if (this.done) return
    }
    if (this.changing) { this.changing = false; return }
    this.enemyTurn()
    this.enemyTurn(true)
  }

  step(p, dir) {
    const [dx, dy] = DIRS[dir]
    p.face = [dx, dy]
    const c = p.c + dx, r = p.r + dy
    const e = this.enemyAt(c, r)
    if (e) return this.attack(p, e)
    if (this.blocked(c, r) || this.playerAt(c, r)) { p.bump = 0.6; return }
    p.c = c; p.r = r
    sfx.move()
    const it = this.items.find(i => i.c === c && i.r === r)
    if (it) {
      this.items = this.items.filter(i => i !== it)
      if (it.kind === 'berry') p.berries++; else p.seeds++
      this.addScore(R.score.item, cx(c), cy(r))
      sfx.coin()
    }
    if (this.client && c === this.client.c && r === this.client.r) return this.rescue()
    if (this.stairs && c === this.stairs.c && r === this.stairs.r) { this.changing = true; this.fx.clear(); sfx.go(); this.nextFloor() }
  }

  attack(p, e) {
    p.bump = 1
    const dmg = p.atk + Math.floor(Math.random() * 3)
    e.hp -= dmg
    e.flash = 0.15
    e.awake = true
    this.fx.text(cx(e.c), cy(e.r) - 30, `${dmg}`, S.c.white, 24)
    this.fx.burst(cx(e.c), cy(e.r), { n: 8, color: [C.white, pcol(p.slot)], shape: 'square', speed: [80, 200], size: [3, 6] })
    sfx.hit()
    if (e.hp <= 0) this.killEnemy(e, p)
  }

  killEnemy(e, p) {
    this.addScore(R.score.kill, cx(e.c), cy(e.r))
    this.fx.burst(cx(e.c), cy(e.r), { n: 14, color: [C[R.enemies[e.kind].color], C.white], speed: [80, 240], size: [4, 8] })
    this.enemies = this.enemies.filter(o => o !== e)
    if (p) {
      p.kills++
      if (p.kills % R.levelEvery === 0) { p.lv++; p.max += 4; p.hp = Math.min(p.max, p.hp + 6); p.atk += 1; this.fx.text(p.dx, p.dy - 50, `Lv.${p.lv}`, S.c.yellow, 28); sfx.win() }
    }
  }

  throwSeed(p) {
    if (p.seeds <= 0) { sfx.deny(); return }
    p.seeds--
    // flies until it hits a wall or an enemy, then bursts
    let c = p.c, r = p.r
    for (let k = 0; k < 8; k++) { const nc = c + p.face[0], nr = r + p.face[1]; if (this.blocked(nc, nr)) break; c = nc; r = nr; if (this.enemyAt(c, r)) break }
    this.fx.ring(cx(c), cy(r), { color: C.orange, r0: 10, r1: CELL * 1.6, width: 12 })
    this.fx.burst(cx(c), cy(r), { n: 16, color: [C.orange, C.yellow, C.white], speed: [100, 280], size: [4, 9] })
    sfx.boom()
    this.fx.shake(120, 0.006)
    for (const e of [...this.enemies]) if (Math.abs(e.c - c) <= 1 && Math.abs(e.r - r) <= 1) { e.hp -= 9; e.flash = 0.15; if (e.hp <= 0) this.killEnemy(e, p) }
  }

  enemyTurn(fastOnly) {
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      if (fastOnly && !R.enemies[e.kind].fast) continue
      const alive = this.players.filter(p => !p.down)
      if (!alive.length) return
      const tg = alive.reduce((a, p) => (Math.abs(p.c - e.c) + Math.abs(p.r - e.r) < Math.abs(a.c - e.c) + Math.abs(a.r - e.r) ? p : a))
      const dist = Math.abs(tg.c - e.c) + Math.abs(tg.r - e.r)
      if (dist <= 6) e.awake = true
      if (!e.awake) continue
      if (dist === 1) {
        // attack
        e.bump = 1
        const dmg = e.atk + Math.floor(Math.random() * 2)
        tg.hp -= dmg
        tg.flash = 0.2
        this.fx.text(tg.dx, tg.dy - 30, `${dmg}`, S.c.red, 24)
        sfx.bump()
        this.fx.shake(80, 0.004)
        if (tg.hp <= 0) this.faint(tg)
        continue
      }
      const dx = Math.sign(tg.c - e.c), dy = Math.sign(tg.r - e.r)
      const tryMove = (mx, my) => { const c = e.c + mx, r = e.r + my; if ((mx || my) && !this.blocked(c, r) && !this.enemyAt(c, r) && !this.playerAt(c, r)) { e.c = c; e.r = r; return true } return false }
      if (Math.abs(tg.c - e.c) >= Math.abs(tg.r - e.r)) tryMove(dx, 0) || tryMove(0, dy)
      else tryMove(0, dy) || tryMove(dx, 0)
    }
  }

  faint(p) {
    p.down = true
    p.hp = 0
    sfx.fall()
    this.fx.burst(p.dx, p.dy, { n: 14, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 8] })
    if (this.players.every(q => q.down)) this.end(false)
    else this.fx.text(p.dx, p.dy - 50, '쓰러짐', S.c.white, 22)
  }

  rescue() {
    this.addScore(R.score.rescue, cx(this.client.c), cy(this.client.r))
    this.fx.ring(cx(this.client.c), cy(this.client.r), { color: C.yellow, r0: 20, r1: 200, width: 14, life: 0.8 })
    this.fx.burst(cx(this.client.c), cy(this.client.r), { n: 40, color: [C.yellow, C.white, C.pink], shape: 'tri', speed: [150, 420], size: [5, 10] })
    this.end(true)
  }

  end(won) {
    if (this.done) return
    this.done = true
    if (won) { this.hud.popup(null, '구조 성공!'); sfx.win() } else { this.hud.popup(null, '구조 실패…'); sfx.lose() }
    this.onEnd({ mode: 'team', headline: won ? '구조 성공!' : '구조 실패…', scoreLabel: `${this.floor}층 · 적 ${this.players.reduce((s, p) => s + p.kills, 0)}마리`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.score, points: this.score })) })
  }

  // ---------- drawing ----------
  render(dt) {
    const g = this.g
    const P = this.P
    g.clear()
    if (this.stairs) {
      const x = X0 + this.stairs.c * CELL, y = Y0 + this.stairs.r * CELL
      P.rect(x + 4, y + 4, CELL - 8, CELL - 8, 0x2a2f42, { r: 6, shadow: false })
      g.fillStyle(C.white)
      for (let k = 0; k < 3; k++) g.fillRect(x + 10 + k * 8, y + 32 - k * 9, CELL - 20 - k * 16, 5)
    }
    for (const it of this.items) {
      const x = cx(it.c), y = cy(it.r) + Math.sin(this.t * 3 + it.c) * 3
      if (it.kind === 'berry') { P.circle(x, y, 11, C.pink, { shadow: false, shine: true }); g.fillStyle(C.green).fillEllipse(x + 4, y - 11, 10, 6) } else P.ellipse(x, y, 18, 24, C.orange, { shadow: false, shine: true })
    }
    if (this.client) {
      const x = cx(this.client.c), y = cy(this.client.r) - Math.abs(Math.sin(this.t * 4)) * 5
      P.circle(x - 10, y - 14, 7, 0xc9824a, { shadow: false })
      P.circle(x + 10, y - 14, 7, 0xc9824a, { shadow: false })
      P.circle(x, y, 16, 0xe0a56a, { shine: true })
      P.ellipse(x + 18, y + 4, 14, 24, 0xc9824a, { shadow: false })
      g.lineStyle(4, C.yellow, 0.5 + Math.sin(this.t * 5) * 0.4).strokeCircle(x, y, 30)
    }
    const k = Math.min(1, dt * 16)
    for (const e of this.enemies) {
      e.dx += (cx(e.c) - e.dx) * k; e.dy += (cy(e.r) - e.dy) * k
      e.bump = approach(e.bump, 0, 10, dt)
      if (e.flash > 0) e.flash -= dt
      const d = R.enemies[e.kind]
      const col = e.flash > 0 ? C.white : C[d.color]
      const y = e.dy - (e.awake ? Math.abs(Math.sin(this.t * 6 + e.c)) * 3 : 0)
      if (e.kind === 'bug') P.ellipse(e.dx, y, 34, 26, col, { shine: true })
      else if (e.kind === 'bird') { const f = Math.sin(this.t * 14) * 6; P.poly([{ x: e.dx - 22, y: y - 4 + f }, { x: e.dx - 6, y }, { x: e.dx - 6, y: y + 6 }], shade(col, -0.2), { shadow: false }); P.poly([{ x: e.dx + 22, y: y - 4 + f }, { x: e.dx + 6, y }, { x: e.dx + 6, y: y + 6 }], shade(col, -0.2), { shadow: false }); P.circle(e.dx, y, 13, col, { shadow: false, shine: true }) }
      else P.rect(e.dx - 18, y - 18, 36, 36, col, { r: 8, shine: true })
      if (e.hp < e.max) { g.fillStyle(C.ink).fillRect(e.dx - 16, e.dy + 22, 32, 6); g.fillStyle(C.red).fillRect(e.dx - 15, e.dy + 23, 30 * e.hp / e.max, 4) }
    }
    this.players.forEach((p, i) => {
      p.dx += (cx(p.c) - p.dx) * k; p.dy += (cy(p.r) - p.dy) * k
      p.bump = approach(p.bump, 0, 10, dt)
      if (p.flash > 0) p.flash -= dt
      const bx = p.dx + p.face[0] * p.bump * 10, by = p.dy + p.face[1] * p.bump * 10
      const col = p.down ? 0x9aa6c4 : p.flash > 0 ? C.white : pcol(p.slot)
      g.fillStyle(0x000000, 0.22).fillEllipse(bx, by + 16, 32, 10)
      if (p.slot === 1) P.circle(bx, by, 17, col, { shadow: false, shine: true })
      else P.poly([{ x: bx, y: by - 20 }, { x: bx + 19, y: by + 13 }, { x: bx - 19, y: by + 13 }], col, { shadow: false, shine: true })
      // HP bar, and a "!" while waiting for your partner
      g.fillStyle(C.ink).fillRect(bx - 18, by - 34, 36, 7)
      g.fillStyle(p.hp / p.max > 0.35 ? C.green : C.red).fillRect(bx - 17, by - 33, 34 * Math.max(0, p.hp / p.max), 5)
      if (p.queued && !this.solo) { g.fillStyle(C.yellow).fillCircle(bx + 22, by - 30, 6) }
    })
    // inventory strip, bottom left: shape, level, berries, seeds
    this.players.forEach((p, i) => {
      const x = 30 + i * 300, y = 690
      P.rect(x, y - 22, 280, 44, C.ink, { r: 10, shadow: false, outline: false })
      if (p.slot === 1) P.circle(x + 26, y, 12, pcol(p.slot), { shadow: false, outline: false })
      else P.poly([{ x: x + 26, y: y - 14 }, { x: x + 40, y: y + 10 }, { x: x + 12, y: y + 10 }], pcol(p.slot), { shadow: false, outline: false })
      P.circle(x + 130, y, 10, C.pink, { shadow: false, outline: false })
      P.ellipse(x + 205, y, 16, 22, C.orange, { shadow: false, outline: false })
      this.lvText[i].setText(`Lv.${p.lv}`).setPosition(x + 76, y).setVisible(true)
      this.invText[i * 2].setText(`${p.berries}`).setPosition(x + 158, y).setVisible(true)
      this.invText[i * 2 + 1].setText(`${p.seeds}`).setPosition(x + 232, y).setVisible(true)
    })
    this.fx.draw(g)
  }
}
