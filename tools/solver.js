// Breadth-first search over the real simulation. It finds the runs of
// "Newton", the in-game rival, and proves that every level can be finished.
import { createState, step, PHYSICS, LEFT, RIGHT, JUMP } from '../src/sim.js'

const ACTIONS = [RIGHT, LEFT, 0, RIGHT | JUMP, LEFT | JUMP, JUMP]

/**
 * @param hold  ticks between two decisions: 24 is 200 ms, a relaxed human pace
 * @returns {{ticks:number, run:number[][], states:number}|null}
 */
export function solve(level, { hold = 24, physics = PHYSICS, maxStates = 400000 } = {}) {
  const seen = new Set()
  const key = (s) => [
    Math.round(s.x * 2), Math.round(s.y * 2), Math.round(s.vx / 4), Math.round(s.vy / 5),
    s.g, s.coyote > 0 ? 1 : 0, s.held ? 1 : 0, s.lock,
  ].join()
  let front = [{ s: createState(level), parent: null, a: 0, n: 0 }]
  while (front.length && seen.size < maxStates) {
    const next = []
    let best = null
    for (const node of front) {
      for (const a of ACTIONS) {
        const s = { ...node.s }
        let n = 0
        while (n < hold && !s.dead && !s.won) {
          step(level, s, a, null, physics)
          n++
        }
        if (s.dead) continue
        const child = { s, parent: node, a, n }
        if (s.won) {
          if (!best || s.tick < best.s.tick) best = child
          continue
        }
        const k = key(s)
        if (seen.has(k)) continue
        seen.add(k)
        next.push(child)
      }
    }
    if (best) {
      const run = []
      for (let c = best; c.parent; c = c.parent) {
        if (run[0]?.[0] === c.a) run[0][1] += c.n
        else run.unshift([c.a, c.n])
      }
      return { ticks: best.s.tick, run, states: seen.size }
    }
    front = next
  }
  return null
}
