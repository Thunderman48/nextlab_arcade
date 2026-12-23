// 배달 라이더 워즈 (Delivery Rider Wars, game-options #11).
// Lunch rush in a one-screen city: grab orders, deliver them hot, ram your rival to steal theirs.
import { runGame, phaserGame } from '../../shared/shell.js'
import { input } from '../../shared/input.js'
import { sfx, music } from '../../shared/sfx.js'
import { clockText } from '../../shared/hud.js'
import { currentSkin, painter, shade, worldText } from '../../shared/skins.js'
import { Fx, approach, bakedLayer } from '../../shared/fx.js'

/* global Phaser */
const R = await fetch('data/rules.json', { cache: 'no-cache' }).then(r => r.json())
const S = currentSkin()
const C = S.n
const CT = R.city
const SC = R.scooter
const BW = (CT.x1 - CT.x0 - (CT.cols + 1) * CT.road) / CT.cols
const BH = (CT.y1 - CT.y0 - (CT.rows + 1) * CT.road) / CT.rows
const SONG = {
  bpm: 150,
  tracks: [
    { notes: 'C3 C3 G3 C3 A#2 A#2 F3 A#2 G#2 G#2 D#3 G#2 G2 G2 D3 G2', vol: 0.15, type: 'triangle' },
    { notes: 'C5 D#5 G5 - F5 D#5 C5 - A#4 C5 D#5 - D5 - G4 - C5 D#5 G5 - A#5 G5 F5 - G5 - D#5 - C5 - - -', vol: 0.045, len: 0.45 }
  ]
}
const pcol = slot => (slot === 1 ? C.p1 : C.p2)
const FOODS = ['chicken', 'noodle', 'pizza', 'tteok']
const BLOCK_COLS = ['pink', 'cyan', 'yellow', 'purple', 'orange', 'green', 'blue']

const blockRect = (c, r) => ({ x: CT.x0 + CT.road + c * (BW + CT.road), y: CT.y0 + CT.road + r * (BH + CT.road), w: BW, h: BH })

runGame({
  metaUrl: 'data/game.json',
  startMatch({ view, players, hud, onEnd }) {
    if (players.length === 1) hud.team(players)
    else hud.versus(players)
    hud.keyHints(players.map(p => ({ slot: p.slot, items: [{ keys: p.slot === 1 ? ['W', 'A', 'S', 'D'] : ['↑', '←', '↓', '→'], label: '이동' }, { keys: [p.slot === 1 ? 'F' : '.'], label: '부스터' }] })))
    const scene = new CityScene(players, hud, onEnd)
    const g = phaserGame(view, scene, { backgroundColor: '#59627a' })
    music(SONG)
    return g
  }
})

class CityScene extends Phaser.Scene {
  constructor(players, hud, onEnd) {
    super('city')
    this.solo = players.length === 1
    this.players = players.map((p, i) => ({ ...p, x: 640 + (i ? 60 : -60), y: CT.y0 + CT.road + BH + CT.road / 2, vx: 0, vy: 0, a: 0, boostT: 0, boostCool: 0, orders: [], stars: 0, hitT: 0, squash: 0 }))
    this.hud = hud
    this.onEnd = onEnd
  }

  create() {
    this.ctl = this.registry.get('ctl')
    this.cityL = bakedLayer(this)
    this.Pc = painter(this.cityL.g, S)
    this.g = this.add.graphics()
    this.P = painter(this.g, S)
    this.fx = new Fx(this, S)
    this.reqText = Array.from({ length: 8 }, () => this.add.text(0, 0, '', worldText(S, '#ffffff', 16)).setOrigin(0.5).setDepth(40))
    this.t = 0
    this.left = R.seconds
    this.done = false
    this.buildCity()
    this.orders = []
    this.spawnT = 0.5
    this.cars = []
    for (let i = 0; i < R.traffic; i++) this.addCar(i)
    this.hud.setClock(clockText(this.left))
  }

