// Art style for the game scenes (the menus and HUD keep UI kit F).

// The art style (decided 2026-12-22): 굵은 선 — thick dark outlines, flat saturated colours,
// a light shine on top of objects and a soft shadow below. Reference: JindoBlu's "2 Player Games".
// Every game draws with these colour roles.
export const SKINS = {
  toon: {
    name: '굵은 선',
    outline: 5, depth: 0, radius: 10, rim: 0,
    shadow: { dx: 0, dy: 7, alpha: 0.22, color: '#0b1020' },
    c: {
      bg: '#62c35a', bgDeep: '#4aa845', bgLight: '#86d47c',
      surface: '#ffffff', surfaceDeep: '#d9dee9', ink: '#1f2433', white: '#ffffff',
      p1: '#f0453f', p2: '#2e8cf0', p3: '#25b06a', p4: '#ffc21a',
      accent: '#ffcc1f', danger: '#f0453f',
      water: '#2fb3f2', waterDeep: '#1d93d6', waterLight: '#93dcff',
      leaf: '#3fae4f', leafDeep: '#2c8a3b', rock: '#b9bfd0', wood: '#c9824a', metal: '#e8ecf4',
      sky: ['#7fd3ff', '#c9efff'], hills: ['#a2e38f', '#7fd36a', '#5fb84d'],
      // extra bold background colours (one per game, like the reference)
      blue: '#1f78e8', cyan: '#20b4e8', yellow: '#ffbf1f', orange: '#ff8a2a', pink: '#ff6fa8',
      purple: '#8a5cf0', slate: '#33475e', navy: '#22304a', brown: '#8a5a3c', red: '#f0453f', green: '#62c35a',
      felt: '#37a85a', sand: '#f3d68a', cream: '#fff4dc', grey: '#8a93a8'
    }
  }
}
export const SKIN_IDS = Object.keys(SKINS)

/** The game art style. There is one now; ?skin= is kept for future styles. */
export function currentSkin() {
  const id = 'toon'
  const s = SKINS[id]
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
    if (o.shine) o.shine(shade(color, 0.28), a)
  }

  // shine for rectangles: a lighter band across the top
  function shineRect(o, x, y, w, h, r0) {
    if (!o.shine) return o
    return { ...o, shine: (c, a) => {
      const bh = Math.min(h * 0.38, 26), inset = Math.min(6, w * 0.08)
      g.fillStyle(c, a)
      const r = Math.max(0, Math.min(r0 - inset * 0.5, (w - inset * 2) / 2 - 0.5, bh / 2 - 0.5))
      if (r > 0.5) g.fillRoundedRect(x + inset, y + inset * 0.7, w - inset * 2, bh, r)
      else g.fillRect(x + inset, y + inset * 0.7, w - inset * 2, bh)
    } }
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
      }, color, shineRect(o, x, y, w, h, r0))
    },
    circle(x, y, r, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        g.fillStyle(col, al).fillCircle(x + ox, y + oy, r + gr)
        if (eh) g.fillCircle(x + ox, y + oy + eh, r + gr).fillRect(x + ox - r - gr, y + oy, (r + gr) * 2, eh)
      }, color, o.shine ? { ...o, shine: (c, a) => { g.fillStyle(c, a).fillEllipse(x - r * 0.18, y - r * 0.42, r * 1.1, r * 0.6) } } : o)
    },
    ellipse(x, y, w, h, color, o = {}) {
      layers((ox, oy, gr, eh, col, al) => {
        g.fillStyle(col, al).fillEllipse(x + ox, y + oy, w + gr * 2, h + gr * 2)
        if (eh) g.fillEllipse(x + ox, y + oy + eh, w + gr * 2, h + gr * 2).fillRect(x + ox - w / 2 - gr, y + oy, w + gr * 2, eh)
      }, color, o.shine ? { ...o, shine: (c, a) => { g.fillStyle(c, a).fillEllipse(x - w * 0.1, y - h * 0.22, w * 0.55, h * 0.3) } } : o)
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
      }, color, o.shine ? { ...o, shine: (c, a) => {
        const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length, cy = pts.reduce((s, q) => s + q.y, 0) / pts.length
        const top = Math.min(...pts.map(q => q.y))
        g.fillStyle(c, a).fillPoints(pts.map(q => ({ x: cx + (q.x - cx) * 0.45, y: top + (cy - top) * 0.55 + (q.y - cy) * 0.35 })), true, true)
      } } : o)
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
