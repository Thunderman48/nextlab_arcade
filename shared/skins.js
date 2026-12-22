// Art styles for the game scenes (the menus and HUD keep UI kit F).
// The team picks one on tools/styles/. Until then, ?skin=<id> chooses one and this computer remembers it.
import { local } from './storage.js'

const KEY = 'nextlab.skin'

// Every game draws with these colour roles, so one game looks right in every style.
export const SKINS = {
  flat: {
    name: '카드 테이블',
    outline: 0, depth: 8, radius: 14, rim: 0,
    shadow: { dx: 0, dy: 9, alpha: 0.2, color: '#000000' },
    floaters: true,
    c: {
      bg: '#2aa37f', bgDeep: '#1e8565', bgLight: '#46ba93',
      surface: '#f5efe1', surfaceDeep: '#ddd2b9', ink: '#23323c', white: '#ffffff',
      p1: '#e53a4f', p2: '#2e6fdc', accent: '#ffcf3a', danger: '#e53a4f',
      water: '#33a9cf', waterDeep: '#2389ad', waterLight: '#7fd0ea',
      leaf: '#1e8565', leafDeep: '#176c52', rock: '#ece5d3', wood: '#d0955a', metal: '#f5efe1',
      sky: ['#2aa37f', '#2aa37f'], hills: ['#34ac87', '#27996f', '#1e8565']
    }
  },
  sunset: {
    name: '노을 풍경',
    outline: 0, depth: 6, radius: 10, rim: 0,
    shadow: { dx: 0, dy: 8, alpha: 0.2, color: '#2a1d45' },
    c: {
      bg: '#9b5f97', bgDeep: '#6f4380', bgLight: '#bf78a5',
      surface: '#fde7d6', surfaceDeep: '#e9b9b0', ink: '#33264f', white: '#fff6ee',
      p1: '#ff4f63', p2: '#3c78ee', accent: '#ffd166', danger: '#ff4f63',
      water: '#5d74cf', waterDeep: '#4558ad', waterLight: '#9eaef0',
      leaf: '#4a3473', leafDeep: '#33264f', rock: '#f4c3c8', wood: '#e89a6a', metal: '#fde7d6',
      sky: ['#f9d6a8', '#e98aa6'], hills: ['#d98ab0', '#b06a9e', '#7d4f8f', '#4a3473']
    }
  },
  paper: {
    name: '종이 공작',
    outline: 0, depth: 0, radius: 16, rim: 5,
    shadow: { dx: 3, dy: 7, alpha: 0.13, color: '#3a2a1a', soft: true },
    c: {
      bg: '#efe3c8', bgDeep: '#dccaa4', bgLight: '#f7efdc',
      surface: '#ffffff', surfaceDeep: '#e9e0cf', ink: '#5a4636', white: '#ffffff',
      p1: '#f0645a', p2: '#4a8ae0', accent: '#f7c548', danger: '#f0645a',
      water: '#9ad4ea', waterDeep: '#74bcd8', waterLight: '#cdeef8',
      leaf: '#9fd18b', leafDeep: '#7cb868', rock: '#d8cfc0', wood: '#e3b27e', metal: '#ffffff',
      sky: ['#f7efdc', '#efe3c8'], hills: ['#e6d6b4', '#d9c69c', '#c9b385']
    }
  },
  toon: {
    name: '굵은 선',
    outline: 5, depth: 0, radius: 8, rim: 0,
    shadow: { dx: 7, dy: 7, alpha: 0.85, color: '#1d1d2c' },
    c: {
      bg: '#7fd36a', bgDeep: '#5fb84d', bgLight: '#a2e38f',
      surface: '#ffffff', surfaceDeep: '#d7dbe6', ink: '#1d1d2c', white: '#ffffff',
      p1: '#ff3d3d', p2: '#2f74ff', accent: '#ffd21f', danger: '#ff3d3d',
      water: '#3cb9ff', waterDeep: '#1f98e0', waterLight: '#9fe0ff',
      leaf: '#3fae4f', leafDeep: '#2c8a3b', rock: '#c3c6d6', wood: '#ff9f45', metal: '#ffffff',
      sky: ['#8fdcff', '#d2f2ff'], hills: ['#a2e38f', '#7fd36a', '#5fb84d']
    }
  }
}
export const SKIN_IDS = Object.keys(SKINS)

