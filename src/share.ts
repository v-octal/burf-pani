import { encode } from 'uqr'
import { $ } from './ui.ts'
import { gameLink } from './links.ts'

function drawQR(canvas: HTMLCanvasElement, link: string) {
  const { size, data } = encode(link, { border: 4, ecc: 'L' })
  const scale = 6
  canvas.width = canvas.height = size * scale
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#071431'
  data.forEach((row, y) =>
    row.forEach((black, x) => {
      if (black) ctx.fillRect(x * scale, y * scale, scale, scale)
    }),
  )
}

export function sharing(message: (text: string, error?: boolean) => void) {
  const link = $<HTMLTextAreaElement>('#outLink')
  const raw = $<HTMLTextAreaElement>('#outCode')
  const more = $<HTMLDetailsElement>('#manual')
  const qr = $<HTMLCanvasElement>('#qr')
  const toggle = $('#toggleQR')
  const copy = $('#copyLink')
  const share = $('#shareLink')
  const fallback = $('#copyCode')
  const nativeShare = typeof navigator.share === 'function'
  share.hidden = !nativeShare
  function clear() {
    link.value = raw.value = ''
    more.open = false
    copy.textContent = 'Copy link'
    fallback.textContent = 'Copy code'
    qr.hidden = true
    qr.width = 0
    toggle.textContent = 'Show QR'
    toggle.setAttribute('aria-expanded', 'false')
  }
  function show(code: string, internet: boolean) {
    clear()
    raw.value = code
    link.value = gameLink(location.href, code, internet)
    toggle.hidden = link.value.length > 2953
    $('#scanHint').textContent = code.startsWith('BP2-invite')
      ? 'Scan with your phone camera to join.'
      : 'Scan on the host device in the same browser.'
  }
  for (const [button, field] of [
    [copy, link],
    [fallback, raw],
  ] as const) {
    field.onclick = () => field.select()
    button.onclick = async () => {
      const text = field.value
      try {
        await navigator.clipboard.writeText(text)
        if (field.value === text) button.textContent = 'Copied!'
      } catch {
        if (field.value !== text) return
        more.open = true
        field.focus()
        field.select()
        message('Use your device’s Copy command on the selected text.')
      }
    }
  }
  share.onclick = async () => {
    const url = link.value
    try {
      await navigator.share({ title: 'Burf Pani · Last Bell', url })
    } catch (err) {
      if (link.value === url && !(err instanceof Error && err.name === 'AbortError'))
        message('Sharing is unavailable. Use Copy link instead.')
    }
  }
  toggle.onclick = () => {
    try {
      if (qr.hidden && !qr.width) drawQR(qr, link.value)
      qr.hidden = !qr.hidden
      toggle.textContent = qr.hidden ? 'Show QR' : 'Hide QR'
      toggle.setAttribute('aria-expanded', String(!qr.hidden))
      if (!qr.hidden) qr.scrollIntoView({ block: 'nearest' })
    } catch {
      toggle.hidden = true
      message('This link is too long for a QR code. Use Copy link instead.')
    }
  }
  return { show, clear }
}
