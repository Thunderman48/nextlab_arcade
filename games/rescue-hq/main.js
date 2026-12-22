// 구조대 본부 (Rescue Team HQ, game-options #2).
// Carry the injured to beds, catch wet dogs, fight spreading fires — and don't hit your teammate with a bandage.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const PL = R.player
const ROOM = { x0: 50, y0: 140, x1: 1230, y1: 700 }
const DOOR = { x: 90, y: 420 }
const BANDAGE = { x: 520, y: 190 }
const EXT_RACK = { x: 760, y: 190 }
const DRYER = { x: 640, y: 640 }
const BEDS = [{ x: 1120, y: 230 }, { x: 1120, y: 420 }, { x: 1120, y: 610 }]
const SONG = {
  bpm: 152,
  tracks: [
    { notes: 'D3 D3 A3 D3 C3 C3 G3 C3 A#2 A#2 F3 A#2 A2 A2 E3 A2', vol: 0.15, type: 'triangle' },
    { notes: 'D5 - F5 A5 - G5 F5 - E5 - C5 - D5 - - - A4 - D5 F5 - E5 D5 - C5 - A4 - D5 - - -', vol: 0.045, len: 0.45 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const NEAR = 58

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '들기·쓰기' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '던지기' }] })))
    const scene = new HQScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: S.c.navy })
    music(SONG)
    return g
  }
})

class HQScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('hq')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: 560 + i * 120, y: 430, vx: 0, vy: 0, face: [1, 0], item: null, grab: null, stun: 0, squash: 0 }))
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.roomL = bakedLayer(this)
    this.Pr = painter(this.roomL.g, S)
    this.roomL.rt.setDepth(-2)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.day = 0
    this.score = 0
    this.stars = R.stars
    this.items = [{ kind: 'ext', x: EXT_RACK.x + 70, y: EXT_RACK.y + 10, vx: 0, vy: 0, air: 0, holder: null }]
    this.clients = []
    this.fires = []
    for (const b of BEDS) b.client = null
    this.drawRoom()
    this.startDay()
  }

  drawRoom() {
    const g = this.roomL.g
    const P = this.Pr
    g.clear()
    g.fillStyle(C.navy).fillRect(0, 0, 1280, 720)
    P.rect(ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0, 0xf2e6d0, { r: 20 })
    g.fillStyle(0xe8d9bd)
    for (let x = ROOM.x0; x < ROOM.x1; x += 70) for (let y = ROOM.y0; y < ROOM.y1; y += 70) if (((x - ROOM.x0) / 70 + (y - ROOM.y0) / 70) % 2) g.fillRect(x, y, Math.min(70, ROOM.x1 - x), Math.min(70, ROOM.y1 - y))
    // the entrance and a parked ambulance
    g.fillStyle(C.ink).fillRect(ROOM.x0 - 10, DOOR.y - 70, 24, 140)
    P.rect(ROOM.x0 - 46, DOOR.y - 60, 40, 120, C.white, { r: 10, shadow: false })
    g.fillStyle(C.red).fillRect(ROOM.x0 - 36, DOOR.y - 6, 20, 12).fillRect(ROOM.x0 - 32, DOOR.y - 14, 12, 28)
    for (const b of BEDS) { P.rect(b.x - 70, b.y - 40, 140, 80, C.white, { r: 12, shine: true }); P.rect(b.x + 30, b.y - 32, 32, 64, 0xbfe3ff, { r: 10, shadow: false }) }
    P.rect(BANDAGE.x - 50, BANDAGE.y - 36, 100, 60, C.white, { r: 10, shine: true })
    g.fillStyle(C.red).fillRect(BANDAGE.x - 6, BANDAGE.y - 24, 12, 36).fillRect(BANDAGE.x - 18, BANDAGE.y - 12, 36, 12)
    P.rect(EXT_RACK.x - 34, EXT_RACK.y - 36, 68, 60, C.slate, { r: 10, shine: true })
    P.circle(DRYER.x, DRYER.y, 48, 0xdde3ef, { shine: true })
    g.fillStyle(0x9fdcff).fillCircle(DRYER.x, DRYER.y, 26)
    const signs = [[BANDAGE, '붕대', 44], [EXT_RACK, '소화기', 44], [DRYER, '건조기', 62], [BEDS[0], '침대', 54]]
    for (const [st, name, dy] of signs) this.add.text(st.x, st.y + dy, name, worldText(S, '#ffffff', 18)).setOrigin(0.5).setDepth(-1)
    this.roomL.commit()
  }

  startDay() {
    this.dayDef = R.days[this.day]
    this.day++
    this.left = this.dayDef.seconds
    this.spawnT = 1.5
    this.phase = 'play'
    this.hud.popup(`${this.day}일차`, null)
  }

  addScore(n, x, y) { this.score += n; this.hud.setScore('team', this.score); this.fx.text(x, y - 40, `+${n}`, S.c.accent, 26) }

  spawnClient() {
    const waiting = this.clients.filter(c => c.state === 'wait').length
    if (waiting >= R.maxWaiting) return
    const kind = Phaser.Utils.Array.GetRandom(this.dayDef.kinds)
    const y = DOOR.y + (Math.random() - 0.5) * 160
    if (kind === 'fire') { this.fires.push({ x: 300 + Math.random() * 400, y: 300 + Math.random() * 260, r: 26, src: true }); this.hud.popup(null, '불이야!'); sfx.boom(); return }
    this.clients.push({ kind, x: DOOR.x + 30, y, vx: 0, vy: 0, state: 'wait', patience: R.patience, holders: [], t: Math.random() * 6 })
    sfx.card()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (this.phase === 'play') {
      this.left -= dt
      this.hud.setClock(clockText(this.left), this.left < 10)
      this.spawnT -= dt
      if (this.spawnT <= 0) { this.spawnT = this.dayDef.every * (this.solo ? 1.3 : 1); this.spawnClient() }
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updateClients(dt)
      this.updateItems(dt)
      this.updateFires(dt)
      if (this.left <= 0) this.endDay()
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    const s = p.slot
    p.squash = approach(p.squash, 0, 8, dt)
    if (p.stun > 0) { p.stun -= dt; p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt; this.keepIn(p); return }
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    if (l) { ix /= l; iy /= l; p.face = [ix, iy] }
    const heavy = p.grab?.kind === 'heavy'
    const sp = PL.speed * (p.grab ? (heavy ? (p.grab.holders.length > 1 ? 0.7 : 0.32) : 0.75) : 1)
    p.vx = approach(p.vx, ix * sp, 14, dt)
    p.vy = approach(p.vy, iy * sp, 14, dt)
    if (!(heavy && p.grab.holders.length > 1)) { p.x += p.vx * dt; p.y += p.vy * dt }
    this.keepIn(p)
    // spraying the extinguisher
    if (p.item?.kind === 'ext' && input.isDown(s, 'action')) {
      p.spraying = true
      const sx = p.x + p.face[0] * 30, sy = p.y + p.face[1] * 30
      if (Math.random() < dt * 40) this.fx.burst(sx, sy, { n: 1, color: C.white, vx: p.face[0] * 360, vy: p.face[1] * 360, speed: [0, 40], size: [8, 14], life: [0.3, 0.5], drag: 3 })
      for (const f of this.fires) {
        const dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy)
        if (d < 200 && (dx * p.face[0] + dy * p.face[1]) / (d || 1) > 0.75) f.r -= R.fire.spray * dt
      }
    } else p.spraying = false
    if (input.wasPressed(s, 'action')) this.act(p)
    if (input.wasPressed(s, 'special')) this.throwIt(p)
  }

  keepIn(o) {
    o.x = Phaser.Math.Clamp(o.x, ROOM.x0 + 20, ROOM.x1 - 20)
    o.y = Phaser.Math.Clamp(o.y, ROOM.y0 + 20, ROOM.y1 - 20)
  }

  act(p) {
    // put down a carried client in a bed or the dryer
    if (p.grab) {
      const c = p.grab
      if (c.kind === 'dog') {
        if (Math.hypot(p.x - DRYER.x, p.y - DRYER.y) < NEAR + 20 && !this.clients.some(o => o.state === 'dry')) { this.release(c); c.state = 'dry'; c.x = DRYER.x; c.y = DRYER.y; c.timer = R.dry; sfx.select(); return }
      } else {
        const bed = BEDS.find(b => !b.client && Math.hypot(c.x - b.x, c.y - b.y) < NEAR + 30)
        if (bed) { this.release(c); bed.client = c; c.bed = bed; c.state = 'bed'; c.x = bed.x - 10; c.y = bed.y; c.patience = R.bedPatience; sfx.select(); return }
      }
      this.release(c)
      c.state = 'wait'
      sfx.bump()
      return
    }
    if (p.item) {
      // a bandage on a patient in bed
      if (p.item.kind === 'bandage') {
        const bed = BEDS.find(b => b.client && b.client.state === 'bed' && Math.hypot(p.x - b.x, p.y - b.y) < NEAR + 30)
        if (bed) { this.items = this.items.filter(i => i !== p.item); p.item = null; bed.client.state = 'heal'; bed.client.timer = R.heal; sfx.coin(); return }
      }
      if (p.item.kind === 'ext') return // action sprays
      p.item.holder = null; p.item.x = p.x + p.face[0] * 30; p.item.y = p.y + p.face[1] * 30; p.item = null
      return
    }
    // pick things up
    if (Math.hypot(p.x - BANDAGE.x, p.y - BANDAGE.y) < NEAR + 10) { const b = { kind: 'bandage', x: p.x, y: p.y, vx: 0, vy: 0, air: 0, holder: p }; this.items.push(b); p.item = b; sfx.card(); return }
    const it = this.items.find(i => !i.holder && i.air <= 0 && Math.hypot(i.x - p.x, i.y - p.y) < 46)
    if (it) { it.holder = p; p.item = it; sfx.card(); return }
    const c = this.clients.filter(c => (c.state === 'wait' || c.state === 'run') && Math.hypot(c.x - p.x, c.y - p.y) < NEAR).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]
    if (c) {
      if (c.kind === 'heavy') { if (c.holders.length < 2 && !c.holders.includes(p)) { c.holders.push(p); p.grab = c; c.state = 'carried'; sfx.card() } return }
      c.holders = [p]; p.grab = c; c.state = 'carried'; sfx.card()
    }
  }

  release(c) { for (const h of c.holders) h.grab = null; c.holders = [] }

  throwIt(p) {
    if (!p.item) return
    const it = p.item
    if (it.kind === 'ext') { p.item = null; it.holder = null }
    else { p.item = null; it.holder = null }
    it.x = p.x + p.face[0] * 24; it.y = p.y + p.face[1] * 24
    it.vx = p.face[0] * PL.throw; it.vy = p.face[1] * PL.throw
    it.air = 0.5
    it.from = p
    sfx.shoot()
  }

  updateItems(dt) {
    for (const it of this.items) {
      if (it.holder) { it.x = it.holder.x; it.y = it.holder.y - 36; continue }
      if (it.air > 0) {
        it.air -= dt
        it.x += it.vx * dt; it.y += it.vy * dt
        this.keepIn(it)
        // a thrown thing bonks whoever it hits
        for (const p of this.players) {
          if (p === it.from || p.stun > 0) continue
          if (Math.hypot(p.x - it.x, p.y - it.y) < PL.radius + 14) {
            p.stun = PL.stun
            p.vx = it.vx * 0.5; p.vy = it.vy * 0.5
            if (p.item) { const d = p.item; d.holder = null; d.vx = (Math.random() - 0.5) * 300; d.vy = (Math.random() - 0.5) * 300; d.air = 0.3; p.item = null }
            if (p.grab) { const c = p.grab; this.release(c); c.state = c.kind === 'dog' ? 'run' : 'wait' }
            it.air = 0
            this.fx.text(p.x, p.y - 40, '퍽!', S.c.white, 26)
            this.fx.burst(p.x, p.y, { n: 8, color: [C.yellow, C.white], shape: 'tri', speed: [80, 220], size: [4, 7] })
            sfx.hit()
          }
        }
        if (it.air <= 0) { it.vx = it.vy = 0; sfx.bump() }
      }
    }
  }

  updateClients(dt) {
    for (const c of this.clients) {
      c.t += dt
      if (c.state === 'carried') {
        if (c.kind === 'heavy' && c.holders.length === 2) {
          // both sides pull: the client moves to where they both push
          const [a, b] = c.holders
          const ax = a.vx * dt, ay = a.vy * dt, bx = b.vx * dt, by = b.vy * dt
          c.x += (ax + bx) / 2; c.y += (ay + by) / 2
          this.keepIn(c)
          a.x = c.x - 40; a.y = c.y; b.x = c.x + 40; b.y = c.y
        } else {
          const h = c.holders[0]
          if (c.kind === 'heavy') { c.x = approach(c.x, h.x + 30 * Math.sign(c.x - h.x || 1), 8, dt); c.y = approach(c.y, h.y, 8, dt) } else { c.x = h.x; c.y = h.y - 30 }
        }
      } else if (c.state === 'wait' || c.state === 'run') {
        c.patience -= dt
        if (c.kind === 'dog') {
          c.state = 'run'
          c.vx = approach(c.vx, Math.cos(c.t * 1.3 + c.y) * 260, 2, dt)
          c.vy = approach(c.vy, Math.sin(c.t * 1.7 + c.x) * 200, 2, dt)
          c.x += c.vx * dt; c.y += c.vy * dt
          this.keepIn(c)
          if (Math.random() < dt * 6) this.fx.burst(c.x, c.y + 10, { n: 1, color: C.waterLight, speed: [20, 60], size: [3, 5], life: [0.3, 0.5] })
        }
        if (c.patience <= 0) this.leaveAngry(c)
      } else if (c.state === 'bed') {
        c.patience -= dt
        if (c.patience <= 0) this.leaveAngry(c)
      } else if (c.state === 'heal' || c.state === 'dry') {
        c.timer -= dt
        if (c.timer <= 0) this.rescued(c)
      } else if (c.state === 'leave') {
        c.x -= 200 * dt
        if (c.x < ROOM.x0 + 10) c.gone = true
      }
    }
    this.clients = this.clients.filter(c => !c.gone)
  }

  rescued(c) {
    if (c.bed) { c.bed.client = null; c.bed = null }
    c.state = 'leave'
    c.happy = true
    this.addScore(R.score[c.kind], c.x, c.y)
    this.fx.burst(c.x, c.y, { n: 16, color: [C.yellow, C.white, C.pink], shape: 'tri', speed: [80, 240], size: [4, 8] })
    sfx.point()
  }

  leaveAngry(c) {
    if (c.bed) { c.bed.client = null; c.bed = null }
    this.release(c)
    c.state = 'leave'
    this.stars = Math.max(0, this.stars - 1)
    this.fx.text(c.x, c.y - 40, '★-1', S.c.red, 26)
    sfx.deny()
  }

  updateFires(dt) {
    for (const f of this.fires) {
      if (f.r <= 0) continue
      f.r = Math.min(R.fire.max, f.r + R.fire.grow * dt)
      // big fires spread
      if (f.r >= R.fire.max * 0.9 && this.fires.filter(o => o.r > 0).length < R.fire.maxFires && Math.random() < dt * 0.4) {
        const a = Math.random() * 6.28
        this.fires.push({ x: Phaser.Math.Clamp(f.x + Math.cos(a) * R.fire.spread * 1.6, ROOM.x0 + 60, ROOM.x1 - 60), y: Phaser.Math.Clamp(f.y + Math.sin(a) * R.fire.spread * 1.6, ROOM.y0 + 60, ROOM.y1 - 60), r: 20 })
      }
      for (const p of this.players) if (p.stun <= 0 && Math.hypot(p.x - f.x, p.y - f.y) < f.r * 0.8) { p.stun = 0.4; p.vx = (p.x - f.x) * 6; p.vy = (p.y - f.y) * 6; sfx.bump() }
      for (const c of this.clients) if (c.state === 'wait' && Math.hypot(c.x - f.x, c.y - f.y) < f.r + 30) c.patience -= dt * 2
      if (Math.random() < dt * f.r / 10) this.fx.burst(f.x + (Math.random() - 0.5) * f.r, f.y + (Math.random() - 0.5) * f.r * 0.6, { n: 1, color: [C.orange, C.yellow, C.red], vy: -80, speed: [10, 40], size: [6, 12], life: [0.3, 0.6], drag: 1 })
    }
    for (const f of this.fires) if (f.r <= 0 && !f.out) { f.out = true; this.addScore(R.score.fire, f.x, f.y); sfx.splash() }
    this.fires = this.fires.filter(f => f.r > 0 || !f.out)
    this.fires = this.fires.filter(f => !(f.out))
  }

  endDay() {
    this.phase = 'between'
    sfx.win()
    if (this.day >= R.days.length) return this.end()
    this.hud.popup(null, `${this.day}일차 끝!`)
    this.time.delayedCall(2000, () => this.startDay())
  }

  end() {
    const total = this.score + this.stars * R.score.star
    this.hud.setScore('team', total)
    this.hud.popup(`★${this.stars}`, '영업 끝!')
    this.onEnd({ mode: 'team', headline: '영업 끝!', scoreLabel: `별 ${this.stars}개 · 구조 ${Math.round(this.score / 100)}건`, players: this.players.map(p => ({ slot: p.slot, name: p.name, score: total, points: total })) })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    for (const f of this.fires) {
      if (f.r <= 0) continue
      g.fillStyle(C.red, 0.35).fillCircle(f.x, f.y, f.r * 1.15)
      P.circle(f.x, f.y, f.r * 0.8, C.orange, { shadow: false })
      g.fillStyle(C.yellow).fillCircle(f.x, f.y + f.r * 0.1, f.r * 0.45)
    }
    for (const b of BEDS) {
      const c = b.client
      if (!c) continue
      if (c.state === 'bed') this.ring(b.x - 10, b.y, c.patience / R.bedPatience, c.patience < 8 ? C.red : C.white)
      if (c.state === 'heal') { this.ring(b.x - 10, b.y, 1 - c.timer / R.heal, C.green); P.circle(b.x + 40, b.y - 40, 14, C.white, { shadow: false }); g.fillStyle(C.red).fillRect(b.x + 37, b.y - 49, 6, 18).fillRect(b.x + 31, b.y - 43, 18, 6) }
    }
    const things = []
    for (const c of this.clients) things.push({ y: c.y, f: () => this.drawClient(c) })
    for (const p of this.players) things.push({ y: p.y, f: () => this.drawPlayer(p) })
    for (const it of this.items) if (!it.holder) things.push({ y: it.y, f: () => this.drawItem(it, it.x, it.y - (it.air > 0 ? Math.sin(it.air / 0.5 * Math.PI) * 30 : 0)) })
    things.sort((a, b) => a.y - b.y).forEach(t => t.f())
    for (const it of this.items) if (it.holder) this.drawItem(it, it.x, it.y)
    for (const c of this.clients) if (c.state === 'dry') this.ring(DRYER.x, DRYER.y, 1 - c.timer / R.dry, C.cyan)
    this.fx.draw(g)
    // stars at the top left of the room
    for (let i = 0; i < R.stars; i++) this.P.poly(Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 6 : 14, a = -Math.PI / 2 + k * Math.PI / 5; return { x: 80 + i * 32 + Math.cos(a) * r, y: 112 + Math.sin(a) * r } }), i < this.stars ? C.yellow : 0x59627a, { shadow: false })
  }

  ring(x, y, f, col) {
    this.g.lineStyle(6, C.ink, 0.3).strokeCircle(x, y, 42)
    this.g.lineStyle(6, col).beginPath().arc(x, y, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, f))).strokePath()
  }

  drawClient(c) {
    const P = this.P
    const g = this.g
    const bob = c.state === 'carried' ? 0 : Math.abs(Math.sin(c.t * 6)) * 2
    if (c.kind === 'dog') {
      if (c.state === 'dry') { P.circle(DRYER.x, DRYER.y, 20 + Math.sin(this.t * 20) * 2, 0xc9824a, { shadow: false }); return }
      const a = Math.atan2(c.vy, c.vx)
      P.ellipse(c.x, c.y - bob, 44, 28, 0xc9824a, { shine: true })
      P.circle(c.x + Math.cos(a) * 22, c.y + Math.sin(a) * 10 - bob - 6, 13, 0xc9824a, { shadow: false })
      g.fillStyle(C.ink).fillCircle(c.x + Math.cos(a) * 32, c.y + Math.sin(a) * 10 - bob - 6, 4)
    } else {
      const r = c.kind === 'heavy' ? 30 : 20
      const lying = c.state === 'bed' || c.state === 'heal'
      P.ellipse(c.x, c.y - bob, lying ? r * 2.6 : r * 2, lying ? r * 1.5 : r * 2, c.happy ? C.green : c.kind === 'heavy' ? C.orange : 0xffd1a8, { shine: true })
      if (!c.happy) { g.fillStyle(C.white).fillRect(c.x - 10, c.y - bob - 4, 20, 8); g.fillStyle(C.red).fillRect(c.x - 3, c.y - bob - 4, 6, 8) }
      if (c.kind === 'heavy' && c.state === 'carried') for (const h of c.holders) g.lineStyle(5, pcol(h.slot)).lineBetween(h.x, h.y, c.x, c.y)
    }
    if (c.state === 'wait' || c.state === 'run') this.ring(c.x, c.y, c.patience / R.patience, c.patience < 8 ? C.red : C.white)
  }

  drawItem(it, x, y) {
    const P = this.P
    if (it.kind === 'bandage') { P.rect(x - 14, y - 10, 28, 20, C.white, { r: 6, shadow: false }); this.g.fillStyle(C.red).fillRect(x - 3, y - 7, 6, 14).fillRect(x - 8, y - 3, 16, 6) }
    else { P.rect(x - 9, y - 18, 18, 34, C.red, { r: 6, shine: true }); this.g.fillStyle(C.ink).fillRect(x - 4, y - 24, 8, 8) }
  }

  drawPlayer(p) {
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    g.fillStyle(0x000000, 0.2).fillEllipse(p.x, p.y + 16, 36, 12)
    if (p.slot === 1) P.circle(p.x, p.y, PL.radius, col, { shadow: false, shine: true })
    else P.poly([{ x: p.x, y: p.y - 21 }, { x: p.x + 20, y: p.y + 14 }, { x: p.x - 20, y: p.y + 14 }], col, { shadow: false, shine: true })
    if (p.stun > 0) for (let i = 0; i < 3; i++) { const a = this.t * 8 + i * 2.1; g.fillStyle(C.yellow).fillCircle(p.x + Math.cos(a) * 20, p.y - 28 + Math.sin(a) * 6, 4) }
  }
}