/** The style this page uses: ?skin= first (and remember it), then the remembered one, then 'flat'. */
export function currentSkin() {
  let id = new URLSearchParams(location.search).get('skin')
  if (id && SKINS[id]) local.set(KEY, id)
  else id = local.get(KEY, 'flat')
  if (!SKINS[id]) id = 'flat'
  const s = SKINS[id]
  // colours as numbers for Phaser
  const n = {}
  for (const [k, v] of Object.entries(s.c)) n[k] = Array.isArray(v) ? v.map(hex) : hex(v)
  return { id, ...s, n }
}

export const hex = s => parseInt(s.replace('#', ''), 16)

/** Darken (k < 0) or lighten (k > 0) a colour number. */
export function shade(c, k) {
  const f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255)
}
export const mix = (a, b, t) => {
  const f = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (f(16) << 16) | (f(8) << 8) | f(0)
}

/**
 * Drawing helpers for a Phaser Graphics object in the current style.
 * Each shape is drawn as: shadow → white rim (paper) → outline (toon) → thickness edge → face.
 * Options: { depth, r (corner), shadow: false, outline: false, alpha, edge (edge colour) }.
 */
export function painter(g, S) {
  const sh = S.shadow
  const shColor = hex(sh.color)
  const ink = S.n.ink

  function layers(shape, color, o) {
    const d = o.depth ?? S.depth
    const a = o.alpha ?? 1
    if (o.shadow !== false && sh) {
      if (sh.soft) shape(sh.dx * 0.5, sh.dy * 0.5 + d, 4, 0, shColor, sh.alpha * a * 0.7)
      shape(sh.dx, sh.dy + d, 0, 0, shColor, sh.alpha * a)
    }
    if (S.rim && o.rim !== false) shape(0, 0, S.rim, d, S.n.white, a)
    if (S.outline && o.outline !== false) shape(0, 0, S.outline, d, ink, a)
    if (d) shape(0, d, 0, 0, o.edge ?? shade(color, -0.28), a)
    shape(0, 0, 0, 0, color, a)
  }

  return {
    g, S,
    rect(x, y, w, h, color, o = {}) {
      const r0 = o.r ?? S.radius
      layers((ox, oy, gr, eh, col, al) => {
        const W = w + gr * 2, H = h + gr * 2 + eh
        const r = Math.max(0, Math.min(r0 + gr, W / 2 - 0.5, H / 2 - 0.5))
        g.fillStyle(col, al)
        if (r > 0.5) g.fillRoundedRect(x - gr + ox, y - gr + oy, W, H, r)
        else g.fillRect(x - gr + ox, y - gr + oy, W, H)
      }, color, o)
    },
    circle(x, y, r, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        g.fillStyle(col, al).fillCircle(x + ox, y + oy, r + gr)
        if (eh) g.fillCircle(x + ox, y + oy + eh, r + gr).fillRect(x + ox - r - gr, y + oy, (r + gr) * 2, eh)
      }, color, o)
    },
    ellipse(x, y, w, h, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        g.fillStyle(col, al).fillEllipse(x + ox, y + oy, w + gr * 2, h + gr * 2)
        if (eh) g.fillEllipse(x + ox, y + oy + eh, w + gr * 2, h + gr * 2).fillRect(x + ox - w / 2 - gr, y + oy, w + gr * 2, eh)
      }, color, o)
    },
    poly(pts, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        g.fillStyle(col, al)
        for (let k = 0; k <= eh; k += eh ? Math.max(1, eh / 3) : 1) {
          const p = pts.map(q => ({ x: q.x + ox, y: q.y + oy + k }))
          if (gr) {
            g.lineStyle(gr * 2, col, al).strokePoints(p, true, true)
            for (const q of p) g.fillCircle(q.x, q.y, gr)
          }
          g.fillPoints(p, true, true)
          if (!eh) break
        }
      }, color, o)
    },
    /** A thick rounded line, e.g. an oar or a gun barrel. */
    stick(x1, y1, x2, y2, width, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        const w = width + gr * 2
        g.lineStyle(w, col, al).lineBetween(x1 + ox, y1 + oy, x2 + ox, y2 + oy)
        g.fillStyle(col, al).fillCircle(x1 + ox, y1 + oy, w / 2).fillCircle(x2 + ox, y2 + oy, w / 2)
        if (eh) {
          g.lineStyle(w, col, al).lineBetween(x1 + ox, y1 + oy + eh, x2 + ox, y2 + oy + eh)
          g.fillCircle(x1 + ox, y1 + oy + eh, w / 2).fillCircle(x2 + ox, y2 + oy + eh, w / 2)
        }
      }, color, { depth: 0, ...o })
    },
    /** A player's shape: 1P circle, 2P triangle (pointing `ang`, default up). */
    token(slot, x, y, r, color, o = {}) {
      if (slot === 1) return this.circle(x, y, r, color, o)
      const a = o.ang ?? -Math.PI / 2
      const pts = [0, 1, 2].map(i => ({ x: x + Math.cos(a + i * 2.094) * r * 1.3, y: y + Math.sin(a + i * 2.094) * r * 1.3 }))
      return this.poly(pts, color, o)
    }
  }
}

