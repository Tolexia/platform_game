import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVEL_DEFS } from '../src/levels.js'
import { NEWTON } from '../src/newton.js'
import { parseLevel, PHYSICS_VERSION } from '../src/sim.js'
import { encodeRun, decodeRun, record, createPlayer, replay } from '../src/codec.js'
import { openStore, classicScores } from '../src/store.js'

const memory = (entries = {}) => {
  const map = new Map(Object.entries(entries))
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }
}

test('a run survives the trip through a link', () => {
  let seed = 3
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 50; i++) {
    const run = []
    for (let n = 0; n < 1 + random() * 60; n++) {
      const bits = Math.floor(random() * 8)
      for (let k = 0; k < 1 + random() * 90; k++) record(run, bits)
    }
    assert.deepEqual(decodeRun(encodeRun(run)), run)
  }
})

test('Newton fits in a short link and his player matches his replay', () => {
  for (const def of LEVEL_DEFS) {
    const { run, ticks } = NEWTON[def.id]
    assert.ok(run.length < 200, `${def.id}: ${run.length}`)
    const next = createPlayer(decodeRun(run))
    const flat = Array.from({ length: ticks }, () => next())
    const again = []
    flat.forEach((b) => record(again, b))
    assert.equal(replay(parseLevel(def), again).tick, ticks)
  }
})

test('broken, foreign or endless runs are refused', () => {
  for (const bad of ['', 'v1', 'hello', 'v1' + '9a', `v${PHYSICS_VERSION + 1}2b`, 'v12a', 'v12zzzz', 'v12b<script>', null, 12]) {
    assert.equal(decodeRun(bad), null, String(bad))
  }
})

test('first edition scores are kept, untouched, and read back', () => {
  const s = memory({ game_scores: '[61200,57500]', pb: '43000', countLvls: '15', current_level: '7', timer: '1200' })
  const before = new Map(s.map)
  const store = openStore(s)
  store.submit('apple', 500, NEWTON.apple.run)
  assert.deepEqual(classicScores(s), [43000, 57500, 61200])
  for (const [k, v] of before) assert.equal(s.getItem(k), v)
})

test('only a better time replaces the best one', () => {
  const s = memory()
  const store = openStore(s)
  assert.equal(store.submit('apple', 500, NEWTON.apple.run), 0)
  assert.equal(store.submit('apple', 510, NEWTON.apple.run), null)
  assert.equal(store.submit('apple', 490, NEWTON.apple.run), 500)
  assert.equal(openStore(s).data.best.apple.ticks, 490)
})

test('damaged storage does not break the game', () => {
  for (const text of ['{', 'null', '[]', '{"best":{"apple":{"ticks":"x"}}}', '{"best":null,"lang":"xx"}']) {
    const store = openStore(memory({ 'newton.v1': text, game_scores: text }))
    assert.deepEqual(store.data.best, {})
    assert.equal(store.data.lang, null)
  }
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.doesNotThrow(() => openStore(blocked).submit('apple', 1, ''))
  assert.deepEqual(classicScores(blocked), [])
})
