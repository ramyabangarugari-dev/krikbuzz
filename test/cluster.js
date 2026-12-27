import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const directory = await mkdtemp(join(tmpdir(), 'krik-'))
const children = [],
  sockets = []
async function boot() {
  const p = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DB_PATH: join(directory, 'common.db'),
      PORT: '0',
      AI_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  children.push(p)
  const [line] = await once(p.stdout, 'data')
  return 'http://127.0.0.1:' + line.toString().trim().split(' ').at(-1)
}
try {
  const a = await boot(),
    b = await boot()
  const endpoint = '/api/matches/demo/'
  async function request(host, path, body, token) {
    const r = await fetch(host + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    })
    return [r.status, await r.json()]
  }
  await delay(350)
  const monitor = (await request(a, endpoint + 'monitor'))[1]
  if (process.env.REDIS_URL) assert.equal(monitor.redis, true)
  const logs = [[], []],
    rooms = [[], []]
  for (const [i, host] of [a, b].entries()) {
    const ws = new WebSocket(
      host.replace('http', 'ws') + '/ws?matchId=demo&since=' + monitor.seq,
    )
    sockets.push(ws)
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.type === 'ball') logs[i].push(m)
      if (m.type === 'chat') rooms[i].push(m.message.id)
    }
    await once(ws, 'open')
  }
  const [, account] = await request(a, '/api/auth/signup', {
    email: 'fan@demo.test',
    name: 'Fan',
    password: 'test-local-only',
  })
  for (let i = 0; i < 6; i++) {
    const [status] = await request(
      i % 2 ? a : b,
      endpoint + 'chat',
      { text: 'Nice shot' },
      account.token,
    )
    assert.equal(status, i === 5 ? 429 : 200)
  }
  await delay(5400)
  assert.deepEqual(rooms[0], rooms[1])
  assert.equal(rooms[1].length, 5)
  assert.deepEqual(logs[0], logs[1])
  assert.ok(logs[0].length >= 2)
  children[0].kill()
  await delay(5200)
  assert.ok(logs[1].length > logs[0].length)
  logs[1].forEach((ball, i) => {
    assert.equal(ball.seq, monitor.seq + i + 1)
    if (i)
      assert.ok(
        ball.at - logs[1][i - 1].at >= 2500 &&
          ball.at - logs[1][i - 1].at < 3000,
      )
  })
  console.log({
    redis: monitor.redis,
    identical: logs[0].length,
    afterStop: logs[1].length,
    chat: rooms[1].length,
    sharedLimit: true,
  })
} finally {
  for (const s of sockets) s.close()
  for (const child of children)
    if (!child.killed) {
      child.kill()
      await once(child, 'exit')
    }
  await rm(directory, { recursive: true, force: true })
}
