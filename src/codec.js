// A run is a list of [input bits, ticks held]. Its text form is short enough
// to live in the hash of a link: version, then one "bits + base36 ticks" per
// change of input. Digits 0-7 are the bits, letters a-z and "-" carry ticks.
import { PHYSICS_VERSION, createState, step } from './sim.js'

const DIGITS = 'abcdefghijklmnopqrstuvwxyz'
export const MAX_TICKS = 120 * 600 // ten minutes

export function record(run, input) {
  const last = run[run.length - 1]
  if (last && last[0] === input) last[1]++
  else run.push([input, 1])
}

export function encodeRun(run) {
  let out = `v${PHYSICS_VERSION}`
  for (const [bits, ticks] of run) {
    let n = ticks
    let text = ''
    do {
      text = DIGITS[n % 26] + text
      n = Math.floor(n / 26)
    } while (n > 0)
    out += bits + text
  }
  return out
}

/** Returns null for anything malformed, too long, or from other physics. */
export function decodeRun(text) {
  if (typeof text !== 'string' || !/^v\d+(?:[0-7][a-z]{1,4})+$/.test(text)) return null
  const head = `v${PHYSICS_VERSION}`
  // The version is one digit and is followed by the first chunk's bits.
  if (!text.startsWith(head)) return null
  const run = []
  let total = 0
  for (const chunk of text.slice(head.length).match(/[0-7][a-z]+/g) ?? []) {
    let n = 0
    for (const c of chunk.slice(1)) n = n * 26 + DIGITS.indexOf(c)
    if (n === 0) return null
    total += n
    run.push([+chunk[0], n])
  }
  return run.length && total <= MAX_TICKS ? run : null
}

/** Reads a run one tick at a time. */
export function createPlayer(run) {
  let i = 0
  let left = run.length ? run[0][1] : 0
  return () => {
    while (left === 0 && i < run.length) {
      i++
      left = i < run.length ? run[i][1] : 0
    }
    if (i >= run.length) return 0
    left--
    return run[i][0]
  }
}

/** Plays a run to its end and returns the final state. */
export function replay(level, run) {
  const s = createState(level)
  for (const [bits, ticks] of run) {
    for (let i = 0; i < ticks && !s.dead && !s.won; i++) step(level, s, bits)
  }
  return s
}
