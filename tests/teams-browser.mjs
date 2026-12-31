import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error' && /WebGL|shader|undefined|NaN/i.test(m.text())) errors.push(m.text())
  })
  page.setDefaultTimeout(12000)
  const tap = (selector) => page.locator(selector).tap()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const press = async (name, n) => {
    for (let i = 0; i < n; i++) await button(name).tap()
  }
  const shot = (name) => page.screenshot({ path: join(tmpdir(), 'bp-' + name + '.jpg'), quality: 90 })
  await page.goto(process.env.GAME_URL ?? 'http://127.0.0.1:5173')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await tap('#teams')
  assert.ok(await button('Fewer chasers').isDisabled())
  await press('More chasers', 3)
  await press('More runners', 3)
  assert.ok(await button('More chasers').isDisabled())
  assert.ok(await button('More runners').isDisabled())
  assert.equal(await page.locator('#teamInfo span').textContent(), 'You + 11 CPU players')
  await shot('team-settings')
  await tap('#resume')
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#teams span').textContent(), '4 Chasers · 8 Runners')
  await page.setViewportSize({ width: 1180, height: 710 })
  await tap('#play')
  assert.equal(await page.locator('#score span').textContent(), '0 / 8')
  assert.ok(await page.locator('#sprint').isVisible())
  await shot('large-match')
  await tap('#pause')
  assert.ok(await page.locator('#teamSettings').isHidden())
  await tap('#exit')
  await tap('#settings')
  await tap('#defaults')
  await press('Fewer runners', 4)
  assert.ok(await button('Fewer runners').isDisabled())
  await tap('#resume')
  assert.equal(await page.locator('#teams span').textContent(), '1 Chaser · 1 Runner')
  await tap('#role button')
  await tap('#play')
  assert.ok(await page.locator('#sprint').isVisible())
  assert.equal(await page.locator('#score span').textContent(), '0 / 1')
  await shot('duel')
  await page.locator('dialog').waitFor({ timeout: 30000 })
  assert.match(await page.locator('#copy').textContent(), /Denner won.*1 \/ 1/)
  await tap('#resume')
  assert.equal(await page.locator('#score span').textContent(), '0 / 1')
  assert.deepEqual(errors, [])
  console.log('Team controls, persistence, 4 vs 8, 1 vs 1 and replay passed')
} finally {
  await browser.close()
}
