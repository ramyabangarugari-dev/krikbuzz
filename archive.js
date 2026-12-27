// Keep every sequence addressable. Compress cold rows in small transactions.
import { deflateRawSync, inflateRawSync } from 'node:zlib'
export function unpack(body) {
  return typeof body === 'string' ? body : inflateRawSync(body).toString('utf8')
}
export function compact(db, game) {
  const rows = db
    .prepare(
      "SELECT seq,body FROM balls WHERE game<? AND typeof(body)='text' ORDER BY seq LIMIT 32",
    )
    .all(game - 1)
  if (!rows.length) return 0
  const encoded = rows.map((row) => [
    deflateRawSync(row.body),
    row.seq,
    row.body,
  ])
  const store = db.prepare('UPDATE balls SET body=? WHERE seq=? AND body=?')
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const params of encoded) store.run(...params)
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  return rows.length
}
