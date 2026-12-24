// Arcade sound effects and chiptune loops, made in code with Web Audio (no sound files).
let ctx = null
let master = null
let musicGain = null

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(ctx.destination)
    musicGain = ctx.createGain()
    musicGain.gain.value = 0.22
    musicGain.connect(master)
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}
// Browsers only allow sound after the first key press or click.
for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, () => audio(), { capture: true })

function tone({ freq = 440, to = null, dur = 0.12, type = 'square', vol = 0.3, delay = 0, out = null }) {
  const a = audio()
  if (!a) return
  const t = a.currentTime + delay
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(out || master)
  o.start(t)
  o.stop(t + dur + 0.02)
}

let noiseBuf = null
function noise({ dur = 0.2, vol = 0.3, filter = 1200, q = 1, type = 'lowpass', delay = 0, sweep = null }) {
  const a = audio()
  if (!a) return
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const t = a.currentTime + delay
  const src = a.createBufferSource()
  src.buffer = noiseBuf
  const f = a.createBiquadFilter()
  f.type = type
  f.frequency.setValueAtTime(filter, t)
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur)
  f.Q.value = q
  const g = a.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  src.connect(f).connect(g).connect(master)
  src.start(t)
  src.stop(t + dur + 0.02)
}

export const sfx = {
  move: () => tone({ freq: 660, dur: 0.05, vol: 0.12 }),
  select: () => { tone({ freq: 880, dur: 0.07, vol: 0.18 }); tone({ freq: 1320, dur: 0.1, vol: 0.15, delay: 0.06 }) },
  back: () => tone({ freq: 500, to: 300, dur: 0.12, vol: 0.15 }),
  deny: () => { tone({ freq: 180, dur: 0.12, vol: 0.2, type: 'sawtooth' }); tone({ freq: 150, dur: 0.16, vol: 0.2, type: 'sawtooth', delay: 0.1 }) },
  join: () => [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.12, vol: 0.2, delay: i * 0.07 })),
  count: () => tone({ freq: 440, dur: 0.15, vol: 0.25 }),
  go: () => tone({ freq: 880, dur: 0.35, vol: 0.3 }),
  coin: () => { tone({ freq: 988, dur: 0.06, vol: 0.2 }); tone({ freq: 1319, dur: 0.22, vol: 0.2, delay: 0.06 }) },
  hit: () => { noise({ dur: 0.18, vol: 0.4, filter: 900 }); tone({ freq: 160, to: 60, dur: 0.18, vol: 0.3, type: 'triangle' }) },
  bump: () => { noise({ dur: 0.1, vol: 0.25, filter: 600 }); tone({ freq: 120, to: 70, dur: 0.1, vol: 0.25, type: 'triangle' }) },
  shoot: () => tone({ freq: 900, to: 220, dur: 0.1, vol: 0.12 }),
  boom: () => { noise({ dur: 0.5, vol: 0.5, filter: 1500, sweep: 100 }); tone({ freq: 90, to: 30, dur: 0.5, vol: 0.35, type: 'triangle' }) },
  splash: () => noise({ dur: 0.35, vol: 0.3, filter: 3000, sweep: 400, type: 'bandpass', q: 0.7 }),
  stroke: () => { noise({ dur: 0.18, vol: 0.18, filter: 1800, sweep: 500, type: 'bandpass' }) },
  fall: () => tone({ freq: 700, to: 80, dur: 0.7, vol: 0.25, type: 'square' }),
  point: () => [659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.14, vol: 0.22, delay: i * 0.08 })),
  card: () => tone({ freq: 1200, to: 1800, dur: 0.08, vol: 0.12, type: 'triangle' }),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.2, vol: 0.25, delay: i * 0.12 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone({ freq: f, dur: 0.25, vol: 0.22, delay: i * 0.18, type: 'triangle' }))
}

// Continuous hiss for things like a fire extinguisher. Returns { set(on), stop() }.
export function hiss(vol = 0.12) {
  const a = audio()
  if (!a) return { set() {}, stop() {} }
  noise({ dur: 0.01, vol: 0 }) // makes sure noiseBuf exists
  const src = a.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  const f = a.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 2500
  const g = a.createGain()
  g.gain.value = 0
  src.connect(f).connect(g).connect(master)
  src.start()
  return {
    set(on) { g.gain.setTargetAtTime(on ? vol : 0, a.currentTime, 0.03) },
    stop() { try { src.stop() } catch { /* already stopped */ } }
  }
}

// A small looping chiptune: bass + lead, from note strings like 'C4 - E4 G4'.
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }
const freqOf = n => {
  const m = /^([A-G]#?)(\d)$/.exec(n)
  return m ? 440 * 2 ** ((NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12) : null
}

let musicTimer = null
let musicStartAt = null
let musicBpm = 120
/** Beats (quarter notes) since the current song started, read from the audio clock; null before it starts. */
/** Seconds between the audio clock and the speakers (so timing can be judged on what players hear). */
export function audioLatency() {
  return ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0
}
export function musicBeats() {
  if (!ctx || musicStartAt == null || ctx.state !== 'running') return null
  return (ctx.currentTime - musicStartAt) / (60 / musicBpm)
}
export function music(song) {
  stopMusic()
  if (!song) return
  musicBpm = song.bpm
  musicStartAt = null
  const step = 60 / song.bpm / 2 // eighth notes
  const tracks = song.tracks.map(t => ({ ...t, notes: t.notes.trim().split(/\s+/) }))
  const len = Math.max(...tracks.map(t => t.notes.length))
  let i = 0
  let next = 0
  musicTimer = setInterval(() => {
    const a = audio()
    if (!a || a.state !== 'running') return
    if (next < a.currentTime) next = a.currentTime + 0.05
    while (next < a.currentTime + 0.2) {
      if (musicStartAt == null) musicStartAt = next
      for (const t of tracks) {
        const f = freqOf(t.notes[i % t.notes.length])
        if (f) tone({ freq: f, dur: step * (t.len || 0.9), vol: t.vol || 0.2, type: t.type || 'square', out: musicGain, delay: next - a.currentTime })
      }
      i = (i + 1) % len
      next += step
    }
  }, 50)
}
export function stopMusic() {
  clearInterval(musicTimer)
  musicTimer = null
  musicStartAt = null
}
export { tone, noise } // for games that make their own sounds
