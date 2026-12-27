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
    await p.waitForSelector('.chance .balance')
    const view = async (name) => {
      if (process.env.SNAP)
        await p.screenshot({ path: '/tmp/view-' + name + '.png' })
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
    }
    const page = async (name) =>
      p
        .locator('[data-page="' + name + '"]:visible')
        .first()
        .click()
    await p
      .locator('.chance')
      .evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await p.waitForSelector('.trend')
    await view('model')
    await p.locator('.trend').tap({position:{x:70,y:42}})
    const saved=await p.innerText('.probRead')
    await p.waitForTimeout(3000)
    assert.equal(await p.innerText('.probRead'),saved)
    await p.click('[data-action=probLive]')
    assert.notEqual(await p.innerText('.probRead'),saved)
    await p.click('[data-value=fans]')
    await p.click('#chance [data-page=Profile]')
    await p.click('[data-action=register]')
    await p.fill('[name=name]', 'Test Fan')
    await p.fill('[name=email]', 'fan@example.net')
    await p.fill('[name=password]', 'test-only-pass')
    await p.click('#authBox button')
    await p.locator('.voteBtns button').first().click()
    await p.waitForFunction(() =>
      document.querySelector('.chance').innerText.includes('Your vote'),
    )
    await view('vote')
    await page('Overs')
    await view('overs')
    await p.locator('.overTable .results button').first().click()
    await p.waitForSelector('.archive-label')
    await page('Stats')
    await p.waitForSelector('.worm')
    await view('chart')
    await p.selectOption('#graphOver', { index: 1 })
    await p.locator('.inspect .results button').first().click()
    const before = await p.innerText('.openReplay')
    await p.waitForTimeout(3000)
    assert.equal(await p.innerText('.openReplay'), before)
    await p.locator('.worm').tap({ position: { x: 110, y: 50 } })
    await p.locator('#delivery').press('ArrowLeft')
    await page('Info')
    assert.equal(await p.locator('.squadList>div').count(), 11)
    await p.click('[data-action=section][data-value="1"]')
    assert.equal(await p.locator('.squadList>div').count(), 4)
    await p.click('[data-action=squad][data-value="0"]')
    await p.click('[data-action=section][data-value="2"]')
    assert.equal(await p.locator('.squadList>div').count(), 5)
    await view('staff')
    await page('Commentary')
    await view('commentary')
    for (const width of [320, 390, 430]) {
      await p.setViewportSize({ width, height: 740 })
      for (const name of ['Live', 'Overs', 'Stats', 'Info', 'Commentary']) {
        await page(name)
        await view(name + width)
      }
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS mobile poll, over replay, graph, squads, commentary and widths',
    )
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
