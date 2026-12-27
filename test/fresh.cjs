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
    await p.click('#tabs [data-page=Commentary]')
    await p.click('[data-value="Over summary"]')
    await p.click('[data-action=innings][data-value="1"]')
    await p.evaluate(()=>scrollTo(0,135))
    await p.waitForFunction(()=>scrollY>90)
    await p.click('[data-action=innings][data-value="2"]')
    await p.evaluate(()=>scrollTo(0,135))
    await p.waitForFunction(()=>scrollY>90)
    const first=await p.evaluate(()=>JSON.parse(localStorage.balls).at(-1).seq)
    for(let i=1;i<=7;i++){
      await p.waitForFunction(seq=>Number(document.querySelector('.overTable section')?.dataset.seq)>=seq,first+i)
      const result=await p.evaluate(()=>{
        const b=JSON.parse(localStorage.balls).at(-1)
        const row=document.querySelector('.overTable section')
        return {lag:Date.now()-b.at, seq:b.seq, rendered:Number(row.dataset.seq), over:b.over, shown:Number(row.querySelector('b').innerText), jump:!document.querySelector('#jump').hidden}
      })
      console.log(result)
      assert.equal(result.seq,result.rendered)
      assert.equal(result.over,result.shown)
      assert.equal(result.jump,false)
    }
    await p.click('[data-value="All"]')
    await p.evaluate(()=>scrollTo(0,640))
    await p.waitForSelector('#jump:visible')
    await p.evaluate(()=>scrollTo(0,0))
    await p.waitForSelector('#jump',{state:'hidden'})
    assert.deepEqual(errors,[])
    console.log('PASS live summary and optional history shortcut')
  } finally {
    await browser?.close()
    server.kill()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
