// Draws Newton's path on a level: node tools/trace.js <level id>...
import { LEVEL_DEFS } from '../src/levels.js'
import { parseLevel, createState, step, TICK_RATE } from '../src/sim.js'
import { solve } from './solver.js'

for (const id of process.argv.slice(2)) {
  const level = parseLevel(LEVEL_DEFS.find((d) => d.id === id))
  const found = solve(level) ?? solve(level, { hold: 12 })
  if (!found) {
    console.log(id, 'NO SOLUTION')
    continue
  }
  const grid = level.map.map((r) => [...r.replace(/\./g, ' ')])
  const s = createState(level)
  const events = []
  for (const [bits, ticks] of found.run) {
    for (let i = 0; i < ticks && !s.won; i++) {
      step(level, s, bits, events)
      const row = grid[Math.floor(s.y)]
      const cx = Math.floor(s.x)
      if (row && row[cx] === ' ') row[cx] = 'o'
    }
  }
  console.log(`${id} ${(s.tick / TICK_RATE).toFixed(2)} s: ${events.map((e) => e.type).join(' ')}`)
  console.log(grid.map((r) => '|' + r.join('') + '|').join('\n'))
}
