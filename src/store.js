// Everything the browser remembers.
//
// The first edition of the game left `game_scores`, `pb`, `countLvls`,
// `current_level` and `timer` in localStorage. Its levels and its speed were
// different, so those times cannot be compared with the new ones: they are
// kept untouched and shown apart.
import { PHYSICS_VERSION } from './sim.js'
import { decodeRun } from './codec.js'

const KEY = 'newton.v1'

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key))
  } catch {
    return null
  }
}

export function openStore(storage) {
  const saved = readJson(storage, KEY)
  const data = { best: {}, muted: false, lang: null, last: null, physics: PHYSICS_VERSION }
  if (saved && typeof saved === 'object') {
    data.muted = saved.muted === true
    if (saved.lang === 'fr' || saved.lang === 'en') data.lang = saved.lang
    if (typeof saved.last === 'string') data.last = saved.last
    for (const [id, b] of Object.entries(saved.best ?? {})) {
      if (!Number.isInteger(b?.ticks) || b.ticks <= 0) continue
      // A time stays valid after a physics change; its ghost does not.
      data.best[id] = { ticks: b.ticks, run: decodeRun(b.run) ? b.run : null }
    }
  }
  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(data))
    } catch {
      // Private browsing or full storage: play on without saving.
    }
  }
  return {
    data,
    save,
    /** @returns {number|null} previous best when `ticks` beats it, or 0 for a first time */
    submit(id, ticks, run) {
      const before = data.best[id]
      if (before && before.ticks <= ticks) return null
      data.best[id] = { ticks, run }
      save()
      return before ? before.ticks : 0
    },
  }
}

/** Times of the first edition, in milliseconds, best first. */
export function classicScores(storage) {
  const list = readJson(storage, 'game_scores')
  const scores = (Array.isArray(list) ? list : []).filter((t) => Number.isFinite(t) && t > 0)
  let pb = NaN
  try {
    pb = parseInt(storage.getItem('pb'))
  } catch {
    // storage blocked
  }
  // The very first versions only saved `pb`.
  if (pb > 0 && !scores.includes(pb)) scores.push(pb)
  return scores.sort((a, b) => a - b).slice(0, 10)
}

/** Memory-only stand-in for when localStorage is blocked. */
export function safeStorage() {
  try {
    const s = window.localStorage
    s.getItem(KEY)
    return s
  } catch {
    const map = new Map()
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }
  }
}
