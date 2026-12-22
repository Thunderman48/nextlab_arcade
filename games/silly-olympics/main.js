// 병맛 올림픽 (Silly Olympics, game-options #19).
// Five short, silly physics events with a medal table at the end.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const SONG = {
  bpm: 144,
  tracks: [
    { notes: 'C3 G3 E3 G3 F3 A3 F3 A3 G3 B3 G3 B3 C3 G3 C4 G3', vol: 0.14, type: 'triangle' },
    { notes: 'C5 - E5 G5 - E5 C5 - F5 - A5 - G5 - - - E5 - G5 C6 - B5 A5 - G5 - F5 - E5 - - -', vol: 0.045, len: 0.5 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const MEDAL = { gold: 0xffcc1f, silver: 0xc9d1ea, bronze: 0xd08a4a }
const MEDAL_NAME = { gold: '금', silver: '은', bronze: '동' }
const BG = { slap: 'yellow', curling: 'cyan', shotput: 'green', joust: 'purple', sack: 'orange' }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    const scene = new OlympicScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.yellow })
    music(SONG)
    return g
  }
})

// alternate-key helper: left/right in turn builds speed; the same key twice costs speed
function alternate(p, state) {
  const l = input.wasPressed(p, 'left'), r = input.wasPressed(p, 'right')
  if (!l && !r) return 0
  const key = l ? 'l' : 'r'
  const ok = state.last !== key
  state.last = key
  return ok ? 1 : -1
}

class OlympicScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('olympics')
    this.players = players.map(p => ({ ...p, medals: [], points: 0 }))
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
    this.idx = -1
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.bgG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.Pbg = painter(this.bgG, S)
    this.fx = new Fx(this, S)
    this.texts = Array.from({ length: 12 }, () => this.add.text(0, 0, '', worldText(S, '#ffffff', 22)).setOrigin(0.5).setDepth(40).setVisible(false))
    this.t = 0
    this.nextEvent()
  }

  label(i, str, x, y, size = 22, color = '#ffffff') {
    const t = this.texts[i]
    t.setText(str).setPosition(x, y).setFontSize(size).setColor(color).setVisible(true)
  }

  nextEvent() {
    this.idx++
    if (this.idx >= R.events.length) return this.ceremony()
    this.def = R.events[this.idx]
    this.phase = 'intro'
    this.phaseT = 2
    this.ev = { t: 0 }
    this.hud.popup(`${this.idx + 1}/${R.events.length}`, this.def.name)
    this.hud.setClock(`${this.idx + 1}/${R.events.length}`)
    this.hud.keyHints(this.hintsFor(this.def.id), 7000)
    this[`${this.def.id}Start`]()
  }

  hintsFor(id) {
    const keys = { 1: { lr: ['A', 'D'], ud: ['W', 'S'], up: ['W'], act: ['E'], move: ['W', 'A', 'S', 'D'] }, 2: { lr: ['←', '→'], ud: ['↑', '↓'], up: ['↑'], act: ['.'], move: ['↑', '←', '↓', '→'] } }
    const items = {
      slap: k => [{ keys: k.move, label: '이동' }, { keys: k.act, label: '꾹·따귀' }],
      curling: k => [{ keys: k.ud, label: '조준' }, { keys: k.act, label: '던지기·쓸기' }],
      shotput: k => [{ keys: k.lr, label: '번갈아 돌기' }, { keys: k.act, label: '던지기' }],
      joust: k => [{ keys: k.lr, label: '번갈아 달리기' }, { keys: k.act, label: '찌르기' }],
      sack: k => [{ keys: k.lr, label: '번갈아 뛰기' }, { keys: k.up, label: '허들' }]
    }[id]
    return this.players.map(p => ({ slot: p.slot, items: items(keys[p.slot]) }))
  }

  // scores: { slot: number }, lowerWins for time-based events
  finishEvent(scores, lowerWins, unit) {
    this.phase = 'result'
    this.phaseT = 3
    const awarded = {}
    if (this.solo) {
      const p = this.players[0], v = scores[p.slot]
      const [g, s, b] = this.def.solo
      const m = lowerWins ? (v <= g ? 'gold' : v <= s ? 'silver' : v <= b ? 'bronze' : null) : (v >= g ? 'gold' : v >= s ? 'silver' : v >= b ? 'bronze' : null)
      awarded[p.slot] = m
    } else {
      const [a, b] = this.players
      const va = scores[a.slot], vb = scores[b.slot]
      if (va === vb) { awarded[a.slot] = 'silver'; awarded[b.slot] = 'silver' } else {
        const aWins = lowerWins ? va < vb : va > vb
        awarded[a.slot] = aWins ? 'gold' : 'silver'
        awarded[b.slot] = aWins ? 'silver' : 'gold'
      }
    }
    for (const p of this.players) {
      const m = awarded[p.slot]
      p.medals.push(m)
      if (m) p.points += R.points[m]
      this.hud.setScore(this.solo ? 'team' : p.slot, p.points)
    }
    const winner = this.players.find(p => awarded[p.slot] === 'gold')
    this.hud.popup(this.solo ? `${scores[this.players[0].slot]}${unit}` : null, winner ? (this.solo ? '금메달!' : `금 ${SHAPE[winner.slot]} ${winner.name}`) : this.solo ? (awarded[this.players[0].slot] ? `${MEDAL_NAME[awarded[this.players[0].slot]]}메달` : '메달 없음') : '무승부')
    sfx.win()
    this.fx.burst(640, 300, { n: 30, color: [C.yellow, C.white, C.pink, C.cyan], shape: 'tri', speed: [150, 420], size: [5, 10] })
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'intro' && (this.phaseT -= dt) <= 0) this.phase = 'play'
    else if (this.phase === 'play') { this.ev.t += dt; this[`${this.def.id}Update`](dt) } else if (this.phase === 'result' && (this.phaseT -= dt) <= 0) { this.fx.clear(); this.nextEvent() } else if (this.phase === 'ceremony' && (this.phaseT -= dt) <= 0 && !this.sent) this.sendResults()
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  render() {
    for (const t of this.texts) t.setVisible(false)
    this.g.clear()
    this.bgG.clear()
    if (this.phase === 'ceremony') this.drawCeremony()
    else if (this.def) this[`${this.def.id}Draw`]()
    this.fx.draw(this.g)
  }

  token(slot, x, y, r, opts = {}) {
    const P = this.P
    const col = pcol(slot)
    if (slot === 1) P.circle(x, y, r, col, { shine: true, ...opts })
    else P.poly([{ x, y: y - r * 1.2 }, { x: x + r * 1.1, y: y + r * 0.8 }, { x: x - r * 1.1, y: y + r * 0.8 }], col, { shine: true, ...opts })
  }

  bar(x, y, w, h, f, col, vertical) {
    const P = this.P
    P.rect(x, y, w, h, C.ink, { r: 6, shadow: false })
    const g = this.g
    g.fillStyle(col)
    if (vertical) g.fillRect(x + 4, y + 4 + (h - 8) * (1 - f), w - 8, (h - 8) * f)
    else g.fillRect(x + 4, y + 4, (w - 8) * f, h - 8)
  }

  sky(col) {
    const g = this.bgG
    g.fillStyle(C[col]).fillRect(0, 0, 1280, 720)
    g.fillStyle(shade(C[col], 0.1))
    for (let i = -4; i < 30; i++) g.fillPoints([{ x: i * 80, y: 0 }, { x: i * 80 + 40, y: 0 }, { x: i * 80 - 260, y: 720 }, { x: i * 80 - 300, y: 720 }], true)
  }

  // ========== 1. fish-slap boxing ==========
  slapStart() {
    const E = this.ev
    E.ring = { x: 640, y: 420, r: 240 }
    E.score = Object.fromEntries(this.players.map(p => [p.slot, 0]))
    E.fighters = this.players.map((p, i) => ({ slot: p.slot, x: 640 + (i ? 130 : -130), y: 420, vx: 0, vy: 0, charge: 0, charging: false, swingT: 0, stun: 0, out: 0, face: i ? Math.PI : 0 }))
    if (this.solo) E.fighters.push({ slot: 0, dummy: true, x: 760, y: 420, vx: 0, vy: 0, stun: 0, out: 0, face: Math.PI, charge: 0, swingT: 0 })
  }

  slapUpdate(dt) {
    const E = this.ev
    const left = this.def.seconds - E.t
    this.hud.setClock(`${Math.max(0, Math.ceil(left))}`, left < 6)
    if (left <= 0) return this.finishEvent(E.score, false, '번')
    for (const f of E.fighters) {
      if (f.out > 0) { f.out -= dt; if (f.out <= 0) { const i = E.fighters.indexOf(f); f.x = 640 + (i ? 130 : -130); f.y = 420; f.vx = f.vy = 0 } continue }
      const foe = E.fighters.find(o => o !== f)
      f.face = Math.atan2(foe.y - f.y, foe.x - f.x)
      if (f.stun > 0) f.stun -= dt
      if (f.swingT > 0) f.swingT -= dt
      let ix = 0, iy = 0
      if (f.dummy) { ix = Math.cos(E.t * 0.7) * 0.5; iy = Math.sin(E.t * 0.9) * 0.5 } else if (f.stun <= 0) {
        ix = (input.isDown(f.slot, 'right') ? 1 : 0) - (input.isDown(f.slot, 'left') ? 1 : 0)
        iy = (input.isDown(f.slot, 'down') ? 1 : 0) - (input.isDown(f.slot, 'up') ? 1 : 0)
        const held = input.isDown(f.slot, 'action')
        if (held) { f.charging = true; f.charge = Math.min(0.8, f.charge + dt) } else if (f.charging) {
          f.charging = false
          f.swingT = 0.22
          const d = Math.hypot(foe.x - f.x, foe.y - f.y)
          sfx.shoot()
          if (d < 105 && foe.out <= 0) {
            const k = 260 + 700 * f.charge
            foe.vx += Math.cos(f.face) * k; foe.vy += Math.sin(f.face) * k
            foe.stun = 0.35
            this.fx.hitstop(0.05 + f.charge * 0.06)
            this.fx.burst((f.x + foe.x) / 2, (f.y + foe.y) / 2, { n: 10 + f.charge * 16, color: [C.cyan, C.white, pcol(f.slot) ?? C.white], shape: 'square', speed: [120, 360], size: [4, 8] })
            this.fx.shake(120, 0.004 + f.charge * 0.01)
            sfx.hit()
          }
          f.charge = 0
        }
      }
      const l = Math.hypot(ix, iy)
      const sp = f.charging ? 90 : 210
      if (l) { f.vx += ix / l * 1400 * dt; f.vy += iy / l * 1400 * dt }
      const v = Math.hypot(f.vx, f.vy)
      if (v > sp && f.stun <= 0) { f.vx = approach(f.vx, f.vx / v * sp, 6, dt); f.vy = approach(f.vy, f.vy / v * sp, 6, dt) }
      if (!l) { f.vx *= Math.exp(-4 * dt); f.vy *= Math.exp(-4 * dt) }
      f.x += f.vx * dt; f.y += f.vy * dt
      if (Math.hypot(f.x - E.ring.x, f.y - E.ring.y) > E.ring.r) {
        f.out = 1.2
        const scorer = this.solo ? this.players[0] : this.players.find(p => p.slot !== f.slot)
        if (!this.solo || f.dummy) { E.score[scorer.slot]++; this.hud.setScore(this.solo ? 'team' : scorer.slot, scorer.points + E.score[scorer.slot]) }
        this.fx.ring(f.x, f.y, { color: C.white, r0: 10, r1: 70 })
        sfx.point()
      }
    }
    const [a, b] = E.fighters
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
    if (d < 50 && d > 0 && a.out <= 0 && b.out <= 0) { const k = (50 - d) / 2; a.x -= dx / d * k; a.y -= dy / d * k; b.x += dx / d * k; b.y += dy / d * k }
  }

  slapDraw() {
    const E = this.ev
    this.sky('yellow')
    const P = this.P
    const g = this.g
    P.circle(E.ring.x, E.ring.y, E.ring.r, 0x4fb3e8, { shine: true })
    g.lineStyle(8, C.white).strokeCircle(E.ring.x, E.ring.y, E.ring.r - 20)
    for (const f of E.fighters) {
      if (f.out > 0) continue
      // the fish, swung on release
      const swing = f.swingT > 0 ? Math.sin((1 - f.swingT / 0.22) * Math.PI) * 1.6 : 0
      const a = f.face + 1.3 - swing - (f.charging ? f.charge * 1.2 : 0)
      const fx0 = f.x + Math.cos(a) * 20, fy0 = f.y + Math.sin(a) * 20
      P.poly([{ x: fx0 + Math.cos(a - 0.5) * 14, y: fy0 + Math.sin(a - 0.5) * 14 }, { x: fx0 + Math.cos(a - 0.38) * 44, y: fy0 + Math.sin(a - 0.38) * 44 }, { x: fx0 + Math.cos(a) * 76, y: fy0 + Math.sin(a) * 76 }, { x: fx0 + Math.cos(a + 0.38) * 44, y: fy0 + Math.sin(a + 0.38) * 44 }, { x: fx0 + Math.cos(a + 0.5) * 14, y: fy0 + Math.sin(a + 0.5) * 14 }], C.purple, { shadow: false, shine: true })
      if (f.dummy) P.rect(f.x - 22, f.y - 28, 44, 56, C.wood, { r: 10, shine: true })
      else this.token(f.slot, f.x, f.y, 22, { shadow: true })
      if (f.charging) { g.lineStyle(6, C.ink, 0.3).strokeCircle(f.x, f.y, 36); g.lineStyle(6, f.charge >= 0.8 ? C.red : C.white).beginPath().arc(f.x, f.y, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f.charge / 0.8).strokePath() }
    }
    let ti = 0
    for (const p of this.players) this.label(ti++, `${E.score[p.slot]}`, p.slot === 1 ? 140 : 1140, 400, 60, p.slot === 1 ? S.c.p1 : S.c.p2)
  }

  // ========== 2. office-chair curling ==========
  curlingStart() {
    const E = this.ev
    E.house = { x: 1010, y: 430 }
    E.sheet = { x0: 90, x1: 1200, y0: 260, y1: 600 }
    E.order = []
    for (let i = 0; i < this.def.chairs; i++) for (const p of this.players) E.order.push(p.slot)
    E.turn = 0
    E.chairs = []
    this.curlNext()
  }

  curlNext() {
    const E = this.ev
    if (E.turn >= E.order.length) return this.curlScore()
    E.cur = { slot: E.order[E.turn], phase: 'aim', angle: 0, power: 0, dir: 1, stamina: 1 }
    E.turn++
  }

  curlingUpdate(dt) {
    const E = this.ev
    const cur = E.cur
    if (!cur) return
    const s = cur.slot
    if (cur.phase === 'aim') {
      cur.angle = Phaser.Math.Clamp(cur.angle + ((input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)) * 0.5 * dt, -0.28, 0.28)
      cur.power += cur.dir * 1.1 * dt
      if (cur.power > 1) { cur.power = 1; cur.dir = -1 }
      if (cur.power < 0) { cur.power = 0; cur.dir = 1 }
      if (input.wasPressed(s, 'action')) {
        const v = 330 + 560 * cur.power
        E.chairs.push({ slot: s, x: 140, y: 430, vx: Math.cos(cur.angle) * v, vy: Math.sin(cur.angle) * v, spin: 0, out: false })
        cur.phase = 'slide'
        sfx.shoot()
      }
    } else {
      // sweeping: mash action while the chair slides
      let sweep = false
      if (input.wasPressed(s, 'action') && cur.stamina > 0) { cur.stamina = Math.max(0, cur.stamina - 0.06); cur.sweepT = 0.18; sfx.stroke() }
      if (cur.sweepT > 0) { cur.sweepT -= dt; sweep = true }
      let moving = false
      for (const c of E.chairs) {
        if (c.out) continue
        const v = Math.hypot(c.vx, c.vy)
        if (v < 6) { c.vx = c.vy = 0; continue }
        moving = true
        const dec = (sweep && c === E.chairs[E.chairs.length - 1] ? 60 : 135) * dt
        const nv = Math.max(0, v - dec)
        c.vx *= nv / v; c.vy *= nv / v
        c.x += c.vx * dt; c.y += c.vy * dt
        c.spin += v * dt * 0.02
        if (c.y < E.sheet.y0 + 20 || c.y > E.sheet.y1 - 20 || c.x > E.sheet.x1 - 20) { c.out = true; this.fx.burst(c.x, c.y, { n: 8, color: C.white, speed: [60, 160], size: [3, 6] }); sfx.fall() }
      }
      for (let i = 0; i < E.chairs.length; i++) for (let j = i + 1; j < E.chairs.length; j++) {
        const a = E.chairs[i], b = E.chairs[j]
        if (a.out || b.out) continue
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
        if (d < 48 && d > 0) {
          const ux = dx / d, uy = dy / d, push = (48 - d) / 2
          a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
          if (rel < 0) { a.vx += rel * ux; a.vy += rel * uy; b.vx -= rel * ux; b.vy -= rel * uy; sfx.bump(); this.fx.burst((a.x + b.x) / 2, (a.y + b.y) / 2, { n: 6, color: C.white, speed: [60, 160], size: [3, 6] }) }
        }
      }
      if (!moving) this.curlNext()
    }
  }

  curlScore() {
    const E = this.ev
    E.cur = null
    const dist = c => Math.hypot(c.x - E.house.x, c.y - E.house.y)
    const live = E.chairs.filter(c => !c.out && dist(c) < 140)
    const scores = Object.fromEntries(this.players.map(p => [p.slot, 0]))
    if (this.solo) {
      for (const c of live) { const d = dist(c); scores[c.slot] += d < 45 ? 3 : d < 90 ? 2 : 1 }
    } else if (live.length) {
      live.sort((a, b) => dist(a) - dist(b))
      const best = live[0].slot
      const otherBest = live.find(c => c.slot !== best)
      for (const c of live) { if (c.slot !== best) break; if (!otherBest || dist(c) < dist(otherBest)) scores[best]++ }
    }
    this.finishEvent(scores, false, '점')
  }

  curlingDraw() {
    const E = this.ev
    this.sky('cyan')
    const P = this.P
    const g = this.g
    const sh = E.sheet
    P.rect(sh.x0, sh.y0, sh.x1 - sh.x0, sh.y1 - sh.y0, 0xeef8ff, { r: 20 })
    for (const [r, col] of [[135, C.blue], [90, C.white], [45, C.red]]) g.fillStyle(col).fillCircle(E.house.x, E.house.y, r)
    g.lineStyle(4, 0xa9dcf2).lineBetween(sh.x0 + 100, sh.y0 + 10, sh.x0 + 100, sh.y1 - 10)
    for (const c of E.chairs) {
      if (c.out) continue
      for (let i = 0; i < 5; i++) { const a = c.spin + i * 1.256; g.lineStyle(5, C.ink).lineBetween(c.x, c.y, c.x + Math.cos(a) * 26, c.y + Math.sin(a) * 26) }
      this.token(c.slot, c.x, c.y, 20)
    }
    const cur = E.cur
    if (cur && cur.phase === 'aim') {
      for (let d = 40; d < 300; d += 26) g.fillStyle(C.ink).fillCircle(140 + Math.cos(cur.angle) * d, 430 + Math.sin(cur.angle) * d, 5)
      this.token(cur.slot, 140, 430, 20)
      this.bar(90, 640, 400, 32, cur.power, cur.power > 0.8 ? C.red : C.yellow)
    }
    if (cur && cur.phase === 'slide') this.bar(90, 640, 400, 32, cur.stamina, C.green)
    let ti = 0
    if (cur) this.label(ti++, `${SHAPE[cur.slot]} ${this.players.find(p => p.slot === cur.slot).name}`, 640, 215, 28, cur.slot === 1 ? S.c.p1 : S.c.p2)
    const left = Object.fromEntries(this.players.map(p => [p.slot, E.order.slice(E.turn).filter(s => s === p.slot).length]))
    for (const p of this.players) for (let i = 0; i < left[p.slot]; i++) this.token(p.slot, (p.slot === 1 ? 560 : 900) + i * 46, 660, 14, { shadow: false })
  }

  // ========== 3. cabbage shot put ==========
  shotputStart() {
    const E = this.ev
    E.order = []
    for (let i = 0; i < this.def.throws; i++) for (const p of this.players) E.order.push(p.slot)
    E.turn = 0
    E.best = Object.fromEntries(this.players.map(p => [p.slot, 0]))
    E.marks = []
    this.putNext()
  }

  putNext() {
    const E = this.ev
    if (E.turn >= E.order.length) return this.finishEvent(E.best, false, 'm')
    E.cur = { slot: E.order[E.turn], phase: 'spin', speed: 0, alt: {}, t: 3.5, angle: 0, adir: 1, spin: 0 }
    E.turn++
  }

  shotputUpdate(dt) {
    const E = this.ev
    const cur = E.cur
    if (!cur) return
    const s = cur.slot
    if (cur.phase === 'spin') {
      cur.t -= dt
      const a = alternate(s, cur.alt)
      if (a > 0) cur.speed = Math.min(100, cur.speed + 8)
      if (a < 0) { cur.speed = Math.max(0, cur.speed - 15); sfx.deny() }
      cur.speed = Math.max(0, cur.speed - 10 * dt)
      cur.spin += (2 + cur.speed * 0.15) * dt
      if (cur.t <= 0 || (input.wasPressed(s, 'action') && cur.speed > 10)) { cur.phase = 'angle'; sfx.card() }
    } else if (cur.phase === 'angle') {
      cur.spin += (2 + cur.speed * 0.15) * dt
      cur.angle += cur.adir * 1.5 * dt
      if (cur.angle > Math.PI / 2) { cur.angle = Math.PI / 2; cur.adir = -1 }
      if (cur.angle < 0) { cur.angle = 0; cur.adir = 1 }
      if (input.wasPressed(s, 'action')) {
        const dist = Math.round(cur.speed * 0.7 * Math.sin(2 * cur.angle) * 10) / 10
        cur.dist = dist
        cur.phase = 'fly'
        cur.ft = 0
        cur.fdur = 0.6 + dist / 50
        sfx.shoot()
      }
    } else if (cur.phase === 'fly') {
      cur.ft += dt
      if (cur.ft >= cur.fdur && !cur.landed) {
        cur.landed = true
        E.best[s] = Math.max(E.best[s], cur.dist)
        E.marks.push({ slot: s, m: cur.dist })
        this.fx.burst(this.putX(cur.dist), 560, { n: 14, color: [C.green, 0x9be36a, C.white], speed: [80, 240], size: [4, 8] })
        this.fx.shake(120, 0.006)
        sfx.bump()
        cur.wait = 1.2
      }
      if (cur.landed && (cur.wait -= dt) <= 0) this.putNext()
    }
  }

  putX(m) { return 220 + m * 13.5 }

  shotputDraw() {
    const E = this.ev
    this.sky('green')
    const P = this.P
    const g = this.g
    g.fillStyle(0x86d47c).fillRect(0, 560, 1280, 160)
    g.lineStyle(4, C.white, 0.8)
    for (let m = 10; m <= 70; m += 10) { const x = this.putX(m); g.lineBetween(x, 560, x, 600) }
    let ti = 0
    for (let m = 10; m <= 70; m += 10) this.label(ti++, `${m}`, this.putX(m), 620, 20)
    for (const mk of E.marks) { const x = this.putX(mk.m); P.stick(x, 560, x, 500, 5, C.white, { shadow: false }); this.token(mk.slot, x, 496, 9, { shadow: false }) }
    const cur = E.cur
    if (!cur) return
    // the thrower spins on the circle at the left
    P.circle(150, 520, 60, 0xdedede, {})
    this.token(cur.slot, 150, 500, 24, { shadow: false })
    const a = cur.spin
    if (cur.phase !== 'fly') P.circle(150 + Math.cos(a) * 46, 500 + Math.sin(a) * 18, 20, 0x9be36a, { shadow: false, shine: true })
    else {
      const k = Math.min(1, cur.ft / cur.fdur)
      const x = 150 + (this.putX(cur.dist) - 150) * k
      const h = Math.sin(k * Math.PI) * (100 + cur.dist * 5) * Math.sin(cur.angle + 0.3)
      P.circle(x, 540 - h, 20, 0x9be36a, { shine: true })
    }
    this.bar(250, 300, 36, 200, cur.speed / 100, cur.speed > 80 ? C.red : C.yellow, true)
    if (cur.phase === 'angle') {
      g.lineStyle(6, C.ink, 0.4).beginPath().arc(150, 500, 120, -Math.PI / 2, 0).strokePath()
      P.stick(150, 500, 150 + Math.cos(-cur.angle) * 120, 500 + Math.sin(-cur.angle) * 120, 8, C.white, { shadow: false })
      g.lineStyle(10, C.green, 0.8).beginPath().arc(150, 500, 120, -Math.PI / 4 - 0.12, -Math.PI / 4 + 0.12).strokePath()
    }
    this.label(ti++, `${SHAPE[cur.slot]} ${this.players.find(p => p.slot === cur.slot).name}`, 640, 210, 28, cur.slot === 1 ? S.c.p1 : S.c.p2)
    if (cur.landed) this.label(ti++, `${cur.dist}m`, this.putX(cur.dist), 440, 40, S.c.yellow)
  }

  // ========== 4. mop jousting ==========
  joustStart() {
    const E = this.ev
    E.pass = 0
    E.score = Object.fromEntries(this.players.map(p => [p.slot, 0]))
    this.joustPass()
  }

  joustPass() {
    const E = this.ev
    if (E.pass >= this.def.passes) return this.finishEvent(E.score, false, '점')
    E.pass++
    E.riders = this.players.map((p, i) => ({ slot: p.slot, x: i ? 1160 : 120, dir: i ? -1 : 1, speed: 60, alt: {}, mark: 0, mdir: 1, locked: null }))
    if (this.solo) E.riders.push({ slot: 0, dummy: true, x: 900, dir: -1, speed: 0, alt: {}, mark: 0, mdir: 1, locked: 0.5 })
    E.state = 'ride'
    E.wait = 0
  }

  joustUpdate(dt) {
    const E = this.ev
    if (E.state === 'after') { if ((E.wait -= dt) <= 0) this.joustPass(); return }
    const [a, b] = E.riders
    const gap = Math.abs(b.x - a.x)
    for (const r of E.riders) {
      if (r.dummy) continue
      const al = alternate(r.slot, r.alt)
      if (al > 0) r.speed = Math.min(320, r.speed + 22)
      if (al < 0) r.speed = Math.max(60, r.speed - 40)
      r.speed = Math.max(60, r.speed - 25 * dt)
      r.x += r.dir * r.speed * dt
      // close to the clash: a marker sweeps the bar — stop it in the middle
      if (gap < 420 && r.locked == null) {
        r.mark += r.mdir * 2.6 * dt
        if (r.mark > 1) { r.mark = 1; r.mdir = -1 }
        if (r.mark < 0) { r.mark = 0; r.mdir = 1 }
        if (input.wasPressed(r.slot, 'action')) { r.locked = r.mark; sfx.card() }
      }
    }
    if (gap < 60) {
      const power = r => r.dummy ? 0.6 : (1 - Math.abs((r.locked ?? 0) - 0.5) * 2) * (0.5 + r.speed / 320)
      const pa = power(a), pb = power(b)
      if (this.solo) { const gain = Math.round(pa * 100); E.score[a.slot] += gain; this.fx.text(a.x, 360, `+${gain}`, S.c.accent, 34) } else if (Math.abs(pa - pb) > 0.03) {
        const w = pa > pb ? a : b
        E.score[w.slot]++
        this.hud.popup('+1', `${SHAPE[w.slot]} 승`)
      }
      this.fx.hitstop(0.12)
      this.fx.shake(200, 0.012)
      this.fx.burst((a.x + b.x) / 2, 420, { n: 26, color: [C.white, C.yellow, C.cyan], shape: 'square', speed: [150, 420], size: [5, 10] })
      sfx.boom()
      E.state = 'after'
      E.wait = 1.8
      E.loser = pa > pb ? b : a
    }
  }

  joustDraw() {
    const E = this.ev
    this.sky('purple')
    const P = this.P
    const g = this.g
    g.fillStyle(0xe9d8a6).fillRect(0, 470, 1280, 250)
    P.rect(40, 450, 1200, 20, C.wood, { r: 6 })
    let ti = 0
    for (const r of E.riders) {
      const knocked = E.state === 'after' && E.loser === r
      const y = 420 - (knocked ? Math.sin(Math.min(1, (1.8 - E.wait)) * Math.PI) * 120 : 0)
      const x = r.x - (knocked ? r.dir * (1.8 - E.wait) * 120 : 0)
      // a bucket on wheels with a mop lance
      P.rect(x - 26, y + 6, 52, 36, 0x9aa6c4, { r: 8, shine: true })
      g.fillStyle(C.ink).fillCircle(x - 16, y + 44, 8).fillCircle(x + 16, y + 44, 8)
      P.stick(x + r.dir * 10, y - 6, x + r.dir * 120, y - 20, 7, C.wood, { shadow: false })
      P.ellipse(x + r.dir * 128, y - 22, 34, 22, 0xf5f5ea, { shadow: false })
      if (r.dummy) P.rect(x - 20, y - 50, 40, 56, C.wood, { r: 10, shine: true })
      else this.token(r.slot, x, y - 18, 24, { shadow: false })
      if (!r.dummy && E.state === 'ride') {
        const bx = x - 80, by = y - 110
        this.bar(bx, by, 160, 26, 0, C.white)
        g.fillStyle(C.green).fillRect(bx + 68, by + 4, 24, 18)
        const m = r.locked ?? r.mark
        P.rect(bx + 6 + m * 140, by - 6, 8, 38, r.locked != null ? C.yellow : C.white, { r: 3, shadow: false })
      }
    }
    for (const p of this.players) this.label(ti++, `${E.score[p.slot]}`, p.slot === 1 ? 100 : 1180, 200, 54, p.slot === 1 ? S.c.p1 : S.c.p2)
  }

  // ========== 5. sack race ==========
  sackStart() {
    const E = this.ev
    E.hurdles = [15, 30, 45]
    E.runners = this.players.map((p, i) => ({ slot: p.slot, m: 0, alt: {}, hop: 0, stumble: 0, jump: 0, done: null, lane: this.solo ? 440 : 340 + i * 200 }))
  }

  sackUpdate(dt) {
    const E = this.ev
    const M = this.def.meters
    for (const r of E.runners) {
      if (r.done != null) continue
      if (r.hop > 0) r.hop -= dt
      if (r.jump > 0) r.jump -= dt
      if (r.stumble > 0) { r.stumble -= dt; continue }
      if (input.wasPressed(r.slot, 'up') && r.jump <= 0) { r.jump = 0.55; sfx.card() }
      const a = alternate(r.slot, r.alt)
      if (a > 0) { r.m += 1.1; r.hop = 0.2; sfx.move() }
      if (a < 0) { r.stumble = 0.6; sfx.deny(); this.fx.text(this.sackX(r.m), r.lane - 60, '꽈당', S.c.white, 22) }
      for (const h of E.hurdles) {
        if (r.m >= h && r.m - 1.1 < h && r.jump <= 0 && !r[`h${h}`]) {
          r[`h${h}`] = true
          r.m = h - 1
          r.stumble = 0.8
          sfx.bump()
          this.fx.burst(this.sackX(h), r.lane, { n: 8, color: [C.white, C.red], speed: [60, 180], size: [3, 6] })
        } else if (r.m >= h) r[`h${h}`] = true
      }
      if (r.m >= M) { r.m = M; r.done = Math.round(E.t * 10) / 10; sfx.point() }
    }
    if (E.runners.every(r => r.done != null) || E.t > 40) {
      const scores = Object.fromEntries(E.runners.map(r => [r.slot, r.done ?? 99]))
      this.finishEvent(scores, true, '초')
    }
  }

  sackX(m) { return 140 + m / this.def.meters * 1000 }

  sackDraw() {
    const E = this.ev
    this.sky('orange')
    const P = this.P
    const g = this.g
    for (const r of E.runners) {
      P.rect(100, r.lane - 50, 1080, 100, 0xd9534f, { r: 12 })
      g.lineStyle(3, C.white, 0.6)
      for (let m = 0; m <= this.def.meters; m += 10) g.lineBetween(this.sackX(m), r.lane - 46, this.sackX(m), r.lane + 46)
      g.fillStyle(C.white).fillRect(this.sackX(this.def.meters) - 4, r.lane - 50, 8, 100)
      for (const h of E.hurdles) { P.rect(this.sackX(h) - 6, r.lane - 40, 12, 80, C.white, { r: 4, shadow: false }); g.fillStyle(C.red).fillRect(this.sackX(h) - 6, r.lane - 20, 12, 12).fillRect(this.sackX(h) - 6, r.lane + 10, 12, 12) }
      const x = this.sackX(r.m)
      const lift = Math.max(Math.sin(Math.max(0, r.hop) / 0.2 * Math.PI) * 14, r.jump > 0 ? Math.sin(r.jump / 0.55 * Math.PI) * 40 : 0)
      P.rect(x - 18, r.lane - 20 - lift, 36, 40, 0xc9a35a, { r: 10, shine: true })
      this.token(r.slot, x, r.lane - 36 - lift, 16, { shadow: false })
      if (r.stumble > 0) for (let i = 0; i < 3; i++) { const a = this.t * 8 + i * 2.1; g.fillStyle(C.yellow).fillCircle(x + Math.cos(a) * 22, r.lane - 64 + Math.sin(a) * 6, 4) }
    }
    let ti = 0
    for (const r of E.runners) if (r.done != null) this.label(ti++, `${r.done}초`, 1210, r.lane - 70, 26, S.c.yellow)
    this.label(ti++, `${Math.floor(E.t)}`, 640, 180, 40)
  }

  // ========== medal ceremony ==========
  ceremony() {
    this.phase = 'ceremony'
    this.phaseT = 3.2
    this.def = null
    this.hud.setClock('시상식')
    sfx.win()
    for (let i = 0; i < 3; i++) this.time.delayedCall(i * 400, () => this.fx.burst(640, 300, { n: 30, color: [C.yellow, C.white, C.pink, C.cyan], shape: 'tri', speed: [150, 460], size: [5, 10] }))
  }

  drawCeremony() {
    this.sky('navy')
    const P = this.P
    const ranked = [...this.players].sort((a, b) => b.points - a.points)
    const spots = this.solo ? [[640, 420]] : [[540, 400], [740, 470]]
    let ti = 0
    ranked.forEach((p, i) => {
      const [x, y] = spots[i]
      P.rect(x - 90, y, 180, 720 - y, i ? C.grey : C.yellow, { r: 10, shine: true })
      this.token(p.slot, x, y - 40, 34)
      p.medals.forEach((m, k) => { if (m) P.circle(x - 60 + k * 30, y + 50, 12, MEDAL[m], { shadow: false, shine: true }) })
      this.label(ti++, p.name, x, y + 100, 26)
    })
  }

  sendResults() {
    this.sent = true
    if (this.solo) {
      const p = this.players[0]
      const golds = p.medals.filter(m => m === 'gold').length
      this.onEnd({ mode: 'team', headline: `금메달 ${golds}개`, scoreLabel: p.medals.map(m => m ? MEDAL_NAME[m] : '-').join(' '), players: [{ slot: p.slot, name: p.name, score: p.points, points: p.points }] })
    } else this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.medals.filter(m => m === 'gold').length, points: p.points })) })
  }
}
