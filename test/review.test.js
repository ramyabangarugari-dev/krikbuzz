import test from 'node:test'
import assert from 'node:assert/strict'
import { deliver, nextWindow } from '../engine.js'
import { answer, recap } from '../ai.js'
import { snapshot } from '../backup.js'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const rows = []
function add(x) {
  rows.push(deliver(rows.at(-1), x))
}
for (const x of [6, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]) add(x)
test('Last complete over, extras, innings and current wickets use distinct scopes', async () => {
  assert.match(
    await answer('How many wickets remaining?', rows),
    /10 wickets remaining/,
  )
  assert.match(
    await answer('How many sixes in the last over?', rows),
    /Over 2 .*0 sixes/,
  )
  assert.match(await answer('Sixes in over 1?', rows), /2 sixes/)
  assert.match(await answer('Runs this over?', rows), /1 run\./)
  assert.match(await answer('Runs in over 9?', rows), /can’t verify/)
  assert.match(
    await answer('What is the previous innings score?', rows),
    /can’t verify/,
  )
  const next = [...rows]
  while (!next.at(-1).inningsEnd) next.push(deliver(next.at(-1), 0))
  next.push(deliver(next.at(-1), 'Wd'))
  assert.match(
    await answer('First innings top scorer?', next),
    /Reed · 13 runs/,
  )
  assert.match(
    await answer('Second innings score?', next),
    /1 run for 0 wickets/,
  )
  assert.match(
    await answer('How many sixes in the last over?', next),
    /can’t verify/,
  )
  const summary = await recap(next.slice(0, -1))
  assert.equal(new Set(summary.highlights.map((h) => h.seq)).size, 3)
  for (const item of summary.highlights)
    assert.equal(next[item.seq - 1].commentary, item.line)
})
test('Openers roll to the correct team and game, including early finishes', () => {
  const late = { over: 20, game: 7, innings: 1 }
  assert.deepEqual(nextWindow(late), { over: 1, innings: 2, game: 7 })
  assert.deepEqual(nextWindow({ ...late, innings: 2 }), {
    over: 1,
    innings: 1,
    game: 8,
  })
  assert.equal(nextWindow({ ...late, over: 9, inningsEnd: true }).over, 1)
  assert.equal(nextWindow({ ...late, over: 9 }).over, 10)
})
test('Dismissal types and free hits', () => {
  for (const [i, type] of ['Caught', 'Bowled', 'LBW', 'Run out'].entries()) {
    const b = deliver(null, 'W', () => i / 4)
    assert.equal(b.dismissal, type)
    assert.equal(b.wickets, 1)
    assert.equal(Boolean(b.fielder), i === 0 || i === 3)
  }
  assert.equal(deliver(deliver(null, 'Nb'), 'W').wickets, 0)
})
test('Backup opens and contains the committed row', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'save-'))
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE balls(seq INTEGER); INSERT INTO balls VALUES(31)')
    const copy = new DatabaseSync(await snapshot(db, dir), { readOnly: true })
    assert.equal(copy.prepare('SELECT seq FROM balls').get().seq, 31)
    copy.close()
  } finally {
    db.close()
    await rm(dir, { recursive: true, force: true })
  }
})
import { compact, unpack } from '../archive.js'
test('Cold storage preserves original ball messages byte for byte', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE balls(seq INTEGER PRIMARY KEY,game INTEGER,body TEXT)')
  for (const b of rows)
    db.prepare('INSERT INTO balls VALUES(?,?,?)').run(
      b.seq,
      1,
      JSON.stringify(b),
    )
  assert.equal(compact(db, 2), 0)
  assert.equal(compact(db, 3), rows.length)
  assert.equal(compact(db, 3), 0)
  for (const rec of db.prepare('SELECT * FROM balls').all())
    assert.equal(unpack(rec.body), JSON.stringify(rows[rec.seq - 1]))
  db.close()
})
