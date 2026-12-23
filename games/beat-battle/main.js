// 비트 배틀 (Beat Battle, game-options #22, changed to a versus rhythm game on 2026-12-23).
// Two players play the same arrow chart to the same song. A full gauge attacks the rival's lanes.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music, stopMusic, musicBeats, audioLatency } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach } from '../../shared/fx.js'
import { SHAPE } from '../../shared/ui.js'

/* global Phaser */
const R = await fetch('data/rules.json').then(r => r.json())
const S = currentSkin()
const C = S.n
const LANES = ['left', 'down', 'up', 'right']
const LANE_COL = [C.pink, C.cyan, C.green, C.yellow]
const LANE_W = 86
const PANEL_W = LANE_W * 4 + 24
const HIT_Y = R.hitY
const TOP_Y = 120
const KEY_LABEL = { 1: ['A', 'S', 'W', 'D'], 2: ['←', '↓', '↑', '→'] }
const pcol = slot => (slot === 1 ? C.p1 : C.p2)

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    const solo = players.length === 1
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: KEY_LABEL[p.slot], label: '화살표' }, { keys: [p.slot === 1 ? 'E' : '.'], label: solo ? '피버' : '방해' }] })), 10000)
    const scene = new BattleScene(players, hud, onEnd)
    return phaserGame(view, scene, { backgroundColor: S.c.cyan })
  }
})

// a small seeded random, so both players get the same chart
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** The chart: [{ beat, lane }], built from the song's level. */
function makeChart(song, seed) {
  const rnd = rng(seed)
  const rhythms = R.rhythms[song.level]
  const notes = []
  let last = -1
  for (let bar = 0; bar < song.bars; bar++) {
    // every 4th bar is a little rest, so players can breathe
    const pattern = bar % 4 === 3 ? [0, 2] : rhythms[Math.floor(rnd() * rhythms.length)]
    for (const off of pattern) {
      let lane = Math.floor(rnd() * 4)
      if (lane === last && rnd() < 0.6) lane = (lane + 1 + Math.floor(rnd() * 3)) % 4
      last = lane
      const beat = R.leadIn + bar * 4 + off
      notes.push({ beat, lane })
      if (Number.isInteger(off) && rnd() < R.doubles[song.level]) notes.push({ beat, lane: (lane + 2) % 4 })
    }
  }
  return notes
}

class BattleScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('beat')
    this.solo = players.length === 1
    this.players = players.map(p => ({ ...p, wins: 0, total: 0 }))
    this.hud = hud
    this.onEnd = onEnd
    this.songIdx = -1
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.bgG = this.add.graphics()
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.t = 0
    this.texts = Array.from({ length: 16 }, () => this.add.text(0, 0, '', worldText(S, '#ffffff', 22)).setOrigin(0.5).setDepth(40).setVisible(false))
    this.nextSong()
  }

  label(i, str, x, y, size, color = '#ffffff', alpha = 1) {
    this.texts[i].setText(str).setPosition(x, y).setFontSize(size).setColor(color).setAlpha(alpha).setVisible(true)
  }

  // ---------- songs ----------
  nextSong() {
    this.songIdx++
    if (this.songIdx >= R.songs.length) return this.finish()
    const song = R.songs[this.songIdx]
    this.song = song
    this.beatLen = 60 / song.bpm
    const chart = makeChart(song, 1000 + this.songIdx * 77 + Math.floor(Math.random() * 1e6))
    this.endBeat = R.leadIn + song.bars * 4 + 2
    const xs = this.solo ? [640 - PANEL_W / 2] : [60, 1280 - 60 - PANEL_W]
    this.sides = this.players.map((p, i) => ({
      slot: p.slot, x: xs[i], notes: chart.map(n => ({ ...n, done: false })),
      score: 0, combo: 0, best: 0, perfect: 0, good: 0, missed: 0, gauge: 0,
      effect: null, effectT: 0, fever: 0, press: [0, 0, 0, 0], judge: null, judgeT: 0, bounce: 0
    }))
    this.phase = 'intro'
    this.introT = 2
    this.hud.popup(`${this.songIdx + 1}/${R.songs.length}`, song.name)
    this.hud.setClock(`${this.songIdx + 1}/${R.songs.length}`)
    for (const p of this.players) this.hud.setScore(this.solo ? 'team' : p.slot, this.solo ? p.total : p.wins)
  }

  startMusic() {
    music({ bpm: this.song.bpm, tracks: this.song.tracks })
    this.fallback0 = this.t
    this.phase = 'play'
  }

  // the song position in beats, as heard from the speakers
  beat() {
    const m = musicBeats()
    if (m != null) return m - audioLatency() / this.beatLen
    return (this.t - this.fallback0) / this.beatLen
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { input.flush(); return }
    this.t += real
    if (this.phase === 'intro' && (this.introT -= real) <= 0) this.startMusic()
    if (this.phase === 'play') this.play(real)
    else if (this.phase === 'result' && (this.resultT -= real) <= 0) { this.fx.clear(); this.nextSong() }
    this.fx.update(real)
    this.render()
    input.flush()
  }

  play(dt) {
    const b = this.beat()
    const left = Math.max(0, (this.endBeat - b) * this.beatLen)
    this.hud.setClock(clockText(left))
    for (const s of this.sides) {
      for (let i = 0; i < 4; i++) if (input.wasPressed(s.slot, LANES[i])) this.hit(s, i, b)
      if (input.wasPressed(s.slot, 'action') && s.gauge >= 100) this.useGauge(s)
      // notes that went past the line are misses
      for (const n of s.notes) {
        if (n.done) continue
        if ((b - n.beat) * this.beatLen > R.miss) { n.done = true; this.miss(s, n.lane) } else break
      }
      if (s.effectT > 0 && (s.effectT -= dt) <= 0) s.effect = null
      if (s.fever > 0) s.fever -= dt
      if (s.judgeT > 0) s.judgeT -= dt
      for (let i = 0; i < 4; i++) s.press[i] = approach(s.press[i], 0, 10, dt)
    }
    if (b >= this.endBeat) this.songEnd()
  }

  hit(s, lane, b) {
    s.press[lane] = 1
    let best = null
    for (const n of s.notes) {
      if (n.done || n.lane !== lane) continue
      const d = Math.abs(b - n.beat) * this.beatLen
      if (d <= R.miss && (!best || d < best.d)) best = { n, d }
      if ((n.beat - b) * this.beatLen > R.miss) break
    }
    // a press with no note near breaks the combo
    if (!best) { if (s.combo > 4) this.setJudge(s, '헛박자', '#b9bfd0'); s.combo = 0; return }
    best.n.done = true
    const perfect = best.d <= R.perfect
    if (!perfect && best.d > R.good) return this.miss(s, lane)
    s.combo++
    s.best = Math.max(s.best, s.combo)
    const base = perfect ? R.points.perfect : R.points.good
    const pts = Math.round(base * (1 + Math.min(s.combo, 50) / 50) * (s.fever > 0 ? 2 : 1))
    s.score += pts
    if (perfect) s.perfect++; else s.good++
    s.gauge = Math.min(100, s.gauge + (perfect ? R.gauge.perfect : R.gauge.good))
    this.setJudge(s, perfect ? '완벽!' : '좋아', perfect ? S.c.yellow : '#ffffff')
    const x = this.laneX(s, lane), y = HIT_Y
    this.fx.burst(x, y, { n: perfect ? 10 : 5, color: [LANE_COL[lane], C.white], speed: [80, 240], size: [3, 7], life: [0.15, 0.35] })
    if (perfect) this.fx.ring(x, y, { color: C.white, r0: 20, r1: 52, width: 6, life: 0.2 })
    if (s.gauge >= 100 && s.gauge - (perfect ? R.gauge.perfect : R.gauge.good) < 100) sfx.coin()
  }

  miss(s, lane) {
    s.combo = 0
    s.missed++
    this.setJudge(s, '놓침', '#ff6b6b')
    this.fx.burst(this.laneX(s, lane), HIT_Y, { n: 4, color: [0x59627a], speed: [40, 120], size: [3, 6], life: [0.2, 0.3] })
  }

  setJudge(s, text, color) { s.judge = { text, color }; s.judgeT = 0.45; s.bounce = 1 }

  useGauge(s) {
    s.gauge = 0
    if (this.solo) {
      s.fever = R.gauge.fever
      this.hud.popup(null, '피버!')
      sfx.go()
      return
    }
    const rival = this.sides.find(o => o !== s)
    const atk = Phaser.Utils.Array.GetRandom(R.attacks)
    rival.effect = atk.id
    rival.effectT = R.gauge.attack
    this.hud.popup(null, `${SHAPE[s.slot]} ${atk.name}!`)
    sfx.boom()
    this.fx.shake(150, 0.006)
    const rx = rival.x + PANEL_W / 2
    this.fx.burst(rx, 360, { n: 30, color: [pcol(s.slot), C.white, C.yellow], shape: 'tri', speed: [150, 420], size: [5, 10] })
  }

  songEnd() {
    stopMusic()
    this.phase = 'result'
    this.resultT = 3.2
    for (const s of this.sides) this.players.find(p => p.slot === s.slot).total += s.score
    if (this.solo) {
      const s = this.sides[0]
      this.hud.setScore('team', this.players[0].total)
      this.hud.popup(`${s.score}`, this.grade(s))
      sfx.win()
      return
    }
    const [a, b] = this.sides
    if (a.score === b.score) { this.hud.popup(null, '무승부'); sfx.lose(); return }
    const w = a.score > b.score ? a : b
    const wp = this.players.find(p => p.slot === w.slot)
    wp.wins++
    this.hud.setScore(w.slot, wp.wins)
    this.hud.popup('+1', `${SHAPE[w.slot]} ${wp.name}`)
    sfx.win()
    this.fx.burst(w.x + PANEL_W / 2, 360, { n: 40, color: [pcol(w.slot), C.yellow, C.white], shape: 'tri', speed: [150, 460], size: [5, 11] })
  }

  accuracy(s) {
    const n = s.perfect + s.good + s.missed
    return n ? (s.perfect + s.good * 0.5) / n : 0
  }

  grade(s) {
    const a = this.accuracy(s)
    return a >= 0.95 ? 'S' : a >= 0.85 ? 'A' : a >= 0.7 ? 'B' : a >= 0.5 ? 'C' : 'D'
  }

  finish() {
    this.phase = 'done'
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', headline: `${p.total.toLocaleString('ko-KR')}점`, scoreLabel: `${R.songs.length}곡`, players: [{ slot: p.slot, name: p.name, score: p.total, points: Math.round(p.total / 20) }] })
    } else {
      // most songs won; if that's tied, the higher total score takes the deciding point
      const [a, b] = this.players
      if (a.wins === b.wins && a.total !== b.total) (a.total > b.total ? a : b).wins++
      this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.wins, points: Math.round(p.total / 20) })) })
    }
  }

  // ---------- drawing ----------
  laneX(s, lane) {
    const shown = s.effect === 'flip' ? 3 - lane : lane
    const wob = s.effect === 'shake' ? Math.sin(this.t * 9) * 46 : 0
    return s.x + 12 + LANE_W * shown + LANE_W / 2 + wob
  }

  render() {
    const bg = this.bgG
    const song = this.song
    bg.clear()
    if (!song) return
    const col = C[song.bg]
    bg.fillStyle(col).fillRect(0, 0, 1280, 720)
    const b = this.phase === 'play' ? this.beat() : 0
    const pulse = this.phase === 'play' ? Math.max(0, 1 - (b - Math.floor(b)) * 3) : 0
    bg.fillStyle(shade(col, 0.1 + pulse * 0.06))
    for (let i = -4; i < 30; i++) bg.fillPoints([{ x: i * 80, y: 0 }, { x: i * 80 + 40, y: 0 }, { x: i * 80 - 260, y: 720 }, { x: i * 80 - 300, y: 720 }], true)
    const g = this.g
    g.clear()
    for (const t of this.texts) t.setVisible(false)
    let ti = 0
    for (const s of this.sides) ti = this.drawSide(s, b, pulse, ti)
    if (!this.solo) ti = this.drawMiddle(pulse, ti)
    this.fx.draw(g)
    // count-in before the first notes
    if (this.phase === 'play' && b < R.leadIn) {
      const n = Math.ceil((R.leadIn - b) / 2)
      if (n <= 3) this.label(ti++, `${n}`, 640, 300, 110, S.c.yellow)
    }
  }

  drawSide(s, b, pulse, ti) {
    const g = this.g
    const P = this.P
    const speed = R.scroll * (s.effect === 'fast' ? 1.6 : 1)
    const wob = s.effect === 'shake' ? Math.sin(this.t * 9) * 46 : 0
    const x0 = s.x + wob
    P.rect(x0, TOP_Y, PANEL_W, 600 - TOP_Y + 70, 0x1f2433, { r: 16 })
    for (let i = 0; i < 4; i++) g.fillStyle(0xffffff, 0.04 + (i % 2) * 0.03).fillRect(x0 + 12 + i * LANE_W, TOP_Y + 6, LANE_W, 600 - TOP_Y + 58)
    if (s.fever > 0) g.lineStyle(8, C.yellow, 0.6 + Math.sin(this.t * 12) * 0.3).strokeRoundedRect(x0 - 4, TOP_Y - 4, PANEL_W + 8, 600 - TOP_Y + 78, 18)
    // receptors: the arrows to match, with the key under each
    for (let i = 0; i < 4; i++) {
      const x = this.laneX(s, i)
      const k = 1 + s.press[i] * 0.18 + pulse * 0.05
      this.arrow(x, HIT_Y, i, 30 * k, s.press[i] > 0.3 ? LANE_COL[i] : 0x3a4058, true)
      if (s.slot === 1) this.label(ti++, KEY_LABEL[1][i], x, HIT_Y + 50, 20, '#9aa6c4')
    }
    // notes
    for (const n of s.notes) {
      if (n.done) continue
      const y = HIT_Y - (n.beat - b) * this.beatLen * speed
      if (y < TOP_Y + 24) break
      if (y > HIT_Y + 60) continue
      this.arrow(this.laneX(s, n.lane), y, n.lane, 30, LANE_COL[n.lane], false)
    }
    // fog over the top of the lanes
    if (s.effect === 'fog') {
      g.fillStyle(0xdde3ef, 0.97).fillRoundedRect(x0, TOP_Y, PANEL_W, 300, 16)
      g.fillStyle(0xdde3ef, 0.6).fillRect(x0, TOP_Y + 300, PANEL_W, 40)
    }
    // judgement, combo and score
    const cx = x0 + PANEL_W / 2
    if (s.judgeT > 0) this.label(ti++, s.judge.text, cx, 470 - s.bounce * 8, 34, s.judge.color, Math.min(1, s.judgeT * 4))
    s.bounce = approach(s.bounce, 0, 10, 1 / 60)
    if (s.combo >= 5) this.label(ti++, `${s.combo}`, cx, 420, 46, '#ffffff', 0.85)
    this.label(ti++, s.score.toLocaleString('ko-KR'), cx, TOP_Y - 22, 32, S.c[`p${s.slot}`])
    // gauge, on the outer edge
    const gx = this.solo || s.slot === 1 ? s.x - 34 : s.x + PANEL_W + 10
    P.rect(gx, TOP_Y + 40, 24, 420, C.ink, { r: 8, shadow: false })
    const full = s.gauge >= 100
    g.fillStyle(full ? (Math.floor(this.t * 8) % 2 ? C.yellow : C.white) : pcol(s.slot)).fillRect(gx + 4, TOP_Y + 44 + 412 * (1 - s.gauge / 100), 16, 412 * s.gauge / 100)
    if (full) {
      P.rect(gx - 6, TOP_Y + 470, 36, 36, C.white, { r: 6, shadow: false })
      this.label(ti++, s.slot === 1 ? 'E' : '.', gx + 12, TOP_Y + 488, 24, S.c.ink)
    }
    return ti
  }

  drawMiddle(pulse, ti) {
    const g = this.g
    const P = this.P
    const [a, b] = this.sides
    // two dancers, bouncing on the beat
    for (const s of this.sides) {
      const x = s.slot === 1 ? 590 : 690
      const y = 330 - pulse * 14 - (s.judgeT > 0 && s.judge.text === '완벽!' ? 8 : 0)
      g.fillStyle(0x000000, 0.2).fillEllipse(x, 372, 54, 14)
      if (s.slot === 1) P.circle(x, y, 26, pcol(1), { shadow: false, shine: true })
      else P.poly([{ x, y: y - 30 }, { x: x + 28, y: y + 22 }, { x: x - 28, y: y + 22 }], pcol(2), { shadow: false, shine: true })
    }
    // tug-of-war: who is ahead this song
    const diff = a.score - b.score
    const k = Math.max(-1, Math.min(1, diff / 6000))
    P.rect(540, 420, 200, 26, C.ink, { r: 10, shadow: false })
    const mid = 640 + k * 92
    g.fillStyle(pcol(1)).fillRect(544, 424, mid - 544, 18)
    g.fillStyle(pcol(2)).fillRect(mid, 424, 736 - mid, 18)
    P.circle(mid, 433, 13, C.white, { shadow: false })
    return ti
  }

  // an arrow pointing in a lane's direction (left, down, up, right)
  arrow(x, y, lane, r, color, outlineOnly) {
    const ang = [Math.PI, Math.PI / 2, -Math.PI / 2, 0][lane]
    const pts = [[1, 0], [0.1, -0.85], [0.1, -0.38], [-0.9, -0.38], [-0.9, 0.38], [0.1, 0.38], [0.1, 0.85]].map(([u, v]) => ({
      x: x + (Math.cos(ang) * u - Math.sin(ang) * v) * r,
      y: y + (Math.sin(ang) * u + Math.cos(ang) * v) * r
    }))
    this.P.poly(pts, color, { shadow: false, shine: !outlineOnly })
  }
}
