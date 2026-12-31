import { X, Z } from '../src/game.ts'
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 950, height: 570 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  // Drive repeatable player positions without adding debugging controls to the game.
  await page.route('**/src/game.ts*', async (route) => {
    const source = await route.fetch()
    await route.fulfill({
      response: source,
      body:
        (await source.text()) +
        `
     LocalHost.prototype.advance=function(){
       const f=this.read()
       Object.assign(f.players[0],window.pose)
       for(const q of f.players.slice(1)) {q.x=-15;q.z=-14}
     }
   `,
    })
  })
  await page.goto('http://127.0.0.1:5173')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await page.locator('#play').click()
  await page.waitForTimeout(1250)
  async function view(name, x, z, yaw = 0, pitch = 0, first = false) {
    await page.evaluate(
      ({ x, z, yaw, pitch }) => {
        window.pose = { x, z }
        const movementX = Math.round(((window.angle || 0) - yaw) / 0.0034)
        const movementY = Math.round(((window.tilt || 0) - pitch) / 0.0031)
        window.angle = (window.angle || 0) - movementX * 0.0034
        window.tilt = (window.tilt || 0) - movementY * 0.0031
        document.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY }))
      },
      { x, z, yaw, pitch },
    )
    await page.waitForTimeout(400)
    const path = join(tmpdir(), 'bp-' + name + '.jpg')
    const shot = await page.screenshot({ path, quality: 88 })
    if (first) {
      assert.equal(await page.locator('#pov span').textContent(), '1st Person')
      console.log(path)
      return
    }
    // A valid camera transform alone cannot detect an avatar hidden by scenery.
    const jerseyPixels = await page.evaluate(async (base64) => {
      const image = new Image()
      image.src = 'data:image/jpeg;base64,' + base64
      await image.decode()
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(image, 430, 295, 90, 105, 0, 0, 90, 105)
      const pixels = ctx.getImageData(0, 0, 90, 105).data
      let red = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 130 && pixels[i + 1] < 70 && pixels[i + 2] < 75) red++
      }
      return red
    }, shot.toString('base64'))
    assert.ok(jerseyPixels > 350, name + ': player obscured (' + jerseyPixels + ' red pixels)')
    console.log(path)
  }
  await view('wall', 0, Z)
  await view('bench', -6, 7.65)
  await view('tree', -13, 3.35)
  await view('cart', 10, 3.65)
  await view('corner', X, Z, Math.PI / 4)
  await view('canopy', 13, -12, 0, -0.74)
  await view('up', -9.5, -8.6, 0, 0.55)
  await view('side', X - 0.1, -7, 0.39, 0)
  await page.keyboard.press('v')
  await page.keyboard.press('v')
  await view('switch', -2, 2)
  if (process.argv.includes('--tour')) {
    await page.keyboard.press('v')
    await page.setViewportSize({ width: 1280, height: 760 })
    await view('homes', 2.1, -8.1, -0.18, 0.292, true)
    await view('facade', 9, -14, 0.37, 0.36, true)
    await view('market', 2, 10, Math.PI, 0.146, true)
    await view('rickshaw', -12.8, -2.191, -0.69, -0.063, true)
    await view('umbrella', 8, 9.48, -0.44, 0.019, true)
    await view('bark', -9, 10, 0.621, 0.37, true)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
