import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVEL_DEFS } from '../src/levels.js'
import { NEWTON } from '../src/newton.js'
import { parseLevel, PHYSICS } from '../src/sim.js'
import { decodeRun, replay } from '../src/codec.js'
import { solve } from '../tools/solver.js'
import { connected, reachableWithoutFields } from './reach.js'

const levels = LEVEL_DEFS.map(parseLevel)

test('ids are unique and names exist in both languages', () => {
  assert.equal(new Set(levels.map((l) => l.id)).size, levels.length)
  for (const l of levels) assert.ok(l.name.en && l.name.fr, l.id)
})

for (const level of levels) {
  test(`${level.id}: Newton's recorded run reaches the exit`, () => {
    const { ticks, run } = NEWTON[level.id]
    const s = replay(level, decodeRun(run))
    assert.ok(s.won)
    assert.equal(s.tick, ticks)
  })

  // Two decisions per 400 ms and a ball 7 % slower that jumps 8 % lower:
  // if this still gets through, the level leaves room for a human.
  test(`${level.id}: leaves room for error`, () => {
    const physics = { ...PHYSICS, run: PHYSICS.run * 0.93, jump: PHYSICS.jump * 0.96 }
    assert.ok(solve(level, { hold: 24, physics }))
  })

  // The title screen can be finished the long way round, on purpose.
  if (level.portals.length && level.id !== 'home') {
    test(`${level.id}: impossible without portals`, () => assert.equal(connected(level), false))
  }
  if (level.emitters.length && level.id !== 'home') {
    test(`${level.id}: impossible without reversed gravity`, () => assert.equal(reachableWithoutFields(level), false))
  }
}

test('the reach bound is not trivially false', () => {
  for (const l of levels.filter((l) => !l.emitters.length)) assert.ok(reachableWithoutFields(l), l.id)
})
