import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
test('Provider output cannot replace scores, shots or moderation verdicts', async (t) => {
  let reply = '999 invented runs'
  const provider = createServer((req, res) => {
    req.resume()
    res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }))
  })
  provider.listen(0, '127.0.0.1')
  await once(provider, 'listening')
  t.after(() => provider.close())
  Object.assign(process.env, {
    AI_URL: 'http://127.0.0.1:' + provider.address().port,
    AI_MODEL: 'mock',
    AI_KEY: 'local',
  })
  const { answer, comment, checkChat, recap } = await import('../ai.js')
  const ball = {
    game: 4,
    innings: 2,
    battingTeam: 'IND',
    batter: 'Aarav',
    overs: '0.1',
    batRuns: 4,
    runs: 4,
    wickets: 0,
    seq: 517,
    commentary: 'Aarav · Four',
  }
  await assert.rejects(comment(ball,true),/failed validation/)
  assert.equal(await comment(ball), ball.commentary)
  assert.match(await answer('Top scorer?', [ball]), /Aarav · 4 runs/)
  assert.match(await answer('Who will win?', [ball]), /can’t verify/)
  assert.match(await answer('Give me a fact', [ball]), /can’t verify/)
  assert.equal(await checkChat('Hello'), null)
  reply = 'block'
  assert.equal(await checkChat('Hello'), false)
  reply = 'allow'
  assert.equal(await checkChat('Hello'), true)
  reply = '{batter} faces {bowler} — {event}!'
  assert.equal(
    await comment({ ...ball, bowler: 'Park' }),
    'Aarav faces Park — Four!',
  )
  reply = 'scoreboard'
  assert.match(await comment(ball), /IND 4\/0/)
  reply = '2,0,1'
  const summary = await recap([
    ball,
    { ...ball, seq: 518 },
    { ...ball, seq: 519 },
  ])
  assert.ok(summary.ranked)
  assert.equal(summary.highlights.length, 3)
  provider.close()
  provider.closeAllConnections()
  assert.equal(await checkChat('Hello'), null)
  await assert.rejects(comment(ball,true),/failed validation/)
  assert.equal(await comment(ball), ball.commentary)
})
