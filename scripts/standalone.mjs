// Package the built game and notices for offline play directly from file://.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const notices = readdirSync('dist/licenses')
  .map((file) => read('licenses/' + file))
  .join('\n\n')
const html = read('index.html')
  .replace(
    'href="/favicon.svg"',
    () => 'href="data:image/svg+xml;base64,' + readFileSync('dist/favicon.svg').toString('base64') + '"',
  )
  .replace(
    /<script type="module"[^>]+src="\/(assets\/[^"]+)"><\/script>/,
    (_, path) => '<script type="module">' + read(path).replaceAll('</script', '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet"[^>]+href="\/(assets\/[^"]+)">/,
    (_, path) =>
      '<style>' +
      read(path).replace(
        /url\(\/(assets\/[^)]+\.woff2)\)/g,
        (_, font) => 'url(data:font/woff2;base64,' + readFileSync('dist/' + font).toString('base64') + ')',
      ) +
      '</style>',
  )
  .replace(
    '</body>',
    () =>
      '<pre hidden id="licenses">' +
      notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre></body>',
  )
if (/(src|href)="\/assets\/|url\(\/assets\//.test(html))
  throw new Error('Unbundled assets in standalone page')
writeFileSync('dist/Burf-Pani.html', html)
