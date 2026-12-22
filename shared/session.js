// Who is playing right now, kept while moving from the arcade page to a game page.
// sessionStorage is per browser tab and is cleared when the arcade returns to its start screen.
import { session } from './storage.js'

const KEY = 'nextlab.players'

/** [{ slot: 1, name: '김치전' }, ...] */
export const getPlayers = () => session.get(KEY, []).filter(p => p && p.name)
export const getName = slot => getPlayers().find(p => p.slot === slot)?.name || null

export function setPlayer(slot, name) {
  const list = getPlayers().filter(p => p.slot !== slot)
  if (name) list.push({ slot, name })
  session.set(KEY, list.sort((a, b) => a.slot - b.slot))
}

export const clearPlayers = () => session.remove(KEY)
