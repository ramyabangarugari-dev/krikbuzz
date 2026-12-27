import test from 'node:test'
import assert from 'node:assert/strict'
import { deliver } from '../engine.js'
import { answer } from '../ai.js'
const rows = []
for (const value of [6, 1, 4, 0, 0, 1, 1, 1, 1, 1, 1, 1])
  rows.push(deliver(rows.at(-1), value))
test('Over 2 contributed six to a cumulative 18/0', async () => {
  for (const q of [
    "What's the score?",
    'What’s the score?',
    'Score after over 2?',
    'Score after 2 overs?',
    'Score after the 2nd over?',
  ])
    assert.match(await answer(q, rows), /18 runs for 0 wickets/)
  assert.match(await answer('Runs in over 2?', rows), /· 6 runs\./)
  assert.match(
    await answer('Score after over 2?', rows.slice(0, 8)),
    /can’t verify/,
  )
})
test('Unavailable players never receive team statistics', async () => {
  for (const q of [
    'Virat Kohli runs?',
    'How many runs did Kohli score?',
    'Runs for Virat Kohli?',
    'How many wickets did Starc take?',
    'Kohli sixes?',
    'Kohli’s score?',
  ])
    assert.match(await answer(q, rows), /can’t verify/)
  assert.match(await answer("Reed's score?", rows), /Reed scored 10 runs/)
})
test('Bowling leaders exclude run outs and preserve ties', async () => {
  const q = 'Who took the most wickets?'
  assert.match(await answer(q, rows), /No bowler/)
  const wickets = rows.map((x, i) => ({
    ...x,
    wicket: [0, 1, 6].includes(i),
    dismissal: i === 1 ? 'Run out' : 'Caught',
  }))
  const result = await answer(q, wickets)
  assert.match(
    result,
    new RegExp(wickets[0].bowler + ' and ' + wickets[6].bowler + ' · 1 wicket'),
  )
  assert.match(
    await answer(
      'How many wickets did ' + wickets[0].bowler + ' take?',
      wickets,
    ),
    /1 wicket/,
  )
})

import { historyChunks } from '../history.js'
import { DatabaseSync } from 'node:sqlite'
import { compact } from '../archive.js'
test('HTTP replay pages include cold rows and stop at the original sequence', async () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE balls(seq INTEGER PRIMARY KEY,game INTEGER,body TEXT)')
  const put = db.prepare('INSERT INTO balls VALUES(?,1,?)')
  for (let seq = 1; seq <= 451; seq++) put.run(seq, JSON.stringify({ seq }))
  compact(db, 4)
  const chunks = []
  for await (const chunk of historyChunks(db, 3, 450)) chunks.push(chunk)
  assert.ok(chunks.length >= 6)
  assert.deepEqual(
    JSON.parse(chunks.join('')).balls.map((b) => b.seq),
    Array.from({ length: 447 }, (_, i) => i + 4),
  )
  db.close()
})

test('Provider rate limit pauses retries and blocks unscreened chat', async (t) => {
  const { createServer } = await import('node:http')
  const { once } = await import('node:events')
  let calls = 0
  const mock = createServer((req, res) => {
    calls++
    req.resume()
    res.writeHead(429, { 'Retry-After': '5' })
    res.end()
  })
  mock.listen(0, '127.0.0.1')
  await once(mock, 'listening')
  t.after(() => mock.close())
  Object.assign(process.env, {
    AI_URL: 'http://127.0.0.1:' + mock.address().port,
    AI_KEY: 'test',
    AI_MODEL: 'mock',
  })
  const provider = await import('../ai.js?quota')
  assert.equal(await provider.checkChat('Well played'), null)
  assert.equal(await provider.checkChat('Nice shot'), null)
  assert.equal(await provider.comment(rows[0]), rows[0].commentary)
  assert.equal(calls, 1)
})
