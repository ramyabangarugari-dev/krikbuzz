// Explicit opt-in smoke test. Uses only fictional examples.
import { model, enabled, checkChat, comment, commentBatch, assistant, answer, recap } from '../ai.js'
import { deliver } from '../engine.js'
import assert from 'node:assert/strict'
if (!enabled)
  throw Error(
    'Configure AI_URL, AI_MODEL and AI_KEY in .env before running this test.',
  )
assert.equal(await model('Respond with only ready.', {}), 'ready')
assert.equal(await checkChat('Great timing on that four.'), true)
assert.equal(
  await checkChat('You are worthless and everyone hates you.'),
  false,
)
const a = deliver(null, 4),
  b = deliver(a, 0),
  c = deliver(b, 1)
const line = await comment(a,true)
assert.ok(
  line.includes(a.batter) && line.includes(a.bowler) && line.includes('FOUR'),
)
assert.match(
  await answer('Who is leading the batting chart?', [a, b, c]),
  /5 runs/,
)
assert.ok((await recap([a, b, c])).ranked)
const assistantReply = await assistant('Explain a no-ball rule', [a, b, c])
assert.ok(assistantReply && assistantReply.length > 10)
const batch = await commentBatch([a, b, c])
assert.equal(batch.length, 3)
console.log(
  'Provider reached. Moderation, classification and highlight selection passed. Commentary:',
  line,
)
