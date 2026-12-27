// One supervisor per app process. The score feed has its own watchdog in server.js.
import { spawn } from 'node:child_process'
let child,
  stopping = false,
  failures = 0
const port = Number(process.env.PORT || 3000)
const host =
  process.env.HOST === '0.0.0.0' ? '127.0.0.1' : process.env.HOST || '127.0.0.1'
function launch() {
  if (stopping) return
  child = spawn(process.execPath, ['server.js'], { stdio: 'inherit' })
  const running = child
  let misses = 0
  const clock = setInterval(async () => {
    try {
      const r = await fetch(
        'http://' + host + ':' + port + '/api/matches/demo/monitor',
        { signal: AbortSignal.timeout(1800) },
      )
      if (!(await r.json()).healthy) throw Error()
      misses = 0
      failures = 0
    } catch {
      if (++misses >= 3) running.kill()
    }
  }, 3500)
  running.once('exit', () => {
    clearInterval(clock)
    if (stopping) return
    if (++failures > 6) {
      console.error('Repeated failures. Check database access and the port.')
      process.exitCode = 1
      return
    }
    console.error('Restarting the match server')
    setTimeout(launch, Math.min(8000, 500 * 2 ** failures))
  })
}
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    stopping = true
    child?.kill()
  })
launch()