  buildCity() {
    this.blocks = []
    for (let r = 0; r < CT.rows; r++) for (let c = 0; c < CT.cols; c++) this.blocks.push({ c, r, ...blockRect(c, r), col: BLOCK_COLS[(c * 3 + r * 2) % BLOCK_COLS.length] })
    // doors: one on the bottom and top of each block
    this.doors = []
    for (const b of this.blocks) {
      this.doors.push({ x: b.x + b.w / 2, y: b.y + b.h + 20, side: 'bottom', block: b })
      this.doors.push({ x: b.x + b.w / 2, y: b.y - 20, side: 'top', block: b })
    }
    // four restaurants
    const picks = [[0, 0, 'bottom'], [4, 0, 'bottom'], [1, 2, 'top'], [3, 2, 'top']]
    this.shops = picks.map(([c, r, side], i) => {
      const d = this.doors.find(d => d.block.c === c && d.block.r === r && d.side === side)
      d.shop = true
      return { ...d, food: FOODS[i] }
    })
    this.houses = this.doors.filter(d => !d.shop)
    const g = this.cityL.g
    const P = this.Pc
    g.clear()
    g.fillStyle(0x59627a).fillRect(0, 0, 1280, 720)
    // lane markings
    g.lineStyle(4, 0xffffff, 0.5)
    for (let r = 0; r <= CT.rows; r++) { const y = CT.y0 + r * (BH + CT.road) + CT.road / 2; for (let x = CT.x0; x < CT.x1; x += 44) g.lineBetween(x, y, x + 22, y) }
    for (let c = 0; c <= CT.cols; c++) { const x = CT.x0 + c * (BW + CT.road) + CT.road / 2; for (let y = CT.y0; y < CT.y1; y += 44) g.lineBetween(x, y, x, y + 22) }
    // crosswalks at intersections
    g.fillStyle(0xffffff, 0.75)
    for (let r = 0; r <= CT.rows; r++) for (let c = 0; c <= CT.cols; c++) {
      const x = CT.x0 + c * (BW + CT.road), y = CT.y0 + r * (BH + CT.road)
      for (let k = 6; k < CT.road - 6; k += 12) { if (c < CT.cols) g.fillRect(x + CT.road + 4, y + k, 8, 7); if (r < CT.rows) g.fillRect(x + k, y + CT.road + 4, 7, 8) }
    }
    g.lineStyle(8, C.ink).strokeRect(CT.x0, CT.y0, CT.x1 - CT.x0, CT.y1 - CT.y0)
    for (const b of this.blocks) {
      P.rect(b.x, b.y, b.w, b.h, C[b.col], { r: 12, shine: true })
      g.fillStyle(0xffffff, 0.45)
      for (let x = b.x + 16; x < b.x + b.w - 20; x += 26) for (let y = b.y + 34; y < b.y + b.h - 18; y += 24) g.fillRoundedRect(x, y, 12, 10, 3)
    }
    for (const d of this.houses) { const y = d.side === 'bottom' ? d.block.y + d.block.h - 6 : d.block.y - 6; P.rect(d.x - 12, y, 24, 12, C.wood, { r: 3, shadow: false }) }
    for (const s of this.shops) {
      const y = s.side === 'bottom' ? s.block.y + s.block.h - 18 : s.block.y + 6
      for (let i = 0; i < 6; i++) g.fillStyle(i % 2 ? C.white : C.red).fillRect(s.x - 54 + i * 18, y, 18, 12)
      g.fillStyle(C.white, 0.9).fillCircle(s.x, s.y, 22)
      g.lineStyle(4, C.ink).strokeCircle(s.x, s.y, 22)
    }
    this.cityL.commit()
    for (const s of this.shops) s.icon = true
  }

