import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
const processes = [],
  clients = []
async function run(script, origin) {
  const p = spawn(process.execPath, [script], {
    env: {
      ...process.env,
      PORT: '0',
      AI_KEY: '',
      DB_PATH: ':memory:',
      MATCH_ORIGIN: origin || '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  processes.push(p)
  const [data] = await once(p.stdout, 'data', {
    signal: AbortSignal.timeout(15000),
  })
  return 'http://127.0.0.1:' + data.toString().trim().split(' ').at(-1)
}
try {
  const origin = await run('server.js')
  const edges = await Promise.all([
    run('edge.js', origin),
    run('edge.js', origin),
  ])
  const cursor = (
    await fetch(origin + '/api/matches/demo/monitor').then((r) => r.json())
  ).seq
  for (const edge of edges) {
    let state
    for (let n = 0; n < 50; n++) {
      state = await fetch(edge).then((r) => r.json())
      if (state.online && (!process.env.REDIS_URL || state.redis)) break
      await wait(150)
    }
    assert.ok(state.online)
    if (process.env.REDIS_URL) assert.ok(state.redis)
  }
  const results = await Promise.all(
    edges.map(
      (edge) =>
        new Promise((resolve, reject) => {
          const ws = new WebSocket(
            edge.replace('http', 'ws') + '/ws?matchId=demo&since=0',
          )
          clients.push(ws)
          const timer = setTimeout(() => reject(Error('Replay timeout')), 15000)
          const log = []
          ws.onmessage = (e) => {
            const b = JSON.parse(e.data)
            if (b.type !== 'ball') return
            log.push(b.seq)
            if (b.seq >= cursor + 3) {
              clearTimeout(timer)
              ws.close()
              resolve(log)
            }
          }
        }),
    ),
  )
  assert.deepEqual(results[0], results[1])
  results[0].forEach((seq, i) => assert.equal(seq, i + 1))
  console.log(
    'Two WebSocket replicas, one independent origin, ordered events per replica',
    results[0].length,
  )
} finally {
  for (const ws of clients) ws.close()
  for (const p of processes) p.kill()
}
