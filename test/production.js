// Linux smoke test. Use an isolated port and database, never a live deployment.
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const dir = await mkdtemp(join(tmpdir(), 'krikbuild-'))
const env = {
  ...process.env,
  PORT: '32991',
  HOST: '127.0.0.1',
  NODE_ENV: 'production',
  DB_PATH: join(dir, 'demo.db'),
  AI_KEY: '',
  REDIS_URL: '',
}
const service = spawn(process.execPath, ['supervisor.js'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const up = () =>
  once(service.stdout, 'data', { signal: AbortSignal.timeout(10000) })
const prefix = '/api/matches/demo/'
async function request(path, body, token) {
  const r = await fetch('http://127.0.0.1:' + env.PORT + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  })
  assert.equal(r.status, 200)
  return r.json()
}
try {
  await up()
  const login = { email: 'admin@test.local', password: 'demo-test-only' }
  await request('/api/auth/signup', { ...login, name: 'Demo' })
  execFileSync(process.execPath, ['admin.js', login.email], { env })
  const { token } = await request('/api/auth/login', login)
  let ball
  for (let n = 0; n < 320; n++) {
    ball = (await request(prefix + 'simulate', {}, token)).ball
    if (ball.game === 2) break
  }
  assert.equal(ball.game, 2)
  const worker = Number(
    execFileSync('pgrep', ['-P', String(service.pid)])
      .toString()
      .trim(),
  )
  assert.ok(worker > 1)
  const restart = up()
  process.kill(worker, 'SIGKILL')
  await restart
  const info = await request(prefix + 'monitor')
  assert.ok(info.healthy && info.seq >= ball.seq)
  const { games } = await request(prefix + 'history')
  const { balls } = await request(prefix + 'history?game=1')
  assert.equal(games[0].seq, balls.at(-1).seq)
  assert.ok(games[0].finished)
  assert.equal(ball.seq, games[0].seq + 1)
  assert.equal(
    (await request('/api/auth/me', undefined, token)).user.role,
    'admin',
  )
  console.log(
    'PASS supervisor restart, session, sequence and archived game',
    info.seq,
  )
} finally {
  service.kill()
  await once(service, 'exit')
  await rm(dir, { recursive: true, force: true })
}
