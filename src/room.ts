import { initial, names, validTeams, type Session, type TeamSizes } from './game.ts'
import { HostedMatch, GuestMatch } from './network.ts'
import { Peer, readCode, validLAN } from './peer.ts'
import { $, unlock } from './ui.ts'

export function setupRoom(
  options: () => { lead: number; teams: TeamSizes },
  play: (session: Session) => void,
  leave: () => void,
  notify: (text: string) => void,
) {
  const dialog = $<HTMLDialogElement>('#modal')
  const room = $('#room')
  const info = $('#roomInfo')
  const back = $('#roomBack')
  const status = $('#roomStatus')
  const seat = $<HTMLSelectElement>('#seat')
  const lan = $<HTMLInputElement>('#lan')
  const incoming = $<HTMLTextAreaElement>('#inCode')
  const outgoing = $<HTMLTextAreaElement>('#outCode')
  const guests = new Map<number, Peer>()
  let pending: Peer | undefined
  let host: Peer | undefined
  let match: HostedMatch | GuestMatch | undefined
  let config = options()
  let hosting = false
  const humans = new Set<number>()
  let guestId = 0
  let round = 0
  const failure =
    'Direct connection failed. Check that you’re on the same LAN and try a fresh invite with the host’s LAN address.'

  function message(text: string, error = false) {
    status.classList.toggle('error', error)
    status.textContent = text
  }
  function screen(title: string, text: string, action: string, ...sections: string[]) {
    $('#roomTitle').textContent = title
    info.textContent = text
    back.textContent = action
    message('')
    room.querySelectorAll<HTMLElement>(':scope > div, #connect, #launch').forEach((el) => {
      el.hidden = !sections.includes(el.id)
    })
    incoming.value = outgoing.value = ''
    $('#copyCode').textContent = 'Copy'
    dialog.scrollTop = 0
  }
  function reset() {
    pending?.close()
    pending = undefined
    host?.close()
    host = undefined
    for (const peer of guests.values()) peer.close()
    guests.clear()
    humans.clear()
    match = undefined
    hosting = false
    guestId = round = 0
    incoming.value = outgoing.value = ''
    room.hidden = true
    $('#standard').hidden = false
    dialog.setAttribute('aria-labelledby', 'heading')
  }
  function open() {
    config = options()
    room.hidden = false
    $('#standard').hidden = true
    dialog.setAttribute('aria-labelledby', 'roomTitle')
    screen(
      'Multiplayer',
      'Play directly with friends on the same Wi-Fi or LAN. Exchange codes privately and keep this window open.',
      'Back to lobby',
      'roomMenu',
    )
    if (!window.RTCPeerConnection) {
      $('#roomMenu').hidden = true
      message('This browser does not support WebRTC. Try another browser.', true)
    }
    dialog.showModal()
  }
  $('#multiplayer').onclick = open

  function label(id: number) {
    const p = initial(config.lead, config.teams).players[id]
    return names[id] + ' · ' + (p.chaser ? 'Chaser' : 'Runner')
  }
  function roster(ids: number[]) {
    humans.clear()
    for (const id of ids) humans.add(id)
    const total = config.teams.chasers + config.teams.runners
    const lines = ids.map((id) => {
      const el = document.createElement(id === guestId ? 'b' : 'span')
      el.textContent = label(id) + (id === guestId ? ' (you)' : '')
      return el
    })
    $('#roster').replaceChildren(...lines)
    const n = total - ids.length
    message(
      hosting
        ? n
          ? n + ' open ' + (n === 1 ? 'seat' : 'seats') + ' · CPU fills in at start'
          : 'Everyone’s here!'
        : 'Connected · Waiting for the host to start',
    )
  }
  function departure(id: number) {
    if (!id || !humans.delete(id)) return
    notify(names[id] + ' left · CPU took over')
  }
  function publishRoster() {
    const ids = [0, ...guests.keys()]
    for (const [id, peer] of guests) peer.send(JSON.stringify({ type: 'roster', ...config, id, ids }))
    if (!match && !pending) hostScreen()
  }
  function hostScreen() {
    const { lead, teams } = config
    const slots = initial(lead, teams).players.filter((p) => p.id !== 0 && !guests.has(p.id))
    screen(
      'Host game',
      guests.size
        ? 'Invite another friend or start the match.'
        : 'Pick a character for your friend. Change your own role and team sizes in the lobby.',
      guests.size ? 'Close room' : 'Back to lobby',
      'roster',
      slots.length ? 'inviteTools' : '',
      guests.size ? 'launch' : '',
    )
    roster([0, ...guests.keys()])
    seat.replaceChildren(...slots.map((p) => new Option(label(p.id), String(p.id))))
  }
  $('#host').onclick = () => {
    hosting = true
    hostScreen()
  }
  function joinScreen() {
    screen(
      'Join game',
      'Ask the host for a private invite. You’ll send a reply code back.',
      'Back to lobby',
      'incoming',
      'connect',
    )
    $('#incoming label').textContent = 'Paste your invite'
    incoming.placeholder = 'BP1-invite…'
    $('#connect').textContent = 'Create reply'
  }
  $('#join').onclick = joinScreen
  function showCode(code: string) {
    $('#outgoing label').textContent = hosting
      ? '1. Send this invite to your friend'
      : 'Send this reply back to the host'
    outgoing.value = code
    $('#copyCode').textContent = 'Copy'
  }
  outgoing.onclick = () => outgoing.select()
  $('#copyCode').onclick = async () => {
    const code = outgoing.value
    outgoing.select()
    try {
      await navigator.clipboard.writeText(code)
      if (code === outgoing.value) $('#copyCode').textContent = 'Copied!'
    } catch {
      if (code === outgoing.value) message('Copy the selected code with your device’s Copy command.')
    }
  }
  function cancelPending(error = '') {
    pending?.close()
    pending = undefined
    if (hosting) hostScreen()
    else joinScreen()
    if (error) message(error, true)
  }
  function begin(peer: Peer) {
    pending = peer
    screen(hosting ? 'Invite friend' : 'Join game', 'Preparing a private connection…', 'Cancel')
    peer.onlost = () => {
      if (peer === pending) cancelPending(failure)
    }
  }
  $('#invite').onclick = async () => {
    const id = Number(seat.value)
    const ip = lan.value.trim()
    if (ip && !validLAN(ip)) return message('Use your private IPv4 address or leave the field blank.', true)
    const peer = new Peer()
    begin(peer)
    try {
      const code = await peer.invite(ip)
      if (pending !== peer) return
      screen('Invite friend', label(id), 'Cancel invite', 'outgoing', 'incoming', 'connect')
      showCode(code)
      $('#incoming label').textContent = '2. Paste their reply'
      incoming.placeholder = 'BP1-reply…'
      $('#connect').textContent = 'Connect'
      peer.onopen = () => {
        if (pending !== peer) return
        pending = undefined
        guests.set(id, peer)
        peer.onmessage = (packet) => {
          if (match instanceof HostedMatch) match.receive(id, packet)
        }
        peer.onlost = () => {
          guests.delete(id)
          if (match instanceof HostedMatch) {
            match.release(id)
            departure(id)
            for (const other of guests.values()) other.send(JSON.stringify({ type: 'departed', id }))
          } else publishRoster()
        }
        publishRoster()
      }
    } catch (err) {
      if (peer === pending) cancelPending(err instanceof Error ? err.message : failure)
    }
  }
  async function connectGuest() {
    const offer = readCode(incoming.value, 'invite')
    const peer = new Peer()
    begin(peer)
    peer.onmessage = (packet) => {
      if (peer !== host && peer !== pending) return
      if (packet.type === 'roster' && !match) {
        const { lead, teams, id, ids } = packet
        if (!validTeams(teams)) return
        const n = teams.runners + teams.chasers
        const validId = (i: number) => Number.isInteger(i) && i >= 0 && i < n
        if (
          !validId(lead) ||
          !validId(id) ||
          !id ||
          !Array.isArray(ids) ||
          ids.length > n ||
          !ids.every(validId) ||
          ids[0] !== 0 ||
          !ids.includes(id) ||
          new Set(ids).size !== ids.length
        )
          return
        config = { lead, teams }
        host = peer
        guestId = id
        pending = undefined
        peer.onlost = () => {
          leave()
          open()
          message('Host disconnected. Ask for a new invite to play again.', true)
        }
        screen('Game room', 'You’re playing as ' + label(id) + '.', 'Leave room', 'roster')
        roster(ids)
      } else if (
        host === peer &&
        packet.type === 'start' &&
        Number.isSafeInteger(packet.round) &&
        packet.round > round
      ) {
        round = packet.round
        match = new GuestMatch(guestId, config.lead, config.teams, round, (data) => peer.send(data))
        play(match)
      } else if (match instanceof GuestMatch) {
        if (packet.type === 'state') match.receive(packet.round, packet.frame)
        if (packet.type === 'departed' && packet.id !== guestId) departure(packet.id)
      }
    }
    try {
      const code = await peer.join(offer)
      if (pending !== peer) return
      screen(
        'Join game',
        'Keep this window open. You’ll join as soon as the host connects.',
        'Cancel',
        'outgoing',
      )
      showCode(code)
      window.setTimeout(() => {
        if (pending === peer)
          message(
            'Still waiting? If the host couldn’t connect, cancel and ask for a new invite with their LAN address.',
          )
      }, 45000)
    } catch {
      if (pending === peer) cancelPending(failure)
    }
  }
  $('#connect').onclick = async () => {
    unlock()
    try {
      if (!hosting) await connectGuest()
      else if (pending) {
        const peer = pending
        const answer = peer.checkReply(incoming.value)
        screen('Invite friend', 'Connecting to your friend…', 'Cancel')
        try {
          await peer.accept(answer)
        } catch {
          if (pending === peer) cancelPending(failure)
        }
      }
    } catch (err) {
      message(err instanceof Error ? err.message : failure, true)
    }
  }
  function launch() {
    if (!hosting || pending) return
    round++
    match = new HostedMatch(config.lead, config.teams, [...guests.keys()], round, (frame) => {
      if (!guests.size) return
      const packet = JSON.stringify({ type: 'state', round, frame })
      for (const peer of guests.values()) peer.send(packet, !frame.winner)
    })
    for (const peer of guests.values()) peer.send(JSON.stringify({ type: 'start', round }))
    play(match)
  }
  $('#launch').onclick = launch
  function close() {
    if (pending) return cancelPending()
    dialog.close()
    reset()
  }
  back.onclick = close
  window.addEventListener('pagehide', () => {
    if (match || !room.hidden) leave()
  })
  return { reset, close, launch, humans }
}
