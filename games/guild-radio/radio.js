// The radio screen: sees the whole floor that the explorers can't, and shows it on the second monitor.
import { currentSkin } from '../../shared/skins.js'

const S = currentSkin()
const c = S.c
const cv = document.getElementById('c')
const g = cv.getContext('2d')
const chan = new BroadcastChannel('nextlab-guild-radio')
let floor = null, state = null, ended = null, pings = []
const LETTERS = 'ABCDEFGH'

chan.onmessage = e => {
  const m = e.data
  if (m.type === 'hello') chan.postMessage({ type: 'radio-here' })
  if (m.type === 'floor') { floor = m; ended = null }
  if (m.type === 'state') {
    state = m
    for (const p of m.players) if (p.ping && !pings.some(q => q.slot === p.slot && performance.now() - q.at < 1500)) pings.push({ slot: p.slot, x: p.x, y: p.y, at: performance.now() })
  }
  if (m.type === 'end') { ended = { won: m.won, at: performance.now() } }
}
chan.postMessage({ type: 'radio-here' })

const pc = slot => (slot === 1 ? c.p1 : c.p2)
function rr(x, y, w, h, r, fill, stroke = c.ink, lw = 4) {
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill()
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke() }
}
function circle(x, y, r, fill, stroke = c.ink, lw = 4) {
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill()
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.stroke() }
}
function text(str, x, y, size, color = '#fff', align = 'center') {
  g.font = `${size}px "Black Han Sans"`; g.textAlign = align; g.textBaseline = 'middle'
  g.lineWidth = 6; g.strokeStyle = c.ink; g.strokeText(str, x, y); g.fillStyle = color; g.fillText(str, x, y)
}

function draw() {
  const now = performance.now()
  g.fillStyle = '#0e1530'; g.fillRect(0, 0, 1280, 720)
  if (!floor || (ended && now - ended.at > 6000)) {
    floor = ended ? null : floor
    // waiting for a game
    const pulse = 1 + Math.sin(now / 300) * 0.05
    circle(640, 300, 70 * pulse, c.yellow)
    rr(600, 240, 80, 120, 16, c.slate)
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(640, 210, 40 + i * 26, Math.PI * 1.2, Math.PI * 1.8); g.lineWidth = 8; g.strokeStyle = c.white; g.globalAlpha = (Math.sin(now / 300 - i) + 1) / 2; g.stroke(); g.globalAlpha = 1 }
    text('무전 대기 중', 640, 470, 56, c.yellow)
    return requestAnimationFrame(draw)
  }
  const T = floor.tile, H = floor.tiles.length, W = floor.tiles[0].length
  const k = Math.min(1180 / (W * T), 560 / (H * T))
  const ox = (1280 - W * T * k) / 2, oy = 128 + (560 - H * T * k) / 2
  const X = x => ox + x * k, Y = y => oy + y * k
  const [RW, RH] = floor.room
  // floor and walls
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wall = floor.tiles[y][x] === '#'
    g.fillStyle = wall ? '#2a2f45' : ((x + y) % 2 ? '#7d86a8' : '#8a93b5')
    g.fillRect(X(x * T), Y(y * T), T * k + 0.5, T * k + 0.5)
  }
  // room coordinates, the same names the explorers see
  for (let i = 0; i < floor.cols; i++) text(LETTERS[i], X((i * RW + RW / 2) * T), oy - 22, 30, c.yellow)
  for (let j = 0; j < floor.rows; j++) text(`${j + 1}`, ox - 22, Y((j * RH + RH / 2) * T), 30, c.yellow)
  if (state) {
    for (const [x, y] of floor.traps) { const sprung = state.sprung.some(s => s[0] === x && s[1] === y); g.lineWidth = 6; g.strokeStyle = sprung ? c.white : c.red; const s = T * k * 0.32; g.beginPath(); g.moveTo(X(x) - s, Y(y) - s); g.lineTo(X(x) + s, Y(y) + s); g.moveTo(X(x) + s, Y(y) - s); g.lineTo(X(x) - s, Y(y) + s); g.stroke() }
    for (const [x, y] of state.chests) rr(X(x) - 12, Y(y) - 9, 24, 18, 4, c.wood)
    if (!state.key.got) circle(X(state.key.x), Y(state.key.y), 11, c.yellow)
    rr(X(state.door.x) - 14, Y(state.door.y) - 18, 28, 36, 6, state.door.open ? c.green : c.brown)
    for (const [x, y] of state.ghosts) circle(X(x), Y(y), 13, '#e9e4ff')
    for (const q of pings) { const t = (now - q.at) / 1500; if (t > 1) continue; g.beginPath(); g.arc(X(q.x), Y(q.y), 14 + t * 60, 0, Math.PI * 2); g.lineWidth = 6; g.strokeStyle = pc(q.slot); g.globalAlpha = 1 - t; g.stroke(); g.globalAlpha = 1 }
    pings = pings.filter(q => now - q.at < 1500)
    for (const p of state.players) {
      const x = X(p.x), y = Y(p.y)
      if (p.flare) { g.beginPath(); g.arc(x, y, 60, 0, Math.PI * 2); g.fillStyle = 'rgba(255,204,31,0.25)'; g.fill() }
      if (p.slot === 1) circle(x, y, 11, pc(1))
      else { g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 12, y + 9); g.lineTo(x - 12, y + 9); g.closePath(); g.fillStyle = pc(2); g.fill(); g.lineWidth = 4; g.strokeStyle = c.ink; g.stroke() }
      // the way they face, so "your left" makes sense
      g.lineWidth = 4; g.strokeStyle = c.yellow; g.beginPath(); g.moveTo(x + p.face[0] * 14, y + p.face[1] * 14); g.lineTo(x + p.face[0] * 26, y + p.face[1] * 26); g.stroke()
    }
    // top bar: floor, time, hearts
    rr(470, 22, 340, 64, 10, c.navy, null)
    text(`${state.floor}층`, 530, 54, 34, c.white)
    const t = Math.max(0, Math.ceil(state.time))
    text(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 650, 54, 40, t < 20 ? c.red : c.yellow)
    for (let i = 0; i < state.hearts; i++) circle(740 + i * 14, 54, 6, c.red, null)
  }
  if (ended) text(ended.won ? '탈출!' : '실패…', 640, 360, 90, c.yellow)
  requestAnimationFrame(draw)
}
document.fonts.ready.then(draw)
