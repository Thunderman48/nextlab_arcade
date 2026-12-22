// 길드 무전 (Guild Radio, game-options #4) — the explorer screen.
// Explorers see only a small circle of light; the radio screen (radio.html, on a second monitor)
// sees the whole floor and talks them through it. The two tabs talk over BroadcastChannel.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { keycap } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const T = R.tile
const [RW, RH] = R.room
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const LETTERS = 'ABCDEFGH'
const SONG = {
  bpm: 76,
  tracks: [
    { notes: 'D2 - - - A2 - - - A#2 - - - A2 - - -', vol: 0.15, type: 'triangle' },
    { notes: 'D5 - - - - - F5 - E5 - - - - - - - A4 - - - - - C5 - D5 - - - - - - -', vol: 0.035, len: 1.2 }
  ]
}

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '조명탄' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '핑' }] })), 15000)
    const scene = new ExploreScene(players, hud, view.parentElement.querySelector('.layer.ui'), onEnd)
    const g = phaserGame(view, scene, { backgroundColor: '#05060c' })
    music(SONG)
    return g
  }
})

/** A maze of rooms: a random spanning tree plus a few extra doors, as a tile grid ('#' wall, '.' floor). */
function makeFloor(cols, rows) {
  const W = cols * RW + 1, H = rows * RH + 1
  const tiles = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x % RW === 0 || y % RH === 0 ? '#' : '.')))
  const links = new Set()
  const seen = new Set(['0,0'])
  const stack = [[0, 0]]
  while (stack.length) {
    const [c, r] = stack[stack.length - 1]
    const next = Phaser.Utils.Array.Shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([dc, dr]) => [c + dc, r + dr]).filter(([nc, nr]) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && !seen.has(`${nc},${nr}`))
    if (!next.length) { stack.pop(); continue }
    const [nc, nr] = next[0]
    seen.add(`${nc},${nr}`)
    links.add([Math.min(c, nc), Math.min(r, nr), nc !== c ? 'h' : 'v'].join(','))
    stack.push([nc, nr])
  }
  for (let k = 0; k < cols * rows * 0.2; k++) {
    const c = Math.floor(Math.random() * cols), r = Math.floor(Math.random() * rows)
    if (Math.random() < 0.5 && c < cols - 1) links.add(`${c},${r},h`); else if (r < rows - 1) links.add(`${c},${r},v`)
  }
  for (const l of links) {
    const [c, r, d] = l.split(',')
    const cc = +c, rr = +r
    if (d === 'h') for (const y of [rr * RH + 2, rr * RH + 3]) tiles[y][(cc + 1) * RW] = '.'
    else for (const x of [cc * RW + 2, cc * RW + 3, cc * RW + 4]) tiles[(rr + 1) * RH][x] = '.'
  }
  const adj = (c, r) => [[1, 0, 'h'], [-1, 0, 'h'], [0, 1, 'v'], [0, -1, 'v']].map(([dc, dr, d]) => [c + dc, r + dr, d]).filter(([nc, nr, d]) => nc >= 0 && nr >= 0 && nc < cols && nr < rows && links.has(`${Math.min(c, nc)},${Math.min(r, nr)},${d}`))
  const dist = (c0, r0) => {
    const D = new Map([[`${c0},${r0}`, 0]])
    const q = [[c0, r0]]
    while (q.length) { const [c, r] = q.shift(); for (const [nc, nr] of adj(c, r)) if (!D.has(`${nc},${nr}`)) { D.set(`${nc},${nr}`, D.get(`${c},${r}`) + 1); q.push([nc, nr]) } }
    return D
  }
  return { tiles, W, H, links, adj, dist }
}

