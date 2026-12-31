import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const url = process.env.GAME_URL || 'http://localhost:8787/'
const browsers = [],
  errors = []
async function open(link, width = 1000) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  browsers.push(browser)
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 720 }, hasTouch: true })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message.slice(0, 150))
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 180))
  })
  await page.addInitScript(() => {
    const Original = window.WebSocket
    window.WebSocket = class extends Original {
      constructor(...args) {
        super(...args)
        window.gameSocket = this
        this.addEventListener('message', ({ data }) => {
          const packet = JSON.parse(data)
          if (packet.type === 'motion') window.sample = packet
          if (packet.type === 'welcome') window.connections = (window.connections || 0) + 1
        })
      }
    }
  })
  await page.goto(link)
  await page.waitForSelector('#loading', { state: 'hidden' })
  return page
}
try {
  const h = await open(url)
  await h.tap('#role button')
  await h.tap('#teams')
  for (let i = 0; i < 4; i++) await h.tap('#runners button:first-of-type')
  await h.tap('#resume')
  await h.tap('#multiplayer')
  await h.tap('#createOnline')
  await h.waitForSelector('#codeText')
  const code = await h.textContent('#codeText')
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/)
  const g = await open(url, 390)
  await g.tap('#multiplayer')
  await g.fill('#roomCode', code.toLowerCase())
  await g.tap('#joinOnline')
  await g.waitForSelector('#pickChaser')
  assert.ok(await g.isHidden('#launch'))
  await g.tap('#pickChaser')
  await g.tap('#readyUp:enabled')
  await h.waitForSelector('.checked')
  await h.tap('#readyUp')
  await h.waitForSelector('#launch:enabled')
  await g.screenshot({ path: join(tmpdir(), 'bp-room-mobile.jpg') })
  await h.tap('#launch')
  await g.waitForSelector('#match')
  await h.waitForFunction(() => window.sample?.tick > 5)
  console.log('Matched code, roles and launch passed')
  await h.keyboard.down('Shift')
  await h.keyboard.down('a')
  await g.waitForFunction(
    () =>
      window.sample.players[0][0] < -500 &&
      window.sample.players[0][5] < 1000 &&
      window.sample.players[0][6] === 6800,
  )
  await h.keyboard.up('a')
  await h.keyboard.up('Shift')
  await h.evaluate(() => window.gameSocket.close())
  await h.waitForFunction(() => window.connections === 2)
  await h.waitForFunction(() => window.sample.tick > 60)
  await h.keyboard.down('d')
  await g.waitForFunction(() => window.sample.players[0][0] > -150)
  await h.keyboard.up('d')
  await g.tap('#jump')
  await h.waitForFunction(() => window.sample.players[1][1] > 0)
  console.log('Both seats, jump, automatic reconnection passed')
  await g.keyboard.down('d')
  await g.waitForFunction(() => window.sample.players[1][0] > -550)
  await g.keyboard.up('d')
  await g.keyboard.down('s')
  await h.waitForSelector('#copy p')
  await g.waitForSelector('#copy p')
  await g.keyboard.up('s')
  assert.equal(await g.textContent('#heading'), 'You won!')
  await h.tap('#resume')
  await g.waitForSelector('#party')
  console.log('Server tag, score and regroup passed')
  await g.tap('#readyUp')
  await h.tap('#readyUp')
  await h.tap('#launch:enabled')
  await h.waitForSelector('#match')
  await g.waitForSelector('#match')
  await h.tap('#pause')
  await h.tap('#exit')
  await g.waitForFunction(() => document.querySelector('#notice').textContent.includes('CPU took over'))
  await g.waitForFunction(() => window.sample.round === 2 && window.sample.players[0][6] > 0)
  console.log('Owner exit, CPU takeover and independent simulation passed')
  await g.tap('#pause')
  await g.tap('#exit')
  const friend = await open(url + '#room=' + code)
  assert.equal(await friend.inputValue('#roomCode'), code)
  await friend.tap('#joinOnline')
  await friend.waitForFunction(() => document.querySelector('#roomStatus').classList.contains('error'))
  assert.match(await friend.textContent('#roomStatus'), /not found|closed/i)
  assert.deepEqual(errors, [])
  console.log('Room link, cleanup and stale code handling passed')
} catch (e) {
  for (const b of browsers) {
    const page = b.contexts()[0].pages()[0]
    console.log(
      await page.evaluate(() =>
        ['#roomTitle', '#roomStatus', '#heading', '#notice']
          .map((s) => document.querySelector(s)?.textContent)
          .concat(window.sample?.tick, window.connections),
      ),
    )
  }
  throw e
} finally {
  await Promise.all(browsers.map((b) => b.close()))
}
