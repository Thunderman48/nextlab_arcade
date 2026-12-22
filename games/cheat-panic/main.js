// 커닝 패닉 (Exam Cheating Panic, game-options #10).
// Copy answers and check your phone while the teacher's sight cone sweeps the classroom.
// Throw a paper ball to send the teacher over to your rival.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const D = R.desk
const PL = R.player
const FRONT = 190, BACK = 680
const SONG = {
  bpm: 96,
  tracks: [
    { notes: 'A2 - - E3 - - A2 - G2 - - D3 - - G2 -', vol: 0.15, type: 'triangle' },
    { notes: 'E5 - - - C5 - D5 - E5 - - - - - - - D5 - - - B4 - C5 - D5 - - - - - - -', vol: 0.04, len: 0.5 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const deskPos = (c, r) => ({ x: D.x0 + c * D.dx, y: D.y0 + r * D.dy })
const seatOf = (c, r) => ({ x: D.x0 + c * D.dx, y: D.y0 + r * D.dy + 38 })

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '베끼기·폰' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '종이 공' }] })))
    const scene = new ClassScene(players, hud, onEnd)
    return phaserGame(view, scene, { backgroundColor: S.c.brown })
  }
})

class ClassScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('class')
    this.solo = players.length === 1
    const homes = [[1, 2], [4, 2]]
    this.players = players.map((p, i) => {
      const [c, r] = homes[i]
      const s = seatOf(c, r)
      return { ...p, home: { c, r }, x: s.x, y: s.y, vx: 0, vy: 0, sus: 0, points: 0, copy: 0, phone: false, jail: 0, ballCool: 0, still: 0 }
    })
    this.hud = hud
    this.onEnd = onEnd
    this.period = 0
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.roomL = bakedLayer(this)
    this.Proom = painter(this.roomL.g, S)
    this.coneG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.mark = this.add.text(0, 0, '!', { fontFamily: 'Black Han Sans', fontSize: '40px', color: S.c.yellow, stroke: S.c.ink, strokeThickness: 8 }).setOrigin(0.5).setDepth(45).setVisible(false)
    this.t = 0
    // the desks: everyone else is a classmate; some are smart (★)
    this.desks = []
    for (let r = 0; r < D.rows; r++) for (let c = 0; c < D.cols; c++) this.desks.push({ c, r, ...deskPos(c, r) })
    const homes = this.players.map(p => `${p.home.c},${p.home.r}`)
    this.mates = this.desks.filter(d => !homes.includes(`${d.c},${d.r}`)).map(d => ({ ...seatOf(d.c, d.r), c: d.c, r: d.r, smart: false, answers: 0 }))
    this.drawRoom()
    this.startPeriod()
  }

  startPeriod() {
    this.pdef = R.periods[this.period]
    this.period++
    this.left = this.pdef.seconds
    this.done = false
    // a new set of smart classmates each period, never right next to a player's desk
    for (const m of this.mates) { m.smart = false; m.answers = 0 }
    const pool = Phaser.Utils.Array.Shuffle(this.mates.filter(m => !this.players.some(p => Math.abs(p.home.c - m.c) + Math.abs(p.home.r - m.r) <= 1)))
    for (const m of pool.slice(0, 4)) { m.smart = true; m.answers = R.copy.answers }
    for (const p of this.players) { const s = seatOf(p.home.c, p.home.r); p.x = s.x; p.y = s.y; p.sus = 0; p.jail = 0 }
    this.teacher = { x: 640, y: FRONT, a: Math.PI / 2, ta: Math.PI / 2, node: { x: 640, y: FRONT }, state: 'walk', wait: 0, warn: 0 }
    this.pickNode()
    this.ball = null
    this.hud.popup(`${this.period}교시`, null)
  }

  aisles() { const out = [D.x0 - D.dx / 2]; for (let c = 0; c < D.cols; c++) out.push(D.x0 + c * D.dx + D.dx / 2); return out }

  pickNode() {
    // walk the aisles: up or down an aisle, or along the front/back to another aisle
    const T = this.teacher
    const xs = this.aisles()
    const atFront = Math.abs(T.y - FRONT) < 5, atBack = Math.abs(T.y - BACK) < 5
    let n
    if ((atFront || atBack) && Math.random() < 0.6) n = { x: Phaser.Utils.Array.GetRandom(xs.filter(x => Math.abs(x - T.x) > 10)), y: T.y }
    else n = { x: xs.reduce((a, x) => Math.abs(x - T.x) < Math.abs(a - T.x) ? x : a), y: atFront ? BACK : FRONT }
    T.node = n
  }

  drawRoom() {
    const g = this.roomL.g
    const P = this.Proom
    g.clear()
    g.fillStyle(0xd9a066).fillRect(0, 0, 1280, 720)
    g.lineStyle(3, 0xc68d55)
    for (let y = 120; y < 720; y += 40) g.lineBetween(0, y, 1280, y)
    for (let y = 120, k = 0; y < 720; y += 40, k++) for (let x = (k % 2) * 90; x < 1280; x += 180) g.lineBetween(x, y, x, y + 40)
    // board and the teacher's desk
    P.rect(300, 100, 680, 60, 0x2f6b45, { r: 8 })
    g.lineStyle(4, 0xe6f2e6, 0.8).lineBetween(340, 120, 470, 120).lineBetween(340, 138, 420, 138).lineBetween(700, 126, 900, 126)
    // detention bench by the door
    P.rect(40, 230, 70, 300, C.slate, { r: 10, shine: true })
    for (const d of this.desks) {
      P.rect(d.x - 45, d.y - 24, 90, 50, 0xf2d7a8, { r: 8, shine: true })
      g.fillStyle(C.white).fillRect(d.x - 20, d.y - 14, 34, 26)
      g.lineStyle(2, 0xb9bfd0).lineBetween(d.x - 14, d.y - 6, d.x + 8, d.y - 6).lineBetween(d.x - 14, d.y + 2, d.x + 4, d.y + 2)
    }
    this.roomL.commit()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      this.left -= dt
      this.hud.setClock(clockText(this.left), this.left < 10)
      this.updateTeacher(dt)
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateBall(dt)
      if (this.left <= 0) this.endPeriod()
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateTeacher(dt) {
    const T = this.teacher
    const pd = this.pdef
    if (T.warn > 0) {
      // "!" — about to turn round
      T.warn -= dt
      if (T.warn <= 0) { T.ta = T.a + Math.PI; sfx.card() }
    } else if (T.state === 'walk' || T.state === 'investigate') {
      const dx = T.node.x - T.x, dy = T.node.y - T.y, d = Math.hypot(dx, dy)
      if (d < 4) {
        T.x = T.node.x; T.y = T.node.y
        T.state = 'look'
        T.wait = T.investigating ? R.ball.look : 0.8 + Math.random() * 1.2
        T.lookBase = T.a
      } else {
        const sp = pd.speed * (T.state === 'investigate' ? 1.5 : 1)
        T.x += dx / d * Math.min(d, sp * dt)
        T.y += dy / d * Math.min(d, sp * dt)
        T.ta = Math.atan2(dy, dx)
      }
    } else if (T.state === 'look') {
      T.wait -= dt
      // sweep the gaze left and right while standing
      T.ta = T.lookBase + Math.sin(this.t * 2.2) * 1.1
      if (T.wait <= 0) {
        T.investigating = false
        T.state = 'walk'
        this.pickNode()
        if (pd.spin && Math.random() < pd.spin * 3) T.warn = 0.6
      }
    }
    if (pd.spin && T.state === 'walk' && T.warn <= 0 && Math.random() < pd.spin * dt) T.warn = 0.6
    T.a += Phaser.Math.Clamp(Phaser.Math.Angle.Wrap(T.ta - T.a), -4 * dt, 4 * dt)
  }

  seen(p) {
    const T = this.teacher, pd = this.pdef
    const dx = p.x - T.x, dy = p.y - T.y, d = Math.hypot(dx, dy)
    const inCone = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - T.a)) < pd.spread
    if (!inCone) return 0
    if (d < pd.range * pd.inner) return 2
    if (d < pd.range) return 1
    return p.phone ? 0.6 : 0 // the phone's glow is visible from the back of the room
  }

  updatePlayer(p, dt) {
    const s = p.slot
    if (p.jail > 0) {
      p.jail -= dt
      p.x = 75; p.y = 270 + (p.slot - 1) * 120
      if (p.jail <= 0) { const h = seatOf(p.home.c, p.home.r); p.x = h.x; p.y = h.y; p.sus = 0 }
      return
    }
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    if (l) { ix /= l; iy /= l }
    p.vx = approach(p.vx, ix * PL.speed, 14, dt)
    p.vy = approach(p.vy, iy * PL.speed, 14, dt)
    p.x += p.vx * dt
    p.y += p.vy * dt
    p.x = Phaser.Math.Clamp(p.x, 140, 1240)
    p.y = Phaser.Math.Clamp(p.y, 200, 700)
    // desks are solid
    for (const d of this.desks) {
      const nx = Phaser.Math.Clamp(p.x, d.x - 45, d.x + 45), ny = Phaser.Math.Clamp(p.y, d.y - 24, d.y + 26)
      const dx = p.x - nx, dy = p.y - ny, dd = Math.hypot(dx, dy)
      if (dd < PL.radius && dd > 0) { p.x = nx + dx / dd * PL.radius; p.y = ny + dy / dd * PL.radius }
    }
    const home = seatOf(p.home.c, p.home.r)
    const seated = Math.hypot(p.x - home.x, p.y - home.y) < 16 && !l
    if (seated) { p.x = approach(p.x, home.x, 10, dt); p.y = approach(p.y, home.y, 10, dt) }
    const act = input.isDown(s, 'action')
    // cheating: copy next to a smart classmate, or the phone at your own desk
    const mate = this.mates.find(m => m.smart && m.answers > 0 && Math.hypot(m.x - p.x, m.y - p.y) < 62)
    p.copying = act && !!mate
    p.phone = act && seated && !mate
    if (p.copying) {
      p.copy += dt
      if (p.copy >= R.copy.time) {
        p.copy = 0
        mate.answers--
        this.addPoints(p, R.copy.points)
        sfx.coin()
      }
    } else p.copy = Math.max(0, p.copy - dt)
    if (p.phone) {
      p.phoneAcc = (p.phoneAcc || 0) + R.phone.perSecond * dt
      if (p.phoneAcc >= 10) { p.phoneAcc -= 10; this.addPoints(p, 10, true) }
    }
    // suspicion
    const sus = p.copying || p.phone || !seated
    const zone = this.seen(p)
    const F = R.fill
    if (sus && zone) {
      const base = zone === 2 ? F.inner : zone === 1 ? F.outer : F.phoneAnywhere
      p.sus += base * (p.copying || p.phone ? 1 : F.seat / F.outer * 0.5 + 0.3) * dt
    } else p.sus = Math.max(0, p.sus - F.decay * dt)
    if (p.sus >= 1) this.caught(p)
    // paper ball at the rival (or ahead, alone)
    p.ballCool -= dt
    if (input.wasPressed(s, 'special') && p.ballCool <= 0 && !this.ball) {
      p.ballCool = R.ball.cooldown
      const rival = this.players.find(o => o !== p && o.jail <= 0)
      const tx = rival ? rival.x + (Math.random() - 0.5) * 40 : p.x + (ix || 0) * 300, ty = rival ? rival.y + (Math.random() - 0.5) * 40 : p.y + (iy || -1) * 260
      this.ball = { x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0, dur: Math.max(0.35, Math.hypot(tx - p.x, ty - p.y) / R.ball.speed), from: p }
      sfx.shoot()
    }
  }

  addPoints(p, n, quiet) {
    p.points += n
    if (this.solo) this.hud.setScore('team', p.points)
    else this.hud.setScore(p.slot, p.points)
    if (!quiet) this.fx.text(p.x, p.y - 40, `+${n}`, S.c.accent, 26)
  }

  updateBall(dt) {
    const b = this.ball
    if (!b) return
    b.t += dt
    const k = Math.min(1, b.t / b.dur)
    b.x = b.sx + (b.tx - b.sx) * k
    b.y = b.sy + (b.ty - b.sy) * k - Math.sin(k * Math.PI) * 60
    if (k >= 1) {
      // the teacher heard that
      const T = this.teacher
      T.state = 'investigate'
      T.investigating = true
      T.node = { x: Phaser.Math.Clamp(b.tx, 160, 1220), y: Phaser.Math.Clamp(b.ty, FRONT, BACK) }
      this.fx.burst(b.tx, b.ty, { n: 6, color: C.white, speed: [40, 120], size: [3, 6] })
      this.mark.setText('?')
      this.markT = 1.2
      sfx.bump()
      this.ball = null
    }
  }

  caught(p) {
    p.jail = R.detention
    p.sus = 0
    p.copy = 0
    sfx.lose()
    this.fx.shake(200, 0.008)
    this.fx.burst(p.x, p.y, { n: 16, color: [C.red, C.white], shape: 'tri', speed: [100, 260], size: [4, 8] })
    this.hud.popup(null, this.solo ? '걸렸다!' : `걸렸다! ${SHAPE[p.slot]} ${p.name}`)
    this.mark.setText('!')
    this.markT = 1
  }

  endPeriod() {
    this.done = true
    sfx.win()
    this.hud.popup(null, '종료!')
    if (this.period >= R.periods.length) return this.time.delayedCall(1500, () => this.end())
    this.time.delayedCall(1800, () => { this.fx.clear(); this.startPeriod() })
  }

  end() {
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', headline: '시험 끝!', scoreLabel: `${R.periods.length}교시`, players: [{ slot: p.slot, name: p.name, score: p.points, points: p.points }] })
    } else this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.points, points: p.points })) })
  }

  // ---------- drawing ----------
  render() {
    const T = this.teacher
    const pd = this.pdef
    const cg = this.coneG
    cg.clear()
    cg.fillStyle(C.yellow, 0.22).slice(T.x, T.y, pd.range, T.a - pd.spread, T.a + pd.spread).fillPath()
    cg.fillStyle(C.orange, 0.28).slice(T.x, T.y, pd.range * pd.inner, T.a - pd.spread, T.a + pd.spread).fillPath()
    cg.lineStyle(4, C.yellow, 0.9).slice(T.x, T.y, pd.range, T.a - pd.spread, T.a + pd.spread).strokePath()
    const g = this.g
    const P = this.P
    g.clear()
    const things = []
    for (const m of this.mates) things.push({ y: m.y, f: () => this.drawMate(m) })
    for (const p of this.players) things.push({ y: p.y, f: () => this.drawPlayer(p) })
    things.push({ y: T.y, f: () => this.drawTeacher() })
    things.sort((a, b) => a.y - b.y).forEach(t => t.f())
    if (this.ball) P.circle(this.ball.x, this.ball.y, 9, C.white, { shine: true })
    this.fx.draw(g)
    if (this.markT > 0) this.markT -= 1 / 60
    const showMark = T.warn > 0 || this.markT > 0 || T.investigating
    if (T.warn > 0) this.mark.setText('!')
    this.mark.setVisible(showMark).setPosition(T.x, T.y - 52 + Math.sin(this.t * 12) * 3)
  }

  drawMate(m) {
    const P = this.P
    const g = this.g
    P.circle(m.x, m.y, 15, 0x3c4a74, { shadow: false, shine: true })
    if (m.smart) {
      const y = m.y - 30 + Math.sin(this.t * 3 + m.x) * 2
      const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 6 : 13, a = -Math.PI / 2 + i * Math.PI / 5; return { x: m.x + Math.cos(a) * r, y: y + Math.sin(a) * r } })
      P.poly(pts, m.answers > 0 ? C.yellow : 0x9aa6c4, { shadow: false })
      for (let i = 0; i < R.copy.answers; i++) g.fillStyle(i < m.answers ? C.white : 0x59627a).fillCircle(m.x - 10 + i * 10, m.y + 22, 3)
    }
  }

  drawPlayer(p) {
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    if (p.slot === 1) P.circle(p.x, p.y, PL.radius, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 20 }, { x: p.x + 19, y: p.y + 14 }, { x: p.x - 19, y: p.y + 14 }], col, { shadow: false, shine: true })
    if (p.phone) {
      P.rect(p.x + 10, p.y - 26, 16, 24, C.ink, { r: 4, shadow: false })
      g.fillStyle(C.cyan).fillRect(p.x + 13, p.y - 23, 10, 16)
      g.fillStyle(C.cyan, 0.25).fillCircle(p.x + 18, p.y - 14, 24 + Math.sin(this.t * 6) * 3)
    }
    if (p.copying) {
      g.lineStyle(5, C.ink, 0.3).strokeCircle(p.x, p.y, 26)
      g.lineStyle(5, C.white).beginPath().arc(p.x, p.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.copy / R.copy.time)).strokePath()
    }
    // suspicion meter
    if (p.sus > 0.02 && p.jail <= 0) {
      const flash = p.sus > 0.7 && Math.floor(this.t * 10) % 2
      g.lineStyle(7, C.ink, 0.35).strokeCircle(p.x, p.y, 34)
      g.lineStyle(7, flash ? C.white : C.red).beginPath().arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.sus).strokePath()
    }
    if (p.jail > 0) {
      g.lineStyle(5, C.white).beginPath().arc(p.x, p.y, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.jail / R.detention)).strokePath()
    }
  }

  drawTeacher() {
    const T = this.teacher
    const P = this.P
    this.g.fillStyle(0x000000, 0.2).fillEllipse(T.x, T.y + 20, 48, 16)
    P.circle(T.x, T.y, 24, 0x2f6b45, { shadow: false, shine: true })
    // pointer stick held out in front
    P.stick(T.x + Math.cos(T.a) * 18, T.y + Math.sin(T.a) * 18, T.x + Math.cos(T.a) * 48, T.y + Math.sin(T.a) * 48, 6, C.wood, { shadow: false })
    P.rect(T.x - Math.cos(T.a) * 4 - 12 + Math.cos(T.a + 1.6) * 18, T.y - Math.sin(T.a) * 4 - 14 + Math.sin(T.a + 1.6) * 18, 22, 28, C.white, { r: 3, shadow: false })
  }
}
