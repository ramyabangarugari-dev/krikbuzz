// Optional WebSocket-only replica. Route /ws here and all HTTP to the origin.
// One upstream subscription per replica also covers Redis interruptions.
import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { notifications } from './delivery.js'
import { setTimeout as wait } from 'node:timers/promises'
const origin = new URL(process.env.MATCH_ORIGIN).origin
const hub = new WebSocketServer({ noServer: true, maxPayload: 1024 })
let upstream,
  online = false,
  head = 0
const reads = new Map()
function page(cursor) {
  if (!reads.has(cursor)) {
    const req = fetch(
      origin + '/api/matches/demo/balls?since=' + cursor + '&limit=128',
      { signal: AbortSignal.timeout(5000) },
    )
      .then((r) => r.json())
      .then((data) =>
        data.balls.map((b) => ({ seq: b.seq, body: JSON.stringify(b) })),
      )
      .finally(() => reads.delete(cursor))
    reads.set(cursor, req)
  }
  return reads.get(cursor)
}
async function replay(ws) {
  ws.catching = true
  try {
    while (ws.readyState === 1) {
      if (ws.bufferedAmount > 262144) {
        await wait(40)
        continue
      }
      const batch = await page(ws.cursor)
      for (const item of batch) {
        if (item.seq !== ws.cursor + 1) throw Error('Origin gap')
        ws.send(item.body)
        ws.cursor = item.seq
      }
      if (batch.length === 128 || ws.cursor < head) continue
      // The cursor can be ahead of our upstream if the HTTP response won the race.
      if (ws.cursor > head) {
        const state = await fetch(origin + '/api/matches/demo/monitor', {
          signal: AbortSignal.timeout(3000),
        }).then((r) => r.json())
        if (state.seq < ws.cursor) {
          ws.send(JSON.stringify({ type: 'ready', seq: state.seq }))
          return
        }
      }
      if (ws.cursor < head) continue
      ws.send(JSON.stringify({ type: 'ready', seq: ws.cursor }))
      ws.catching = false
      break
    }
  } catch {
    ws.terminate()
  }
}
function relay(event) {
  if (event.type === 'ready') {
    head = event.seq
    online = true
    return
  }
  if (event.type === 'ball') {
    if (event.seq <= head) return
    head = event.seq
  }
  const body = JSON.stringify(event)
  for (const ws of hub.clients) {
    if (ws.readyState !== 1 || ws.catching) continue
    if (ws.bufferedAmount > 2097152) {
      ws.terminate()
      continue
    }
    if (event.type === 'ball') {
      if (event.seq <= ws.cursor) continue
      if (event.seq !== ws.cursor + 1) {
        replay(ws)
        continue
      }
      ws.cursor = event.seq
    }
    ws.send(body)
  }
}
const redis = await notifications((signal) => {
  if (online && signal.startsWith('event:')) relay(JSON.parse(signal.slice(6)))
})
async function follow() {
  try {
    const state = await fetch(origin + '/api/matches/demo/monitor', {
      signal: AbortSignal.timeout(5000),
    }).then((r) => r.json())
    if (!state.healthy) throw Error()
    head = state.seq
    upstream = new WebSocket(
      origin.replace(/^http/, 'ws') + '/ws?matchId=demo&since=' + head,
      { handshakeTimeout: 5000 },
    )
    upstream.on('message', (msg) => relay(JSON.parse(msg)))
    upstream.on('error', () => upstream.terminate())
    upstream.on('close', () => {
      online = false
      for (const peer of hub.clients) peer.terminate()
      setTimeout(follow, 750)
    })
  } catch {
    setTimeout(follow, 1500)
  }
}
const server = createServer((req, res) => {
  res.writeHead(online ? 200 : 503, { 'Content-Type': 'application/json' })
  res.end(
    JSON.stringify({
      online,
      head,
      connections: hub.clients.size,
      redis: !!redis?.connected(),
    }),
  )
})
server.on('upgrade', (req, socket, buffer) => {
  const url = new URL(req.url, 'http://localhost')
  const cursor = Number(url.searchParams.get('since') || 0)
  if (
    !online ||
    url.pathname !== '/ws' ||
    url.searchParams.get('matchId') !== 'demo' ||
    !Number.isSafeInteger(cursor) ||
    cursor < 0
  )
    return socket.destroy()
  hub.handleUpgrade(req, socket, buffer, (ws) => {
    ws.cursor = cursor
    ws.alive = true
    ws.on('error', () => ws.terminate())
    ws.on('pong', () => {
      ws.alive = true
    })
    replay(ws)
  })
})
setInterval(() => {
  for (const ws of hub.clients) {
    if (!ws.alive) {
      ws.terminate()
      continue
    }
    ws.alive = false
    ws.ping()
  }
}, 15000).unref()
server.listen(
  Number(process.env.PORT || 3001),
  process.env.HOST || '127.0.0.1',
  () => console.log('Edge listening on ' + server.address().port),
)
follow()
