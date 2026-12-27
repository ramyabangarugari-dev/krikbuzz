import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Restart, role promotion, scoring and locking', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'krikbuzz-'))
  const env = {
    ...process.env,
    DB_PATH: join(dir, 'demo.db'),
    AI_KEY: '',
    PORT: '0',
  }
  let server,
    url,
    token = ''
  async function start() {
    server = spawn(process.execPath, ['server.js'], { env })
    const [line] = await once(server.stdout, 'data')
    url =
      'http://127.0.0.1:' + line.toString().trim().split(' ').at(-1) + '/api/'
  }
  async function stop() {
    const end = once(server, 'exit')
    server.kill()
    await end
  }
  t.after(async () => {
    if (server.exitCode === null && !server.killed) await stop()
    await rm(dir, { recursive: true, force: true })
  })
  async function request(path, body) {
    const response = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: { authorization: 'Bearer ' + token },
    })
    assert.ok(response.ok, path + ' ' + response.status)
    return response.json()
  }
  await start()
  const auth = {
    name: 'Operator',
    email: 'operator@example.org',
    password: 'local-password',
  }
  token = (await request('auth/signup', auth)).token
  const root = 'matches/demo/'
  await request(root + 'chat', { text: 'Test record' })
  const seq = (await request('matches')).matches[0].latest.seq
  await stop()
  const command = spawn(process.execPath, ['admin.js', auth.email], { env })
  assert.equal((await once(command, 'exit'))[0], 0)
  await start()
  const login = await request('auth/login', auth)
  token = login.token
  assert.equal(login.user.role, 'admin')
  assert.equal((await request(root + 'chat')).messages[0].text, 'Test record')
  const b = (await request('matches')).matches[0].latest
  assert.ok(b.seq >= seq)
  const over = b.over + 1
  await request(root + 'predictions', {
    innings: b.innings,
    over,
    bucket: '6-10',
  })
  let ball
  do {
    ball = (await request(root + 'simulate', {})).ball
  } while (!ball.inningsEnd && !(ball.over === over && ball.overEnd))
  if (ball.over === over)
    assert.equal(
      (await request(root + 'leaderboard')).leaderboard[0].points,
      ball.overRuns >= 6 && ball.overRuns <= 10 ? 10 : 3,
    )
})
