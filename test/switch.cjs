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
    await p.waitForSelector('#selector .fixture')
    for(let i=0;i<4;i++)await p.click('#forward')
    assert.equal(await p.innerText('#forward'),'More')
    await p.click('#forward')
    await p.click('#skip')
    await p.click('footer [data-page="Matches"]')
    await p.click('[data-action="fav"][data-value="SA"]')
    await p.locator('[data-action=follow]').first().click()
    await p.locator('[data-action=alertPref]').first().click()
    await p.click('#selector [data-value=cape]')
    await p.waitForSelector('.ground')
    assert.match(await p.innerText('.ground'),/ENG/)
    await p.click('#tabs [data-page=Records]')
    await p.waitForSelector('#teamA')
    assert.equal(await p.inputValue('#teamA'),'ENG')
    await p.click('footer [data-page=Matches]')
    await p.click('[data-action=matchMode][data-value=Season]')
    await p.waitForSelector('table')
    await p.goto(url)
    await p.waitForSelector('.ground')
    await p.waitForURL('**/?match=cape')
    await p.setViewportSize({width:960,height:480})
    await p.waitForSelector('.feed-zone')
    assert.ok(await p.evaluate(()=>document.querySelector('.feed-zone').getBoundingClientRect().top>=document.querySelector('.data-zone').getBoundingClientRect().bottom))
    assert.deepEqual(errors, [])
    console.log(
      'PASS onboarding, switching, follow preferences, records, season, recent match and landscape',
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