class ExploreScene extends Phaser.Scene {
  constructor(players, hud, ui, onEnd) {
    super('explore')
    this.players = players.map(p => ({ ...p, x: 0, y: 0, vx: 0, vy: 0, face: [1, 0], flares: R.flare.count, flareT: 0, ping: 0, hurtT: 0 }))
    this.hud = hud
    this.ui = ui
    this.onEnd = onEnd
    this.floorNo = 0
    this.score = 0
    this.hearts = R.hearts
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.worldL = bakedLayer(this, 8 * RW * T + T, 5 * RH * T + T)
    this.Pw = painter(this.worldL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    // darkness: a full-screen texture with soft holes cut where there is light
    this.dark = this.add.renderTexture(0, 0, 1280, 720).setOrigin(0).setScrollFactor(0).setDepth(30)
    const b = this.add.graphics()
    for (let i = 20; i > 0; i--) b.fillStyle(0xffffff, 0.09).fillCircle(64, 64, 64 * i / 20)
    b.generateTexture('glow', 128, 128)
    b.destroy()
    this.glow = this.add.image(0, 0, 'glow').setVisible(false)
    this.roomText = this.players.map(p => this.add.text(0, 0, '', worldText(S, S.c[`p${p.slot}`], 30)).setOrigin(0.5).setScrollFactor(0).setDepth(40))
    this.t = 0
    this.hud.hearts(this.hearts, R.hearts)
    // the radio link
    this.chan = new BroadcastChannel('nextlab-guild-radio')
    this.chan.onmessage = e => this.onRadio(e.data)
    this.radio = false
    this.chan.postMessage({ type: 'hello' })
    this.phase = 'wait'
    this.waitT = 0.6
    this.onKey = e => { if (e.key === 'r' || e.key === 'R' || e.key === 'ㄱ') window.open('radio.html', 'nextlab-radio', 'popup,width=1280,height=760') }
    window.addEventListener('keydown', this.onKey)
    this.events.once('destroy', () => { window.removeEventListener('keydown', this.onKey); this.chan.postMessage({ type: 'end' }); this.chan.close() })
  }

  onRadio(m) {
    if (m.type === 'radio-here') {
      this.radio = true
      if (this.phase === 'play') this.sendFloor()
    }
  }

  showWait(on) {
    if (on && !this.waitEl) {
      this.waitEl = document.createElement('div')
      this.waitEl.className = 'popup'
      this.waitEl.style.cssText = 'position:absolute;left:0;right:0;top:250px;display:flex;flex-direction:column;align-items:center;gap:18px'
      const t = document.createElement('div')
      t.className = 'slab word bh'
      t.style.fontSize = '44px'
      t.append(keycap('R'), ' 무전 화면 열기')
      this.waitEl.append(t)
      this.ui.append(this.waitEl)
    }
    if (!on && this.waitEl) { this.waitEl.remove(); this.waitEl = null }
  }

  // ---------- floors ----------
  nextFloor() {
    const def = R.floors[this.floorNo]
    this.floorNo++
    this.def = def
    const F = makeFloor(def.cols, def.rows)
    this.F = F
    this.left = R.seconds
    const start = [0, def.rows - 1]
    const ds = F.dist(...start)
    const rooms = [...ds.keys()].map(k => k.split(',').map(Number))
    const exit = rooms.reduce((a, b) => (ds.get(b.join(',')) > ds.get(a.join(',')) ? b : a))
    const de = F.dist(...exit)
    const keyRoom = rooms.filter(r => r.join() !== exit.join() && r.join() !== start.join()).reduce((a, b) => (ds.get(b.join()) + de.get(b.join()) > ds.get(a.join()) + de.get(a.join()) ? b : a))
    const center = ([c, r]) => ({ x: (c * RW + RW / 2) * T, y: (r * RH + RH / 2) * T })
    this.players.forEach((p, i) => { const c = center(start); p.x = c.x + (i ? 30 : -30); p.y = c.y; p.vx = p.vy = 0; p.flares = R.flare.count })
    this.key = { ...center(keyRoom), got: false }
    this.door = { ...center(exit), open: false }
    // traps on room floors (not doorways, not where things are)
    this.traps = []
    const busy = [start, exit, keyRoom].map(r => r.join())
    for (let k = 0, tries = 0; k < def.traps && tries < 400; tries++) {
      const room = rooms[Math.floor(Math.random() * rooms.length)]
      if (busy.includes(room.join())) continue
      const x = room[0] * RW + 1 + Math.floor(Math.random() * (RW - 1)), y = room[1] * RH + 1 + Math.floor(Math.random() * (RH - 1))
      if (this.traps.some(t => t.tx === x && t.ty === y)) continue
      this.traps.push({ tx: x, ty: y, x: (x + 0.5) * T, y: (y + 0.5) * T, up: 0 })
      k++
    }
    // chests in dead ends
    const ends = Phaser.Utils.Array.Shuffle(rooms.filter(r => F.adj(...r).length === 1 && !busy.includes(r.join())))
    this.chests = ends.slice(0, R.chests).map(r => ({ ...center(r), got: false }))
    // ghosts patrol between two linked rooms
    this.ghosts = []
    for (let k = 0; k < def.ghosts; k++) {
      const a = rooms[1 + Math.floor(Math.random() * (rooms.length - 1))]
      const nb = F.adj(...a)
      if (!nb.length || a.join() === start.join()) continue
      const b = nb[Math.floor(Math.random() * nb.length)]
      const pa = center(a), pb = center([b[0], b[1]])
      this.ghosts.push({ ax: pa.x, ay: pa.y, bx: pb.x, by: pb.y, k: Math.random(), dir: 1, x: pa.x, y: pa.y })
    }
    this.drawWorld()
    this.cameras.main.setBounds(-200, -200, F.W * T + 400, F.H * T + 400)
    this.hud.popup(`${this.floorNo}층`, null)
    this.sendFloor()
  }

  sendFloor() {
    if (!this.F) return
    this.chan.postMessage({ type: 'floor', floor: this.floorNo, tiles: this.F.tiles.map(r => r.join('')), tile: T, room: R.room, cols: this.def.cols, rows: this.def.rows, traps: this.traps.map(t => [t.x, t.y]), names: this.players.map(p => ({ slot: p.slot, name: p.name })) })
  }

  drawWorld() {
    const g = this.worldL.g
    const P = this.Pw
    const F = this.F
    g.clear()
    for (let y = 0; y < F.H; y++) for (let x = 0; x < F.W; x++) {
      if (F.tiles[y][x] === '#') continue
      g.fillStyle((x + y) % 2 ? 0x4a4f66 : 0x52587a).fillRect(x * T, y * T, T, T)
    }
    for (let y = 0; y < F.H; y++) for (let x = 0; x < F.W; x++) if (F.tiles[y][x] === '#') P.rect(x * T + 1, y * T - 3, T - 2, T - 2, 0x2a2f45, { r: 6, shine: true, shadow: false })
    // spike traps look like slightly odd floor tiles until they spring
    for (const t of this.traps) { g.fillStyle(0x5f6688).fillRect(t.tx * T + 6, t.ty * T + 6, T - 12, T - 12); g.fillStyle(0x3a3f55); for (const [dx, dy] of [[12, 12], [28, 12], [12, 28], [28, 28]]) g.fillCircle(t.tx * T + dx, t.ty * T + dy, 3) }
    this.worldL.commit()
  }

  solid(x, y) { const tx = Math.floor(x / T), ty = Math.floor(y / T); return this.F.tiles[ty]?.[tx] !== '.' }

  roomOf(x, y) { const c = Math.floor(x / (RW * T)), r = Math.floor(y / (RH * T)); return `${LETTERS[c] ?? '?'}${r + 1}` }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'wait') {
      this.waitT -= dt
      if (this.radio) { this.showWait(false); this.phase = 'play'; this.nextFloor(); sfx.go() } else if (this.waitT <= 0) { this.waitT = 1; this.chan.postMessage({ type: 'hello' }); this.showWait(true) }
      this.renderDark()
      input.flush()
      return
    }
    if (this.phase === 'play') {
      this.left -= dt
      this.hud.setClock(clockText(this.left), this.left < 20)
      if (this.left <= 0) return this.end(false)
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateWorld(dt)
      if ((this.sendT = (this.sendT || 0) - dt) <= 0) { this.sendT = 1 / 15; this.sendState() }
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    const s = p.slot
    if (p.hurtT > 0) p.hurtT -= dt
    if (p.flareT > 0) p.flareT -= dt
    if (p.ping > 0) p.ping -= dt
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    if (l) { ix /= l; iy /= l; p.face = [ix, iy] }
    p.vx = approach(p.vx, ix * R.speed, 14, dt)
    p.vy = approach(p.vy, iy * R.speed, 14, dt)
    const r = 14
    const nx = p.x + p.vx * dt
    if (!this.solid(nx + Math.sign(p.vx) * r, p.y - r + 2) && !this.solid(nx + Math.sign(p.vx) * r, p.y + r - 2)) p.x = nx
    const ny = p.y + p.vy * dt
    if (!this.solid(p.x - r + 2, ny + Math.sign(p.vy) * r) && !this.solid(p.x + r - 2, ny + Math.sign(p.vy) * r)) p.y = ny
    if (input.wasPressed(s, 'action') && p.flares > 0 && p.flareT <= 0) { p.flares--; p.flareT = R.flare.time; sfx.go() }
    if (input.wasPressed(s, 'special')) { p.ping = 1.5; sfx.card(); this.fx.ring(p.x, p.y, { color: pcol(s), r0: 10, r1: 70 }) }
  }

