import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { tmpdir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import jsQR from 'jsqr'
import { validLAN, readCode, hasPublicRoute } from '../src/peer.ts'

const url = process.env.GAME_URL ?? pathToFileURL(join(process.cwd(), 'dist/Burf-Pani.html')).href
const ip = Object.values(networkInterfaces())
  .flat()
  .find((i) => i.family === 'IPv4' && !i.internal && validLAN(i.address))?.address
const browsers = []
const errors = []
async function open(width, height) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  browsers.push(browser)
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true })
  const page = await context.newPage()
  const cached = browsers.length === 1 ? process.env.CACHED_HOST : process.env.CACHED_GUEST
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => {
    console.error(err)
    errors.push(err)
  })
  // Observe real outgoing frames without replacing the game or the transport.
  await page.addInitScript(
    (delay) => {
      const create = RTCPeerConnection.prototype.createDataChannel
      RTCPeerConnection.prototype.createDataChannel = function (...args) {
        window.latestPeer = this
        return create.apply(this, args)
      }
      const send = RTCDataChannel.prototype.send
      RTCDataChannel.prototype.send = function (data) {
        const p = JSON.parse(data)
        if (p.type === 'state') window.frame = p.frame
        if (p.type === 'motion') {
          window.frame = {
            tick: p.tick,
            players: p.players.map((row) => ({
              x: row[0] / 1000,
              y: row[1] / 1000,
              z: row[2] / 1000,
              call: row[8] / 1000,
              thaw: row[9] / 1000,
              saves: row[11],
            })),
          }
          window.fastMotion = !this.ordered && this.maxRetransmits === 0
        }
        if (window.stall && this.label === 'motion') return
        if (delay && this.label === 'motion') {
          // Drop one in ten updates and delay every fourth long enough to
          // arrive after its successor. Keep the real WebRTC connection.
          const n = (window.sentMotion = (window.sentMotion ?? 0) + 1)
          if (n % 10)
            setTimeout(
              () => {
                if (this.readyState === 'open') send.call(this, data)
              },
              delay + (n % 4 ? 0 : 65),
            )
          return
        }
        return send.call(this, data)
      }
    },
    Number(process.env.MOTION_DELAY_MS ?? 0),
  )
  if (new URL(url).hostname === 'game.test') {
    await page
      .context()
      .route('https://game.test/**', (r) =>
        r.fulfill({ path: cached || join(process.cwd(), 'dist/Burf-Pani.html'), contentType: 'text/html' }),
      )
  }
  await page.goto(url)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  return page
}
async function shot(page, name) {
  await page.screenshot({ path: join(tmpdir(), 'p2p-' + name + '.jpg'), quality: 90 })
}
async function readQR(page) {
  await page.tap('#toggleQR')
  await page.waitForSelector('#qr')
  const { width, pixels } = await page.locator('#qr').evaluate((canvas) => {
    const width = canvas.width
    const data = canvas.getContext('2d').getImageData(0, 0, width, width).data
    let binary = ''
    for (let i = 0; i < data.length; i += 4) binary += String.fromCharCode(data[i])
    return { width, pixels: btoa(binary) }
  })
  const rgba = new Uint8ClampedArray(width * width * 4)
  Buffer.from(pixels, 'base64').forEach((value, i) => {
    rgba.fill(value, i * 4, i * 4 + 3)
    rgba[i * 4 + 3] = 255
  })
  const qr = jsQR(rgba, width, width)
  assert.ok(qr && qr.data === (await page.inputValue('#outLink')), 'QR should decode to the full game link')
  await page.tap('#toggleQR')
  return qr.data
}
async function exchange(h, g, friend = false, role = 'Chaser') {
  if (!friend) {
    await h.tap('#multiplayer')
    if (await h.isVisible('#direct')) await h.tap('#direct')
    if (!process.env.LAN_ONLY) assert.ok(await h.isChecked('#internet'))
    if (process.env.LAN_ONLY) await h.uncheck('#internet')
    await h.tap('#host')
    assert.ok(await h.isDisabled('#launch'))
    await shot(h, 'host')
    if (ip && process.env.LAN_ONLY) {
      if (!(await h.isVisible('#lan'))) await h.tap('#lanOptions summary')
      await h.fill('#lan', ip)
      await h.tap('#lanOptions summary')
    }
  }
  await h.tap('#invite')
  await h.waitForFunction(() => document.querySelector('#outCode').value.startsWith('BP2-invite.'))
  const invite = await h.inputValue('#outCode')
  const direct = role === 'Chaser' && url.startsWith('https:')
  if (direct) {
    const link = await readQR(h)
    assert.equal(new URL(link).hash.startsWith(process.env.LAN_ONLY ? '#lan=' : '#join='), true)
    await g.goto('about:blank')
    await g.goto(link)
    await g.waitForSelector('#connect')
    assert.equal(new URL(g.url()).hash, '')
    assert.equal(await g.isChecked('#internet'), !process.env.LAN_ONLY)
    assert.equal(await g.evaluate(() => !!window.latestPeer), false)
    await shot(g, 'join-link')
  } else {
    await g.tap('#multiplayer')
    if (await g.isVisible('#direct')) await g.tap('#direct')
    if (process.env.LAN_ONLY) await g.uncheck('#internet')
    await g.tap('#join')
    await g.fill('#inCode', 'bad code')
    await g.tap('#connect')
    assert.match(await g.textContent('#roomStatus'), /complete/)
    await g.fill('#inCode', friend ? await h.inputValue('#outLink') : invite)
  }
  await g.tap('#connect')
  await g.waitForFunction(() => document.querySelector('#outCode').value.startsWith('BP2-reply.'))
  const reply = await g.inputValue('#outCode')
  const routes = [
    hasPublicRoute(readCode(invite, 'invite').sdp),
    hasPublicRoute(readCode(reply, 'reply').sdp),
  ]
  console.log('Public STUN candidates on host and guest:', routes)
  if (process.env.LAN_ONLY) assert.deepEqual(routes, [false, false])
  if (process.env.REQUIRE_STUN) assert.ok(routes[0])
  if (direct) {
    const replyLink = await readQR(g)
    const tab = await h.context().newPage()
    await tab.goto(replyLink)
    await tab.waitForFunction(
      () => document.querySelector('#roomTitle').textContent === 'Reply delivered',
      null,
      { timeout: 15000 },
    )
    assert.equal(new URL(tab.url()).hash, '')
    assert.ok(await h.isHidden('#launch'))
    assert.equal(await h.textContent('#roomStatus'), 'Reply received')
    await tab.close()
    await h.bringToFront()
    console.log('Invite and reply QR round trip, cross-tab delivery and host approval passed')
  } else await h.fill('#inCode', friend ? await g.inputValue('#outLink') : reply)
  await h.tap('#connect')
  await h.waitForSelector('#launch')
  await g.waitForSelector('#roster b')
  const pair = await g.evaluate(async () => {
    const stats = await window.latestPeer.getStats()
    const connection = [...stats.values()].find((s) => s.type === 'transport')
    const selected = stats.get(connection.selectedCandidatePairId)
    return [
      stats.get(selected.localCandidateId).candidateType,
      stats.get(selected.remoteCandidateId).candidateType,
    ]
  })
  console.log('Selected ICE route on guest:', pair)
  if (process.env.REQUIRE_STUN) assert.ok(pair.includes('srflx'))

  assert.equal(await g.textContent('.member.mine span'), 'Choosing…')
  assert.ok(await g.isDisabled('#readyUp'))
  assert.ok(await h.isDisabled('#launch'))
  await g.tap('#pick' + role)
  await g.waitForSelector('#pick' + role + '[aria-pressed=true]')
  await g.tap('#readyUp')
  await g.waitForSelector('.mine .checked')
  await g.waitForSelector('[data-portrait]', { state: 'detached' })
  await shot(g, 'roster')
}
async function launch(h, g) {
  await h.tap('#readyUp')
  await h.waitForSelector('#launch:enabled')
  await shot(h, 'ready')
  await h.tap('#launch')
  await g.waitForSelector('#match')
  await h.waitForFunction(() => window.frame?.tick > 0)
  if (process.env.CACHED_HOST || process.env.CACHED_GUEST) {
    assert.equal(await h.evaluate(() => window.fastMotion), undefined)
    console.log('Connected via legacy channel')
  } else {
    await h.waitForFunction(() => window.fastMotion === true)
    console.log('Connected via unordered motion channel')
  }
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
  if (!process.env.CACHED_HOST && !process.env.CACHED_GUEST) {
    await guest.tap('#pause')
    await guest.waitForFunction(() => document.querySelector('#connection')?.textContent.includes(' ms'))
    await host.evaluate(() => {
      window.stall = true
    })
    await guest.waitForSelector('#time[data-waiting]')
    await host.evaluate(() => {
      window.stall = false
    })
    await guest.waitForSelector('#time:not([data-waiting])')
    await guest.tap('#resume')
    console.log('Guest detected a host stall and recovered')
  }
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
  await guest.waitForSelector('#party')
  await host.tap('#pickRunner')
  await guest.waitForSelector('#pickRunner:enabled')
  await guest.tap('#pickRunner')
  await host.waitForSelector('#pickChaser:enabled')
  await host.tap('#pickChaser')
  assert.ok(await host.isDisabled('#pickRunner'))
  await guest.tap('#readyUp')
  await guest.waitForSelector('.mine .checked')
  await launch(host, guest)
  await guest.waitForSelector('#modal', { state: 'hidden' })
  await guest.waitForFunction(() => document.querySelector('#score span').textContent === '0 / 1')
  assert.ok(await host.isVisible('#sprint'))
  assert.ok(await guest.isHidden('#sprint'))
  await guest.tap('#pause')
  await guest.tap('#exit')
  await host.waitForFunction(() => document.querySelector('#notice').textContent.includes('CPU took over'))
  await host.tap('#pause')
  await host.tap('#exit')
  console.log('Rematch and CPU handoff passed')
  await host.tap('#role button')
  await host.tap('#teams')
  await host.tap('#runners button:last-of-type')
  await host.tap('#resume')
  const friend = await open(810, 510)
  await exchange(host, guest, false, 'Runner')
  await exchange(host, friend, true, 'Runner')
  await guest.waitForFunction(() => document.querySelectorAll('#roster > *').length === 3)
  await guest.tap('#readyUp')
  await host.waitForFunction(() => document.querySelectorAll('.member .checked').length === 1)
  assert.ok(await host.isDisabled('#launch'))
  await guest.tap('#readyUp')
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
