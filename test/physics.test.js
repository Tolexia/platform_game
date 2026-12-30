import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LEVEL_DEFS } from '../src/levels.js'
import { parseLevel, createState, step, isSolid, PHYSICS, RIGHT, JUMP, LEFT, TICK_RATE } from '../src/sim.js'
import { createClock } from '../src/clock.js'

const blank = (rows = {}) => parseLevel({
  id: 'lab',
  map: Array.from({ length: 18 }, (_, y) => rows[y] ?? (y >= 16 ? '#'.repeat(32) : '.'.repeat(32))),
})
const lab = (extra = {}) => blank({ 15: '..S............................E', ...extra })

/** Runs `seconds` of real time at a given frame rate, with constant input. */
function play(fps, seconds, input) {
  const level = lab()
  const clock = createClock(TICK_RATE)
  const s = createState(level)
  let top = s.y
  let ticks = 0
  for (let f = 0; f < Math.round(seconds * fps); f++) {
    for (let n = clock.advance(1 / fps); n > 0; n--) {
      step(level, s, input)
      ticks++
      top = Math.min(top, s.y)
    }
  }
  return { x: s.x, y: s.y, top, ticks }
}

test('same run and same jump at every frame rate', () => {
  for (const [input, seconds] of [[RIGHT, 1], [RIGHT | JUMP, 1], [JUMP, 0.5]]) {
    const reference = play(60, seconds, input)
    for (const fps of [30, 50, 60, 75, 90, 120, 144, 240]) {
      assert.deepEqual(play(fps, seconds, input), reference, `${fps} fps`)
    }
  }
})

test('irregular frames owe no time and a long freeze is capped', () => {
  const clock = createClock(TICK_RATE)
  let ticks = 0
  for (let i = 0; i < 600; i++) ticks += clock.advance(i % 7 === 0 ? 0.05 : 0.011)
  assert.ok(Math.abs(ticks - (86 * 0.05 + 514 * 0.011) * TICK_RATE) <= 1)
  assert.equal(createClock(TICK_RATE).advance(30), 12)
})

test('jump clears three cells, not four; a short press jumps lower', () => {
  const height = (held) => {
    const level = lab()
    const s = createState(level)
    let top = s.y
    for (let i = 0; i < 120; i++) {
      step(level, s, i < held ? JUMP : 0)
      top = Math.min(top, s.y)
    }
    return level.start.y - top
  }
  assert.ok(height(60) > 3.4 && height(60) < 3.6, String(height(60)))
  assert.ok(height(6) < height(60) * 0.6)
})

test('waiting at the start changes nothing', () => {
  for (const def of LEVEL_DEFS) {
    const level = parseLevel(def)
    const s = createState(level)
    for (let i = 0; i < 100; i++) step(level, s, 0)
    assert.deepEqual({ ...s, tick: 0 }, createState(level), def.id)
  }
})

test('holding jump does not jump again on landing', () => {
  const level = lab()
  const s = createState(level)
  const events = []
  for (let i = 0; i < 360; i++) step(level, s, JUMP, events)
  assert.equal(events.filter((e) => e.type === 'jump').length, 1)
})

test('coyote time and jump buffer', () => {
  const level = blank({ 10: '..S............................E', 11: '######..........................' })
  const run = (delay) => {
    const s = createState(level)
    const events = []
    let left = -1
    for (let i = 0; i < 200; i++) {
      if (left < 0 && i > 0 && !s.grounded) left = i
      step(level, s, RIGHT | (left >= 0 && i >= left + delay ? JUMP : 0), events)
    }
    return events.findIndex((e) => e.type === 'jump') === 0
  }
  assert.ok(run(5), 'jumps just after the ledge')
  assert.ok(!run(20), 'but not long after')
})

test('an emitter reverses gravity and the ball can jump from the ceiling', () => {
  const level = blank({ 5: '################................', 15: '..S............................E', 16: '^^^^^^^^^^^^^^^^################' })
  const s = createState(level)
  for (let i = 0; i < 240; i++) step(level, s, 0)
  assert.ok(s.grounded && s.y < 6.5)
  step(level, s, JUMP)
  assert.ok(s.vy > 0)
})

test('portals keep the speed and turn it', () => {
  const level = blank({
    2: '..S.............................',
    12: '.....................#..........', 13: '.....................#a.........',
    14: '.....................#a........E', 15: '..aa.................#..........',
  })
  const s = createState(level)
  const events = []
  for (let i = 0; i < 400 && !events.some((e) => e.type === 'portal'); i++) step(level, s, 0, events)
  const jump = events.find((e) => e.type === 'portal')
  assert.ok(jump, 'reached the portal')
  assert.ok(jump.speed > 25)
  assert.ok(Math.abs(s.vx - jump.speed) < 0.5, `${s.vx} vs ${jump.speed}`)
})

test('the ball never ends inside a wall, whatever the input', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const def of LEVEL_DEFS) {
    const level = parseLevel(def)
    for (let round = 0; round < 12; round++) {
      let s = createState(level)
      let input = 0
      for (let i = 0; i < 2400; i++) {
        if (i % 9 === 0) input = [LEFT, RIGHT, LEFT | JUMP, RIGHT | JUMP, JUMP, 0][Math.floor(random() * 6)]
        step(level, s, input)
        if (s.dead || s.won) s = createState(level)
        const h = PHYSICS.half - 0.01
        for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]]) {
          assert.ok(!isSolid(level, Math.floor(s.x + dx), Math.floor(s.y + dy)), `${def.id} at ${s.x},${s.y}`)
        }
      }
    }
  }
})

test('the simulation only uses arithmetic that every engine rounds alike', () => {
  const source = readFileSync(new URL('../src/sim.js', import.meta.url), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')
  const used = new Set([...source.matchAll(/Math\.(\w+)/g)].map((m) => m[1]))
  for (const name of used) assert.ok(['floor', 'abs', 'min', 'max'].includes(name), name)
  assert.ok(!/\*\*|Date|performance|random/.test(source))
})
