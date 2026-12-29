// Manual, non-trickle signaling. Every invite belongs to one connection.
// STUN discovers a public route. Both modes keep gameplay peer to peer.
export const publicSTUN: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
]
export function hasPublicRoute(sdp: string) {
  return /^a=candidate:.* typ srflx\b/m.test(sdp)
}

export function readCode(raw: string, kind: 'invite' | 'reply', expected?: string) {
  const code = raw.replace(/\s/g, '')
  if (code.startsWith('BP1-'))
    throw Error('Older game version. Both players should refresh and create a new invite.')
  const [prefix, key, data] = code.split('.')
  if (
    code.length < 32000 &&
    prefix === 'BP2-' + kind &&
    /^[a-f0-9]{24}$/.test(key) &&
    data &&
    code.split('.').length === 3
  ) {
    if (expected && expected !== key)
      throw Error('That reply is for another invite. Ask for the matching reply.')
    let sdp = ''
    try {
      sdp = atob(data)
    } catch {
      /* invalid paste */
    }
    if (
      sdp.startsWith('v=0') &&
      /^m=application /m.test(sdp) &&
      !/^m=(?!application )/m.test(sdp) &&
      /^a=candidate:/m.test(sdp)
    )
      return { key, sdp }
  }
  throw Error('Paste the complete Burf Pani ' + kind + ' code.')
}

export class Peer {
  private pc: RTCPeerConnection
  private channel: RTCDataChannel
  private motion: RTCDataChannel
  fast = false
  publicRoute = false
  private timer = 0
  private closed = false
  private key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
  onopen = () => {}
  onmessage = (_packet: any) => {}
  onlost = () => {}
  constructor(internet: boolean) {
    this.pc = new RTCPeerConnection({ iceServers: internet ? publicSTUN : [] })
    this.channel = this.pc.createDataChannel('burf-pani', { negotiated: true, id: 0 })
    // New positions supersede old ones. A lost update must never hold
    // the next position behind a retransmission.
    this.motion = this.pc.createDataChannel('motion', {
      negotiated: true,
      id: 1,
      ordered: false,
      maxRetransmits: 0,
    })
    const fail = () => {
      if (this.closed) return
      this.close()
      this.onlost()
    }
    this.channel.onopen = () => {
      clearTimeout(this.timer)
      if (!this.closed) this.onopen()
    }
    this.channel.onclose = fail
    this.channel.onerror = fail
    this.pc.onconnectionstatechange = () => {
      if (this.pc.connectionState === 'failed') fail()
    }
    this.pc.oniceconnectionstatechange = () => {
      if (this.pc.iceConnectionState === 'failed') fail()
      if (this.channel.readyState !== 'open') return
      clearTimeout(this.timer)
      if (this.pc.iceConnectionState === 'disconnected') this.timer = window.setTimeout(fail, 8000)
    }
    this.motion.onmessage = this.channel.onmessage = ({ data }: MessageEvent) => {
      if (this.closed || typeof data !== 'string' || data.length > 24000) return
      let packet
      try {
        packet = JSON.parse(data)
      } catch {
        return
      }
      if (packet?.type === 'leave') fail()
      else if (packet && typeof packet === 'object') this.onmessage(packet)
    }
  }
  private async code(kind: 'invite' | 'reply', lan = '') {
    const pc = this.pc
    await pc.setLocalDescription()
    if (pc.iceGatheringState !== 'complete')
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timeout)
          pc.onicegatheringstatechange = null
          resolve()
        }
        const timeout = window.setTimeout(finish, 6500)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') finish()
        }
      })
    let sdp = pc.localDescription?.sdp
    if (!sdp || !/^a=candidate:/m.test(sdp))
      throw Error('No direct network address found. Check your Wi-Fi and browser settings.')
    // An explicit host address lets the guest initiate connectivity checks
    // on LANs where multicast DNS is unavailable. Keep the originals as well.
    if (lan)
      sdp = sdp.replace(
        /^a=candidate:.*? [^ ]+\.local \d+ typ host.*$/gm,
        (line) => line + '\r\n' + line.replace(/ [^ ]+\.local /, ' ' + lan + ' '),
      )
    this.publicRoute = hasPublicRoute(sdp)
    return 'BP2-' + kind + '.' + this.key + '.' + btoa(sdp)
  }
  invite(lan = '') {
    if (lan && !validLAN(lan)) throw Error('Enter your private IPv4 address or leave it blank.')
    return this.code('invite', lan)
  }
  async join(offer: ReturnType<typeof readCode>) {
    this.key = offer.key
    await this.pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
    return this.code('reply')
  }
  async accept(answer: ReturnType<typeof readCode>) {
    if (this.key !== answer.key) throw Error('That reply belongs to another invite.')
    await this.pc.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
    if (this.channel.readyState !== 'open')
      this.timer = window.setTimeout(() => {
        if (!this.closed) {
          this.close()
          this.onlost()
        }
      }, 20000)
  }
  checkReply(raw: string) {
    return readCode(raw, 'reply', this.key)
  }
  send(packet: string, snapshot = false) {
    const channel = snapshot && this.fast && this.motion.readyState === 'open' ? this.motion : this.channel
    if (channel.readyState !== 'open' || (snapshot && channel.bufferedAmount > 2048)) return
    channel.send(packet)
  }
  close() {
    this.closed = true
    clearTimeout(this.timer)
    this.send('{"type":"leave"}')
    this.motion.close()
    this.channel.close()
    this.pc.close()
  }
}

export function validLAN(ip: string) {
  const parts = ip.split('.').map(Number)
  const [a, b] = parts
  return (
    parts.length === 4 &&
    parts.join('.') === ip &&
    parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (a === 10 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 100 && b >= 64 && b <= 127))
  )
}
