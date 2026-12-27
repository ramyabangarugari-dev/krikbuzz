// Freeze the upper sequence once, then let the HTTP stream control memory use.
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { setImmediate as yieldTurn } from 'node:timers/promises'
import { unpack } from './archive.js'

export async function* historyChunks(db, cursor, end) {
  const page = db.prepare(
    'SELECT seq,body FROM balls WHERE seq>? AND seq<=? ORDER BY seq LIMIT 128',
  )
  yield '{"balls":['
  let comma = ''
  while (cursor < end) {
    const rows = page.all(cursor, end)
    if (!rows.length) throw Error('Incomplete history')
    yield comma + rows.map((r) => unpack(r.body)).join(',')
    comma = ','
    cursor = rows.at(-1).seq
    await yieldTurn()
  }
  yield ']}'
}
export async function sendHistory(res, db, since, end) {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  try {
    await pipeline(
      Readable.from(historyChunks(db, since, end), { objectMode: false }),
      res,
    )
  } catch (e) {
    if (e.code !== 'ERR_STREAM_PREMATURE_CLOSE')
      console.error('History stream interrupted', e.message)
  }
}
