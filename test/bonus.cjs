// Optional browser regression. Run from the project directory with Playwright installed.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
async function run() {
  const server = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      PORT: '0',
      DB_PATH: ':memory:',
      AI_KEY: '',
      REDIS_URL: '',
    },
  })
  let browser
  try {
    const [log] = await once(server.stdout, 'data')
    const url = 'http://127.0.0.1:' + log.toString().trim().split(' ').at(-1)
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
    })
    const p = await browser.newPage({
      viewport: { width: 360, height: 760 },
      isMobile: true,
      hasTouch: true,
    })
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log(e.message)
    })
    p.setDefaultTimeout(12000)
    await p.goto(url)
    await p.click('#skip')
    await p.waitForSelector('.ground')
    await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
    await p.click('[data-page=Settings]')
    await p.selectOption('#language','te')
    await p.click('#tabs [data-page=Commentary]')
    await p.waitForFunction(()=>/[ఀ-౿]/.test(document.querySelector('.calls').innerText))
    await p.click('[data-page=Settings]')
    await p.selectOption('#language','hi')
    await p.click('#tabs [data-page=Commentary]')
    await p.waitForFunction(()=>/[ऀ-ॿ]/.test(document.querySelector('.calls').innerText))
    await p.click('#tabs [data-page=Live]')
    await p.click('.actions [data-page="Ask the Match"]')
    await p.evaluate(()=>{
      window.SpeechRecognition=class {
        start(){this.onresult({results:[[{transcript:'What is the score?'}]]})}
      }
    })
    await p.click('[data-action=voice]')
    await p.waitForFunction(()=>document.querySelector('#answers')?.innerText.includes('Game '))
    await p.click('#tabs [data-page=Scorecard]')
    await p.waitForSelector('#content table')
    await p.context().setOffline(true)
    await p.reload()
    await p.waitForSelector('#content table')
    assert.ok(await p.locator('#content table').count()>=2)
    assert.deepEqual(errors,[])
    console.log('PASS Telugu and Hindi, mocked speech transcript to Q&A, service worker offline scorecard reload')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
