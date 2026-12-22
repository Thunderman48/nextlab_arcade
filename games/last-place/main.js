// 꼴찌의 역습 (Last Place Builds, game-options #26).
// A top-down kart race where the player behind can stop for a moment and drop obstacles
// on the road in front of the leader.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { Track } from '../../shared/track.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const KT = R.kart
const B = R.builder
const SONG = {
  bpm: 168,
  tracks: [
    { notes: 'A2 A3 A2 A3 F2 F3 F2 F3 C3 C4 C3 C4 G2 G3 G2 G3', vol: 0.15, type: 'triangle' },
    { notes: 'A4 C5 E5 A5 G5 E5 C5 E5 F5 - E5 D5 C5 - - - G4 B4 D5 G5 F5 D5 B4 D5 E5 - D5 C5 B4 - - -', vol: 0.045, len: 0.4 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const TOOL_ICON = { banana: '바나나', cows: '소 떼', traffic: '교통 체증', oil: '기름', cones: '고깔' }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.versus(players)
    hud.keyHints([
      { slot: 1, items: [{ keys: ['W'], label: '가속' }, { keys: ['A', 'D'], label: '핸들' }, { keys: ['E'], label: '방해' }] },
      { slot: 2, items: [{ keys: ['↑'], label: '가속' }, { keys: ['←', '→'], label: '핸들' }, { keys: ['.'], label: '방해' }] }
    ])
    const scene = new KartScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.green })
    music(SONG)
    return g
  }
})

const rot = (cx, cy, w, h, a, ox = 0, oy = 0) => {
  const c = Math.cos(a), s = Math.sin(a)
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: cx + (x + ox) * c - (y + oy) * s, y: cy + (x + ox) * s + (y + oy) * c }))
}

class KartScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('karts')
    this.players = players
    this.hud = hud
    this.onEnd = onEnd
    this.wins = { 1: 0, 2: 0 }
    this.race = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.groundL = bakedLayer(this)
    this.Pground = painter(this.groundL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.lapText = {}
    for (const p of this.players) this.lapText[p.slot] = this.add.text(0, 0, '', worldText(S, S.c[`p${p.slot}`], 20)).setOrigin(0.5).setDepth(40)
    this.toolText = this.add.text(0, 0, '', worldText(S, '#ffffff', 20)).setOrigin(0.5).setDepth(41)
    this.startRace()
  }

  startRace() {
    const def = R.tracks[this.race % R.tracks.length]
    this.race++
    this.def = def
    this.track = new Track(Track.fit(def.points, def.width), def.width)
    this.t = 0
    this.over = false
    this.obs = []
    this.intro = this.race === 1 ? 0 : 2.4
    this.introStep = 3
    this.karts = this.players.map((p, i) => {
      const at = this.track.at(-34, (i ? -1 : 1) * def.width * 0.22)
      const n = this.track.nearest(at.x, at.y)
      return { slot: p.slot, x: at.x, y: at.y, a: at.angle, vx: 0, vy: 0, s: n.s, dist: this.track.delta(0, n.s), lap: 0, spin: 0, oil: 0, squash: 0, charge: 0, build: null, skid: 0 }
    })
    this.drawGround()
  }

  drawGround() {
    const g = this.groundL.g
    const P = this.Pground
    const tr = this.track
    const def = this.def
    g.clear()
    const bg = C[def.bg]
    g.fillStyle(bg).fillRect(0, 0, 1280, 720)
    const rnd = mulberry(this.race * 31)
    const free = (x, y, m) => tr.nearest(x, y).dist > tr.width / 2 + m
    if (def.deco === 'river') {
      g.fillStyle(C.water)
      g.fillPoints([{ x: 0, y: 330 }, { x: 1280, y: 250 }, { x: 1280, y: 400 }, { x: 0, y: 480 }], true)
      g.fillStyle(C.waterLight, 0.6)
      for (let x = 0; x < 1280; x += 90) g.fillRect(x + 20, 400 - x * 0.0625 - 20, 40, 5)
    }
    if (def.deco === 'city') {
      g.fillStyle(shade(bg, 0.12))
      for (let x = 0; x < 1280; x += 160) g.fillRect(x, 0, 8, 720)
      for (let y = 0; y < 720; y += 160) g.fillRect(0, y, 1280, 8)
    }
    // decorations away from the road
    for (let k = 0; k < 140; k++) {
      const x = rnd() * 1280, y = 100 + rnd() * 620
      if (!free(x, y, 46)) continue
      if (def.deco === 'river' && y > 250 - (x * 0.0625) + 70 && y < 480 - x * 0.0625 + 10) continue
      if (def.deco === 'city') {
        const w = 40 + rnd() * 40, h = 40 + rnd() * 40
        if (!free(x + w / 2, y + h / 2, 30 + Math.max(w, h) / 2)) continue
        const cols = [C.pink, C.yellow, C.cyan, C.orange, C.purple]
        P.rect(x, y, w, h, cols[k % cols.length], { r: 6, shine: true })
        g.fillStyle(0xffffff, 0.5)
        for (let wx = x + 8; wx < x + w - 10; wx += 14) g.fillRect(wx, y + h - 14, 7, 7)
      } else if (k % 7 === 0 && def.deco === 'farm') {
        P.circle(x, y, 18, 0xf2c94c, { shine: true })
      } else {
        const r = 16 + rnd() * 14
        P.circle(x, y, r, rnd() < 0.5 ? C.leaf : C.leafDeep, { shine: true })
      }
    }
    // the road: kerbs, asphalt, dashed centre line
    tr.draw(g, { road: 0x5a6378, edge: C.white, line: 0xffffff, ink: C.ink, extra: 8, kerb: C.red })
    const w = tr.width / 2
    for (let k = 0; k < 2; k++) {
      for (let j = -w; j < w; j += 12) {
        const a = tr.at(k * 10, j), b = tr.at(k * 10, j + 12), c = tr.at(k * 10 + 10, j + 12), d = tr.at(k * 10 + 10, j)
        g.fillStyle(((j + w) / 12 + k) % 2 < 1 ? 0xffffff : C.ink).fillPoints([a, b, c, d], true)
      }
    }
    this.groundL.commit()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    if (this.intro > 0) {
      this.intro -= dt
      const step = Math.ceil(this.intro / 0.8)
      if (step < this.introStep) {
        this.introStep = step
        if (step > 0) { this.hud.popup(String(step), null); sfx.count() } else { this.hud.popup(null, '출발!'); sfx.go() }
      }
    }
    const live = !this.over && this.intro <= 0
    if (live) this.t += dt
    this.hud.setClock(`${this.race}/${R.races}`)
    if (this.over && this.nextIn != null && (this.nextIn -= dt) <= 0) { this.nextIn = null; this.fx.clear(); this.startRace() }
    for (const k of this.karts) this.updateKart(k, dt, live)
    this.collideKarts()
    this.updateObstacles(dt)
    this.updateBuilder(dt, live)
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateKart(k, dt, live) {
    const tr = this.track
    const p = k.slot
    k.squash = approach(k.squash, 0, 8, dt)
    if (k.oil > 0) k.oil -= dt
    const hx = Math.cos(k.a), hy = Math.sin(k.a)
    let fwd = k.vx * hx + k.vy * hy
    let lat = -k.vx * hy + k.vy * hx
    const drive = live && !k.build && k.spin <= 0
    const n0 = tr.nearest(k.x, k.y)
    const grass = n0.dist > tr.width / 2
    const max = KT.maxSpeed * (grass ? KT.grassSpeed : 1)
    if (k.spin > 0) {
      k.spin -= dt
      k.a += 13 * dt * Math.min(1, k.spin + 0.3)
      fwd *= Math.exp(-2.2 * dt)
    } else if (drive) {
      const gas = input.isDown(p, 'up'), brake = input.isDown(p, 'down')
      if (gas) fwd = Math.min(max, fwd + KT.accel * dt)
      else if (brake) fwd = fwd > 0 ? Math.max(0, fwd - KT.brake * dt) : Math.max(-KT.reverse, fwd - KT.accel * 0.5 * dt)
      const steer = (input.isDown(p, 'right') ? 1 : 0) - (input.isDown(p, 'left') ? 1 : 0)
      // steering needs speed, and turns the other way in reverse
      const grip = Math.max(-1, Math.min(1, fwd / 160))
      k.a += steer * KT.turn * grip * dt
      if (steer && Math.abs(fwd) > 300 && Math.abs(lat) > 60) k.skid += dt
    } else {
      fwd *= Math.exp(-3 * dt)
    }
    if (fwd > max) fwd = approach(fwd, max, grass ? KT.grassDrag : 2, dt)
    fwd *= Math.exp(-KT.drag * dt * (grass ? 2 : 1))
    // grip kills sideways sliding (much less on oil)
    lat *= Math.exp(-(k.oil > 0 ? KT.oilGrip : KT.grip) * dt)
    const nx = Math.cos(k.a), ny = Math.sin(k.a)
    k.vx = nx * fwd - ny * lat
    k.vy = ny * fwd + nx * lat
    k.x += k.vx * dt
    k.y += k.vy * dt
    // screen edges
    const r = KT.radius
    if (k.x < r) { k.x = r; k.vx = Math.abs(k.vx) * 0.4 }
    if (k.x > 1280 - r) { k.x = 1280 - r; k.vx = -Math.abs(k.vx) * 0.4 }
    if (k.y < 100 + r) { k.y = 100 + r; k.vy = Math.abs(k.vy) * 0.4 }
    if (k.y > 720 - r) { k.y = 720 - r; k.vy = -Math.abs(k.vy) * 0.4 }
    if (grass && Math.abs(fwd) > 120 && Math.random() < dt * 20) this.fx.burst(k.x - nx * 18, k.y - ny * 18, { n: 1, color: shade(C[this.def.bg], -0.25), speed: [20, 60], size: [4, 7], life: [0.3, 0.5] })
    // progress: big jumps (cutting across the grass) don't count
    const n = tr.nearest(k.x, k.y)
    const d = tr.delta(k.s, n.s)
    if (Math.abs(d) < 120) k.dist += d
    k.s = n.s
    const lap = Math.floor(k.dist / tr.length)
    if (lap > k.lap && lap >= 1) {
      k.lap = lap
      if (lap < R.laps) { sfx.coin(); this.fx.text(k.x, k.y - 40, `${lap + 1}/${R.laps}`, S.c[`p${k.slot}`], 26) }
      if (lap >= R.laps && !this.over) this.finish(k)
    }
  }

  collideKarts() {
    const [a, b] = this.karts
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = KT.radius * 2.2
    if (d >= min || d === 0) return
    const ux = dx / d, uy = dy / d, push = (min - d) / 2
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
    if (rel < 0) {
      a.vx += rel * ux * 0.9; a.vy += rel * uy * 0.9; b.vx -= rel * ux * 0.9; b.vy -= rel * uy * 0.9
      if (rel < -120) {
        sfx.bump()
        a.squash = b.squash = 0.8
        this.fx.burst((a.x + b.x) / 2, (a.y + b.y) / 2, { n: 8, color: [C.yellow, C.white], shape: 'square', speed: [80, 220], size: [3, 6] })
      }
    }
  }

  // ---------- the builder ----------
  updateBuilder(dt, live) {
    const [a, b] = this.karts
    for (const k of this.karts) {
      const other = k === a ? b : a
      if (k.build) {
        const bd = k.build
        bd.t -= dt
        const p = k.slot
        bd.off += ((input.isDown(p, 'right') ? 1 : 0) - (input.isDown(p, 'left') ? 1 : 0)) * B.cursorSpeed * dt
        bd.off = Math.max(-this.track.width / 2 + 20, Math.min(this.track.width / 2 - 20, bd.off))
        bd.s = other.s + B.ahead
        if (input.wasPressed(p, 'action') && bd.tools.length) this.drop(k, bd.tools.shift(), bd.s, bd.off)
        if (bd.t <= 0 || !bd.tools.length || this.over) { k.build = null; this.toolText.setVisible(false) }
        continue
      }
      if (!live) continue
      const behind = other.dist - k.dist
      if (behind > B.behind && k.charge < 1) {
        k.charge = Math.min(1, k.charge + dt / B.fill * Math.min(2.5, behind / B.behind))
        if (k.charge >= 1) { sfx.card(); this.fx.ring(k.x, k.y, { color: C.yellow, r0: 20, r1: 60 }) }
      }
      if (k.charge >= 1 && input.wasPressed(k.slot, 'action')) {
        k.charge = 0
        const tools = Phaser.Utils.Array.Shuffle([...R.tools]).slice(0, B.drops)
        k.build = { t: B.time, tools, off: 0, s: other.s + B.ahead }
        sfx.go()
        this.hud.popup(null, '방해 타임!')
      }
    }
  }

  drop(k, tool, s, off) {
    const tr = this.track
    const p = tr.at(s, off)
    const life = R.obstacleLife
    if (tool === 'banana') this.obs.push({ kind: 'banana', x: p.x, y: p.y, r: 15, life })
    else if (tool === 'oil') this.obs.push({ kind: 'oil', x: p.x, y: p.y, r: 44, life })
    else if (tool === 'cones') for (const o of [-34, 0, 34]) { const c = tr.at(s, off + o); this.obs.push({ kind: 'cone', x: c.x, y: c.y, r: 12, vx: 0, vy: 0, life }) }
    else if (tool === 'cows') for (const o of [0, 1]) this.obs.push({ kind: 'cow', s: s + o * 50, base: off, phase: o * 2, r: 22, life, x: p.x, y: p.y })
    else if (tool === 'traffic') for (const o of [0, 1]) this.obs.push({ kind: 'car', s: s + o * 70, off: off, r: 20, life, x: p.x, y: p.y, col: [C.yellow, C.purple][o] })
    this.fx.burst(p.x, p.y, { n: 10, color: [C.white, C.yellow], speed: [60, 180], size: [4, 8] })
    sfx.card()
  }

  updateObstacles(dt) {
    const tr = this.track
    for (const o of this.obs) {
      o.life -= dt
      if (o.kind === 'cow') {
        o.phase += dt * 0.9
        const p = tr.at(o.s, Math.sin(o.phase) * (tr.width / 2 - 18))
        o.face = Math.cos(o.phase) >= 0 ? 1 : -1
        o.x = p.x; o.y = p.y; o.ang = p.angle
      } else if (o.kind === 'car') {
        o.s += 110 * dt
        const p = tr.at(o.s, o.off)
        o.x = p.x; o.y = p.y; o.ang = p.angle
      } else if (o.kind === 'cone' && (o.vx || o.vy)) {
        o.x += o.vx * dt; o.y += o.vy * dt
        o.vx *= Math.exp(-2 * dt); o.vy *= Math.exp(-2 * dt)
        o.spin = (o.spin || 0) + dt * 10
      }
      for (const k of this.karts) {
        const dx = k.x - o.x, dy = k.y - o.y, d = Math.hypot(dx, dy)
        if (d > o.r + KT.radius) continue
        if (o.kind === 'banana') {
          o.life = 0
          k.spin = 0.9
          sfx.fall()
          this.fx.burst(o.x, o.y, { n: 8, color: [C.yellow, C.white], speed: [80, 200], size: [4, 7] })
        } else if (o.kind === 'oil') {
          k.oil = 1.1
        } else if (o.kind === 'cone') {
          if (o.vx || o.vy) continue
          o.vx = k.vx * 1.2 + dx * -2; o.vy = k.vy * 1.2 + dy * -2
          k.vx *= 0.75; k.vy *= 0.75
          sfx.bump()
          o.life = Math.min(o.life, 1.2)
        } else {
          // cows and cars are solid
          const ux = dx / (d || 1), uy = dy / (d || 1), min = o.r + KT.radius
          k.x = o.x + ux * min; k.y = o.y + uy * min
          const vn = k.vx * ux + k.vy * uy
          if (vn < 0) {
            k.vx -= 1.6 * vn * ux; k.vy -= 1.6 * vn * uy
            if (vn < -150) { sfx.bump(); k.squash = 1; this.fx.shake(90, 0.004) }
          }
        }
      }
    }
    this.obs = this.obs.filter(o => o.life > 0)
  }

  finish(k) {
    this.over = true
    this.wins[k.slot]++
    this.hud.setScore(k.slot, this.wins[k.slot])
    this.hud.popup('+1', null)
    this.fx.slowmo(0.35, 1)
    this.fx.burst(k.x, k.y, { n: 26, color: [pcol(k.slot), C.yellow, C.white], shape: 'tri', speed: [150, 420], size: [5, 10] })
    this.fx.ring(k.x, k.y, { color: pcol(k.slot), r0: 20, r1: 140, width: 12, life: 0.6 })
    sfx.win()
    for (const kk of this.karts) kk.build = null
    this.toolText.setVisible(false)
    if (this.race >= R.races) {
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ ...p, score: this.wins[p.slot], points: this.wins[p.slot] * R.pointsPerWin + R.races * R.pointsPerRace })) })
      return
    }
    this.nextIn = 3
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    for (const o of this.obs) this.drawObstacle(o)
    for (const k of this.karts) this.drawKart(k)
    // builder cursor
    for (const k of this.karts) {
      if (!k.build) continue
      const bd = k.build
      const p = this.track.at(bd.s, bd.off)
      const pulse = 1 + Math.sin(this.t * 10 + bd.t * 10) * 0.08
      g.lineStyle(6, C.ink).strokeCircle(p.x, p.y, 34 * pulse)
      g.lineStyle(4, pcol(k.slot)).strokeCircle(p.x, p.y, 34 * pulse)
      g.lineStyle(4, pcol(k.slot)).lineBetween(p.x - 46, p.y, p.x - 24, p.y).lineBetween(p.x + 24, p.y, p.x + 46, p.y).lineBetween(p.x, p.y - 46, p.x, p.y - 24).lineBetween(p.x, p.y + 24, p.x, p.y + 46)
      // the builder's timer ring around its own kart
      g.lineStyle(6, C.yellow).beginPath().arc(k.x, k.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (bd.t / B.time)).strokePath()
      if (bd.tools.length) this.toolText.setText(TOOL_ICON[bd.tools[0]]).setPosition(p.x, p.y - 62).setVisible(true)
    }
    this.fx.draw(g)
    for (const k of this.karts) {
      const lap = Math.min(R.laps, Math.max(1, k.lap + 1))
      this.lapText[k.slot].setText(`${lap}/${R.laps}`).setPosition(k.x, k.y - 36)
    }
    void P
  }

  drawObstacle(o) {
    const g = this.g
    const P = this.P
    const fade = Math.min(1, o.life)
    if (o.kind === 'banana') {
      P.poly([{ x: o.x - 14, y: o.y - 4 }, { x: o.x, y: o.y - 14 }, { x: o.x + 14, y: o.y - 4 }, { x: o.x + 6, y: o.y + 10 }, { x: o.x, y: o.y + 2 }, { x: o.x - 6, y: o.y + 10 }], C.yellow, { alpha: fade, shine: true })
    } else if (o.kind === 'oil') {
      g.fillStyle(0x1d1f2a, 0.85 * fade).fillEllipse(o.x, o.y, o.r * 2.3, o.r * 1.6)
      g.fillStyle(0x6a5acd, 0.5 * fade).fillEllipse(o.x - 10, o.y - 6, o.r, o.r * 0.4)
    } else if (o.kind === 'cone') {
      const s = o.spin || 0
      P.poly([0, 1, 2].map(i => ({ x: o.x + Math.cos(s - Math.PI / 2 + i * 2.094) * 15, y: o.y + Math.sin(s - Math.PI / 2 + i * 2.094) * 15 })), C.orange, { alpha: fade })
      g.fillStyle(C.white, fade).fillCircle(o.x, o.y, 4)
    } else if (o.kind === 'cow') {
      const a = o.ang + Math.PI / 2 * o.face
      P.poly(rot(o.x, o.y, 46, 28, a), C.white, { alpha: fade, shine: true })
      g.fillStyle(C.ink, fade).fillCircle(o.x - Math.cos(a) * 6, o.y - Math.sin(a) * 6 + 4, 6).fillCircle(o.x + Math.cos(a) * 10, o.y + Math.sin(a) * 10 - 4, 4)
      P.poly(rot(o.x, o.y, 16, 20, a, 28, 0), 0xf4b6c2, { alpha: fade, shadow: false })
    } else if (o.kind === 'car') {
      P.poly(rot(o.x, o.y, 44, 26, o.ang), o.col, { alpha: fade, shine: true })
      g.fillStyle(0x9fdcff, fade).fillPoints(rot(o.x, o.y, 10, 20, o.ang, 8, 0), true)
    }
  }

  drawKart(k) {
    const g = this.g
    const P = this.P
    const a = k.a
    const s = 1 + k.squash * 0.1
    const col = pcol(k.slot)
    // wheels, body, driver
    for (const [ox, oy] of [[12, -13], [12, 13], [-12, -13], [-12, 13]]) P.poly(rot(k.x, k.y, 12 * s, 7 * s, a, ox, oy), C.ink, { shadow: false })
    P.poly(rot(k.x, k.y, 40 * s, 24 * s, a), col, { shine: true })
    P.poly(rot(k.x, k.y, 8, 26 * s, a, 20 * s, 0), shade(col, -0.2), { shadow: false })
    P.circle(k.x - Math.cos(a) * 4, k.y - Math.sin(a) * 4, 9, C.white, { shadow: false })
    if (k.slot === 1) g.fillStyle(col).fillCircle(k.x - Math.cos(a) * 4, k.y - Math.sin(a) * 4, 4)
    else {
      const cx = k.x - Math.cos(a) * 4, cy = k.y - Math.sin(a) * 4
      const pts = [0, 1, 2].map(i => ({ x: cx + Math.cos(a + i * 2.094) * 5, y: cy + Math.sin(a + i * 2.094) * 5 }))
      g.fillStyle(col).fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y)
    }
    if (k.spin > 0) {
      for (let i = 0; i < 3; i++) { const t = this.t * 8 + i * 2.1; g.fillStyle(C.yellow).fillCircle(k.x + Math.cos(t) * 26, k.y - 20 + Math.sin(t) * 7, 4) }
    }
    // builder meter: a ring that fills while you are behind
    if (k.charge > 0 && !k.build) {
      g.lineStyle(5, C.ink, 0.3).strokeCircle(k.x, k.y, 30)
      g.lineStyle(5, k.charge >= 1 ? C.yellow : C.white).beginPath().arc(k.x, k.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.charge).strokePath()
      if (k.charge >= 1 && Math.floor(this.time.now / 250) % 2) {
        P.rect(k.x + 26, k.y - 50, 30, 30, C.white, { r: 4, shadow: false })
        if (!k.keyText) k.keyText = this.add.text(0, 0, k.slot === 1 ? 'E' : '.', { fontFamily: 'Barlow Condensed', fontStyle: 'italic 800', fontSize: '24px', color: '#1f2433' }).setOrigin(0.5).setDepth(42)
        k.keyText.setPosition(k.x + 41, k.y - 36).setVisible(true)
      } else if (k.keyText) k.keyText.setVisible(false)
    } else if (k.keyText) k.keyText.setVisible(false)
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
