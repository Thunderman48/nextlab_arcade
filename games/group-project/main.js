// 조별과제 (The Group Project, game-options #6).
// Finish the project together before 9 AM — while secretly chasing your own selfish goal.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const PL = R.player
const WK = R.work
const SONG = {
  bpm: 92,
  tracks: [
    { notes: 'F2 - C3 - A2 - C3 - D2 - A2 - C3 - G2 -', vol: 0.14, type: 'triangle' },
    { notes: 'A4 - - C5 - - F5 - E5 - - D5 - - C5 - A4 - - G4 - - F4 - G4 - - A4 - - - -', vol: 0.04, len: 0.7 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const ST = {
  pc: [{ x: 170, y: 210 }, { x: 300, y: 210 }, { x: 430, y: 210 }],
  laptop: { x: 660, y: 250 },
  printer: { x: 1000, y: 230 },
  podium: { x: 660, y: 580 },
  tray: { x: 1170, y: 330 },
  sofa: { x: 190, y: 560 },
  kettle: { x: 1040, y: 480 },
  coffee: { x: 880, y: 480 }
}
const NEAR = 64

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    hud.team(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'E' : '.'], label: '과제' }, { keys: [p.slot === 1 ? 'Q' : '/'], label: '딴짓' }] })), 15000)
    const scene = new LabScene(players, hud, onEnd)
    return phaserGame(view, scene, { backgroundColor: S.c.navy })
  }
})

class LabScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('lab')
    this.solo = players.length === 1
    const goals = Phaser.Utils.Array.Shuffle([...R.goals])
    this.players = players.map((p, i) => ({ ...p, x: 600 + i * 80, y: 420, vx: 0, vy: 0, carry: null, goal: goals[i], prog: { nap: 0, game: 0, ramen: 0, coffee: 0, phone: 0, cover: 0 }, slackT: 0, slacking: null, work: 0, hold: 0, squash: 0 }))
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
    this.over = this.add.graphics().setDepth(70)
    this.fx = new Fx(this, S)
    this.big = this.add.text(640, 300, '', worldText(S, '#ffffff', 44)).setOrigin(0.5).setDepth(71).setVisible(false)
    this.small = this.add.text(640, 400, '', worldText(S, '#ffcc1f', 34)).setOrigin(0.5).setDepth(71).setVisible(false)
    this.labels = Array.from({ length: 6 }, () => this.add.text(0, 0, '', worldText(S, '#ffffff', 26)).setOrigin(0.5).setDepth(71).setVisible(false))
    this.t = 0
    this.papers = []
    this.made = 0
    this.slides = 0
    this.slideHold = 0
    this.printer = { state: 'idle', prog: 0, taps: 0 }
    this.printed = false
    this.printItem = null
    this.rehearse = 0
    this.submitted = false
    this.drawRoom()
    // show each player's secret goal while the other looks away
    this.phase = 'secret'
    this.secretQueue = this.players.map(p => p)
    this.secretT = 0
    this.nextSecret()
  }

  nextSecret() {
    const p = this.secretQueue.shift()
    if (!p) { this.phase = 'play'; this.big.setVisible(false); this.small.setVisible(false); sfx.go(); return }
    this.secretP = p
    this.secretT = 3.6
    sfx.card()
  }

  drawRoom() {
    const g = this.roomL.g
    const P = this.Pr
    g.clear()
    g.fillStyle(C.navy).fillRect(0, 0, 1280, 720)
    P.rect(40, 130, 1200, 570, 0x9fb4d8, { r: 20 })
    g.fillStyle(0x93a8cc)
    for (let x = 40; x < 1240; x += 60) for (let y = 130; y < 700; y += 60) if (((x - 40) / 60 + (y - 130) / 60) % 2) g.fillRect(x, y, 60, Math.min(60, 700 - y))
    // windows with the night sky
    for (const x of [540, 760]) { P.rect(x, 120, 160, 30, 0x22304a, { r: 6, shadow: false }); g.fillStyle(C.yellow).fillCircle(x + 120, 134, 6) }
    for (const pc of ST.pc) { P.rect(pc.x - 50, pc.y - 40, 100, 60, 0xe8d2a8, { r: 8 }); P.rect(pc.x - 28, pc.y - 34, 56, 38, C.ink, { r: 4, shadow: false }) }
    P.rect(ST.laptop.x - 70, ST.laptop.y - 40, 140, 70, 0xe8d2a8, { r: 8 })
    P.rect(ST.laptop.x - 30, ST.laptop.y - 30, 60, 40, 0xb9bfd0, { r: 4, shadow: false })
    P.rect(ST.printer.x - 50, ST.printer.y - 40, 100, 70, 0xdde3ef, { r: 10, shine: true })
    P.rect(ST.podium.x - 50, ST.podium.y - 30, 100, 60, C.wood, { r: 8, shine: true })
    P.rect(ST.tray.x - 34, ST.tray.y - 40, 68, 80, C.green, { r: 8, shine: true })
    P.rect(ST.sofa.x - 90, ST.sofa.y - 40, 180, 80, C.purple, { r: 18, shine: true })
    P.rect(ST.kettle.x - 40, ST.kettle.y - 30, 80, 60, 0xe8d2a8, { r: 8 })
    P.circle(ST.kettle.x, ST.kettle.y - 6, 18, C.red, { shadow: false, shine: true })
    P.rect(ST.coffee.x - 30, ST.coffee.y - 44, 60, 80, C.slate, { r: 8, shine: true })
    g.fillStyle(C.brown).fillCircle(ST.coffee.x, ST.coffee.y, 10)
    this.roomL.commit()
    // short signs under each station
    const signs = [[ST.pc[1], '자료조사', 50], [ST.laptop, '슬라이드', 52], [ST.printer, '프린터', 52], [ST.podium, '발표대', 48], [ST.tray, '제출함', 58], [ST.sofa, '소파', 56], [ST.kettle, '라면', 46], [ST.coffee, '커피', 52]]
    for (const [st, name, dy] of signs) this.add.text(st.x, st.y + dy, name, worldText(S, '#ffffff', 18)).setOrigin(0.5).setDepth(-1)
  }

  // ---------- helpers ----------
  near(p, s) { return Math.hypot(p.x - s.x, p.y - s.y) < NEAR }
  progress() {
    return Math.round(Math.min(this.made, WK.papers) / WK.papers * 15 + this.slides / WK.papers * 25 + (this.printed ? 20 : 0) + Math.min(1, this.rehearse / WK.rehearse) * 25 + (this.submitted ? 15 : 0))
  }

  clockLabel() {
    const mins = 21 * 60 + Math.floor(this.t / R.seconds * 12 * 60)
    const h = Math.floor(mins / 60) % 24, m = mins % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    if (this.phase === 'secret') {
      this.secretT -= dt
      if (this.secretT <= 0) this.nextSecret()
    } else if (this.phase === 'play') {
      this.t += dt
      this.hud.setClock(this.clockLabel(), this.t > R.seconds - 30)
      this.hud.setScore('team', this.progress())
      for (const p of this.players) this.updatePlayer(p, dt)
      this.updatePrinter(dt)
      if (this.t >= R.seconds || this.submitted) this.startReveal()
    } else if (this.phase === 'reveal') {
      this.revealT += dt
      if (this.revealT > 7.5 && !this.sent) this.send()
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updatePlayer(p, dt) {
    const s = p.slot
    p.squash = approach(p.squash, 0, 8, dt)
    const work = input.isDown(s, 'action')
    const slack = input.isDown(s, 'special')
    let ix = 0, iy = 0
    if (!work && !slack) {
      ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
      iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    }
    const l = Math.hypot(ix, iy)
    p.vx = approach(p.vx, l ? ix / l * PL.speed : 0, 14, dt)
    p.vy = approach(p.vy, l ? iy / l * PL.speed : 0, 14, dt)
    p.x = Phaser.Math.Clamp(p.x + p.vx * dt, 60, 1220)
    p.y = Phaser.Math.Clamp(p.y + p.vy * dt, 160, 680)
    p.slacking = null
    if (slack) this.doSlack(p, dt)
    else if (work) this.doWork(p, dt)
    else p.hold = 0
    if (input.wasPressed(s, 'action')) this.tap(p)
  }

  // a single press: pick up / put down / fix / hand in
  tap(p) {
    if (this.printer.state === 'jam' && this.near(p, ST.printer)) {
      this.printer.taps++
      p.work += 0.5
      sfx.bump()
      this.fx.burst(ST.printer.x, ST.printer.y, { n: 4, color: C.white, speed: [60, 160], size: [3, 6] })
      if (this.printer.taps >= WK.jamTaps) { this.printer.state = 'printing'; this.printer.taps = 0; sfx.point() }
      return
    }
    if (p.carry === 'print' && this.near(p, ST.tray) && this.rehearse >= WK.rehearse) {
      this.submitted = true
      this.submitter = p
      p.carry = null
      p.work += 5
      if (p.goal.id === 'cover') p.prog.cover = 1
      sfx.win()
      this.fx.burst(ST.tray.x, ST.tray.y, { n: 24, color: [C.yellow, C.white], shape: 'tri', speed: [100, 300], size: [5, 9] })
      return
    }
    if (!p.carry && this.printItem && Math.hypot(p.x - this.printItem.x, p.y - this.printItem.y) < 50) { p.carry = 'print'; this.printItem = null; sfx.card(); return }
    const paper = this.papers.find(o => Math.hypot(p.x - o.x, p.y - o.y) < 46)
    if (!p.carry && paper) { p.carry = 'paper'; this.papers = this.papers.filter(o => o !== paper); sfx.card() }
  }

  doWork(p, dt) {
    // research at a PC: makes a paper
    if (ST.pc.some(pc => this.near(p, pc)) && !p.carry && this.made < WK.papers + 1) {
      p.hold += dt
      p.work += dt
      p.working = 'research'
      if (p.hold >= WK.research) { p.hold = 0; this.made++; p.carry = 'paper'; sfx.coin(); this.fx.text(p.x, p.y - 40, '자료!', S.c.accent, 24) }
      return
    }
    if (this.near(p, ST.laptop) && p.carry === 'paper' && this.slides < WK.papers) {
      p.hold += dt
      p.work += dt
      if (p.hold >= WK.slides) { p.hold = 0; p.carry = null; this.slides++; sfx.coin(); this.fx.text(ST.laptop.x, ST.laptop.y - 50, `슬라이드 ${this.slides}/${WK.papers}`, S.c.accent, 24) }
      return
    }
    if (this.near(p, ST.printer) && this.slides >= WK.papers && !this.printed && this.printer.state === 'idle') {
      this.printer.state = 'printing'
      sfx.select()
      return
    }
    if (this.near(p, ST.podium) && (this.printed && (p.carry === 'print' || this.players.some(o => o.carry === 'print')))) {
      const both = this.players.filter(o => this.near(o, ST.podium) && input.isDown(o.slot, 'action')).length
      this.rehearse = Math.min(WK.rehearse, this.rehearse + dt * (both > 1 ? 1.8 : 1) / (this.players.length > 1 ? both : 1))
      p.work += dt
      return
    }
    p.hold = 0
  }

  updatePrinter(dt) {
    const pr = this.printer
    if (pr.state !== 'printing') return
    pr.prog += dt
    if (!pr.jammed && pr.prog > WK.print * 0.4 && Math.random() < WK.jamChance) { pr.jammed = true; pr.state = 'jam'; sfx.deny(); this.fx.text(ST.printer.x, ST.printer.y - 60, '종이 걸림!', S.c.red, 26); return }
    pr.jammed = pr.jammed || pr.prog > WK.print * 0.4
    if (pr.prog >= WK.print) {
      pr.state = 'done'
      this.printed = true
      this.printItem = { x: ST.printer.x, y: ST.printer.y + 60 }
      sfx.point()
    }
  }

  doSlack(p, dt) {
    const g = p.goal.id
    let what = 'phone'
    if (this.near(p, ST.sofa)) what = 'nap'
    else if (ST.pc.some(pc => this.near(p, pc))) what = 'game'
    else if (this.near(p, ST.kettle)) what = 'ramen'
    else if (this.near(p, ST.coffee)) what = 'coffee'
    p.slacking = what
    if (p.slackWhat !== what) { p.slackWhat = what; p.slackT = 0 }
    p.slackT += dt
    if (what === 'game' || what === 'phone') p.prog[what] += dt
    if (what === 'nap' && p.slackT >= R.slack.nap) { p.slackT = 0; p.prog.nap++; this.fx.text(p.x, p.y - 50, 'Zzz…', S.c.white, 26) }
    if (what === 'ramen' && p.slackT >= R.slack.ramen && !p.prog.ramen) { p.prog.ramen = 1; this.fx.text(p.x, p.y - 50, '후루룩', S.c.white, 26) }
    if (what === 'coffee' && p.slackT >= R.slack.coffee) { p.slackT = 0; p.prog.coffee++; this.fx.text(p.x, p.y - 50, '꿀꺽', S.c.white, 24) }
    void g
  }

  goalDone(p) { return p.prog[p.goal.id] >= p.goal.need }

  // ---------- the ending ----------
  startReveal() {
    this.phase = 'reveal'
    this.revealT = 0
    const pct = this.progress()
    this.grade = R.grades.find(([min]) => pct >= min)
    sfx.win()
    // free rider: whoever did least of the work
    if (!this.solo) {
      const [a, b] = this.players
      this.freeRider = Math.abs(a.work - b.work) < 3 ? null : (a.work < b.work ? a : b)
    }
  }

  send() {
    this.sent = true
    const [, letter, pts] = this.grade
    const label = this.players.map(p => `${SHAPE[p.slot]} ${p.goal.name} ${this.goalDone(p) ? '○' : '✕'}`).join(' · ')
    this.onEnd({
      mode: 'team', headline: `학점 ${letter}`, scoreLabel: label,
      players: this.players.map(p => ({ slot: p.slot, name: p.name, score: pts + (this.goalDone(p) ? R.goalBonus : 0), points: pts + (this.goalDone(p) ? R.goalBonus : 0) }))
    })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    // station state
    for (const pc of ST.pc) {
      const user = this.players.find(p => this.near(p, pc) && (p.slacking === 'game' || (p.hold > 0 && !p.slacking)))
      g.fillStyle(user?.slacking === 'game' ? [C.pink, C.yellow, C.cyan][Math.floor(this.t * 8) % 3] : user ? C.cyan : 0x2b3a5a).fillRect(pc.x - 24, pc.y - 30, 48, 30)
    }
    g.fillStyle(this.slides ? C.yellow : 0xdde3ef).fillRect(ST.laptop.x - 26, ST.laptop.y - 26, 52 * Math.min(1, this.slides / WK.papers), 32)
    const pr = this.printer
    g.fillStyle(pr.state === 'jam' ? (Math.floor(this.t * 8) % 2 ? C.red : C.white) : pr.state === 'printing' ? C.green : pr.state === 'done' ? C.yellow : 0x9aa6c4).fillCircle(ST.printer.x + 30, ST.printer.y - 20, 8)
    if (pr.state === 'printing') { g.fillStyle(C.white).fillRect(ST.printer.x - 24, ST.printer.y + 20, 48, 20 * (pr.prog / WK.print)) }
    if (pr.state === 'jam') { g.lineStyle(6, C.ink, 0.3).strokeCircle(ST.printer.x, ST.printer.y, 56); g.lineStyle(6, C.white).beginPath().arc(ST.printer.x, ST.printer.y, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr.taps / WK.jamTaps).strokePath() }
    if (this.rehearse > 0) { g.lineStyle(8, C.ink, 0.3).strokeCircle(ST.podium.x, ST.podium.y, 70); g.lineStyle(8, C.yellow).beginPath().arc(ST.podium.x, ST.podium.y, 70, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, this.rehearse / WK.rehearse)).strokePath() }
    for (const o of this.papers) this.drawPaper(o.x, o.y)
    if (this.printItem) this.drawPrint(this.printItem.x, this.printItem.y)
    // the next thing to do glows
    const next = this.nextTarget()
    if (next) g.lineStyle(5, C.yellow, 0.5 + Math.sin(this.t * 5) * 0.4).strokeCircle(next.x, next.y, 72)
    for (const p of this.players) this.drawPlayer(p)
    this.fx.draw(g)
    this.drawOverlay()
  }

  nextTarget() {
    if (this.submitted) return null
    const carrying = c => this.players.some(p => p.carry === c)
    if (this.printer.state === 'jam') return ST.printer
    if (this.slides < WK.papers) return carrying('paper') ? ST.laptop : ST.pc[1]
    if (!this.printed) return ST.printer
    if (this.printItem) return this.printItem
    if (this.rehearse < WK.rehearse) return ST.podium
    return ST.tray
  }

  drawPaper(x, y) { this.P.rect(x - 12, y - 15, 24, 30, C.white, { r: 3, shine: false }); this.g.lineStyle(2, 0x9aa6c4).lineBetween(x - 7, y - 6, x + 7, y - 6).lineBetween(x - 7, y + 2, x + 5, y + 2) }
  drawPrint(x, y) { this.P.rect(x - 16, y - 20, 32, 40, C.white, { r: 3 }); this.g.fillStyle(C.blue).fillRect(x - 10, y - 14, 20, 8) }

  drawPlayer(p) {
    const P = this.P
    const g = this.g
    const col = pcol(p.slot)
    g.fillStyle(0x000000, 0.2).fillEllipse(p.x, p.y + 16, 36, 12)
    const lying = p.slacking === 'nap'
    if (p.slot === 1) P.ellipse(p.x, p.y, lying ? 46 : 36, lying ? 26 : 36, col, { shadow: false, shine: true })
    else P.poly(lying ? [{ x: p.x - 24, y: p.y }, { x: p.x + 20, y: p.y - 16 }, { x: p.x + 20, y: p.y + 16 }] : [{ x: p.x, y: p.y - 21 }, { x: p.x + 20, y: p.y + 14 }, { x: p.x - 20, y: p.y + 14 }], col, { shadow: false, shine: true })
    if (p.carry === 'paper') this.drawPaper(p.x, p.y - 40)
    if (p.carry === 'print') this.drawPrint(p.x, p.y - 44)
    // what they are slacking at, for everyone to see
    const ic = p.slacking
    if (ic === 'phone') { P.rect(p.x + 14, p.y - 30, 14, 22, C.ink, { r: 3, shadow: false }); g.fillStyle(C.cyan).fillRect(p.x + 16, p.y - 27, 10, 15) }
    if (ic === 'coffee' || ic === 'ramen') P.rect(p.x + 14, p.y - 26, 18, 20, ic === 'coffee' ? C.white : C.red, { r: 4, shadow: false })
    if (ic === 'nap') for (let i = 0; i < 3; i++) { const k = (this.t * 0.8 + i / 3) % 1; g.fillStyle(C.white, 1 - k).fillCircle(p.x + 20 + k * 20, p.y - 20 - k * 40, 4 + k * 4) }
    if (p.hold > 0) {
      const need = p.carry === 'paper' ? WK.slides : WK.research
      g.lineStyle(6, C.ink, 0.3).strokeCircle(p.x, p.y, 30)
      g.lineStyle(6, C.white).beginPath().arc(p.x, p.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, p.hold / need)).strokePath()
    }
  }

  drawOverlay() {
    const o = this.over
    o.clear()
    for (const l of this.labels) l.setVisible(false)
    if (this.phase === 'secret' && this.secretP) {
      const p = this.secretP
      const other = this.players.find(q => q !== p)
      o.fillStyle(C.navy, 0.96).fillRect(0, 0, 1280, 720)
      this.big.setVisible(true).setText(this.solo ? '비밀 목표' : `${SHAPE[p.slot]} ${p.slot}P만 보세요! ${other ? `${other.slot}P는 눈 감기` : ''}`).setColor(p.slot === 1 ? S.c.p1 : S.c.p2)
      this.small.setVisible(this.secretT < 3.0).setText(p.goal.name)
      return
    }
    if (this.phase !== 'reveal') { this.big.setVisible(false); this.small.setVisible(false); return }
    const t = this.revealT
    o.fillStyle(C.navy, 0.92).fillRect(0, 0, 1280, 720)
    const [, letter] = this.grade
    this.big.setVisible(true).setText(`학점 ${letter}`).setPosition(640, 180).setFontSize(70).setColor(S.c.yellow)
    this.small.setVisible(false)
    this.players.forEach((p, i) => {
      if (t < 1.5 + i * 1.5) return
      const y = 320 + i * 90
      this.labels[i].setVisible(true).setText(`${SHAPE[p.slot]} ${p.name}: ${p.goal.name} ${this.goalDone(p) ? '○' : '✕'}`).setPosition(640, y).setColor(p.slot === 1 ? S.c.p1 : S.c.p2)
    })
    if (!this.solo && t > 4.5) {
      const fr = this.freeRider
      this.labels[3].setVisible(true).setText(fr ? `무임승차상: ${SHAPE[fr.slot]} ${fr.name}` : '무임승차상: 없음').setPosition(640, 560).setFontSize(34).setColor(S.c.white)
    }
  }
}
