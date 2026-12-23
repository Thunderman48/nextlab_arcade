// A tiny Supabase REST client for the leaderboard (no library: plain fetch, short timeouts).
import { SUPABASE_URL, SUPABASE_KEY } from './cloud-config.js'

const base = SUPABASE_URL.replace(/\/+$/, '')

function headers() {
  const h = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }
  // older "anon" keys are JWTs and also go in Authorization; new publishable keys only in apikey
  if (SUPABASE_KEY.startsWith('eyJ')) h.Authorization = `Bearer ${SUPABASE_KEY}`
  return h
}

async function call(path, opts = {}) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 6000)
  try {
    const r = await fetch(`${base}/rest/v1/${path}`, { ...opts, headers: { ...headers(), ...opts.headers }, signal: ctrl.signal })
    if (!r.ok) throw new Error(`supabase ${r.status}`)
    const text = await r.text()
    return text ? JSON.parse(text) : null
  } finally {
    clearTimeout(timer)
  }
}

export const cloud = {
  enabled: Boolean(base && SUPABASE_KEY),
  /** rows: [{ name, points, game }] */
  addScores: rows => call('scores', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) }),
  /** [{ name, points }], best first */
  board: () => call('leaderboard?select=name,points&order=points.desc&limit=100')
}