  addCar(i) {
    const horiz = i % 2 === 0
    const lanes = horiz ? CT.rows + 1 : CT.cols + 1
    const lane = Math.floor(Math.random() * lanes)
    const dir = Math.random() < 0.5 ? 1 : -1
    if (horiz) {
      const y = CT.y0 + lane * (BH + CT.road) + CT.road / 2 + dir * 15
      this.cars.push({ horiz, x: CT.x0 + Math.random() * (CT.x1 - CT.x0), y, dir, speed: 110 + Math.random() * 60, col: BLOCK_COLS[i % BLOCK_COLS.length] })
    } else {
      const x = CT.x0 + lane * (BW + CT.road) + CT.road / 2 - dir * 15
      this.cars.push({ horiz, x, y: CT.y0 + Math.random() * (CT.y1 - CT.y0), dir, speed: 100 + Math.random() * 50, col: BLOCK_COLS[(i + 3) % BLOCK_COLS.length] })
    }
  }

  // ---------- orders ----------
  spawnOrder() {
    const free = this.shops.filter(s => !this.orders.some(o => o.shop === s && o.state === 'wait'))
    if (!free.length) return
    const shop = Phaser.Utils.Array.GetRandom(free)
    const to = Phaser.Utils.Array.GetRandom(this.houses.filter(h => Math.hypot(h.x - shop.x, h.y - shop.y) > 300 && !this.orders.some(o => o.to === h)))
    if (!to) return
    let req = null
    for (const q of R.requests) if (!req && Math.random() < q.chance) req = q
    this.orders.push({ shop, to, food: shop.food, state: 'wait', wait: R.orders.wait, time: req?.time ?? R.orders.time, spills: 0, req, holder: null })
    sfx.card()
  }

  // ---------- update ----------
  update(_, deltaMs) {
    const real = Math.min(0.05, deltaMs / 1000)
    if (this.ctl.paused) { this.render(); input.flush(); return }
    const dt = this.fx.time(real)
    this.t += dt
    if (!this.done) {
      this.left -= dt
      this.hud.setClock(clockText(this.left), this.left < 20)
      if (this.left <= 0) return this.end()
      this.spawnT -= dt
      if (this.spawnT <= 0) { this.spawnT = R.orders.every; if (this.orders.filter(o => o.state === 'wait').length < R.orders.max) this.spawnOrder() }
      for (const o of this.orders) {
        if (o.state === 'wait' && (o.wait -= dt) <= 0) o.gone = true
        if (o.state === 'carried') o.time -= dt
      }
      this.orders = this.orders.filter(o => !o.gone)
      for (const p of this.players) this.updateRider(p, dt)
      this.collideRiders()
      this.updateCars(dt)
    }
    this.fx.update(dt)
    this.render()
    input.flush()
  }

