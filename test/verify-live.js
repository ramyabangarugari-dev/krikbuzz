// Explicit smoke test. Run only on your own deployment.
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
const url = new URL(process.argv[2] || process.env.MATCH_ORIGIN)
assert.ok(
  url.protocol === 'https:' ||
    ['127.0.0.1', 'localhost'].includes(url.hostname),
  'Public verification needs HTTPS',
)
const root = '/api/matches/demo/'
async function read(path) {
  const response = await fetch(url.origin + path, {
    signal: AbortSignal.timeout(10000),
  })
  assert.equal(response.status, 200, path)
  return response.json()
}
assert.deepEqual(await read('/api/health'), { status: 'ok' })
const directory = await read("/api/matches")
assert.ok(!directory.tutorialOnly,"Tutorial-only mode hides the evaluation demo")
const match = directory.matches.find(m=>m.id==="demo")
assert.ok(match)
const start = await read(root + 'monitor')
assert.ok(start.healthy)
await delay(3200)
const end = await read(root + 'monitor')
assert.ok(end.seq > start.seq, 'Simulator stalled')
const { balls } = await read(root + 'balls?since=' + (start.seq - 2))
balls.forEach((item, i) => assert.equal(item.seq, start.seq - 1 + i))
assert.ok(balls.at(-1).seq >= end.seq)
console.log(
  'Health, demo and history passed. AI credentials configured:',
  match.ai,
)
const load = spawnSync(process.execPath, ['test/load.js', url.origin], {
  stdio: 'inherit',
})
assert.equal(load.status, 0, '50-client test failed')
if (!match.ai) {
  console.error(
    'Real model checks still required. Configure the server and run npm run provider.',
  )
  process.exitCode=1
}
