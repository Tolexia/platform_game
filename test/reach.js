// Upper bound on where the ball can go. It ignores finesse and only errs on
// the generous side: a cell it leaves out is truly out of reach.
import { W, H, PHYSICS as P, isSolid } from '../src/sim.js'

const FORGIVENESS = P.run * (P.coyote + 1) / 120

/** Exit reachable by a ball that crosses walls only through empty cells? */
export function connected(level) {
  const seen = flood(level, [[Math.floor(level.start.x), Math.floor(level.start.y)]], () => true)
  return seen.has(level.exit.y * W + level.exit.x)
}

/** Exit reachable with gravity always pointing down? Portals still work. */
export function reachableWithoutFields(level) {
  const seen = new Set()
  const stands = new Set()
  const queue = []
  const visit = (cells) => {
    for (const c of cells) {
      seen.add(c)
      const x = c % W
      const y = (c - x) / W
      if (!stands.has(c) && isSolid(level, x, y + 1)) {
        stands.add(c)
        queue.push({ x: x + 0.5, spread: 0.5, y: y + 0.6, up: P.jump, run: P.run, extra: FORGIVENESS, cx: x, cy: y })
      }
    }
  }
  const s = level.start
  visit([Math.floor(s.y) * W + Math.floor(s.x)])
  const usedPortals = new Set()
  for (;;) {
    while (queue.length) {
      const from = queue.pop()
      const peak = (from.up * from.up) / (2 * P.gravity)
      visit(flood(level, [[from.cx, from.cy]], (x, y) => {
        const rise = Math.max(from.y - (y + 1), -40) // easiest point of the cell
        if (rise >= peak) return false
        const time = (from.up + Math.sqrt(from.up * from.up - 2 * P.gravity * rise)) / P.gravity
        const gap = Math.max(0, Math.abs(x + 0.5 - from.x) - 0.5 - from.spread)
        return gap <= from.run * time + from.extra
      }))
    }
    for (const [i, p] of level.portals.entries()) {
      const cells = p.nx
        ? [[p.nx > 0 ? p.x : p.x - 1, p.y - 1], [p.nx > 0 ? p.x : p.x - 1, p.y]]
        : [[p.x - 1, p.ny > 0 ? p.y : p.y - 1], [p.x, p.ny > 0 ? p.y : p.y - 1]]
      if (usedPortals.has(i) || !cells.some(([x, y]) => seen.has(y * W + x))) continue
      usedPortals.add(i)
      const q = level.portals[p.link]
      // Leaves at top speed, sideways or upwards.
      queue.push({
        x: q.x, spread: 1, y: q.y + (q.nx ? -0.6 : q.ny * 0.4), up: q.ny < 0 ? P.maxSpeed : 0,
        run: q.nx ? P.maxSpeed : P.run, extra: 0,
        cx: q.nx > 0 ? q.x : q.nx < 0 ? q.x - 1 : q.x, cy: q.ny < 0 ? q.y - 1 : q.y,
      })
    }
    if (!queue.length) break
  }
  return seen.has(level.exit.y * W + level.exit.x)
}

function flood(level, starts, allowed) {
  const seen = new Set()
  const stack = starts.filter(([x, y]) => !isSolid(level, x, y))
  for (const [x, y] of stack) seen.add(y * W + x)
  while (stack.length) {
    const [x, y] = stack.pop()
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (ny >= H || isSolid(level, nx, ny) || seen.has(ny * W + nx) || !allowed(nx, ny)) continue
      seen.add(ny * W + nx)
      stack.push([nx, ny])
    }
  }
  return seen
}
