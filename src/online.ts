import { site } from './site.ts'

// No account credentials are shipped to browsers. The server returns a private
// seat token over the socket which only lives in this tab for the current room.
const endpoint =
  location.port === '8787' && ['localhost', '127.0.0.1'].includes(location.hostname)
    ? 'ws://' + location.host
    : site.replace('https:', 'wss:')

export class OnlineRoom {
  code = ''
  owner = 0
  private token = ''
  private socket?: WebSocket
  private retry = 0
  private heartbeat = 0
  private deadline = 0
  private lastReceived = 0
  private handshake: object
  private receive: (packet: any) => void
  private lost: (reason: string) => void
  private status: (text: string) => void

  constructor(
    code: string,
    handshake: object,
    receive: (packet: any) => void,
    lost: (reason: string) => void,
    status: (text: string) => void,
  ) {
    this.code = code
    this.receive = receive
    this.lost = lost
    this.status = status
    this.handshake = handshake
    this.connect()
  }
  private connect() {
    const socket = (this.socket = new WebSocket(endpoint + '/v1/' + (this.code || 'new')))
    this.lastReceived = performance.now()
    socket.onopen = () => this.send({ type: 'hello', ...this.handshake, token: this.token })
    this.heartbeat = window.setInterval(() => {
      if (performance.now() - this.lastReceived > 9000) {
        this.disconnect()
        this.recover('Server unavailable. Try direct play or retry.')
      } else if (performance.now() - this.lastReceived > 3000) this.send({ type: 'ping' })
    }, 1500)
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket || typeof data !== 'string') return
      let packet
      try {
        packet = JSON.parse(data)
      } catch {
        return
      }
      this.lastReceived = performance.now()
      if (packet?.type === 'welcome') {
        this.code = packet.code
        this.token = packet.token
        this.owner = packet.owner
        if (this.deadline) this.status('Reconnected')
        this.deadline = 0
      } else if (this.token && packet) {
        if (Number.isInteger(packet.owner)) this.owner = packet.owner
        this.receive(packet)
      }
    }
    socket.onclose = (ev) => {
      if (socket !== this.socket) return
      this.disconnect()
      if (ev.code === 4001) this.lost(ev.reason || 'The room has closed.')
      else this.recover('Could not connect. Check the code or try direct play.')
    }
  }
  private recover(reason: string) {
    if (!this.token) return this.lost(reason)
    if (!this.deadline) this.deadline = performance.now() + 17000
    if (performance.now() >= this.deadline) return this.lost('Connection lost. Please rejoin from the lobby.')
    this.status('Reconnecting…')
    this.retry = window.setTimeout(() => this.connect(), 900)
  }
  private disconnect() {
    const socket = this.socket
    this.socket = undefined
    clearInterval(this.heartbeat)
    clearTimeout(this.retry)
    socket?.close()
  }
  send(packet: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(packet))
  }
  input(packet: string) {
    if (this.socket?.readyState === WebSocket.OPEN && this.socket.bufferedAmount < 1024)
      this.socket.send(packet)
  }
  close() {
    this.send({ type: 'leave' })
    this.disconnect()
  }
}