  updateRider(p, dt) {
    const s = p.slot
    p.squash = approach(p.squash, 0, 8, dt)
    if (p.hitT > 0) p.hitT -= dt
    let ix = (input.isDown(s, 'right') ? 1 : 0) - (input.isDown(s, 'left') ? 1 : 0)
    let iy = (input.isDown(s, 'down') ? 1 : 0) - (input.isDown(s, 'up') ? 1 : 0)
    const l = Math.hypot(ix, iy)
    if (l) { ix /= l; iy /= l }
    p.boostCool -= dt
    if (input.wasPressed(s, 'action') && p.boostCool <= 0) {
      const d = l ? [ix, iy] : [Math.cos(p.a), Math.sin(p.a)]
      p.vx += d[0] * SC.boost; p.vy += d[1] * SC.boost
      p.boostT = SC.boostTime; p.boostCool = SC.boostCool
      sfx.go()
    }
    if (p.boostT > 0) p.boostT -= dt
    if (l) { p.vx += ix * SC.accel * dt; p.vy += iy * SC.accel * dt }
    const max = SC.speed * (p.boostT > 0 ? 1.8 : 1)
    const sp = Math.hypot(p.vx, p.vy)
    if (sp > max) { p.vx *= max / sp; p.vy *= max / sp }
    if (!l) { const f = Math.exp(-SC.drag * dt); p.vx *= f; p.vy *= f }
    p.x += p.vx * dt
    p.y += p.vy * dt
    if (sp > 20) p.a = Math.atan2(p.vy, p.vx)
    if (p.boostT > 0 && Math.random() < dt * 40) this.fx.burst(p.x - Math.cos(p.a) * 20, p.y - Math.sin(p.a) * 20, { n: 1, color: [C.yellow, C.orange], speed: [20, 60], size: [4, 7], life: [0.2, 0.3] })
    // the city edge and the buildings
    const r = SC.radius
    let hit = 0
    if (p.x < CT.x0 + r) { p.x = CT.x0 + r; hit = Math.abs(p.vx); p.vx = Math.abs(p.vx) * 0.3 }
    if (p.x > CT.x1 - r) { p.x = CT.x1 - r; hit = Math.abs(p.vx); p.vx = -Math.abs(p.vx) * 0.3 }
    if (p.y < CT.y0 + r) { p.y = CT.y0 + r; hit = Math.abs(p.vy); p.vy = Math.abs(p.vy) * 0.3 }
    if (p.y > CT.y1 - r) { p.y = CT.y1 - r; hit = Math.abs(p.vy); p.vy = -Math.abs(p.vy) * 0.3 }
    for (const b of this.blocks) {
      const nx = Phaser.Math.Clamp(p.x, b.x, b.x + b.w), ny = Phaser.Math.Clamp(p.y, b.y, b.y + b.h)
      const dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy)
      if (d < r && d > 0) {
        p.x = nx + dx / d * r; p.y = ny + dy / d * r
        const vn = p.vx * dx / d + p.vy * dy / d
        if (vn < 0) { hit = Math.max(hit, -vn); p.vx -= 1.3 * vn * dx / d; p.vy -= 1.3 * vn * dy / d }
      }
    }
    if (hit > SC.crash) this.crash(p)
    else if (hit > 120) sfx.bump()
    this.pickAndDrop(p)
  }

  crash(p) {
    if (p.hitT > 0) return
    p.hitT = 0.6
    p.squash = 1
    sfx.hit()
    this.fx.shake(120, 0.006)
    if (p.orders.length) {
      for (const o of p.orders) o.spills++
      this.fx.burst(p.x, p.y, { n: 14, color: [C.orange, C.red, C.yellow], speed: [80, 240], size: [4, 8] })
      this.fx.text(p.x, p.y - 40, '국물 쏟음!', S.c.white, 22)
    } else this.fx.burst(p.x, p.y, { n: 8, color: C.white, speed: [60, 160], size: [3, 6] })
  }

  pickAndDrop(p) {
    const sp = Math.hypot(p.vx, p.vy)
    // pick up at a restaurant
    if (p.orders.length < R.orders.carry) {
      for (const o of this.orders) {
        if (o.state !== 'wait' || Math.hypot(o.shop.x - p.x, o.shop.y - p.y) > 34) continue
        o.state = 'carried'
        o.holder = p
        p.orders.push(o)
        sfx.coin()
        this.fx.ring(o.shop.x, o.shop.y, { color: pcol(p.slot), r0: 16, r1: 50 })
        break
      }
    }
    // deliver at the door
    for (const o of [...p.orders]) {
      const d = Math.hypot(o.to.x - p.x, o.to.y - p.y)
      const reach = o.req?.id === 'balcony' ? 16 : 30
      if (d > reach) continue
      if (o.req?.id === 'balcony' && sp > 60) continue
      let stars = 5 - o.spills * R.stars.perSpill - (o.time <= 0 ? 2 : 0)
      let met = false
      if (o.req) {
        met = o.req.id === 'hot' ? o.time > 0 : o.req.id === 'quiet' ? sp < 90 : true
        if (met) stars += o.req.bonus
        else stars -= 1
      }
      stars = Math.max(0, Math.min(5, stars))
      p.orders = p.orders.filter(x => x !== o)
      o.gone = true
      this.orders = this.orders.filter(x => x !== o)
      p.stars += stars
      if (this.solo) this.hud.setScore('team', p.stars)
      else this.hud.setScore(p.slot, p.stars)
      this.fx.text(o.to.x, o.to.y - 40, '★'.repeat(stars) || '…', S.c.accent, 26)
      this.fx.ring(o.to.x, o.to.y, { color: C.yellow, r0: 10, r1: 70, width: 8 })
      this.fx.burst(o.to.x, o.to.y, { n: 12, color: [C.yellow, C.white], shape: 'tri', speed: [80, 220], size: [4, 7] })
      stars >= 4 ? sfx.point() : sfx.coin()
      if (o.req && !met) this.fx.text(o.to.x, o.to.y - 70, '요청 실패', S.c.white, 18)
    }
  }

  collideRiders() {
    if (this.players.length < 2) return
    const [a, b] = this.players
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = SC.radius * 2 + 4
    if (d >= min || d === 0) return
    const ux = dx / d, uy = dy / d
    a.x -= ux * (min - d) / 2; a.y -= uy * (min - d) / 2; b.x += ux * (min - d) / 2; b.y += uy * (min - d) / 2
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy
    if (rel >= 0) return
    const va = a.vx * ux + a.vy * uy, vb = -(b.vx * ux + b.vy * uy)
    a.vx += rel * ux; a.vy += rel * uy; b.vx -= rel * ux; b.vy -= rel * uy
    sfx.bump()
    // whoever rammed harder snatches an order
    if (-rel > R.orders.steal) {
      const [att, vic] = va > vb ? [a, b] : [b, a]
      if (vic.orders.length && att.orders.length < R.orders.carry) {
        const o = vic.orders.shift()
        o.holder = att
        o.spills++
        att.orders.push(o)
        this.fx.text(att.x, att.y - 44, '뺏었다!', S.c[`p${att.slot}`], 26)
        this.fx.burst((a.x + b.x) / 2, (a.y + b.y) / 2, { n: 16, color: [pcol(att.slot), C.yellow, C.white], shape: 'tri', speed: [120, 300], size: [4, 8] })
        this.fx.hitstop(0.06)
        sfx.hit()
      }
      vic.squash = 1
      this.fx.shake(120, 0.006)
    }
  }

  updateCars(dt) {
    for (const c of this.cars) {
      if (c.horiz) { c.x += c.dir * c.speed * dt; if (c.x > CT.x1 + 40) c.x = CT.x0 - 40; if (c.x < CT.x0 - 40) c.x = CT.x1 + 40 } else { c.y += c.dir * c.speed * dt; if (c.y > CT.y1 + 40) c.y = CT.y0 - 40; if (c.y < CT.y0 - 40) c.y = CT.y1 + 40 }
      for (const p of this.players) {
        const hw = c.horiz ? 24 : 13, hh = c.horiz ? 13 : 24
        const nx = Phaser.Math.Clamp(p.x, c.x - hw, c.x + hw), ny = Phaser.Math.Clamp(p.y, c.y - hh, c.y + hh)
        const dx = p.x - nx, dy = p.y - ny, d = Math.hypot(dx, dy)
        if (d < SC.radius && d > 0) {
          p.x = nx + dx / d * SC.radius; p.y = ny + dy / d * SC.radius
          p.vx = dx / d * 320 + (c.horiz ? c.dir * c.speed : 0); p.vy = dy / d * 320 + (c.horiz ? 0 : c.dir * c.speed)
          this.crash(p)
        }
      }
    }
  }

  end() {
    this.done = true
    if (this.solo) {
      const p = this.players[0]
      this.onEnd({ mode: 'team', headline: `별 ${p.stars}개`, scoreLabel: `목표 ${R.soloTarget}개`, players: [{ slot: p.slot, name: p.name, score: p.stars * R.pointsPerStar, points: p.stars * R.pointsPerStar }] })
    } else this.onEnd({ mode: 'versus', players: this.players.map(p => ({ slot: p.slot, name: p.name, score: p.stars, points: p.stars * R.pointsPerStar })) })
  }

  // ---------- drawing ----------
  render() {
    const g = this.g
    const P = this.P
    g.clear()
    for (const t of this.reqText) t.setVisible(false)
    let ti = 0
    // waiting orders above the restaurants
    for (const s of this.shops) {
      const o = this.orders.find(o => o.shop === s && o.state === 'wait')
      this.drawFood(s.food, s.x, s.y, 1, !o)
      if (!o) continue
      const k = o.wait / R.orders.wait
      g.lineStyle(5, k < 0.3 ? C.red : C.green).beginPath().arc(s.x, s.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath()
      const by = s.y + (s.side === 'bottom' ? 44 : -44) + Math.sin(this.t * 4) * 3
      P.circle(s.x, by, 16, C.yellow, { shine: true })
      g.fillStyle(C.ink).fillCircle(s.x, by, 5)
    }
    // destinations of carried orders
    for (const p of this.players) {
      for (const o of p.orders) {
        const pulse = 1 + Math.sin(this.t * 6) * 0.12
        const col = pcol(p.slot)
        g.lineStyle(6, col).strokeCircle(o.to.x, o.to.y, (o.req?.id === 'balcony' ? 16 : 26) * pulse)
        const k = Math.max(0, o.time / (o.req?.time ?? R.orders.time))
        g.lineStyle(5, k < 0.3 ? C.red : C.white).beginPath().arc(o.to.x, o.to.y, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k).strokePath()
        if (o.req && ti < this.reqText.length) this.reqText[ti++].setText(o.req.name).setPosition(o.to.x, o.to.y + (o.to.side === 'bottom' ? 54 : -54)).setVisible(true)
      }
    }
    for (const c of this.cars) {
      const w = c.horiz ? 48 : 26, h = c.horiz ? 26 : 48
      P.rect(c.x - w / 2, c.y - h / 2, w, h, C[c.col], { r: 8, shine: true })
      g.fillStyle(0x9fdcff).fillRect(c.horiz ? c.x + c.dir * 8 - 5 : c.x - 9, c.horiz ? c.y - 9 : c.y + c.dir * 8 - 5, c.horiz ? 10 : 18, c.horiz ? 18 : 10)
    }
    for (const p of this.players) this.drawRider(p)
    // arrows to your next delivery
    for (const p of this.players) {
      const o = p.orders[0]
      if (!o) continue
      const a = Math.atan2(o.to.y - p.y, o.to.x - p.x)
      const x = p.x + Math.cos(a) * 46, y = p.y + Math.sin(a) * 46
      P.poly([{ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14 }, { x: x + Math.cos(a + 2.4) * 12, y: y + Math.sin(a + 2.4) * 12 }, { x: x + Math.cos(a - 2.4) * 12, y: y + Math.sin(a - 2.4) * 12 }], pcol(p.slot), { shadow: false })
    }
    this.fx.draw(g)
  }

  // each food sits on a round white sign, so it reads at a glance
  drawFood(food, x, y, s, dim = false) {
    const P = this.P
    const g = this.g
    P.circle(x, y, 24 * s, C.white, { shadow: false })
    const u = v => v * s
    if (food === 'chicken') {
      // drumstick: meat at the bottom left, bone with two knobs to the top right
      P.stick(x - u(2), y + u(2), x + u(11), y - u(11), u(6), C.white, { shadow: false })
      P.circle(x + u(10), y - u(15), u(4.5), C.white, { shadow: false })
      P.circle(x + u(15), y - u(10), u(4.5), C.white, { shadow: false })
      P.ellipse(x - u(5), y + u(5), u(24), u(20), 0xd9822b, { shadow: false, shine: true })
    } else if (food === 'noodle') {
      // bowl of noodles with chopsticks
      P.stick(x - u(4), y - u(4), x + u(14), y - u(20), u(3.5), C.wood, { shadow: false })
      P.stick(x + u(1), y - u(2), x + u(18), y - u(16), u(3.5), C.wood, { shadow: false })
      P.ellipse(x, y - u(1), u(34), u(10), 0xffd84d, { shadow: false })
      const bowl = []
      for (let k = 0; k <= 10; k++) { const a = Math.PI * k / 10; bowl.push({ x: x + Math.cos(a) * u(18), y: y + u(1) + Math.sin(a) * u(14) }) }
      P.poly(bowl, C.red, { shadow: false, shine: true })
      g.lineStyle(u(2.5), 0xe0a800)
      for (const dx of [-8, 0, 8]) g.lineBetween(x + u(dx) - u(3), y - u(3), x + u(dx) + u(3), y + u(1))
    } else if (food === 'pizza') {
      // a slice pointing down: crust along the top, pepperoni on the cheese
      P.poly([{ x: x - u(15), y: y - u(9) }, { x: x + u(15), y: y - u(9) }, { x, y: y + u(17) }], 0xffd84d, { shadow: false })
      P.stick(x - u(16), y - u(11), x + u(16), y - u(11), u(7), 0xc9813a, { shadow: false })
      g.fillStyle(C.red).fillCircle(x - u(5), y - u(2), u(3.5)).fillCircle(x + u(5), y - u(2), u(3.5)).fillCircle(x, y + u(7), u(3.2))
    } else {
      // 떡꼬치: red rice cakes on a skewer
      P.stick(x - u(15), y + u(15), x + u(15), y - u(15), u(3.5), C.wood, { shadow: false })
      for (const k of [-1, 0, 1]) P.ellipse(x + u(k * 8), y - u(k * 8), u(15), u(11), 0xe53935, { shadow: false, shine: true })
    }
    if (dim) g.fillStyle(0xffffff, 0.35).fillCircle(x, y, 24 * s)
  }

  drawRider(p) {
    const P = this.P
    const g = this.g
    if (p.hitT > 0 && Math.floor(p.hitT * 16) % 2) return
    const ca = Math.cos(p.a), sa = Math.sin(p.a)
    const pt = (u, v) => ({ x: p.x + u * ca - v * sa, y: p.y + u * sa + v * ca })
    const s = 1 + p.squash * 0.12
    g.fillStyle(0x000000, 0.22).fillEllipse(p.x, p.y + 12, 46, 18)
    P.poly([pt(-22 * s, -10), pt(20 * s, -10), pt(26 * s, 0), pt(20 * s, 10), pt(-22 * s, 10)], pcol(p.slot), { shadow: false, shine: true })
    P.poly([pt(-26, -12), pt(-6, -12), pt(-6, 12), pt(-26, 12)], C.white, { shadow: false })
    const head = pt(4, 0)
    P.circle(head.x, head.y, 9, C.white, { shadow: false })
    if (p.slot === 1) g.fillStyle(pcol(p.slot)).fillCircle(head.x, head.y, 4)
    else { const t = [0, 1, 2].map(i => ({ x: head.x + Math.cos(p.a + i * 2.094) * 5, y: head.y + Math.sin(p.a + i * 2.094) * 5 })); g.fillStyle(pcol(p.slot)).fillTriangle(t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y) }
    // carried orders stacked above
    p.orders.forEach((o, i) => this.drawFood(o.food, p.x + (i - (p.orders.length - 1) / 2) * 32, p.y - 40, 0.7))
  }
}
