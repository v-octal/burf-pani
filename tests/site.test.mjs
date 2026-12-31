import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { guides, renderGuide } from '../scripts/guides.mjs'
import { documentPaths, gamePage, documentRedirect, site, legacyWorker } from '../src/site.ts'

test('the homepage describes the game and links to all guides outside the loading screen', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const main = html.match(/<main id="game-info"[^>]*>([\s\S]*?)<\/main>/)?.[1]
  assert.ok(main)
  assert.ok(!main.includes('id="loading"'))
  assert.match(main, /Burf Pani/)
  assert.match(main, /Baraf Pani/)
  assert.match(main, /freeze tag/i)
  for (const path of Object.keys(guides)) assert.ok(main.includes('href="' + site + path + '"'))
})

test('website redirects converge on the canonical game and guide without intercepting sockets', () => {
  for (const host of [
    legacyWorker,
    'https://www.burfpani.com',
    'http://burfpani.com',
    'http://www.burfpani.com',
  ]) {
    assert.equal(documentRedirect(new URL(host + '/?v=123abcd')), site + '/?v=123abcd')
    assert.equal(documentRedirect(new URL(host + '/how-to-play/index.html')), site + '/how-to-play/')
    assert.equal(documentRedirect(new URL(host + '/v1/new')), undefined)
    assert.equal(documentRedirect(new URL(host + '//another.site/')), undefined)
  }
  assert.equal(documentRedirect(new URL(site + '/')), undefined)
  assert.equal(documentRedirect(new URL(site + '/how-to-play/')), undefined)
  assert.equal(documentRedirect(new URL('http://localhost:8787/')), undefined)
  for (const host of [
    site,
    legacyWorker,
    'https://v-viii.com/burf-pani',
    'https://v-octal.github.io/burf-pani',
  ]) {
    assert.equal(gamePage(new URL(host + '/?token=private#old')), site + '/')
  }
})

test('the game and guides have a canonical title, search description, preview, and sitemap entry', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const sitemap = read('public/sitemap.xml')
  assert.ok(read('public/robots.txt').includes('Sitemap: ' + site + '/sitemap.xml'))
  assert.deepEqual(documentPaths, ['/', ...Object.keys(guides)])
  const index = read('public/llms.txt')
  const config = read('wrangler.jsonc')
  assert.equal(sitemap.match(/<loc>/g).length, documentPaths.length)
  const titles = new Set()
  for (const path of documentPaths) {
    const fragment = read(path.slice(1) + 'index.html')
    const html = path === '/' ? fragment : renderGuide(path, fragment)
    titles.add(html.match(/<title>(.*?)<\/title>/)[1])
    assert.ok(index.includes('](' + site + path + ')'))
    for (const variant of [path, path + 'index.html', path.slice(0, -1)].filter(Boolean)) {
      assert.ok(config.includes(JSON.stringify(variant)))
      assert.equal(
        documentRedirect(new URL('https://www.burfpani.com' + variant + '?from=test')),
        site + path + '?from=test',
      )
      assert.equal(documentRedirect(new URL(site + variant)), variant === path ? undefined : site + path)
    }
    if (path !== '/') {
      const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])
      assert.equal(schema.url, site + path)
      assert.equal(schema.about['@id'], site + '/#game')
      for (const href of documentPaths) assert.ok(html.includes('href="' + href + '"'))
      if (path === '/faq/') {
        assert.equal(schema['@type'], 'FAQPage')
        assert.ok(schema.mainEntity.length > 0)
        for (const question of schema.mainEntity) {
          assert.ok(html.includes('<h2>' + question.name + '</h2>'))
          assert.ok(html.includes('<p>' + question.acceptedAnswer.text + '</p>'))
        }
      }
    }
    assert.ok(html.includes('rel="canonical" href="' + site + path + '"'))
    assert.ok(html.includes('property="og:url" content="' + site + path + '"'))
    assert.ok(html.includes('property="og:image" content="' + site + '/burf-pani.jpg"'))
    assert.match(html, /<title>.*Burf Pani.*<\/title>/)
    assert.match(html, /name="description"/)
    assert.equal(html.match(/<h1\b/g).length, 1)
    assert.ok(sitemap.includes('<loc>' + site + path + '</loc>'))
  }
  assert.equal(titles.size, documentPaths.length)
  const graph = JSON.parse(
    read('index.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  )
  assert.ok(graph['@graph'].some((node) => node['@type'] === 'VideoGame' && node.url === site + '/'))
})
