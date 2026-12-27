import test from 'node:test'
import assert from 'node:assert/strict'
import { deliver } from '../engine.js'
test('Wides, no balls, free hit, strike and rate', () => {
  let b = deliver(null, 'Wd')
  assert.equal(b.overs, '0.0')
  b = deliver(b, 'Nb')
  b = deliver(b, 'W')
  assert.equal(b.wickets, 0)
  assert.equal(b.legal, 1)
  b = deliver(b, 1)
  let n = deliver(b, 0)
  assert.notEqual(n.batter, b.batter)
  for (let i = 0; i < 3; i++) n = deliver(n, 1)
  assert.equal(n.runRate, '6.00')
  assert.equal(n.overs, '1.0')
  assert.equal(n.overEnd, true)
  assert.equal(deliver(n, 0).overRuns, 0)
})
test('All out, chase and loop preserve sequence', () => {
  let b = null
  for (let i = 0; i < 10; i++) b = deliver(b, 'W')
  b = deliver(b, 1)
  assert.equal(b.target, 1)
  assert.ok(b.finished)
  b = deliver(b, 4)
  assert.equal(b.seq, 12)
  assert.equal(b.game, 2)
})
test('20 overs per innings then tie', () => {
  let b = null
  for (let i = 0; i < 240; i++) b = deliver(b, 1)
  assert.ok(b.finished)
  assert.equal(b.target, 121)
  assert.equal(b.runs, 120)
})
