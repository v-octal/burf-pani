import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// Stage repeatable plays in the dev build. Only the clock and starting positions
// are scripted. Keyboard, touch, movement, AI, collisions and HUD run as usual.
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1250, height: 740 },
      hasTouch: touch,
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.route('**/src/game.ts*', async (route) => {
      const source = await route.fetch()
      await route.fulfill({
        response: source,
        body:
          (await source.text()) +
          `
      const advance=LocalHost.prototype.advance
      LocalHost.prototype.advance=function(){
        const f=this.read()
        const [me,friend]=f.players
        if(!window.staged){
          const runner=!me.chaser
          Object.assign(me,runner?{frozen:true,x:0,z:10}:{x:-6,z:10.3})
          Object.assign(friend,runner?{x:0,z:6}:{x:-6,z:2.7})
          window.staged=true
        }
        const cmd=this.inputs.get(this.localId)
        window.command=cmd
        if(cmd.jump||cmd.relay||window.ticks){
          const n=window.ticks|| (cmd.jump?16:1)
          window.ticks=0
          advance.call(this,n/60+0.00001)
        }
        window.game={f,id:this.localId}
      }
    `,
      })
    })
    const save = async (name) => {
      const path = join(tmpdir(), 'bp-' + name + '.jpg')
      await page.screenshot({ path, quality: 91 })
      console.log(path)
    }
    const wait = (fn) => page.waitForFunction(fn, null, { timeout: 6000 })
    await page.route('**/src/camera.ts*', async (route) => {
      const source = await route.fetch()
      await route.fulfill({
        response: source,
        body:
          (await source.text()) +
          `
        const follow = ChaseCamera.prototype.follow
        ChaseCamera.prototype.follow = function (p, yaw, pitch, dt) {
          window.viewAngles = { yaw, pitch }
          return follow.call(this, p, yaw, pitch, dt)
        }
      `,
      })
    })
    await page.goto(process.env.GAME_URL ?? 'http://127.0.0.1:5173')
    await page.locator('#loading').waitFor({ state: 'hidden' })
    if (!touch) {
      await page.locator('#play').click()
      await wait(() => window.staged)
      const runTicks = async (n) => {
        const goal = await page.evaluate((n) => {
          window.ticks = n
          return window.game.f.tick + n
        }, n)
        await page.waitForFunction((n) => window.game.f.tick >= n, goal)
      }
      const jump = async () => {
        await page.keyboard.down('w')
        await page.keyboard.press('Space')
        await page.keyboard.up('w')
        await wait(() => window.game.f.players[0].vault)
      }
      const turn = async (x) =>
        page.evaluate((movementX) => document.dispatchEvent(new MouseEvent('mousemove', { movementX })), x)
      await jump()
      await turn(308)
      await save('vault')
      await turn(-308)
      await runTicks(20)
      await wait(() => !window.game.f.players[0].vault)
      await page.evaluate(() => Object.assign(window.game.f.players[0], { x: -0.77, z: -7 }))
      await jump()
      await turn(-348)
      await save('plant')
      await runTicks(10)
      await save('crates')
      await runTicks(16)
      await save('landing')
      await runTicks(10)
      await turn(348)
      await page.keyboard.down('w')
      await page.keyboard.down('Shift')
      await runTicks(30)
      await page.keyboard.up('Shift')
      assert.ok(Number(await page.locator('#energy').getAttribute('aria-valuenow')) < 65)
      await wait(() => Math.abs(window.command.x) < 0.01)
      await page.mouse.wheel(120, 20)
      await wait(() => window.command.x < -0.3 && window.viewAngles.pitch > 0.05)
      await page.keyboard.press('v')
      await page.mouse.wheel(-120, -20)
      await wait(() => Math.abs(window.command.x) < 0.01)
      await turn(-130)
      await wait(() => window.command.x < -0.35)
      await page.keyboard.up('w')
      await page.keyboard.press('v')
      await page.keyboard.press('Escape')
      await page.locator('#invertTrackpad').uncheck()
      await page.locator('#resume').click()
      await page.keyboard.down('w')
      await page.mouse.wheel(120, 20)
      await wait(() => Math.abs(window.command.x) < 0.05 && window.viewAngles.pitch < -0.05)
      await page.keyboard.up('w')
      await page.keyboard.press('Escape')
      await page.locator('#exit').click()
      await page.evaluate(() => {
        window.staged = false
        HTMLCanvasElement.prototype.requestPointerLock = () =>
          Promise.reject(new Error('Capture unavailable'))
      })
    }
    await page.locator('#role button').click()
    if (touch) await page.locator('#camera button').tap()
    await page.locator('#play').click()
    await page.locator('#swap').waitFor()
    assert.equal(await page.locator('#jump').textContent(), 'Pani')
    if (touch) await page.locator('#jump').tap()
    else await page.keyboard.press('Space')
    await wait(() => window.game.f.players[0].call > 0)
    await save(touch ? 'pani-mobile' : 'pani')
    if (touch) await page.locator('#swap').tap()
    else await page.keyboard.press('e')
    await wait(() => window.game.id === 1)
    await save(touch ? 'swap-mobile' : 'swap')
    assert.equal(await page.locator('#swap').isVisible(), false)
    assert.equal(await page.locator('#sprint').isVisible(), touch)
    assert.equal(await page.locator('#energy').isVisible(), true)
    const cdp = touch && (await page.context().newCDPSession(page))
    if (touch) {
      const b = await page.locator('#sprint').boundingBox()
      const stick = await page.locator('#stick').boundingBox()
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 },
          { id: 2, x: stick.x + stick.width / 2 - 40, y: stick.y + stick.height / 2 },
        ],
      })
    } else {
      await page.keyboard.down('Shift')
      await page.keyboard.down('a')
    }
    await wait(() => window.command.sprint && Math.hypot(window.command.x, window.command.z) > 0.9)
    await page.evaluate(() => {
      window.ticks = 30
    })
    await wait(() => window.game.f.players[1].energy < 0.85)
    assert.equal(await page.locator('#energy').getAttribute('aria-valuenow'), '83')
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else {
      await page.keyboard.up('a')
      await page.keyboard.up('Shift')
    }
    await wait(() => !window.command.sprint)
    assert.match(await page.locator('#objective span').textContent(), /Veer.*Pani/)
    if (!touch) {
      // Real mouse movement also turns the camera when pointer lock is rejected.
      await page.mouse.move(460, 320)
      await page.keyboard.down('w')
      await wait(() => Math.hypot(window.command.x, window.command.z) > 0.9)
      const facing = await page.evaluate(() => window.command)
      await page.mouse.move(620, 320, { steps: 4 })
      await page.waitForFunction(
        (p) => Math.hypot(window.command.x - p.x, window.command.z - p.z) > 0.35,
        facing,
        { timeout: 4000 },
      )
      await page.keyboard.up('w')
    } else {
      await page.locator('#jump').tap()
      await wait(() => window.game.f.players[1].y > 0)
    }
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log('Gameplay checks passed')
} finally {
  await browser.close()
}