  hurt(p) {
    if (p.hurtT > 0 || this.phase !== 'play') return
    p.hurtT = 1.4
    this.hearts--
    this.hud.hearts(Math.max(0, this.hearts), R.hearts)
    sfx.hit()
    this.fx.shake(150, 0.008)
    this.fx.burst(p.x, p.y, { n: 10, color: [pcol(p.slot), C.white], speed: [80, 220], size: [4, 7] })
    if (this.hearts <= 0) this.end(false)
  }

  updateWorld(dt) {
    for (const t of this.traps) {
      if (t.up > 0) t.up -= dt
      for (const p of this.players) if (Math.abs(p.x - t.x) < T / 2 && Math.abs(p.y - t.y) < T / 2) { if (t.up <= 0) { t.up = 1.5; sfx.bump() } this.hurt(p) }
    }
    for (const gh of this.ghosts) {
      const len = Math.hypot(gh.bx - gh.ax, gh.by - gh.ay) || 1
      gh.k += gh.dir * R.ghostSpeed * dt / len
      if (gh.k > 1 || gh.k < 0) { gh.dir = -gh.dir; gh.k = Phaser.Math.Clamp(gh.k, 0, 1) }
      gh.x = gh.ax + (gh.bx - gh.ax) * gh.k
      gh.y = gh.ay + (gh.by - gh.ay) * gh.k + Math.sin(this.t * 3 + gh.ax) * 8
      for (const p of this.players) if (Math.hypot(p.x - gh.x, p.y - gh.y) < 34) this.hurt(p)
    }
    for (const p of this.players) {
      if (!this.key.got && Math.hypot(p.x - this.key.x, p.y - this.key.y) < 34) { this.key.got = true; this.door.open = true; this.hud.popup(null, '열쇠!'); sfx.point(); this.fx.burst(this.key.x, this.key.y, { n: 20, color: [C.yellow, C.white], shape: 'tri', speed: [100, 280], size: [4, 8] }) }
      for (const ch of this.chests) if (!ch.got && Math.hypot(p.x - ch.x, p.y - ch.y) < 34) { ch.got = true; this.addScore(R.score.chest, ch.x, ch.y); sfx.coin() }
      if (this.door.open && Math.hypot(p.x - this.door.x, p.y - this.door.y) < 36) return this.floorDone()
    }
  }

  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); this.fx.text(x, y - 30, `+${n}`, S.c.accent, 26) }

  floorDone() {
    this.addScore(R.score.floor + Math.round(this.left) * R.score.second, this.door.x, this.door.y)
    sfx.win()
    if (this.floorNo >= R.floors.length) return this.end(true)
    this.hud.popup(null, '다음 층!')
    this.fx.clear()
    this.nextFloor()
  }

  sendState() {
    this.chan.postMessage({
      type: 'state', time: this.left, hearts: this.hearts, floor: this.floorNo,
      players: this.players.map(p => ({ slot: p.slot, x: p.x, y: p.y, face: p.face, ping: p.ping > 0, flare: p.flareT > 0 })),
      ghosts: this.ghosts.map(g => [g.x, g.y]), key: this.key, door: this.door, chests: this.chests.filter(c => !c.got).map(c => [c.x, c.y]),
      sprung: this.traps.filter(t => t.up > 0).map(t => [t.x, t.y])
    })
  }

  end(won) {
    if (this.phase === 'done') return
    this.phase = 'done'
    if (won) this.score += this.hearts * R.score.heart
    this.hud.setScore('team', this.score)
    this.chan.postMessage({ type: 'end', won })
    if (won) { this.hud.popup(null, '탈출!'); sfx.win() } else { this.hud.popup(null, this.hearts <= 0 ? '전멸…' : '시간 초과…'); sfx.lose() }
    this.onEnd({ mode: 'team', headline: won ? '던전 탈출!' : '실패…', scoreLabel: `${won ? R.floors.length : this.floorNo - 1}/${R.floors.length}층`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: this.score, points: this.score })) })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    const cam = this.cameras.main
    const mx = this.players.reduce((s, p) => s + p.x, 0) / this.players.length
    const my = this.players.reduce((s, p) => s + p.y, 0) / this.players.length
    cam.scrollX = approach(cam.scrollX, mx - 640, 5, 1 / 60)
    cam.scrollY = approach(cam.scrollY, my - 400, 5, 1 / 60)
    for (const t of this.traps) if (t.up > 0) for (const [dx, dy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) P.poly([{ x: t.x + dx, y: t.y + dy - 10 }, { x: t.x + dx + 6, y: t.y + dy + 5 }, { x: t.x + dx - 6, y: t.y + dy + 5 }], C.white, { shadow: false })
    for (const ch of this.chests) if (!ch.got) P.rect(ch.x - 18, ch.y - 14, 36, 28, C.wood, { r: 6, shine: true })
    if (!this.key.got) { const b = Math.sin(this.t * 4) * 4; P.circle(this.key.x - 8, this.key.y + b, 10, C.yellow, { shadow: false, shine: true }); P.stick(this.key.x, this.key.y + b, this.key.x + 20, this.key.y + b, 6, C.yellow, { shadow: false }) }
    P.rect(this.door.x - 24, this.door.y - 30, 48, 60, this.door.open ? C.green : C.brown, { r: 10, shine: true })
    for (const gh of this.ghosts) { P.circle(gh.x, gh.y, 22, 0xe9e4ff, { shadow: false, shine: true }); this.g.fillStyle(0xe9e4ff).fillTriangle(gh.x - 22, gh.y, gh.x + 22, gh.y, gh.x, gh.y + 34) }
    for (const p of this.players) {
      if (p.hurtT > 0 && Math.floor(p.hurtT * 14) % 2) continue
      g.fillStyle(0x000000, 0.3).fillEllipse(p.x, p.y + 14, 30, 10)
      if (p.slot === 1) P.circle(p.x, p.y, 15, pcol(1), { shadow: false, shine: true })
      else P.poly([{ x: p.x, y: p.y - 18 }, { x: p.x + 17, y: p.y + 12 }, { x: p.x - 17, y: p.y + 12 }], pcol(2), { shadow: false, shine: true })
      // a lantern in the hand you face
      g.fillStyle(C.yellow).fillCircle(p.x + p.face[0] * 18, p.y + p.face[1] * 18, 5)
    }
    this.fx.draw(g)
    this.renderDark()
    // which room each explorer is in, for talking with the radio
    this.players.forEach((p, i) => this.roomText[i].setText(this.phase === 'wait' ? '' : `${p.slot}P ${this.roomOf(p.x, p.y)}`).setPosition(90 + i * 150, 680))
  }

  renderDark() {
    const d = this.dark
    const cam = this.cameras.main
    d.clear()
    d.fill(0x05060c, 1)
    for (const p of this.players) {
      if (this.phase === 'wait') continue
      const r = p.flareT > 0 ? R.flare.radius : R.light + Math.sin(this.t * 7 + p.slot) * 4
      const s = (r * 2.6) / 128
      this.glow.setScale(s)
      d.erase(this.glow, p.x - cam.scrollX, p.y - cam.scrollY)
    }
  }
}
