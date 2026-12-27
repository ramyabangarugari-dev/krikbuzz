import test from 'node:test'
import assert from 'node:assert/strict'
import { choices, deliver, teams } from '../engine.js'
import {
  forecast,
  percentages,
  overGroups,
  graph,
  callText,
  squads,
} from '../public/match.js'
test('The demo estimate responds to the chase and respects final totals', () => {
  const state = { target: 166, runs: 115, legal: 84, wickets: 4, innings: 2 }
  const odds = (patch) => forecast({ ...state, ...patch }, choices)
  const original = odds({})
  assert.deepEqual(original, odds({}))
  assert.equal(original.total, 2000)
  assert.ok(odds({ runs: 135 }).IND > original.IND)
  assert.ok(odds({ wickets: 9 }).IND < original.IND)
  assert.equal(odds({ runs: 165, legal: 120, finished: true }).tie, 1)
  assert.equal(odds({ runs: 166, finished: true }).IND, 1)
  assert.equal(odds({ wickets: 10, finished: true }).AUS, 1)
  assert.deepEqual(
    percentages({ IND: 2, AUS: 2, tie: 2, total: 6 }),
    [34, 33, 33],
  )
})
test('Delivery groups preserve extras, cumulative runs and the wicket marker', () => {
  const list = []
  for (const r of ['Wd', 'Nb', 0, 4, 6, 1, 0, 'W', 2])
    list.push(deliver(list.at(-1), r))
  const groups = overGroups(list)
  assert.equal(groups[1].length, 8)
  assert.equal(groups[1].at(-1).runs, 13)
  assert.equal(groups[0][0].runs, 15)
  assert.match(callText(list[1]), /Free hit/)
  assert.match(callText(list[4]), /SIX/)
  assert.match(graph(list, list[7]), /var\(--out\)/)
  assert.match(graph(list, list[7]), /path fill="none"/)
})
test('Each squad separates starters, reserves and staff', () => {
  squads.forEach((s, i) => {
    assert.equal(teams[i].length, 11)
    assert.equal(s.bench.length, 4)
    assert.equal(
      new Set([...teams[i], ...s.bench.map(([name]) => name)]).size,
      15,
    )
    assert.equal(s.staff.length, 5)
  })
})

import { rankMatches } from '../public/fixtures.js'
test('Recent live game takes priority, followed by favourites and India',()=>{
 const list=['cape','demo','oval'].map(id=>({id,latest:{game:3}}))
 const first=(recent,favs=[])=>rankMatches(list,recent,favs)[0].id
 assert.equal(first(null),'demo')
 assert.equal(first(null,['SA']),'cape')
 assert.equal(first({id:'oval',game:3},['SA']),'oval')
 assert.equal(first({id:'oval',game:2},['SA']),'cape')
 list[0].latest.finished=true
 assert.equal(first({id:'cape',game:3},['SA']),'demo')
})
