import { names, type Session, type TeamSizes } from './game.ts'
import { HostedMatch, GuestMatch } from './network.ts'
import { Peer, readCode, validLAN } from './peer.ts'
import {
  choose,
  available,
  canStart,
  validLobby,
  chaserSeats,
  type Lobby,
  type Member,
  type Choice,
} from './lobby.ts'
import { $, unlock } from './ui.ts'

export function setupRoom(
  options: () => { lead: number; teams: TeamSizes },
  play: (session: Session) => void,
  leave: () => void,
  notify: (text: string) => void,
  returnToLobby: () => void,
) {
  const dialog = $<HTMLDialogElement>('#modal')
  const room = $('#room')
  const info = $('#roomInfo')
  const back = $('#roomBack')
  const status = $('#roomStatus')
  const internet = $<HTMLInputElement>('#internet')
  const lan = $<HTMLInputElement>('#lan')
  const incoming = $<HTMLTextAreaElement>('#inCode')
  const outgoing = $<HTMLTextAreaElement>('#outCode')
  const guests = new Map<number, Peer>()
  let pending: Peer | undefined
  let host: Peer | undefined
  let match: HostedMatch | GuestMatch | undefined
  let lobby: Lobby
  let hosting = false
  const humans = new Set<number>()
  let guestId = 0
  let round = 0
  const failure =
    'Direct connection failed. Try a new invite on another network or use the same Wi-Fi. Some routers require a relay, which this game does not use.'

  function message(text: string, error = false) {
    status.classList.toggle('error', error)
    status.textContent = text
  }
  function screen(title: string, text: string, action: string, ...sections: string[]) {
    room.classList.toggle('teamLobby', sections.includes('party'))
    $('#roomTitle').textContent = title
    info.textContent = text
    back.textContent = action
    message('')
    room.querySelectorAll<HTMLElement>(':scope > div, #connect').forEach((el) => {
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
    lan.value = ''
    $<HTMLDetailsElement>('#lanOptions').open = false
    room.hidden = true
    $('#standard').hidden = false
    dialog.setAttribute('aria-labelledby', 'heading')
  }
  function open() {
    room.hidden = false
    $('#standard').hidden = true
    dialog.setAttribute('aria-labelledby', 'roomTitle')
    screen(
      'Multiplayer',
      'Play directly with friends. Share codes privately. They may contain your IP address.',
      'Back to lobby',
      'roomMenu',
      'connectionMode',
    )
    if (!window.RTCPeerConnection) {
      $('#roomMenu').hidden = true
      message('This browser does not support WebRTC. Try another browser.', true)
    }
    dialog.showModal()
  }
  $('#multiplayer').onclick = open

  const ready = $<HTMLButtonElement>('#readyUp')
  const launchButton = $<HTMLButtonElement>('#launch')
  const portraits = new Map<number, HTMLCanvasElement>()
  function card(m: Member) {
    const el = document.createElement('div')
    el.className = 'member ' + (m.role ?? 'choosing') + (m.id === guestId ? ' mine' : '')
    const name = document.createElement('b')
    name.textContent = names[m.id] + (m.id === guestId ? ' · You' : '')
    const role = document.createElement('span')
    role.textContent = m.role === 'chaser' ? 'Chaser' : m.role === 'runner' ? 'Runner' : 'Choosing…'
    const badge = document.createElement('small')
    badge.className = m.ready ? 'checked' : ''
    badge.textContent = m.ready ? '✓ Ready' : 'Not ready'
    const portrait = portraits.get(m.id) ?? document.createElement('canvas')
    if (!portraits.has(m.id)) {
      portrait.width = portrait.height = 224
      portrait.dataset.portrait = String(m.id)
      portraits.set(m.id, portrait)
    }
    el.append(portrait, name, role, badge)
    if (m.id === 0) {
      const star = document.createElement('em')
      star.textContent = '★ Host'
      el.append(star)
    }
    return el
  }
  function displayLobby() {
    const { teams, members } = lobby
    const total = teams.chasers + teams.runners
    const slots = total - members.length
    const me = members.find((m) => m.id === guestId)!
    humans.clear()
    members.forEach((m) => humans.add(m.id))
    if (pending) return
    const first = !dialog.open || $('#party').hidden || room.hidden
    if (first) {
      room.hidden = false
      $('#standard').hidden = true
      dialog.setAttribute('aria-labelledby', 'roomTitle')
      screen('Team lobby', '', hosting ? 'Close room' : 'Leave room', 'party', 'partyActions')
      if (!dialog.open) dialog.showModal()
    }
    info.textContent =
      members.length + ' / ' + total + ' players  ·  ' + (slots ? slots + ' CPU at start' : 'Full house')
    const cards = $('#roster')
    cards.classList.toggle('crowded', members.length > 4)
    cards.replaceChildren(...members.map(card))
    $('#inviteTools').hidden = !hosting || !slots
    for (const role of ['chaser', 'runner'] as const) {
      const button = $<HTMLButtonElement>(role === 'chaser' ? '#pickChaser' : '#pickRunner')
      const capacity = role === 'chaser' ? teams.chasers : teams.runners
      const free = available(lobby, role)
      button.querySelector('span')!.textContent = capacity - free + '/' + capacity
      button.setAttribute('aria-pressed', String(me.role === role))
      button.disabled = me.ready || (!free && me.role !== role)
      button.onclick = () => request({ type: 'role', role: me.role === role ? null : role })
    }
    $('#pickHint').textContent = me.ready
      ? 'Unready to change your role.'
      : me.role
        ? 'Tap your role again to free your spot.'
        : 'Pick a side. A teammate can free a full spot.'
    ready.disabled = !me.role
    ready.textContent = me.ready ? 'Unready' : 'Ready up'
    ready.classList.toggle('yellow', !me.ready)
    ready.onclick = () => request({ type: 'ready', ready: !me.ready })
    launchButton.hidden = !hosting
    launchButton.disabled = !canStart(lobby)
    const count = members.filter((m) => m.ready).length
    message(
      members.length === 1
        ? 'Invite a friend to play.'
        : canStart(lobby)
          ? hosting
            ? 'Everyone’s ready!'
            : 'Ready · Waiting for the host to start'
          : count + ' / ' + members.length + ' ready',
    )
  }
  function departure(id: number) {
    if (!id || !humans.delete(id)) return
    notify(names[id] + ' left · CPU took over')
  }
  function sendRoster(id: number, peer: Peer) {
    peer.send(JSON.stringify({ type: 'roster', id, lobby, round }))
  }
  function publishRoster() {
    for (const [id, peer] of guests) sendRoster(id, peer)
    displayLobby()
  }
  function request(choice: Choice) {
    if (match || pending) return
    if (hosting) {
      if (choose(lobby, 0, choice)) publishRoster()
    } else host?.send(JSON.stringify({ ...choice, round }))
  }
  $('#host').onclick = () => {
    hosting = true
    const { lead, teams } = options()
    lobby = { teams, members: [{ id: 0, role: lead === 0 ? 'chaser' : 'runner', ready: false }] }
    displayLobby()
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
    incoming.placeholder = 'BP2-invite…'
    $('#connect').textContent = 'Create reply'
  }
  $('#join').onclick = joinScreen
  function showCode(code: string) {
    $('#outgoing label').textContent = hosting
      ? '1. Send this invite to your friend'
      : 'Send this reply back to the host'
    outgoing.value = code
    if (internet.checked) {
      if (pending?.publicRoute) message('STUN found a public address.')
      else if (hosting) message('No public address found via STUN. Local play may still work.', true)
      else message('Send the reply to finish testing the connection.')
    }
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
    if (hosting) displayLobby()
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
    const total = lobby.teams.chasers + lobby.teams.runners
    let id = 1
    while (guests.has(id)) id++
    if (id >= total || match) return
    const ip = lan.value.trim()
    if (ip && !validLAN(ip)) return message('Use your private IPv4 address or leave the field blank.', true)
    const peer = new Peer(internet.checked)
    $<HTMLDetailsElement>('#lanOptions').open = false
    begin(peer)
    try {
      const code = await peer.invite(ip)
      if (pending !== peer) return
      screen(
        'Invite friend',
        'Your friend picks a role after joining.',
        'Cancel invite',
        'outgoing',
        'incoming',
        'connect',
      )
      showCode(code)
      $('#incoming label').textContent = '2. Paste their reply'
      incoming.placeholder = 'BP2-reply…'
      $('#connect').textContent = 'Connect'
      peer.onopen = () => {
        if (pending !== peer) return
        pending = undefined
        guests.set(id, peer)
        lobby.members.push({ id, ready: false, role: null })
        peer.onmessage = (packet) => {
          if (match instanceof HostedMatch) match.receive(id, packet)
          else if (packet.round === round && (packet.type === 'role' || packet.type === 'ready')) {
            if (choose(lobby, id, packet)) publishRoster()
            else sendRoster(id, peer)
          }
        }
        peer.onlost = () => {
          guests.delete(id)
          lobby.members = lobby.members.filter((m) => m.id !== id)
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
    const peer = new Peer(internet.checked)
    begin(peer)
    peer.onmessage = (packet) => {
      if (peer !== host && peer !== pending) return
      if (packet.type === 'roster') {
        const { id, lobby: next } = packet
        if (
          !validLobby(next) ||
          !id ||
          !next.members.some((m) => m.id === id) ||
          !Number.isSafeInteger(packet.round) ||
          packet.round < round ||
          (host && (id !== guestId || packet.round !== round))
        )
          return
        if (match) {
          // Ordered channels deliver the result before returning to the party.
          returnToLobby()
          match = undefined
        }
        lobby = next
        round = packet.round
        host = peer
        guestId = id
        pending = undefined
        peer.onlost = () => {
          leave()
          open()
          message('Host disconnected. Ask for a new invite to play again.', true)
        }
        displayLobby()
      } else if (
        host === peer &&
        !match &&
        packet.type === 'start' &&
        packet.round === round + 1 &&
        canStart(lobby)
      ) {
        round = packet.round
        match = new GuestMatch(guestId, chaserSeats(lobby), lobby.teams, round, (data) => peer.send(data))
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
            'Still waiting? Check that the host pasted your reply. If the connection failed, try a fresh invite.',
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
  function regroup() {
    if (!hosting || !match?.read().winner) return
    match = undefined
    for (const m of lobby.members) m.ready = false
    returnToLobby()
    publishRoster()
  }
  function launch() {
    if (!hosting || pending || match || !canStart(lobby)) return
    round++
    match = new HostedMatch(chaserSeats(lobby), lobby.teams, [...guests.keys()], round, (frame) => {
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
  return { reset, close, regroup, humans }
}
