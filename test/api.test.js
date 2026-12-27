import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
test('API, auth, chat limits, replay and fan points', async (t) => {
  const proc = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', AI_KEY: '', DB_PATH: ':memory:' },
  })
  t.after(() => proc.kill())
  const [line] = await once(proc.stdout, 'data'),
    url = 'http://127.0.0.1:' + line.toString().trim().split(' ').at(-1)
  let token = ''
  const call = async (path, body, status = 200) => {
    const r = await fetch(url + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: 'Bearer ' + token },
    })
    assert.equal(r.status, status, path)
    return r.json()
  }
  const root = 'matches/demo/'
  assert.deepEqual(await call('health'), { status: 'ok' })
  const auth = {
    name: 'Test',
    email: 'test@example.org',
    password: 'local-demo-pass',
    role: 'admin',
  }
  await call(root + 'simulate', {}, 401)
  assert.equal((await call('auth/signup', auth)).user.role, 'fan')
  token = (await call('auth/login', auth)).token
  await call(root + 'simulate', {}, 403)
  await call(root + 'ask', { question: 'Top scorer?' })
  const assistantReply = await call(root + 'assistant', { question: 'Top scorer?' })
  assert.match(assistantReply.answer, /runs|highest/i)
  await call(root + 'chat', { text: 'you idiot' }, 422)
  for (let i = 0; i < 4; i++) await call(root + 'chat', { text: 'nice' })
  await call(root + 'chat', { text: 'wow' }, 429)
  const b = (await call('matches')).matches[0].latest
  const pick = { innings: b.innings, over: b.over + 1, bucket: '6-10' }
  await call(root + 'predictions', pick)
  await call(root + 'predictions', pick, 409)
  await call(root + 'predictions', { ...pick, over: b.over }, 409)
  assert.equal((await call(root + 'leaderboard')).leaderboard.length, 1)
  const balls = (await call(root + 'balls?since=' + (b.seq - 3))).balls
  assert.equal(balls[0].seq, b.seq - 2)
  const ws = new WebSocket(
    url.replace('http', 'ws') + '/ws?matchId=demo&since=' + (b.seq - 3),
  )
  const seq = []
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('timeout')), 3000)
    ws.onmessage = (e) => {
      const x = JSON.parse(e.data)
      if (x.type === 'ball') seq.push(x.seq)
      if (x.type === 'ready') {
        clearTimeout(timer)
        resolve()
        ws.close()
      }
    }
  })
  assert.deepEqual(seq.slice(0, 3), [b.seq - 2, b.seq - 1, b.seq])
  const votePath = root + 'vote'
  const vote = { game: b.game, team: 'IND' }
  await call(votePath, { ...vote, team: 'OTHER' }, 400)
  await call(votePath, { ...vote, game: b.game - 1 }, 409)
  assert.equal((await call(votePath, vote)).mine, 'IND')
  await call(votePath, { ...vote, team: 'AUS' }, 409)
  const tally = await call(votePath)
  assert.equal(tally.total, 1)
  assert.equal(tally.IND, 1)
  assert.equal(tally.mine, 'IND')
  const other='matches/cape/'
  const feed=await call(other+'balls')
  assert.ok(feed.balls.length && feed.balls.every(b=>b.matchId==='cape'))
  await call(other+'simulate',{},403)
  assert.equal((await call(other+'chat')).messages.length,0)
  await call(other+'chat',{text:'Good game'})
  assert.equal((await call(root+'chat')).messages.length,4)
  await call('matches/missing/balls',undefined,404)
  await call('auth/logout', {})
  await call(votePath, vote, 401)
  await call('auth/me', undefined, 401)
})
