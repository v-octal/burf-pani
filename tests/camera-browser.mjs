import { boom } from '../src/camera.ts'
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
  // Read the actual transformed surfaces after the lobby switches to match
  // layout. Checking the projected jersey alone misses sliced side walls.
  await page.route('**/src/world.ts*', async (route) => {
    const source = await route.fetch()
    const body = (await source.text()).replace(
      'const scenery = group(scene)',
      `const scenery = group(scene)
       window.streetBounds = () => scenery.children.map(side => new T.Box3().setFromObject(side, true))
       window.curbDepths = (x, z) => {
         const ray = new T.Raycaster(new T.Vector3(0.23, 0.09, 0.23), new T.Vector3(x, 0, z))
         return ray.intersectObject(paving).map(hit => hit.distance)
       }`,
    )
    await route.fulfill({ response: source, body })
  })
  await page.goto('http://127.0.0.1:5173')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await page.locator('#play').click()
  await page.waitForTimeout(1250)
  const sides = await page.evaluate(() => window.streetBounds())
  assert.equal(sides.length, 4)
  const clearance = [-sides[0].max.z - Z, -sides[1].max.x - X, sides[2].min.z - Z, sides[3].min.x - X]
  console.log('Street clearance', clearance)
  for (const gap of clearance) assert.ok(gap >= boom + 0.2, 'Scenery intersects camera orbit at ' + gap)
  // At ankle height the first hit must be the striped face alone. A
  // coincident sidewalk face won the depth test on alternating frames.
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const depths = await page.evaluate(([x, z]) => window.curbDepths(x, z), [x, z])
    assert.ok(
      depths.length > 0 && depths.slice(1).every((d) => d - depths[0] > 0.01),
      'Overlapping curb faces in direction ' + [x, z] + ' at ' + depths,
    )
  }
  async function view(name, x, z, yaw = 0, pitch = 0, first = false) {
    await page.evaluate(
      ({ x, z, yaw, pitch }) => {
        window.pose = { x, z }
        const movementX = Math.round(((window.angle || 0) - yaw) / 0.0034)
        const movementY = Math.round(((window.tilt || 0) - pitch) / 0.0031)
        window.angle = (window.angle || 0) - movementX * 0.0034
        window.tilt = (window.tilt || 0) - movementY * 0.0031
        document
          .querySelector('#view')
          .dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true, buttons: 1 }))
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
  await view('north-corner', -X, -Z, (-3 * Math.PI) / 4, -0.7)
  await view('shopfront', X, 0, Math.PI / 2, 0.55)
  await view('sideline', X, 0)
  await view('west-tree', -X, -20, -Math.PI / 2)
  await view('east-tree', X, -17, Math.PI / 2)
  await view('pole', -X, 9, -Math.PI / 2, 0.5)
  await view('southwest', -X, Z, -Math.PI / 4)
  await view('northeast', X, -Z, (3 * Math.PI) / 4)
  await view('canopy', 13, -12, 0, -0.74)
  await view('up', -9.5, -8.6, 0, 0.55)
  await view('side', X - 0.1, -7, 0.39, 0)
  await page.keyboard.press('v')
  await view('first-edge', X, 8, -Math.PI / 2, 0, true)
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
