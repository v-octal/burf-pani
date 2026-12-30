import { chromium } from '@playwright/test'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1512, height: 854 }, deviceScaleFactor: 2 })
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    let draws = 0,
      verts = 0,
      shadow = 0,
      offscreen = false
    for (const name of ['drawArrays', 'drawElements', 'bindFramebuffer']) {
      const orig = proto[name]
      proto[name] = function (...args) {
        if (name === 'bindFramebuffer') offscreen = !!args[1]
        else {
          const count = args[name === 'drawArrays' ? 2 : 1]
          draws++
          verts += count
          if (offscreen) shadow += count
        }
        return orig.apply(this, args)
      }
    }
    window.sample = () => {
      const data = { draws, verts, shadow }
      draws = verts = shadow = 0
      return data
    }
  })
  await page.goto(pathToFileURL(process.argv[2] || join(process.cwd(), 'dist/Burf-Pani.html')).href)
  await page.locator('#loading').waitFor({ state: 'hidden' })
  if (process.env.GRAPHICS) {
    await page.click('#settings')
    await page.selectOption('#graphics', process.env.GRAPHICS)
    await page.click('#resume')
  }
  await page.click('#play')
  await page.keyboard.down('ArrowRight')
  const metrics = await page.evaluate(async () => {
    const samples = []
    const start = performance.now()
    let prev = start
    while (performance.now() - start < 9000) {
      const time = await new Promise(requestAnimationFrame)
      const data = window.sample()
      if (time - start > 2500) samples.push({ ...data, dt: time - prev })
      prev = time
    }
    const mean = (k) => Math.round(samples.reduce((s, p) => s + p[k], 0) / samples.length)
    return {
      width: document.querySelector('#view').width,
      fps: +((1000 * samples.length) / samples.reduce((s, p) => s + p.dt, 0)).toFixed(1),
      p95: samples.map((p) => Math.round(p.dt)).sort((a, b) => a - b)[Math.floor(samples.length * 0.95)],
      draws: mean('draws'),
      vertices: mean('verts'),
      shadowVertices: mean('shadow'),
    }
  })
  console.log(metrics)
} finally {
  await browser.close()
}
