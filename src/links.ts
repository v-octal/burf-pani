import { deflateSync, inflateSync } from 'fflate'
import { readCode } from './peer.ts'

const published = 'https://v-viii.com/burf-pani/'
const limit = 24000
type Kind = 'invite' | 'reply'

// The fragment stays in the browser. Never put WebRTC descriptions in the
// path or query string, or share the host's local file path.
export function gameLink(page: string, code: string, internet: boolean) {
  const url = new URL(page)
  const base =
    /^https?:$/.test(url.protocol) && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      ? url.origin + url.pathname
      : published
  const kind = code.startsWith('BP2-reply.') ? 'reply' : 'invite'
  const { key, sdp } = readCode(code, kind)
  const bytes = Uint8Array.from(sdp, (c) => c.charCodeAt(0))
  const compressed = btoa(String.fromCharCode(...deflateSync(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  const action = kind === 'reply' ? 'reply' : internet ? 'join' : 'lan'
  // Carry a release tag through an invite so both peers bypass cached
  // builds together. Never forward other query parameters or local paths.
  const version = url.searchParams.get('v')
  const tag = version && /^[a-f0-9]{7,12}$/.test(version) ? '?v=' + version : ''
  return base + tag + '#' + action + '=' + key + '.' + bytes.length.toString(36) + '.' + compressed
}

export function linkCode(raw: string, kind: Kind) {
  const value = raw.replace(/\s/g, '')
  if (value.startsWith('BP')) return value
  const hash = value.slice(value.indexOf('#'))
  const match = /^#(join|lan|reply)=([a-f0-9]{24})\.([0-9a-z]{1,3})\.([\w-]+)$/.exec(hash)
  if (match && value.length <= 32000 && (kind === 'reply') === (match[1] === 'reply')) {
    const [, , key, length, data] = match
    const size = parseInt(length, 36)
    if (size > 0 && size < limit) {
      try {
        const packed = atob(data.replaceAll('-', '+').replaceAll('_', '/'))
        // A link is untrusted, so never allocate from a sender-supplied length.
        const bytes = inflateSync(
          Uint8Array.from(packed, (c) => c.charCodeAt(0)),
          { out: new Uint8Array(size + 1) },
        )
        if (bytes.length === size) {
          return 'BP2-' + kind + '.' + key + '.' + btoa(String.fromCharCode(...bytes))
        }
      } catch {
        /* damaged or truncated link */
      }
    }
  }
  throw Error('Paste the complete Burf Pani ' + kind + ' link or code.')
}
