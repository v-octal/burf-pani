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

export const documentPaths = [
  '/',
  '/how-to-play/',
  '/multiplayer/',
  '/baraf-pani/',
  '/tips-and-tricks/',
  '/faq/',
  '/about/',
]

export function documentPath(pathname: string) {
  const path = pathname.replace(/\/index\.html$/, '/')
  const canonical = path.endsWith('/') ? path : path + '/'
  if (documentPaths.includes(canonical)) return canonical
}

// Redirect documents only. Previously loaded clients can still use the
// WebSocket endpoint, and versioned assets remain fetchable without a hop.
export function documentRedirect(url: URL) {
  if (![new URL(legacyWorker).hostname, 'www.burfpani.com', 'burfpani.com'].includes(url.hostname)) return
  const canonical = documentPath(url.pathname)
  if (!canonical) return
  const target = site + canonical + url.search
  if (url.href !== target) return target
}
