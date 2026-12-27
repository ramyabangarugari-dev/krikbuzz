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
      isMobile: true,
      hasTouch: true,
      viewport: { width: 320, height: 660 },
    })
    p.setDefaultTimeout(15000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript(() => {
      // Simulate losing data immediately after the first replayed delivery.
      const Native = window.WebSocket
      window.WebSocket = class extends Native {
        constructor(url) {
          super(url)
          this.addEventListener('message', (e) => {
            if (window.cutOnce && JSON.parse(e.data).type === 'ball') {
              window.cutOnce = false
              setTimeout(() => this.close(), 0)
            } else if (window.cutOnce === false && window.blocking === this)
              e.stopImmediatePropagation()
            if (window.cutOnce === false && !window.blocking)
              window.blocking = this
          })
        }
      }
    })
    await p.goto(url)
    await p.click('#skip')
    const sync = () =>
      p.waitForFunction(
        () =>
          document.querySelector('#status').textContent.includes('Synced') ||
          document
            .querySelector('#liveStrip .sync')
            ?.textContent.includes('LIVE'),
      )
    await sync()
    if (process.env.MOBILE_IMAGE)
      await p.screenshot({ path: process.env.MOBILE_IMAGE })
    const layout = await p.evaluate(() => ({
      bowler: document
        .querySelector('.figures .row:last-child')
        .getBoundingClientRect().bottom,
      footer: document.querySelector('footer').getBoundingClientRect().top,
      width: document.documentElement.scrollWidth,
    }))
    console.log(layout)
    assert.ok(layout.bowler <= layout.footer && layout.width <= 320)
    await p.click('[data-page=Shots]')
    await p.selectOption('#over', '2')
    await p.reload()
    await p.waitForSelector('#over')
    await sync()
    assert.equal(await p.inputValue('#over'), '2')
    await p.locator('[data-action=shot]').first().click()
    const selected = await p
      .locator('[data-action=shot].active')
      .getAttribute('data-value')
    await p.reload()
    await p.waitForSelector('#over')
    await sync()
    assert.equal(
      await p.locator('[data-action=shot].active').getAttribute('data-value'),
      selected,
    )
    console.log('Over and shot restored')
    const seq = await p.evaluate(
      () => JSON.parse(localStorage.balls).at(-1).seq,
    )
    await p.context().setOffline(true)
    await p.evaluate(() => dispatchEvent(new Event('offline')))
    await p.waitForTimeout(5500)
    await p.evaluate(() => {
      window.cutOnce = true
    })
    await p.context().setOffline(false)
    await p.evaluate(() => dispatchEvent(new Event('online')))
    await sync()
    const missed = await p.innerText('#status [data-page="Catch up"]')
    console.log('Interrupted recovery', missed)
    assert.ok(parseInt(missed) >= 2)
    assert.ok(await p.evaluate(() => !!window.blocking))
    assert.ok(
      (await p.evaluate(() => JSON.parse(localStorage.balls).at(-1).seq)) >=
        seq + 2,
    )
    await p.evaluate(() => {
      const list = JSON.parse(localStorage.balls)
      list.at(-1).at = -1
      localStorage.balls = JSON.stringify(list)
    })
    await p.reload()
    await sync()
    assert.ok(
      await p.evaluate(() =>
        JSON.parse(localStorage.balls).every((b) => b.at > 0),
      ),
    )
    assert.deepEqual(errors, [])
    console.log('Stale checkpoint replaced')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
