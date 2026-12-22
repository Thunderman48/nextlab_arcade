// K-드라마 촬영장 (K-Drama Disaster, game-options #8).
// One player acts (hit the marks, say the lines on time), the other runs the camera. Roles swap every scene.
// At the end the episode plays back through the frame that was actually filmed, then the blooper reel.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, hex, worldText } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const SET = R.set
const FW = R.frame.w, FH = R.frame.h
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const SONG = {
  bpm: 84,
  tracks: [
    { notes: 'C3 - G3 - A2 - E3 - F2 - C3 - G2 - D3 -', vol: 0.14, type: 'triangle' },
    { notes: 'E5 - - - D5 - C5 - B4 - - - C5 - D5 - E5 - - - G5 - - F5 E5 - - - D5 - - -', vol: 0.045, len: 0.9 }
  ]
}
const NG_NAME = { mark: '자리 못 찾음', line: '대사 씹음', slap: '헛스윙', mic: '마이크 나옴', dog: '강아지 출연', truck: '트럭!', lost: '배우가 화면 밖' }

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    const scene = new DramaScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.pink })
    music(SONG)
    return g
  }
})

class DramaScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('drama')
    this.players = players
    this.solo = players.length === 1
    this.hud = hud
    this.onEnd = onEnd
    this.idx = -1
    this.scores = []
    this.bloopers = []
    this.tapes = []
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.bgG = this.add.graphics()
    this.Pbg = painter(this.bgG, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.dim = this.add.graphics().setDepth(30)
    this.fx = new Fx(this, S)
    this.bubble = this.add.text(0, 0, '', { fontFamily: 'Black Han Sans', fontSize: '22px', color: S.c.ink, backgroundColor: '#ffffff', padding: { x: 12, y: 6 } }).setOrigin(0.5, 1).setDepth(35).setVisible(false)
    this.t = 0
    this.nextScene()
  }

  // roles: in 2P the actor alternates; solo plays the camera
  roles() {
    if (this.solo) return { actor: null, cam: 1 }
    const actor = this.idx % 2 === 0 ? 1 : 2
    return { actor, cam: actor === 1 ? 2 : 1 }
  }

  nextScene() {
    this.idx++
    if (this.idx >= R.scenes.length) return this.startReplay()
    const d = R.scenes[this.idx]
    this.def = d
    this.st = 0
    this.phase = 'intro'
    this.introT = 2.2
    this.cues = d.cues.map(c => ({ ...c, done: false }))
    this.actor = { x: 200, y: 450, vx: 0, vy: 0, wander: 0 }
    this.frame = { x: 200 - FW / 2, y: 450 - FH / 2 }
    this.npc = d.npc ? { x: d.npc.from[0], y: d.npc.from[1], spin: 0 } : null
    this.dog = null
    this.dogsOut = new Set()
    this.truck = null
    this.mic = { x: 640, y: SET.y0 - 40 }
    this.micNG = {}
    this.inFrame = 0
    this.samples = 0
    this.actorPts = 0
    this.actorMax = 0
    this.camNG = 0
    this.puddles = d.rain ? [[420, 380], [760, 600], [980, 300]] : []
    this.tape = { scene: this.idx, frames: [] }
    this.tapes.push(this.tape)
    this.drawSet()
    const ro = this.roles()
    this.hud.popup(`${this.idx + 1}화`, d.name)
    this.hud.keyHints(this.solo
      ? [{ slot: 1, items: [{ keys: ['W', 'A', 'S', 'D'], label: '카메라' }] }]
      : [{ slot: ro.actor, items: [{ keys: ro.actor === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '배우' }, { keys: [ro.actor === 1 ? 'E' : '.'], label: '대사' }] },
         { slot: ro.cam, items: [{ keys: ro.cam === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '카메라' }] }], 9000)
  }

  drawSet(def = this.def) {
    const g = this.bgG
    const P = this.Pbg
    g.clear()
    g.fillStyle(C[def.bg]).fillRect(-400, -400, 2080, 1520)
    P.rect(SET.x0, SET.y0, SET.x1 - SET.x0, SET.y1 - SET.y0, hex(def.floor), { r: 18 })
    const f = shade(hex(def.floor), -0.06)
    g.fillStyle(f)
    if (def.props === 'cafe' || def.props === 'office') for (let x = SET.x0; x < SET.x1; x += 80) for (let y = SET.y0; y < SET.y1; y += 80) if (((x - SET.x0) / 80 + (y - SET.y0) / 80) % 2) g.fillRect(x, y, Math.min(80, SET.x1 - x), Math.min(80, SET.y1 - y))
    if (def.props === 'cafe') { for (const [x, y] of [[300, 300], [660, 560], [1000, 520]]) { P.circle(x, y, 44, C.white, { shine: true }); P.circle(x, y, 10, C.brown, { shadow: false }) } P.rect(900, 170, 260, 70, C.brown, { r: 10, shine: true }) }
    if (def.props === 'street') { g.fillStyle(0x7a8aa8).fillRect(SET.x0, 440, SET.x1 - SET.x0, 40); for (const x of [200, 700, 1100]) P.rect(x - 10, 200, 20, 90, C.slate, { r: 6 }) }
    if (def.props === 'office') { P.rect(820, 300, 240, 90, C.brown, { r: 12, shine: true }); P.rect(120, 170, 200, 60, C.slate, { r: 8 }) }
    if (def.props === 'park') for (const [x, y] of [[200, 230], [1100, 250], [180, 640], [1080, 640], [640, 200]]) P.circle(x, y, 46, C.leaf, { shine: true })
    if (def.props === 'roof') { g.fillStyle(C.white); for (let i = 0; i < 40; i++) g.fillCircle(SET.x0 + (i * 233) % (SET.x1 - SET.x0), SET.y0 + (i * 97) % (SET.y1 - SET.y0), 2); P.rect(SET.x0, SET.y0, SET.x1 - SET.x0, 26, C.slate, { r: 8 }) }
    if (def.props === 'road') { const [y0, y1] = R.truckLane; g.fillStyle(0x59627a).fillRect(SET.x0, y0, SET.x1 - SET.x0, y1 - y0); g.fillStyle(C.white); for (let x = SET.x0; x < SET.x1; x += 90) g.fillRect(x, (y0 + y1) / 2 - 4, 50, 8) }
    for (const [x, y] of this.puddles) { g.fillStyle(C.water, 0.7).fillEllipse(x, y, 140, 70) }
  }

  // ---------- live scene ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'intro') { if ((this.introT -= dt) <= 0) { this.phase = 'shoot'; sfx.go(); this.hud.popup(null, '액션!') } this.renderLive(this.snapshot()) }
    else if (this.phase === 'shoot') this.shoot(dt)
    else if (this.phase === 'replay') this.replay(dt)
    this.fx.update(dt)
    input.flush()
  }

  shoot(dt) {
    const d = this.def
    this.st += dt
    this.hud.setClock(clockText(Math.max(0, d.end - this.st)))
    const ro = this.roles()
    // the actor: a player, or (solo) the scene's lead actor who sometimes wanders off
    const a = this.actor
    let ix = 0, iy = 0
    if (ro.actor) {
      ix = (input.isDown(ro.actor, 'right') ? 1 : 0) - (input.isDown(ro.actor, 'left') ? 1 : 0)
      iy = (input.isDown(ro.actor, 'down') ? 1 : 0) - (input.isDown(ro.actor, 'up') ? 1 : 0)
    } else {
      const mark = this.cues.find(c => c.type === 'mark' && !c.done)
      a.wander -= dt
      if (a.wander <= 0) { a.wander = 2 + Math.random() * 2; a.wx = 200 + Math.random() * 880; a.wy = 220 + Math.random() * 420 }
      const tx = mark && mark.t - this.st < 4.5 ? mark.x : a.wx, ty = mark && mark.t - this.st < 4.5 ? mark.y : a.wy
      const dx = tx - a.x, dy = ty - a.y, dd = Math.hypot(dx, dy)
      if (dd > 8) { ix = dx / dd; iy = dy / dd }
    }
    const l = Math.hypot(ix, iy)
    const slip = this.puddles.some(([x, y]) => ((a.x - x) / 70) ** 2 + ((a.y - y) / 35) ** 2 < 1)
    const rate = slip ? 1.5 : 12
    a.vx = approach(a.vx, l ? ix / l * R.actor.speed : 0, rate, dt)
    a.vy = approach(a.vy, l ? iy / l * R.actor.speed : 0, rate, dt)
    if (d.wind) a.vx += Math.sin(this.st * 0.8) * d.wind * dt * 3
    a.x = Phaser.Math.Clamp(a.x + a.vx * dt, SET.x0 + 20, SET.x1 - 20)
    a.y = Phaser.Math.Clamp(a.y + a.vy * dt, SET.y0 + 30, SET.y1 - 20)
    // the camera frame
    const f = this.frame
    const cs = ro.cam
    const fx = (input.isDown(cs, 'right') ? 1 : 0) - (input.isDown(cs, 'left') ? 1 : 0)
    const fy = (input.isDown(cs, 'down') ? 1 : 0) - (input.isDown(cs, 'up') ? 1 : 0)
    f.vx = approach(f.vx || 0, fx * R.frame.speed, 10, dt)
    f.vy = approach(f.vy || 0, fy * R.frame.speed, 10, dt)
    f.x = Phaser.Math.Clamp(f.x + f.vx * dt, SET.x0 - 20, SET.x1 - FW + 20)
    f.y = Phaser.Math.Clamp(f.y + f.vy * dt, SET.y0 - 20, SET.y1 - FH + 20)
    const inside = (x, y, m = 0) => x > f.x + m && x < f.x + FW - m && y > f.y + m && y < f.y + FH - m
    this.samples++
    if (inside(a.x, a.y, 18)) this.inFrame++
    // the boom mic dips in on a schedule
    const dip = d.mic.find(t => this.st > t && this.st < t + R.micDip)
    const dipK = dip != null ? Math.sin((this.st - dip) / R.micDip * Math.PI) : 0
    this.mic.x = approach(this.mic.x, a.x + Math.sin(this.st * 1.3) * 140, 1.5, dt)
    this.mic.y = SET.y0 - 40 + dipK * (a.y - SET.y0 - 40)
    if (dip != null && !this.micNG[dip] && inside(this.mic.x, this.mic.y + 20)) { this.micNG[dip] = true; this.ng('mic', this.mic.x, this.mic.y) }
    // the scene's extras
    if (this.npc) {
      const n = this.npc, k = Math.min(1, Math.max(0, (this.st - d.npc.at) / 2))
      if (!n.slapped) { n.x = d.npc.from[0] + (d.npc.to[0] - d.npc.from[0]) * k; n.y = d.npc.from[1] + (d.npc.to[1] - d.npc.from[1]) * k }
      if (n.spin > 0) n.spin -= dt
    }
    for (const t0 of d.dogs || []) if (this.st > t0 && !this.dogsOut.has(t0)) { this.dogsOut.add(t0); this.dog = { x: SET.x0 - 30, y: 260 + Math.random() * 360, hit: false } }
    if (this.dog) {
      this.dog.x += 330 * dt
      this.dog.y += Math.sin(this.st * 9) * 90 * dt
      if (!this.dog.hit && inside(this.dog.x, this.dog.y)) { this.dog.hit = true; this.ng('dog', this.dog.x, this.dog.y) }
      if (this.dog.x > SET.x1 + 40) this.dog = null
    }
    for (const t0 of d.trucks || []) if (this.st > t0 - 2 && this.st < t0 + 1.2 && !this.truck) this.truck = { t0, x: SET.x1 + 160, hit: false }
    if (this.truck) {
      const tr = this.truck
      if (this.st > tr.t0) tr.x -= 1500 * dt
      const [y0, y1] = R.truckLane
      if (!tr.hit && Math.abs(tr.x - a.x) < 120 && a.y > y0 && a.y < y1) { tr.hit = true; a.vx = -400; a.vy = 300; this.ng('truck', a.x, a.y); this.fx.shake(250, 0.015) }
      if (tr.x < SET.x0 - 260) this.truck = null
    }
    if (d.rain && Math.random() < dt * 80) this.fx.burst(SET.x0 + Math.random() * (SET.x1 - SET.x0), SET.y0 + Math.random() * (SET.y1 - SET.y0), { n: 1, color: C.white, vx: -40, vy: 500, speed: [0, 10], size: [2, 3], life: [0.15, 0.25], alpha: 0.8 })
    this.cuesUpdate(ro)
    const snap = this.snapshot()
    this.tape.frames.push(snap)
    this.renderLive(snap)
    if (this.st >= d.end) this.cut()
  }

  cuesUpdate(ro) {
    const a = this.actor
    const press = ro.actor ? input.wasPressed(ro.actor, 'action') : false
    for (const c of this.cues) {
      if (c.done) continue
      const dt = this.st - c.t
      if (c.type === 'mark') {
        if (dt >= 0) {
          c.done = true
          this.actorMax++
          if (Math.hypot(a.x - c.x, a.y - c.y) < 56) { this.actorPts++; sfx.coin(); this.fx.ring(c.x, c.y, { color: C.green, r0: 10, r1: 50 }) } else this.ng('mark', c.x, c.y)
        }
      } else {
        const auto = !ro.actor && Math.abs(dt) < 0.02
        if (dt < -R.lineWarn) continue
        if (press || auto) {
          if (Math.abs(dt) > 0.6) continue
          c.done = true
          this.actorMax++
          const near = c.type !== 'slap' || (this.npc && Math.hypot(a.x - this.npc.x, a.y - this.npc.y) < 110)
          const q = Math.abs(dt)
          if (q <= R.perfect && near) { this.actorPts += 1; this.say(c.text, '#ffcc1f'); sfx.point() } else if (q <= R.good && near) { this.actorPts += 0.7; this.say(c.text); sfx.coin() } else { this.ng(c.type, a.x, a.y - 40); continue }
          if (c.type === 'slap') { this.npc.spin = 1; this.npc.slapped = true; this.npc.x += 30; this.fx.burst(this.npc.x, this.npc.y, { n: 18, color: [C.water, C.white], speed: [120, 320], size: [4, 8] }); this.fx.shake(150, 0.01); sfx.splash() }
        } else if (dt > R.good + 0.1) { c.done = true; this.actorMax++; this.ng(c.type, a.x, a.y - 40) }
      }
    }
  }

  say(text, color = '#1f2433') {
    this.bubbleText = { text, t: 1.6 }
    this.bubble.setColor(color === '#ffcc1f' ? S.c.ink : color)
  }

  ng(kind, x, y) {
    if (['mic', 'dog', 'lost'].includes(kind)) this.camNG++
    this.bloopers.push({ scene: this.idx, t: this.st, kind })
    this.fx.text(x, y - 20, 'NG', S.c.red, 40)
    this.fx.shake(100, 0.006)
    sfx.deny()
  }

  cut() {
    const actor = this.actorMax ? 50 * this.actorPts / this.actorMax : 50
    const cam = Math.max(0, 50 * this.inFrame / Math.max(1, this.samples) - 8 * this.camNG)
    const score = Math.round(this.solo ? Math.min(100, cam * 2) : actor + cam)
    this.scores.push(score)
    this.hud.setScore('team', this.scores.reduce((s, v) => s + v, 0))
    this.hud.popup(`${score}`, '컷!')
    sfx.win()
    this.phase = 'between'
    this.bubbleText = null
    this.time.delayedCall(2000, () => { this.fx.clear(); this.nextScene() })
  }

  snapshot() {
    return {
      t: this.st, ax: this.actor.x, ay: this.actor.y, fx: this.frame.x, fy: this.frame.y, mx: this.mic.x, my: this.mic.y,
      npc: this.npc ? { x: this.npc.x, y: this.npc.y, spin: this.npc.spin } : null,
      dog: this.dog ? { x: this.dog.x, y: this.dog.y } : null, truck: this.truck ? this.truck.x : null,
      say: this.bubbleText ? this.bubbleText.text : null
    }
  }

  // ---------- drawing (shared by the live shoot and the replay) ----------
  drawState(s, live) {
    const g = this.g
    const P = this.P
    g.clear()
    const ro = this.roles()
    if (live) {
      for (const c of this.cues) {
        if (c.type !== 'mark' || c.done || c.t - this.st > R.markWarn) continue
        const k = Math.max(0, (c.t - this.st) / R.markWarn)
        g.lineStyle(8, C.red).lineBetween(c.x - 18, c.y - 18, c.x + 18, c.y + 18).lineBetween(c.x + 18, c.y - 18, c.x - 18, c.y + 18)
        g.lineStyle(5, C.white).beginPath().arc(c.x, c.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath()
      }
      if (this.truck && this.st < this.truck.t0) { const [y0, y1] = R.truckLane; g.fillStyle(C.red, 0.25 + 0.2 * Math.sin(this.t * 20)).fillRect(SET.x0, y0, SET.x1 - SET.x0, y1 - y0) }
    }
    if (s.npc) {
      const n = s.npc
      P.rect(n.x - 24, n.y - 30, 48, 60, C.slate, { r: 12, shine: true })
      g.fillStyle(C.yellow).fillRect(n.x - 6, n.y - 10, 12, 30)
      if (n.spin > 0) for (let i = 0; i < 3; i++) { const a = this.t * 8 + i * 2.1; g.fillStyle(C.yellow).fillCircle(n.x + Math.cos(a) * 26, n.y - 40 + Math.sin(a) * 6, 4) }
    }
    if (s.dog) { P.ellipse(s.dog.x, s.dog.y, 50, 30, 0xc9824a, { shine: true }); P.circle(s.dog.x + 24, s.dog.y - 8, 14, 0xc9824a, { shadow: false }) }
    // the lead actor
    const slot = ro.actor
    g.fillStyle(0x000000, 0.2).fillEllipse(s.ax, s.ay + 20, 40, 14)
    if (slot === 2) P.poly([{ x: s.ax, y: s.ay - 26 }, { x: s.ax + 24, y: s.ay + 18 }, { x: s.ax - 24, y: s.ay + 18 }], pcol(2), { shadow: false, shine: true })
    else P.circle(s.ax, s.ay, 22, slot === 1 ? pcol(1) : C.pink, { shadow: false, shine: true })
    if (s.truck != null) { P.rect(s.truck - 110, R.truckLane[0] + 10, 220, R.truckLane[1] - R.truckLane[0] - 20, C.white, { r: 14, shine: true }); g.fillStyle(C.cyan).fillRect(s.truck - 110, R.truckLane[0] + 20, 40, R.truckLane[1] - R.truckLane[0] - 40) }
    // the boom mic
    g.lineStyle(6, C.ink).lineBetween(s.mx, SET.y0 - 200, s.mx, s.my)
    P.ellipse(s.mx, s.my + 14, 26, 40, 0x6a7088, { shadow: false })
    if (live) this.fx.draw(g)
    // speech bubble
    if (s.say) this.bubble.setText(s.say).setPosition(s.ax, s.ay - 34).setVisible(true)
    else this.bubble.setVisible(false)
  }

  renderLive(s) {
    this.drawState(s, true)
    if (this.bubbleText && (this.bubbleText.t -= 1 / 60) <= 0) this.bubbleText = null
    // line prompts: a ring that closes on the moment to speak
    const ro = this.roles()
    const g = this.g
    for (const c of this.cues) {
      if (c.done || c.type === 'mark' || c.t - this.st > R.lineWarn) continue
      const k = Math.max(0, (c.t - this.st) / R.lineWarn)
      const x = s.ax, y = s.ay - 70
      g.lineStyle(6, C.ink).strokeCircle(x, y, 18)
      g.lineStyle(6, c.type === 'slap' ? C.red : C.yellow).strokeCircle(x, y, 18 + k * 50)
      if (ro.actor) g.fillStyle(C.white).fillCircle(x, y, 8)
    }
    // everything outside the camera frame is dimmed; the frame shows the shot
    const d = this.dim
    d.clear()
    d.fillStyle(0x000000, 0.28)
    d.fillRect(0, 0, 1280, s.fy).fillRect(0, s.fy + FH, 1280, 720).fillRect(0, s.fy, s.fx, FH).fillRect(s.fx + FW, s.fy, 1280, FH)
    const col = pcol(ro.cam)
    d.lineStyle(6, col)
    for (const [cx0, cy0, sx, sy] of [[s.fx, s.fy, 1, 1], [s.fx + FW, s.fy, -1, 1], [s.fx, s.fy + FH, 1, -1], [s.fx + FW, s.fy + FH, -1, -1]]) d.lineBetween(cx0, cy0, cx0 + sx * 40, cy0).lineBetween(cx0, cy0, cx0, cy0 + sy * 40)
    d.fillStyle(C.red, Math.floor(this.t * 2) % 2 ? 1 : 0.3).fillCircle(s.fx + 22, s.fy + 22, 8)
  }

  // ---------- the episode, then the blooper reel ----------
  startReplay() {
    this.phase = 'replay'
    this.dim.clear()
    this.hud.keyHints([], 1)
    const clips = []
    for (const tape of this.tapes) {
      const line = R.scenes[tape.scene].cues.find(c => c.type !== 'mark')
      clips.push({ scene: tape.scene, t0: line.t - 1.2, t1: line.t + 2.2, title: tape.scene === 0 ? '본방송' : null })
    }
    for (const b of this.bloopers.slice(0, 6)) clips.push({ scene: b.scene, t0: b.t - 1.4, t1: b.t + 1, ng: b.kind })
    this.clips = clips
    this.clip = -1
    this.nextClip()
  }

  nextClip() {
    this.clip++
    const c = this.clips[this.clip]
    if (!c) return this.finish()
    c.pt = c.t0
    this.drawSet(R.scenes[c.scene])
    this.idx = c.scene
    if (c.title) this.hud.popup(null, c.title)
    if (c.ng && (this.clip === 0 || !this.clips[this.clip - 1].ng)) this.hud.popup(null, 'NG 모음')
    this.stamped = false
    this.hud.setClock(`${c.scene + 1}화`)
  }

  replay(dt) {
    const c = this.clips[this.clip]
    if (!c) return
    c.pt += dt
    const frames = this.tapes[c.scene].frames
    let lo = 0, hi = frames.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (frames[m].t <= c.pt) lo = m; else hi = m }
    const s = frames[lo]
    if (!s) return this.nextClip()
    // look through the frame that was filmed
    const cam = this.cameras.main
    cam.setZoom(1280 / FW)
    cam.centerOn(s.fx + FW / 2, s.fy + FH / 2)
    this.drawState(s, false)
    if (c.ng && !this.stamped && c.pt > c.t0 + 1.4) { this.stamped = true; this.hud.popup('NG', NG_NAME[c.ng]); sfx.deny() }
    if (c.pt >= c.t1) { cam.flash(120, 255, 255, 255); this.nextClip() }
  }

  finish() {
    if (this.sent) return
    this.sent = true
    this.phase = 'done'
    this.cameras.main.setZoom(1).centerOn(640, 360)
    this.bubble.setVisible(false)
    const total = this.scores.reduce((s, v) => s + v, 0)
    const rating = Math.round(total / R.scenes.length)
    this.onEnd({ mode: 'team', headline: `시청률 ${rating}%`, scoreLabel: `NG ${this.bloopers.length}번`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total * 2, points: total * 2 })) })
  }
}
