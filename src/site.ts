export const site = 'https://burfpani.com'
export const legacyWorker = 'https://burf-pani.vikas-indiehacking.workers.dev'

// A room link should never include a referring query, file name or old hash.
// Keep development and self-hosted games on their own origin and path.
export function gamePage(url: URL) {
  if (
    !/^https?:$/.test(url.protocol) ||
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    [
      site,
      'https://www.burfpani.com',
      legacyWorker,
      'https://v-viii.com',
      'https://v-octal.github.io',
    ].includes(url.origin)
  )
    return site + '/'
  return url.origin + url.pathname
}

// Redirect documents only. Previously loaded clients can still use the
// WebSocket endpoint, and versioned assets remain fetchable without a hop.
export function documentRedirect(url: URL) {
  if (![new URL(legacyWorker).hostname, 'www.burfpani.com', 'burfpani.com'].includes(url.hostname)) return
  const path = url.pathname.replace(/\/index\.html$/, '/')
  const canonical = path === '/how-to-play' ? '/how-to-play/' : path
  if (!['/', '/how-to-play/'].includes(canonical)) return
  const target = site + canonical + url.search
  if (url.href !== target) return target
}
