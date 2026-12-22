// A closed race track: a smooth centre line with a width. Used by top-down racing games.
// Points are the corners of the loop; the line through them is smoothed (Catmull-Rom).

export class Track {
  constructor(points, width, perSeg = 12) {
    this.width = width
    const n = points.length
    const P = i => points[(i + n) % n]
    const pts = []
    for (let i = 0; i < n; i++) {
      const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
      for (let k = 0; k < perSeg; k++) {
        const t = k / perSeg, t2 = t * t, t3 = t2 * t
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
        pts.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) })
      }
    }
    this.pts = pts
    this.cum = [0]
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      this.cum.push(this.cum[i] + Math.hypot(b.x - a.x, b.y - a.y))
    }
    this.length = this.cum[pts.length]
  }

  /** The closest point on the centre line: arc length s, distance, and the unit normal pointing at (x, y). */
  nearest(x, y) {
    const pts = this.pts
    let best = null
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length]
      const dx = b.x - a.x, dy = b.y - a.y
      const len2 = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2))
      const px = a.x + dx * t, py = a.y + dy * t
      const d2 = (x - px) ** 2 + (y - py) ** 2
      if (!best || d2 < best.d2) best = { i, t, px, py, d2, dx, dy }
    }
    const d = Math.sqrt(best.d2)
    const len = Math.hypot(best.dx, best.dy) || 1
    const tx = best.dx / len, ty = best.dy / len
    // side: + is to the left of the direction of travel
    const side = Math.sign((x - best.px) * -ty + (y - best.py) * tx) || 1
    return {
      s: this.cum[best.i] + best.t * len, dist: d, px: best.px, py: best.py, tx, ty,
      nx: d ? (x - best.px) / d : -ty, ny: d ? (y - best.py) / d : tx, side
    }
  }

  /** Point and direction at arc length s, moved `off` to the left of the direction of travel. */
  at(s, off = 0) {
    const L = this.length
    s = ((s % L) + L) % L
    let lo = 0, hi = this.pts.length
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] <= s) lo = m; else hi = m }
    const a = this.pts[lo], b = this.pts[(lo + 1) % this.pts.length]
    const seg = this.cum[lo + 1] - this.cum[lo] || 1
    const t = (s - this.cum[lo]) / seg
    const tx = (b.x - a.x) / seg, ty = (b.y - a.y) / seg
    return { x: a.x + (b.x - a.x) * t - ty * off, y: a.y + (b.y - a.y) * t + tx * off, tx, ty, angle: Math.atan2(ty, tx) }
  }

  /** Scale and move the corner points so the whole road (edges included) fits inside a box. */
  static fit(points, width, box = { x0: 50, y0: 118, x1: 1230, y1: 705 }) {
    let pts = points.map(p => [...p])
    for (let pass = 0; pass < 3; pass++) {
      const t = new Track(pts, width)
      const half = width / 2 + 14
      const xs = t.pts.map(p => p.x), ys = t.pts.map(p => p.y)
      const minX = Math.min(...xs) - half, maxX = Math.max(...xs) + half, minY = Math.min(...ys) - half, maxY = Math.max(...ys) + half
      const k = Math.min((box.x1 - box.x0) / (maxX - minX), (box.y1 - box.y0) / (maxY - minY), 1.2)
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2
      const bx = (box.x0 + box.x1) / 2, by = (box.y0 + box.y1) / 2
      // only the centre line is scaled; the road keeps its width
      pts = pts.map(([x, y]) => [bx + (x - cx) * k + (k < 1 ? 0 : 0), by + (y - cy) * k])
      if (Math.abs(k - 1) < 0.01) break
    }
    return pts
  }

  /** Signed change in arc length, wrapped to the shorter way round. */
  delta(s0, s1) {
    const L = this.length
    let d = s1 - s0
    if (d > L / 2) d -= L
    if (d < -L / 2) d += L
    return d
  }

  /** Outline of the track edge at offset `off` from the centre (positive: left side). */
  edge(off) {
    return this.pts.map((_, i) => {
      const s = this.cum[i]
      const p = this.at(s, off)
      return { x: p.x, y: p.y }
    })
  }

  /** Draw the road: outline, surface, and a dashed centre line. */
  draw(g, { road, edge, line, ink, outline = 5, extra = 0, kerb = null }) {
    const w = this.width / 2
    const strip = (half, color) => {
      // a thick polyline drawn as quads plus round joints keeps the width even around bends
      g.fillStyle(color)
      const pts = this.pts
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length]
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
        const nx = -dy / len * half, ny = dx / len * half
        g.fillPoints([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }], true)
        g.fillCircle(a.x, a.y, half)
      }
    }
    if (outline) strip(w + extra + outline, ink)
    if (extra) strip(w + extra, edge)
    if (extra && kerb) {
      // red-and-white kerbs: red dashes on the edge strip, drawn before the road covers the middle
      g.lineStyle(extra * 2 + 4, kerb)
      for (let s = 0; s < this.length; s += 40) {
        for (const side of [-1, 1]) {
          const a = this.at(s, side * (w + extra / 2)), b = this.at(s + 20, side * (w + extra / 2))
          g.lineBetween(a.x, a.y, b.x, b.y)
        }
      }
    }
    strip(w, road)
    if (line) {
      g.lineStyle(4, line, 0.8)
      for (let s = 0; s < this.length; s += 44) {
        const a = this.at(s), b = this.at(s + 20)
        g.lineBetween(a.x, a.y, b.x, b.y)
      }
    }
  }
}
