// Game feel helpers for Phaser scenes: particles, rings, floating numbers, hit-stop and slow motion.
import { worldText } from './skins.js'

const rand = (a, b) => a + Math.random() * (b - a)
const pick = v => (Array.isArray(v) ? rand(v[0], v[1]) : v)

export class Fx {
  constructor(scene, S) {
    this.scene = scene
    this.S = S
    this.parts = []
    this.rings = []
    this.texts = []
    this.stop = 0
    this.slow = 0
    this.slowScale = 1
  }

  /** Scale the frame time: 0 during hit-stop, slower during slow motion. */
  time(dt) {
    if (this.stop > 0) { this.stop -= dt; return 0 }
    if (this.slow > 0) { this.slow -= dt; return dt * this.slowScale }
    return dt
  }

  hitstop(sec) { this.stop = Math.max(this.stop, sec) }
  slowmo(scale, sec) { this.slowScale = scale; this.slow = sec }
  shake(ms, k) { this.scene.cameras.main.shake(ms, k) }

  /** Particles flying out of a point. */
  burst(x, y, o = {}) {
    const n = o.n ?? 12
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? 0) + (o.spread ?? Math.PI * 2) * (n > 1 && o.spread ? i / (n - 1) - 0.5 : Math.random())
      const sp = pick(o.speed ?? [80, 260])
      const life = pick(o.life ?? [0.3, 0.7])
      this.parts.push({
        x, y, vx: Math.cos(a) * sp + (o.vx ?? 0), vy: Math.sin(a) * sp + (o.vy ?? 0),
        life, max: life, size: pick(o.size ?? [4, 9]), color: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color,
        grav: o.grav ?? 0, drag: o.drag ?? 2.5, shape: o.shape ?? 'circle', rot: Math.random() * 6, spin: rand(-8, 8),
        grow: o.grow ?? 0, alpha: o.alpha ?? 1
      })
    }
  }

  ring(x, y, o = {}) {
    this.rings.push({ x, y, r0: o.r0 ?? 10, r1: o.r1 ?? 60, life: o.life ?? 0.35, max: o.life ?? 0.35, width: o.width ?? 6, color: o.color })
  }

  /** A number or word that pops up and floats away, e.g. "+10". */
  text(x, y, str, color, size = 30) {
    const t = this.scene.add.text(x, y, str, worldText(this.S, color, size)).setOrigin(0.5).setDepth(50)
    this.scene.uiCam?.ignore(t) // scenes with a separate UI camera keep world text in the world
    this.texts.push({ t, life: 0.9, y })
  }

  update(dt) {
    for (const p of this.parts) {
      p.life -= dt
      p.vx *= Math.exp(-p.drag * dt)
      p.vy = p.vy * Math.exp(-p.drag * dt) + p.grav * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.spin * dt
      p.size += p.grow * dt
    }
    this.parts = this.parts.filter(p => p.life > 0)
    for (const r of this.rings) r.life -= dt
    this.rings = this.rings.filter(r => r.life > 0)
    for (const t of this.texts) {
      t.life -= dt
      const k = 1 - t.life / 0.9
      t.t.y = t.y - 50 * Math.min(1, k * 2.5)
      t.t.setScale(k < 0.15 ? 0.5 + k / 0.15 * 0.7 : 1.2 - Math.min(0.2, (k - 0.15)))
      t.t.setAlpha(Math.min(1, t.life * 4))
      if (t.life <= 0) t.t.destroy()
    }
    this.texts = this.texts.filter(t => t.life > 0)
  }

  draw(g) {
    for (const p of this.parts) {
      const k = p.life / p.max
      const s = p.size * (p.grow ? 1 : Math.min(1, k * 1.6))
      g.fillStyle(p.color, p.alpha * Math.min(1, k * 2))
      if (p.shape === 'circle') g.fillCircle(p.x, p.y, s)
      else if (p.shape === 'square') {
        const c = Math.cos(p.rot) * s, d = Math.sin(p.rot) * s
        g.fillPoints([{ x: p.x + c, y: p.y + d }, { x: p.x - d, y: p.y + c }, { x: p.x - c, y: p.y - d }, { x: p.x + d, y: p.y - c }], true)
      } else if (p.shape === 'tri') {
        const pts = [0, 1, 2].map(i => ({ x: p.x + Math.cos(p.rot + i * 2.094) * s, y: p.y + Math.sin(p.rot + i * 2.094) * s }))
        g.fillTriangle(pts[0].x, pts[0].y, pts[1].x, pts[1].y, pts[2].x, pts[2].y)
      }
    }
    for (const r of this.rings) {
      const k = 1 - r.life / r.max
      const e = 1 - (1 - k) * (1 - k)
      g.lineStyle(r.width * (1 - k), r.color, 1 - k * 0.6).strokeCircle(r.x, r.y, r.r0 + (r.r1 - r.r0) * e)
    }
  }

  clear() {
    for (const t of this.texts) t.t.destroy()
    this.parts = []
    this.rings = []
    this.texts = []
  }
}

/** Smoothly approach a target (frame-rate independent). */
export const approach = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt)

/**
 * A layer that is drawn once and kept as a picture (a render texture), for things that rarely
 * change, like the ground or the roof. Draw into `g`, then call commit().
 */
export function bakedLayer(scene, W = 1280, H = 720) {
  const g = scene.make.graphics({}, false)
  const rt = scene.add.renderTexture(0, 0, W, H).setOrigin(0)
  return { g, rt, commit() { rt.clear(); rt.draw(g); } }
}
