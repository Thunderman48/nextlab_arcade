// 방문자 던전 (Visitor-Built Dungeon, game-options #23).
// Build one trap room (a path must stay open), then raid the rooms earlier visitors built.
// Rooms are kept on this computer, so the dungeon grows all day.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { local } from '../../shared/storage.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const COLS = R.cols, ROWS = R.rows, CELL = R.cell, X0 = R.x0, Y0 = R.y0
const KEY = 'nextlab.visitorRooms'
const DOOR_ROWS = [3, 4]
const ARROWS = { R: [1, 0], D: [0, 1], L: [-1, 0], U: [0, -1] }
const TURN = { R: 'D', D: 'L', L: 'U', U: 'R' }
const TOOL = Object.fromEntries(R.tools.map(t => [t.id, t]))
const SOLID = ch => ch === '#' || ch in ARROWS
const BLOCKS = ch => SOLID(ch) || ch === 'o'
const cx = c => X0 + c * CELL + CELL / 2
const cy = r => Y0 + r * CELL + CELL / 2
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const DANGER = 0xff3b5c
const SONG = {
  bpm: 124,
  tracks: [
    { notes: 'E2 - B2 - E2 - B2 - C3 - G2 - D3 - A2 -', vol: 0.15, type: 'triangle' },
    { notes: 'E5 - G5 - B5 - A5 G5 E5 - - - D5 - E5 - G5 - - - A5 - G5 E5 D5 - B4 - E5 - - -', vol: 0.045, len: 0.55 }
  ]
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    const scene = new VisitorScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.purple })
    music(SONG)
    return g
  }
})

const isDoor = (c, r) => (c === 0 || c === COLS - 1) && DOOR_ROWS.includes(r)

/** Is there still a walking path from the entrance to the exit? */
function pathOpen(grid) {
  const seen = new Set()
  const q = DOOR_ROWS.map(r => [0, r])
  for (const [c, r] of q) seen.add(`${c},${r}`)
  while (q.length) {
    const [c, r] = q.shift()
    if (c === COLS - 1 && DOOR_ROWS.includes(r)) return true
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, k = `${nc},${nr}`
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || seen.has(k) || BLOCKS(grid[nr][nc])) continue
      seen.add(k)
      q.push([nc, nr])
    }
  }
  return false
}

class VisitorScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('visitor')
    this.players = players.map((p, i) => ({ ...p, cur: { c: 4 + i * 6, r: 3 }, tool: 0, rep: {}, x: 0, y: 0, vx: 0, vy: 0, face: [1, 0], swingT: 0, dashT: 0, dashCool: 0, hurtT: 0, fall: 0 }))
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.boardL = bakedLayer(this)
    this.Pb = painter(this.boardL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.toolText = R.tools.map(() => this.add.text(0, 0, '', { fontFamily: 'Black Han Sans', fontSize: '24px', color: S.c.ink }).setOrigin(0.5).setDepth(40))
    this.info = this.add.text(0, 0, '', worldText(S, '#ffffff', 26)).setOrigin(0, 0.5).setDepth(40)
    this.byText = this.add.text(0, 0, '', worldText(S, '#ffffff', 24)).setOrigin(0, 0.5).setDepth(40)
    this.t = 0
    this.startBuild()
  }

  // ================= build =================
  startBuild() {
    this.phase = 'build'
    this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill('.'))
    this.budget = R.budget
    this.left = R.buildSeconds
    this.finishHold = 0
    this.hud.popup(null, '방 만들기')
    this.hud.keyHints(this.players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '커서' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '놓기·지우기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '도구 · 꾹 완성' }] })), 20000)
    this.drawBoard()
  }

  updateBuild(dt) {
    this.left -= dt
    this.hud.setClock(clockText(this.left), this.left < 15)
    let holding = false
    for (const p of this.players) {
      const s = p.slot
      for (const [d, [dc, dr]] of Object.entries({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] })) {
        // tap to step, hold to repeat
        const rep = p.rep
        if (input.wasPressed(s, d)) { this.moveCursor(p, dc, dr); rep[d] = 0.28 } else if (input.isDown(s, d)) { rep[d] -= dt; if (rep[d] <= 0) { rep[d] = 0.07; this.moveCursor(p, dc, dr) } }
      }
      if (input.wasPressed(s, 'special')) { p.tool = (p.tool + 1) % R.tools.length; p.toolHeld = 0; sfx.move() }
      if (input.isDown(s, 'special')) { p.toolHeld = (p.toolHeld || 0) + dt; if (p.toolHeld > 0.35) holding = true } else p.toolHeld = 0
      if (input.wasPressed(s, 'action')) this.place(p)
    }
    this.finishHold = holding ? this.finishHold + dt : Math.max(0, this.finishHold - dt * 2)
    if (this.finishHold >= 1.4 || this.left <= 0) this.finishBuild()
  }

  moveCursor(p, dc, dr) {
    p.cur.c = Phaser.Math.Clamp(p.cur.c + dc, 0, COLS - 1)
    p.cur.r = Phaser.Math.Clamp(p.cur.r + dr, 0, ROWS - 1)
  }

  place(p) {
    const { c, r } = p.cur
    const tool = R.tools[p.tool]
    const here = this.grid[r][c]
    if (isDoor(c, r)) return this.refuse(c, r)
    // the same thing again: arrows turn, anything else is removed
    if (tool.id === 'R' && here in ARROWS) { this.grid[r][c] = TURN[here]; sfx.card(); return this.drawBoard() }
    if (here !== '.' && (here === tool.id || (tool.id === 'R' && here in ARROWS))) { this.grid[r][c] = '.'; this.budget += TOOL[here in ARROWS ? 'R' : here].cost; sfx.back(); return this.drawBoard() }
    const refund = here === '.' ? 0 : TOOL[here in ARROWS ? 'R' : here].cost
    if (this.budget + refund < tool.cost) return this.refuse(c, r)
    const before = this.grid[r][c]
    this.grid[r][c] = tool.id
    if (!pathOpen(this.grid)) { this.grid[r][c] = before; return this.refuse(c, r, true) }
    this.budget += refund - tool.cost
    sfx.select()
    this.fx.burst(cx(c), cy(r), { n: 6, color: [C.white, pcol(p.slot)], speed: [40, 140], size: [3, 6] })
    this.drawBoard()
  }

  refuse(c, r, blocked) {
    sfx.deny()
    this.flash = { c, r, t: 0.4 }
    if (blocked) this.fx.text(cx(c), cy(r) - 30, '길이 막혀요', S.c.white, 22)
  }

  finishBuild() {
    const rooms = local.get(KEY, [])
    // rooms are numbered in the order visitors built them
    const no = local.get('nextlab.visitorRoomNo', 0) + 1
    local.set('nextlab.visitorRoomNo', no)
    this.myRoom = { by: `방 ${no}`, grid: this.grid.map(row => row.join('')), clears: 0, fails: 0, at: Date.now() }
    rooms.unshift(this.myRoom)
    local.set(KEY, rooms.slice(0, 60))
    sfx.win()
    this.hud.popup(null, '방 완성!')
    this.phase = 'between'
    this.time.delayedCall(1500, () => this.startRaid(rooms))
  }

  // ================= raid =================
  startRaid(rooms) {
    // the newest rooms other visitors built, topped up with built-in ones
    const others = rooms.filter(r => r !== this.myRoom && r.at !== this.myRoom.at)
    this.raid = others.slice(0, R.raidRooms).map(r => ({ ...r, stored: true }))
    for (const s of R.starters) if (this.raid.length < R.raidRooms) this.raid.push({ ...s, stored: false })
    this.roomIdx = -1
    this.hearts = R.hearts
    this.cleared = 0
    this.slimes = 0
    this.hud.hearts(this.hearts, R.hearts)
    this.hud.keyHints(this.players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '때리기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '대시' }] })), 10000)
    this.nextRoom()
  }

  nextRoom() {
    this.roomIdx++
    if (this.roomIdx >= this.raid.length) return this.end(true)
    const room = this.raid[this.roomIdx]
    this.room = room
    this.grid = room.grid.map(row => row.split(''))
    this.enemies = []
    this.turrets = []
    this.bolts = []
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = this.grid[r][c]
      if (ch === 's') { this.enemies.push({ x: cx(c), y: cy(r), vx: 0, vy: 0, hp: 2, hop: Math.random(), flash: 0 }); this.grid[r][c] = '.' }
      if (ch in ARROWS) this.turrets.push({ c, r, dir: ARROWS[ch], cool: 0.8 + ((c + r) % 3) * 0.5 })
    }
    this.players.forEach((p, i) => { p.x = cx(0); p.y = cy(DOOR_ROWS[i % 2]); p.vx = p.vy = 0; p.fall = 0; p.hurtT = 1 })
    this.phase = 'raid'
    this.drawBoard()
    this.hud.setClock(`${this.roomIdx + 1}/${this.raid.length}`)
  }

  cell(x, y) {
    const c = Math.floor((x - X0) / CELL), r = Math.floor((y - Y0) / CELL)
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return { ch: '#', c, r }
    return { ch: this.grid[r][c], c, r }
  }

  spikeUp(c, r) { return ((this.t + ((c + r) % 2) * 0.9) % 1.8) < 0.8 }

  pushOut(o, rad) {
    const c0 = Math.floor((o.x - rad - X0) / CELL), c1 = Math.floor((o.x + rad - X0) / CELL)
    const r0 = Math.floor((o.y - rad - Y0) / CELL), r1 = Math.floor((o.y + rad - Y0) / CELL)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const outside = c < 0 || r < 0 || c >= COLS || r >= ROWS
      // the open doorways at both ends
      if (outside && !((c === -1 || c === COLS) && DOOR_ROWS.includes(r))) { /* wall */ } else if (outside || !SOLID(this.grid[r][c])) continue
      const bx = X0 + c * CELL, by = Y0 + r * CELL
      const nx = Phaser.Math.Clamp(o.x, bx, bx + CELL), ny = Phaser.Math.Clamp(o.y, by, by + CELL)
      const dx = o.x - nx, dy = o.y - ny, d = Math.hypot(dx, dy)
      if (d < rad && d > 0) { o.x = nx + dx / d * rad; o.y = ny + dy / d * rad }
    }
  }

  updateRaid(dt) {
    for (const p of this.players) {
      if (p.hurtT > 0) p.hurtT -= dt
      if (p.swingT > 0) p.swingT -= dt
      if (p.dashCool > 0) p.dashCool -= dt
      if (p.fall > 0) { p.fall -= dt; if (p.fall <= 0) { p.x = cx(0); p.y = cy(DOOR_ROWS[0]); p.hurtT = 1 } continue }
      const s = p.slot
      let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
      const l = Math.hypot(ix, iy)
      if (l) { ix /= l; iy /= l; p.face = [ix, iy] }
      if (input.wasPressed(s, 'special') && p.dashCool <= 0) { const d = l ? [ix, iy] : p.face; p.dashT = 0.16; p.dashCool = 0.7; p.vx = d[0] * 640; p.vy = d[1] * 640; sfx.card() }
      if (p.dashT > 0) p.dashT -= dt
      else { p.vx = approach(p.vx, ix * 230, 16, dt); p.vy = approach(p.vy, iy * 230, 16, dt) }
      p.x += p.vx * dt; p.y += p.vy * dt
      this.pushOut(p, 18)
      if (input.wasPressed(s, 'action') && p.swingT <= 0) this.swing(p)
      const here = this.cell(p.x, p.y)
      // pits (a dash jumps them), spikes when up
      if (here.ch === 'o' && p.dashT <= 0) {
        const bx = X0 + here.c * CELL, by = Y0 + here.r * CELL
        if (p.x > bx + 10 && p.x < bx + CELL - 10 && p.y > by + 10 && p.y < by + CELL - 10) { p.fall = 0.6; p.fallX = p.x; p.fallY = p.y; sfx.fall(); this.hurt(p, true) }
      }
      if (here.ch === '^' && this.spikeUp(here.c, here.r)) this.hurt(p)
      // the exit
      if (p.x > X0 + (COLS - 1) * CELL + CELL / 2 && DOOR_ROWS.includes(here.r)) return this.roomCleared()
    }
    for (const t of this.turrets) {
      t.cool -= dt
      if (t.cool <= 0) { t.cool = 2; this.bolts.push({ x: cx(t.c) + t.dir[0] * 30, y: cy(t.r) + t.dir[1] * 30, vx: t.dir[0] * 330, vy: t.dir[1] * 330 }) }
    }
    for (const b of this.bolts) {
      b.x += b.vx * dt; b.y += b.vy * dt
      if (SOLID(this.cell(b.x, b.y).ch)) b.dead = true
      for (const p of this.players) if (!b.dead && p.fall <= 0 && Math.hypot(p.x - b.x, p.y - b.y) < 22) { b.dead = true; this.hurt(p) }
    }
    this.bolts = this.bolts.filter(b => !b.dead)
    for (const e of this.enemies) {
      if (e.flash > 0) e.flash -= dt
      e.hop += dt
      const tg = this.players.filter(p => p.fall <= 0).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0]
      if (tg && e.hop > 0.9) {
        e.hop = 0
        const dx = tg.x - e.x, dy = tg.y - e.y, d = Math.hypot(dx, dy) || 1
        if (d < CELL * 4.5) { e.vx = dx / d * 260; e.vy = dy / d * 260 }
      }
      e.vx *= Math.exp(-4 * dt); e.vy *= Math.exp(-4 * dt)
      e.x += e.vx * dt; e.y += e.vy * dt
      this.pushOut(e, 20)
      for (const p of this.players) if (p.fall <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < 36) this.hurt(p)
    }
  }

  swing(p) {
    p.swingT = 0.25
    sfx.shoot()
    const fa = Math.atan2(p.face[1], p.face[0])
    for (const e of this.enemies) {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy)
      if (d > 80 || Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - fa)) > 1.1) continue
      e.hp--
      e.flash = 0.12
      e.vx += p.face[0] * 320; e.vy += p.face[1] * 320
      this.fx.hitstop(0.04)
      sfx.hit()
      if (e.hp <= 0) {
        e.dead = true
        this.slimes++
        this.hud.setScore('team', this.points())
        this.fx.burst(e.x, e.y, { n: 14, color: [C.green, C.white], speed: [80, 240], size: [4, 8] })
        this.fx.text(e.x, e.y - 30, `+${R.score.slime}`, S.c.accent, 22)
      }
    }
    this.enemies = this.enemies.filter(e => !e.dead)
  }

  hurt(p, always) {
    if (!always && (p.hurtT > 0 || p.dashT > 0)) return
    if (this.phase !== 'raid') return
    p.hurtT = 1
    this.hearts--
    this.hud.hearts(Math.max(0, this.hearts), R.hearts)
    sfx.hit()
    this.fx.shake(130, 0.007)
    this.fx.burst(p.x, p.y, { n: 10, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 7] })
    if (this.hearts <= 0) this.end(false)
  }

  points() { return this.cleared * R.score.room + this.slimes * R.score.slime }

  roomCleared() {
    this.cleared++
    this.hud.setScore('team', this.points())
    this.record('clears')
    this.hud.popup(null, '통과!')
    sfx.win()
    this.phase = 'between'
    this.fx.clear()
    this.time.delayedCall(900, () => this.nextRoom())
  }

  // remember on this computer how each visitor room is doing
  record(field) {
    if (!this.room?.stored) return
    const rooms = local.get(KEY, [])
    const r = rooms.find(o => o.at === this.room.at)
    if (r) { r[field] = (r[field] || 0) + 1; local.set(KEY, rooms) }
    this.room[field] = (this.room[field] || 0) + 1
  }

  end(won) {
    if (this.phase === 'done') return
    if (!won) this.record('fails')
    this.phase = 'done'
    const total = this.points() + Math.max(0, this.hearts) * R.score.heart
    this.hud.setScore('team', total)
    if (won) { this.hud.popup(null, '던전 돌파!'); sfx.win() } else { this.hud.popup(null, '쓰러짐…'); sfx.lose() }
    this.onEnd({ mode: 'team', headline: won ? '던전 돌파!' : '쓰러짐…', scoreLabel: `방 ${this.cleared}/${this.raid.length}`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total })) })
  }

  // ================= update / draw =================
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'build') this.updateBuild(dt)
    else if (this.phase === 'raid') this.updateRaid(dt)
    if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  drawBoard() {
    const g = this.boardL.g
    const P = this.Pb
    g.clear()
    g.fillStyle(C.purple).fillRect(0, 0, 1280, 720)
    P.rect(X0 - 16, Y0 - 16, COLS * CELL + 32, ROWS * CELL + 32, C.slate, { r: 16, shine: true })
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const x = X0 + c * CELL, y = Y0 + r * CELL
      g.fillStyle((r + c) % 2 ? 0x8a93a8 : 0x9aa3b8).fillRect(x, y, CELL, CELL)
      const ch = this.grid[r][c]
      if (ch === '#') P.rect(x + 2, y - 2, CELL - 4, CELL - 4, C.slate, { r: 8, shine: true, shadow: false })
      else if (ch === 'o') { g.fillStyle(C.ink).fillRect(x + 2, y + 2, CELL - 4, CELL - 4); g.fillStyle(0x0b0e18).fillRect(x + 6, y + 12, CELL - 12, CELL - 18) }
    }
    // doorways
    for (const r of DOOR_ROWS) { g.fillStyle(C.green).fillRect(X0 - 16, Y0 + r * CELL, 16, CELL); g.fillStyle(C.yellow).fillRect(X0 + COLS * CELL, Y0 + r * CELL, 16, CELL) }
    this.boardL.commit()
  }

  render() {
    const g = this.g
    const P = this.P
    g.clear()
    for (const t of this.toolText) t.setVisible(false)
    this.info.setVisible(false)
    this.byText.setVisible(false)
    // things on the grid that move or change
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = this.grid[r][c]
      const x = cx(c), y = cy(r)
      if (ch === '^') this.drawSpike(x, y, this.phase === 'build' ? true : this.spikeUp(c, r))
      else if (ch in ARROWS) this.drawTurret(x, y, ARROWS[ch])
      else if (ch === 's') P.ellipse(x, y + 4, 40, 32, C.green, { shine: true })
    }
    if (this.phase === 'build' || (this.phase === 'between' && !this.raid)) this.drawBuildUI()
    else this.drawRaid()
    if (this.flash) g.lineStyle(6, DANGER).strokeRect(X0 + this.flash.c * CELL + 3, Y0 + this.flash.r * CELL + 3, CELL - 6, CELL - 6)
    this.fx.draw(g)
  }

  drawSpike(x, y, up) {
    const P = this.P
    const g = this.g
    g.fillStyle(0x6a7088).fillRect(x - 26, y - 26, 52, 52)
    if (!up) { g.fillStyle(C.ink); for (const [dx, dy] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) g.fillCircle(x + dx, y + dy, 4); return }
    for (const [dx, dy] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) P.poly([{ x: x + dx, y: y + dy - 14 }, { x: x + dx + 9, y: y + dy + 8 }, { x: x + dx - 9, y: y + dy + 8 }], C.white, { shadow: false })
  }

  drawTurret(x, y, [dx, dy], k = 1) {
    const P = this.P
    P.rect(x - 26 * k, y - 26 * k, 52 * k, 52 * k, C.brown, { r: 10 * k, shine: true, shadow: false })
    P.poly([{ x: x + dx * 22 * k, y: y + dy * 22 * k }, { x: x + (-dy * 14 - dx * 6) * k, y: y + (dx * 14 - dy * 6) * k }, { x: x + (dy * 14 - dx * 6) * k, y: y + (-dx * 14 - dy * 6) * k }], C.yellow, { shadow: false })
  }

  drawBuildUI() {
    const g = this.g
    const P = this.P
    // tool palette above the grid
    R.tools.forEach((t, i) => {
      const x = X0 + i * 92, y = 122
      P.rect(x, y - 26, 80, 52, C.white, { r: 10, shadow: false })
      const ix = x + 24, iy = y
      if (t.id === '#') P.rect(ix - 14, iy - 14, 28, 28, C.slate, { r: 5, shadow: false })
      else if (t.id === '^') P.poly([{ x: ix, y: iy - 15 }, { x: ix + 12, y: iy + 11 }, { x: ix - 12, y: iy + 11 }], 0x9aa6c4, { shadow: false })
      else if (t.id === 'o') { g.fillStyle(C.ink).fillCircle(ix, iy, 14) }
      else if (t.id === 'R') this.drawTurret(ix, iy, [1, 0], 0.55)
      else P.ellipse(ix, iy + 2, 30, 24, C.green, { shadow: false })
      this.toolText[i].setText(`${t.cost}`).setPosition(x + 60, y).setColor(this.budget >= t.cost ? S.c.ink : '#b9bfd0').setVisible(true)
      for (const p of this.players) if (p.tool === i) g.lineStyle(5, pcol(p.slot)).strokeRoundedRect(x - 4 - (p.slot - 1) * 5, y - 30 - (p.slot - 1) * 5, 88 + (p.slot - 1) * 10, 60 + (p.slot - 1) * 10, 12)
    })
    // budget coins and the finish bar
    const bx = X0 + R.tools.length * 92 + 20
    P.circle(bx + 16, 122, 16, C.yellow, { shadow: false, shine: true })
    this.info.setText(`${this.budget}`).setPosition(bx + 40, 122).setVisible(true)
    if (this.finishHold > 0) {
      P.rect(bx + 110, 108, 200, 28, C.ink, { r: 8, shadow: false })
      g.fillStyle(C.green).fillRect(bx + 114, 112, 192 * Math.min(1, this.finishHold / 1.4), 20)
    }
    // cursors
    for (const p of this.players) {
      const x = X0 + p.cur.c * CELL, y = Y0 + p.cur.r * CELL
      const pulse = Math.sin(this.t * 8) * 2
      g.lineStyle(6, C.ink).strokeRect(x + 2 - pulse, y + 2 - pulse, CELL - 4 + pulse * 2, CELL - 4 + pulse * 2)
      g.lineStyle(4, pcol(p.slot)).strokeRect(x + 2 - pulse, y + 2 - pulse, CELL - 4 + pulse * 2, CELL - 4 + pulse * 2)
    }
  }

  drawRaid() {
    const g = this.g
    const P = this.P
    if (this.room) {
      // who built this room, and how it has gone for others
      this.byText.setText(`${this.room.by}${this.room.stored ? `   ✓${this.room.clears || 0}  ✕${this.room.fails || 0}` : ''}`).setPosition(X0, 124).setVisible(true)
      P.rect(X0 - 16, 104, Math.min(360, this.byText.width + 34), 40, C.ink, { r: 10, shadow: false })
    }
    for (const b of this.bolts) P.stick(b.x - b.vx * 0.04, b.y - b.vy * 0.04, b.x, b.y, 6, C.yellow, { shadow: false })
    for (const e of this.enemies) { const k = Math.min(1, e.hop / 0.9); P.ellipse(e.x, e.y - Math.sin(k * Math.PI) * 6, 42 * (1 + (1 - k) * 0.1), 34, e.flash > 0 ? C.white : C.green, { shine: true }) }
    for (const p of this.players) {
      let s = 1, x = p.x, y = p.y
      if (p.fall > 0) { s = Math.max(0.05, p.fall / 0.6); x = p.fallX; y = p.fallY }
      if (p.hurtT > 0 && p.fall <= 0 && Math.floor(p.hurtT * 14) % 2) continue
      g.fillStyle(0x000000, 0.22).fillEllipse(x, y + 15, 32 * s, 10 * s)
      const fa = Math.atan2(p.face[1], p.face[0])
      if (p.fall <= 0) {
        const sa = p.swingT > 0 ? fa + 1.1 - (1 - p.swingT / 0.25) * 2.2 : fa + 0.9
        P.stick(x + Math.cos(sa) * 12, y + Math.sin(sa) * 12, x + Math.cos(sa) * 44, y + Math.sin(sa) * 44, 7, C.wood, { shadow: false })
      }
      if (p.slot === 1) P.circle(x, y, 17 * s, pcol(p.slot), { shadow: false, shine: true })
      else P.poly([{ x, y: y - 20 * s }, { x: x + 19 * s, y: y + 13 * s }, { x: x - 19 * s, y: y + 13 * s }], pcol(p.slot), { shadow: false, shine: true })
    }
  }
}
