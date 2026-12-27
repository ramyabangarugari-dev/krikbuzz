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
    const snap=async(name)=>{
      if(process.env.SNAP)await p.screenshot({path:'/tmp/'+name+'.png',fullPage:true})
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    await p.waitForSelector('#homeTable table')
    await snap('home34')
    if(process.env.SNAP)await p.screenshot({path:'/tmp/day34.png'})
    const actions=await p.locator('.actions button').first().evaluate(el=>getComputedStyle(el).backgroundColor)
    assert.equal(actions,'rgb(4, 36, 42)')
    if(process.env.SNAP){
      await p.locator('#homeTable').evaluate(node=>node.scrollIntoView({block:'center'}))
      await p.screenshot({path:'/tmp/points34.png'})
    }
    await p.setViewportSize({width:320,height:660})
    await p.click('#tabs [data-page=Stats]')
    await p.waitForSelector('.donut')
    await snap('stats34')
    await p.click('#tabs [data-page=Scorecard]')
    await snap('score34')
    await p.click('#tabs [data-page=Live]')
    await p.setViewportSize({width:360,height:760})
    await p.click('[data-action=seasonHome]')
    await p.waitForSelector('.secondary .league table')
    await p.click('#tabs [data-page=Commentary]')
    await p.waitForSelector('.calls'); if(process.env.SNAP)await p.screenshot({path:'/tmp/calls34.png'})
    await p.click('[data-value="Over summary"]')
    await p.waitForSelector('.overTable')
    await p.click('[data-value="Key moments"]')
    await p.waitForSelector('.journey')
    await p.click('[data-value="All"]')
    await p.waitForSelector('.calls')
    await p.click('[data-page=Settings]')
    await p.click('[data-value=Dark]')
    await p.click('#tabs [data-page=Live]')
    await p.waitForSelector('#homeTable')
    await snap('night34')
    assert.deepEqual(errors,[])
    console.log('PASS points table, filters, mobile widths and theme switch')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