/** Text style for numbers drawn in the game world. */
export const worldText = (S, color, size = 30) => ({
  fontFamily: 'Black Han Sans', fontSize: `${size}px`, color,
  stroke: S.c.ink, strokeThickness: Math.round(size / 5)
})

/**
 * Side-view backdrop: sky and rolling hills in the style's colours.
 * Draw once into a Graphics object at the back of the scene.
 */
export function drawBackdrop(g, S, W = 1280, H = 720, seed = 1) {
  const [top, bottom] = S.n.sky
  g.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(0, 0, W, H)
  if (S.id === 'sunset') g.fillStyle(0xfff1d6, 0.9).fillCircle(W * 0.68, H * 0.52, 120)
  const hills = S.n.hills
  hills.forEach((col, i) => {
    const base = H * (0.42 + i * 0.13)
    const pts = [{ x: 0, y: H }]
    const peaky = S.id === 'sunset'
    for (let x = 0; x <= W; x += peaky ? 80 : 20) {
      const k = x / W
      const y = peaky
        ? base - Math.abs(Math.sin(k * 7 + i * 2.1 + seed)) * (70 - i * 10) - ((x / 80 + i) % 2) * 20
        : base - Math.sin(k * 5 + i * 1.7 + seed) * (34 - i * 6) - Math.sin(k * 13 + i) * 10
      pts.push({ x, y })
    }
    pts.push({ x: W, y: H })
    if (S.outline) { g.lineStyle(S.outline, S.n.ink).strokePoints(pts.slice(1, -1), false) }
    if (S.rim) { g.lineStyle(S.rim * 2, S.n.white).strokePoints(pts.slice(1, -1), false) }
    g.fillStyle(col).fillPoints(pts, true)
  })
  if (S.id === 'sunset') {
    // pine trees on the nearest ridge
    g.fillStyle(S.n.leafDeep)
    for (let x = 10; x < W; x += 37) {
      const h = 40 + ((x * 7) % 50)
      const y = H * 0.86 + ((x * 13) % 20)
      g.fillTriangle(x, y - h, x - 12, y, x + 12, y)
    }
  }
  if (S.id === 'toon') {
    for (const [cx, cy, s] of [[200, 110, 1], [760, 80, 1.3], [1110, 150, 0.9]]) {
      const blobs = [[-40, 8, 30], [0, 0, 40], [40, 8, 30]]
      g.fillStyle(S.n.ink)
      for (const [dx, dy, r] of blobs) g.fillCircle(cx + dx * s, cy + dy * s, r * s + 5)
      g.fillStyle(0xffffff)
      for (const [dx, dy, r] of blobs) g.fillCircle(cx + dx * s, cy + dy * s, r * s)
    }
  }
}

/** Faint shapes drifting up the screen (only in styles that have them). */
export class Floaters {
  constructor(S, n = 18, W = 1280, H = 720) {
    this.S = S
    this.W = W
    this.H = H
    this.list = S.floaters ? Array.from({ length: n }, (_, i) => ({
      x: Math.random() * W, y: Math.random() * H, s: 8 + Math.random() * 14,
      v: 10 + Math.random() * 18, kind: i % 3, rot: Math.random() * 6, spin: (Math.random() - 0.5)
    })) : []
  }

  draw(g, dt, color) {
    for (const f of this.list) {
      f.y -= f.v * dt
      f.rot += f.spin * dt
      if (f.y < -30) { f.y = this.H + 30; f.x = Math.random() * this.W }
      g.fillStyle(color, 0.35)
      if (f.kind === 0) g.fillCircle(f.x, f.y, f.s * 0.6)
      else {
        const n = f.kind === 1 ? 3 : 4
        const pts = Array.from({ length: n }, (_, i) => ({ x: f.x + Math.cos(f.rot + i * Math.PI * 2 / n) * f.s * 0.8, y: f.y + Math.sin(f.rot + i * Math.PI * 2 / n) * f.s * 0.8 }))
        g.fillPoints(pts, true)
      }
    }
  }
}
