import { gamePage } from './site.ts'
import { names, type Session, type TeamSizes } from './game.ts'
import { HostedMatch, GuestMatch, packState } from './network.ts'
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
import { OnlineRoom } from './online.ts'
import { linkCode } from './links.ts'
import { sharing } from './share.ts'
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
  const outgoing = sharing(message)
  let replyTab: BroadcastChannel | undefined
  const guests = new Map<number, Peer>()
  let pending: Peer | undefined
  let host: Peer | undefined
  let match: HostedMatch | GuestMatch | undefined
  let lobby: Lobby
  let hosting = false
  const humans = new Set<number>()
  let online: OnlineRoom | undefined
  const codeInput = $<HTMLInputElement>('#roomCode')
  let guestId = 0
  let round = 0
  const failure =
    'Direct connection failed. Try a new invite on another network or use the same Wi-Fi. Some routers require a relay, which this game does not use.'

  function message(text: string, error = false) {
    status.classList.toggle('error', error)
    status.textContent = text
  }
  function clearExchange() {
    replyTab?.close()
    replyTab = undefined
    incoming.value = ''
    outgoing.clear()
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
    clearExchange()
    dialog.scrollTop = 0
  }
  function reset() {
    online?.close()
    online = undefined
    codeInput.value = ''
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
    clearExchange()
    lan.value = ''
    $<HTMLDetailsElement>('#lanOptions').open = false
    room.hidden = true
    $('#standard').hidden = false
    dialog.setAttribute('aria-labelledby', 'heading')
  }
  function direct() {
    room.hidden = false
    $('#standard').hidden = true
    dialog.setAttribute('aria-labelledby', 'roomTitle')
    screen(
      'Multiplayer',
      'Play directly with friends. Share invites privately. They may contain your IP address.',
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
  function open() {
    if (location.protocol === 'file:' || !window.WebSocket) return direct()
    room.hidden = false
    $('#standard').hidden = true
    dialog.setAttribute('aria-labelledby', 'roomTitle')
    screen(
      'Multiplayer',
      'Play online with a six-character code. The server runs the match.',
      'Back to lobby',
      'onlineMenu',
    )
    dialog.showModal()
  }
  $('#direct').onclick = direct
  $('#multiplayer').onclick = open

  function onlinePacket(packet: any) {
    if (!online) return
    if (packet.type === 'roster') {
      if (!validLobby(packet.lobby) || !packet.lobby.members.some((m: Member) => m.id === packet.id)) return
      if (match) {
        returnToLobby()
        match = undefined
      }
      guestId = packet.id
      hosting = online.owner === guestId
      round = packet.round
      lobby = packet.lobby
      displayLobby()
    } else if (packet.type === 'start') {
      humans.clear()
      for (const id of packet.humans) humans.add(id)
      hosting = online.owner === guestId
      if (match && round === packet.round) {
        if (hosting && match.read().winner) allowRegroup()
        return
      }
      round = packet.round
      match = new GuestMatch(
        guestId,
        packet.chasers,
        packet.teams,
        round,
        (data) => online?.input(data),
        'websocket',
      )
      play(match)
    } else if (match instanceof GuestMatch) {
      if (packet.type === 'motion') match.receiveMotion(packet)
      if (packet.type === 'state') match.receive(packet.round, packet.frame)
      if (packet.type === 'departed') {
        departure(packet.id)
        hosting = online.owner === guestId
        if (hosting && match.read().winner) allowRegroup()
      }
    }
  }
  function allowRegroup() {
    $('#resume').textContent = 'Team lobby'
    $('#resume').hidden = false
    $('#waitForOwner')?.remove()
  }
  function connectOnline(create: boolean) {
    const code = create ? '' : codeInput.value.trim().toUpperCase()
    if (!create && !/^[A-HJ-NP-Z2-9]{6}$/.test(code))
      return message('Enter the six-character room code.', true)
    unlock()
    screen('Connecting…', create ? 'Opening an online room…' : 'Joining room ' + code + '…', 'Cancel')
    const { lead, teams } = options()
    const fail = (reason: string) => {
      leave()
      open()
      codeInput.value = code
      message(reason, true)
    }
    try {
      online = new OnlineRoom(code, { runner: lead !== 0, teams }, onlinePacket, fail, (text) =>
        match ? notify(text) : message(text),
      )
    } catch {
      fail('Online rooms unavailable. Try direct play.')
    }
  }
  $('#createOnline').onclick = () => connectOnline(true)
  $('#joinOnline').onclick = () => connectOnline(false)
  codeInput.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      connectOnline(false)
    }
  }
  $('#copyRoom').onclick = async () => {
    if (!online) return
    const url = new URL(location.href)
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') url.href = gamePage(url)
    url.search = ''
    url.hash = 'room=' + online.code
    try {
      await navigator.clipboard.writeText(url.href)
      message('Link copied. Friends can join with the same link.')
    } catch {
      message('Share the code above with your friends.')
    }
  }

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
    $('#inviteTools').hidden = !!online || !hosting || !slots
    $('#onlineInvite').hidden = !online
    if (online) {
      back.textContent = 'Leave room'
      $('#codeText').textContent = online.code
    }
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
    if (!humans.delete(id)) return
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
    if (online) return online.send({ ...choice, round })
    if (hosting) {
      if (choose(lobby, 0, choice)) publishRoster()
    } else host?.send(JSON.stringify({ ...choice, round, fast: true }))
  }
  $('#host').onclick = () => {
    hosting = true
    const { lead, teams } = options()
    lobby = { teams, members: [{ id: 0, role: lead === 0 ? 'chaser' : 'runner', ready: false }] }
    displayLobby()
  }
  function joinScreen(invite?: string) {
    screen(
      'Join game',
      invite
        ? 'Tap Join, then send your reply to the host. Only join friends you trust. Your reply may include your IP address.'
        : 'Paste the invite your friend sent you. You’ll share one reply with them.',
      'Back to lobby',
      invite ? 'connectionMode' : 'incoming',
      'connect',
    )
    incoming.value = invite ?? ''
    $('#incoming label').textContent = 'Invite link or code'
    incoming.placeholder = 'Paste invite here'
    $('#connect').textContent = 'Join'
  }
  $('#join').onclick = () => joinScreen()
  function showCode(code: string) {
    $('#sendLabel').textContent = hosting ? '1. Invite one friend' : 'Send your reply to the host'
    outgoing.show(code, internet.checked)
    if (internet.checked && hosting && !pending?.publicRoute)
      message('No public address found via STUN. Local play may still work.', true)
  }
  // A reply often opens in a new tab. Match the original host tab by
  // invite key. Only the host's explicit Accept action starts the handshake.
  function channel(key: string) {
    try {
      return new BroadcastChannel('burf-pani-reply-' + key)
    } catch {
      return undefined
    }
  }
  function receiveReply(code: string) {
    if (!hosting || !pending || $('#incoming').hidden) return false
    pending.checkReply(code)
    incoming.value = code
    $('#outgoing').hidden = true
    $('#incoming').hidden = true
    info.textContent = 'Your friend sent a reply. Accept to bring them into the team lobby.'
    message('Reply received')
    $('#connect').focus()
    return true
  }
  function listenForReply(key: string) {
    const tab = channel(key)
    if (!tab) return
    replyTab = tab
    tab.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length >= 32000) return
      try {
        if (receiveReply(data)) tab.postMessage(true)
      } catch {
        /* ignore a mismatched tab */
      }
    }
  }
  function forwardReply(code: string, key: string) {
    screen(
      'Reply link',
      'Paste this reply in the original host tab. Keep that tab open.',
      'Back to lobby',
      'outgoing',
    )
    $('#sendLabel').textContent = 'Your friend’s reply'
    outgoing.show(code, internet.checked)
    const tab = channel(key)
    if (!tab) return
    replyTab = tab
    tab.onmessage = ({ data }) => {
      if (data !== true || replyTab !== tab) return
      screen(
        'Reply delivered',
        'Return to the original host tab and tap Accept. You can close this tab.',
        'Back to lobby',
      )
    }
    tab.postMessage(code)
  }
  function handleLink() {
    const hash = location.hash
    if (/^#room=[A-HJ-NP-Z2-9]{6}$/.test(hash) && !match && !online && !pending && !host && !hosting) {
      history.replaceState(history.state, '', location.pathname + location.search)
      open()
      codeInput.value = hash.slice(6)
      $('#joinOnline').focus()
      return
    }
    if (online) return
    if (!/^#(join|lan|reply)=/.test(hash)) return
    // Drop private data from the address bar and this history entry.
    try {
      history.replaceState(history.state, '', location.pathname + location.search)
    } catch {
      /* file URL */
    }
    if (match) return
    const reply = hash.startsWith('#reply=')
    if (hosting || host || pending) {
      if (hosting && pending && reply) {
        try {
          receiveReply(linkCode(hash, 'reply'))
        } catch {
          message('This reply does not match the current invite.', true)
        }
      }
      return
    }
    open()
    if (!window.RTCPeerConnection) return
    try {
      const kind = reply ? 'reply' : 'invite'
      const code = linkCode(hash, kind)
      const { key } = readCode(code, kind)
      if (reply) forwardReply(code, key)
      else {
        internet.checked = hash.startsWith('#join=')
        joinScreen(code)
      }
    } catch {
      message('This link is incomplete or damaged. Ask your friend to send it again.', true)
    }
  }
  window.addEventListener('hashchange', handleLink)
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
        'Keep this tab open. Your friend can open the link or scan the QR code.',
        'Cancel invite',
        'outgoing',
        'incoming',
        'connect',
      )
      showCode(code)
      listenForReply(readCode(code, 'invite').key)
      $('#incoming label').textContent = '2. Open their reply in this browser or paste it here'
      incoming.placeholder = 'Paste reply link or code'
      $('#connect').textContent = 'Accept'
      peer.onopen = () => {
        if (pending !== peer) return
        pending = undefined
        guests.set(id, peer)
        lobby.members.push({ id, ready: false, role: null })
        peer.onmessage = (packet) => {
          if (match instanceof HostedMatch) match.receive(id, packet)
          else if (packet.round === round && (packet.type === 'role' || packet.type === 'ready')) {
            // Cached clients still understand the original ordered protocol.
            peer.fast = packet.fast === true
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
    const offer = readCode(linkCode(incoming.value, 'invite'), 'invite')
    const peer = new Peer(internet.checked && !incoming.value.includes('#lan='))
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
        peer.fast = packet.fast === true
        match = new GuestMatch(
          guestId,
          chaserSeats(lobby),
          lobby.teams,
          round,
          (data, transient) => peer.send(data, transient),
          peer.fast,
        )
        play(match)
      } else if (match instanceof GuestMatch) {
        if (packet.type === 'motion') match.receiveMotion(packet)
        if (packet.type === 'state') match.receive(packet.round, packet.frame)
        if (packet.type === 'departed' && packet.id !== guestId) departure(packet.id)
      }
    }
    try {
      const code = await peer.join(offer)
      if (pending !== peer) return
      screen(
        'Join game',
        'Keep this tab open. You’ll enter the team lobby when the host accepts.',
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
        const answer = peer.checkReply(linkCode(incoming.value, 'reply'))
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
    if (online) return online.send({ type: 'regroup', round })
    match = undefined
    for (const m of lobby.members) m.ready = false
    returnToLobby()
    publishRoster()
  }
  function launch() {
    if (!hosting || pending || match || !canStart(lobby)) return
    if (online) return online.send({ type: 'launch', round })
    round++
    match = new HostedMatch(chaserSeats(lobby), lobby.teams, [...guests.keys()], round, (frame, ack) => {
      let compact, full
      for (const peer of guests.values()) {
        if (peer.fast && !frame.winner) peer.send((compact ??= packState(round, frame, ack)), true)
        else peer.send((full ??= JSON.stringify({ type: 'state', round, frame })), !frame.winner)
      }
    })
    for (const peer of guests.values()) peer.send(JSON.stringify({ type: 'start', round, fast: peer.fast }))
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
  return { reset, close, regroup, humans, handleLink, isOwner: () => hosting, isOnline: () => !!online }
}
