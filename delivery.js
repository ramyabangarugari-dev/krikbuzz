import { unpack } from './archive.js'
// Database is the source of truth. Redis notifies peers to read committed events.
// Periodic checks also recover dropped notifications and Redis outages.
export async function notifications(onMessage,room='demo') {
  if (!process.env.REDIS_URL) return null
  const { createClient } = await import('redis')
  const pub = createClient({
    url: process.env.REDIS_URL,
    disableOfflineQueue: true,
  })
  const sub = pub.duplicate()
  for (const client of [pub, sub]) client.on('error', () => {})
  const channel = (process.env.KRIK_CHANNEL || 'krikbuzz.demo') + (room==='demo'?'':'.'+room)
  pub.connect().catch(() => {})
  sub
    .connect()
    .then(() => sub.subscribe(channel, onMessage))
    .catch(() => {})
  return {
    publish(event) {
      if (pub.isReady) pub.publish(channel, event).catch(() => {})
    },
    connected() {
      return pub.isReady && sub.isReady
    },
  }
}
export function stream(db, hub) {
  const page = db.prepare(
    'SELECT seq,body FROM balls WHERE seq>? ORDER BY seq LIMIT 128',
  )
  const newest = db.prepare('SELECT max(seq) as n FROM balls')
  const jobs = new Set()
  let active = false
  function queue(ws) {
    jobs.add(ws)
    if (!active) {
      active = true
      setImmediate(drain)
    }
  }
  // Yield after each small batch. Peers at the same offset share one read.
  function drain() {
    const cache = new Map()
    for (const ws of [...jobs].slice(0, 24)) {
      jobs.delete(ws)
      if (ws.readyState !== 1) continue
      if (ws.bufferedAmount > 256 * 1024) {
        setTimeout(() => queue(ws), 35)
        continue
      }
      let records = cache.get(ws.cursor)
      if (!records) {
        records = page
          .all(ws.cursor)
          .map((r) => ({ seq: r.seq, body: unpack(r.body) }))
        cache.set(ws.cursor, records)
      }
      for (const r of records) {
        ws.send(r.body)
        ws.cursor = r.seq
      }
      const highWater = newest.get().n
      if (records.length === 128 || highWater > ws.cursor) {
        queue(ws)
        continue
      }
      ws.replaying = false
      ws.send(JSON.stringify({ type: 'ready', seq: highWater }))
    }
    if (jobs.size) setImmediate(drain)
    else active = false
  }
  function connect(ws, cursor) {
    ws.cursor = cursor
    ws.replaying = true
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    ws.on('error', () => ws.terminate())
    queue(ws)
  }
  function broadcast(event) {
    const body = JSON.stringify(event)
    for (const ws of hub.clients) {
      if (ws.readyState !== 1 || ws.replaying) continue
      if (ws.bufferedAmount > 2 * 1024 * 1024) {
        ws.terminate()
        continue
      }
      if (event.type === 'ball') {
        if (event.seq <= ws.cursor) continue
        if (event.seq !== ws.cursor + 1) {
          ws.replaying = true
          queue(ws)
          continue
        }
        ws.cursor = event.seq
      }
      ws.send(body)
    }
  }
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
  return { connect, broadcast }
}
