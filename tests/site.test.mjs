import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gamePage, documentRedirect, site, legacyWorker } from '../src/site.ts'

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

test('both game and guide have a canonical title, search description, preview, and sitemap entry', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const sitemap = read('public/sitemap.xml')
  assert.ok(read('public/robots.txt').includes('Sitemap: ' + site + '/sitemap.xml'))
  for (const path of ['/', '/how-to-play/']) {
    const html = read(path.slice(1) + 'index.html')
    assert.ok(html.includes('rel="canonical" href="' + site + path + '"'))
    assert.ok(html.includes('property="og:url" content="' + site + path + '"'))
    assert.ok(html.includes('property="og:image" content="' + site + '/burf-pani.jpg"'))
    assert.match(html, /<title>.*Burf Pani.*<\/title>/)
    assert.match(html, /name="description"/)
    assert.equal(html.match(/<h1\b/g).length, 1)
    assert.ok(sitemap.includes('<loc>' + site + path + '</loc>'))
  }
  const graph = JSON.parse(
    read('index.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  )
  assert.ok(graph['@graph'].some((node) => node['@type'] === 'VideoGame' && node.url === site + '/'))
})
