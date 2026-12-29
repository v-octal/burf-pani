import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { tmpdir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { validLAN } from '../src/peer.ts'

const url = process.env.GAME_URL ?? pathToFileURL(join(process.cwd(), 'dist/Burf-Pani.html')).href
const ip = Object.values(networkInterfaces())
  .flat()
  .find((i) => i.family === 'IPv4' && !i.internal && validLAN(i.address))?.address
const browsers = []
const errors = []
async function open(width, height) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  browsers.push(browser)
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: true })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => {
    console.error(err)
    errors.push(err)
  })
  // Observe real outgoing frames without replacing the game or the transport.
  await page.addInitScript(() => {
    const send = RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send = function (data) {
      const p = JSON.parse(data)
      if (p.type === 'state') window.frame = p.frame
      return send.call(this, data)
    }
  })
  await page.goto(url)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  return page
}
async function shot(page, name) {
  await page.screenshot({ path: join(tmpdir(), 'p2p-' + name + '.jpg'), quality: 90 })
}
async function exchange(h, g, friend = false, role = 'Riya · Chaser') {
  if (!friend) {
    await h.tap('#multiplayer')
    await h.tap('#host')
    if (ip && !process.env.AUTO_LAN) {
      if (!(await h.isVisible('#lan'))) await h.tap('#lanOptions summary')
      await h.fill('#lan', ip)
    }
  }
  await h.tap('#invite')
  await h.waitForFunction(() => document.querySelector('#outCode').value.startsWith('BP1-invite.'))
  const invite = await h.inputValue('#outCode')
  await g.tap('#multiplayer')
  await g.tap('#join')
  await g.fill('#inCode', 'bad code')
  await g.tap('#connect')
  assert.match(await g.textContent('#roomStatus'), /complete/)
  await g.fill('#inCode', invite)
  await g.tap('#connect')
  await g.waitForFunction(() => document.querySelector('#outCode').value.startsWith('BP1-reply.'))
  const reply = await g.inputValue('#outCode')
  await h.fill('#inCode', reply)
  await h.tap('#connect')
  await h.waitForSelector('#launch')
  await g.waitForSelector('#roster b')
  await shot(g, 'roster')
  assert.ok((await g.textContent('#roster b')).includes(role))
}
async function launch(h, g) {
  await h.tap('#launch')
  await g.waitForSelector('#match')
  await h.waitForFunction(() => window.frame?.tick > 0)
  console.log('Connected')
}
try {
  const host = await open(1000, 640)
  const guest = await open(390, 844)
  await shot(host, 'lobby')
  await shot(guest, 'mobile')
  await host.tap('#role button')
  await host.tap('#teams')
  for (let n = 0; n < 4; n++) await host.tap('#runners button:first-of-type')
  await host.tap('#resume')
  await exchange(host, guest)
  await launch(host, guest)
  await host.waitForFunction(() =>
    Array.from(document.querySelectorAll('.tag')).some(
      (el) => !el.hidden && el.textContent.includes('★ Riya'),
    ),
  )
  assert.equal(await guest.textContent('#score span'), '0 / 1')
  assert.equal(await host.isVisible('#sprint'), false)
  assert.equal(await guest.isVisible('#sprint'), true)
  await guest.tap('#pov')
  assert.equal(await guest.textContent('#pov span'), '1st Person')
  assert.equal(await host.textContent('#pov span'), '3rd Person')
  await host.tap('#pause')
  await guest.tap('#jump')
  await host.waitForFunction(() => window.frame.players[1].y > 0)
  await guest.keyboard.down('d')
  await host.waitForFunction(() => window.frame.players[1].x > -0.55)
  await guest.keyboard.up('d')
  await guest.keyboard.down('s')
  await host.waitForSelector('#copy p')
  await guest.waitForSelector('#copy p')
  await guest.keyboard.up('s')
  assert.equal(await guest.textContent('#heading'), 'You won!')
  assert.equal(await host.textContent('#heading'), 'Round over')
  assert.equal(await guest.isVisible('#resume'), false)
  console.log('Remote movement, jump, camera, menu and score passed')
  await host.tap('#resume')
  await guest.waitForSelector('#modal', { state: 'hidden' })
  await guest.waitForFunction(() => document.querySelector('#score span').textContent === '0 / 1')
  await guest.tap('#pause')
  await guest.tap('#exit')
  await host.waitForFunction(() => document.querySelector('#notice').textContent.includes('CPU took over'))
  await host.waitForSelector('#copy p')
  await host.tap('#exit')
  console.log('Rematch and CPU handoff passed')
  await host.tap('#role button')
  await host.tap('#teams')
  await host.tap('#runners button:last-of-type')
  await host.tap('#resume')
  const friend = await open(810, 510)
  await exchange(host, guest, false, 'Riya · Runner')
  await exchange(host, friend, true, 'Kabir · Runner')
  await guest.waitForFunction(() => document.querySelectorAll('#roster > *').length === 3)
  await launch(host, guest)
  await friend.waitForSelector('#match')
  await guest.keyboard.down('d')
  await host.waitForFunction(() => window.frame.players[1].x > -0.45)
  await guest.keyboard.up('d')
  await guest.keyboard.down('s')
  await guest.waitForSelector('#jump[aria-label="Call for Pani"]')
  await guest.keyboard.up('s')
  assert.equal(await guest.isVisible('#swap'), false)
  await host.keyboard.down('s')
  await host.waitForFunction(() => window.frame.players[0].z > 14)
  await host.keyboard.up('s')
  await guest.tap('#jump')
  await host.waitForFunction(() => window.frame.players[1].call > 0)
  await friend.waitForFunction(() =>
    document.querySelector('#objective span').textContent.includes('Riya needs Pani'),
  )
  await friend.keyboard.down('a')
  await host.waitForFunction(() => window.frame.players[2].x < window.frame.players[1].x + 0.5)
  await friend.keyboard.up('a')
  await friend.keyboard.down('s')
  await host.waitForFunction(() => window.frame.players[1].thaw > 0)
  await friend.keyboard.up('s')
  await host.waitForFunction(() => window.frame.players[2].saves === 1)
  await guest.waitForSelector('#jump[aria-label="Jump"]')
  console.log('Two guests, frozen call and human rescue passed')
  await friend.tap('#pause')
  await friend.tap('#exit')
  await guest.waitForFunction(() => document.querySelector('#notice').textContent.includes('Kabir left'))

  await host.tap('#pause')
  await host.tap('#exit')
  await guest.waitForFunction(() =>
    document.querySelector('#roomStatus').textContent.includes('Host disconnected'),
  )
  await guest.tap('#roomBack')
  await guest.tap('#play')
  assert.equal(await guest.textContent('#score span'), '0 / 5')
  assert.deepEqual(errors, [])
  console.log('Room shutdown and solo recovery passed')
} catch (e) {
  for (const [i, b] of browsers.entries()) {
    const page = b.contexts()[0].pages()[0]
    console.log(
      await page.evaluate(() =>
        ['#roomTitle', '#roomStatus', '#heading', '#objective span']
          .map((s) => document.querySelector(s)?.textContent)
          .concat(window.frame?.players.map((p) => [p.x, p.z])),
      ),
    )
    await shot(page, 'error' + i)
  }
  throw e
} finally {
  await Promise.all(browsers.map((b) => b.close()))
}
