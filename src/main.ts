import './style.css'
import { stationery } from './stationery.ts'
import * as T from 'three'
import {
  LocalHost,
  DURATION,
  SPRINT_SECONDS,
  RUNNER_SPRINT_SECONDS,
  X,
  Z,
  DEFAULT_TEAMS,
  MAX_TEAMS,
  validTeams,
  closestChaser,
  type TeamSizes,
  initial,
  clamp,
  blocks,
  names,
  dist,
  clear,
  planVault,
  type Frame,
  type Session,
} from './game.ts'
import { setupRoom } from './room.ts'
import { GuestMatch, HostedMatch } from './network.ts'
import { ChaseCamera } from './camera.ts'
import { courtyard } from './world.ts'
import { kid, bursts } from './kids.ts'
import { $, icon, effect, unlock, touch } from './ui.ts'

const canvas = $<HTMLCanvasElement>('#view')
$('#loadStatus').textContent = 'Loading courtyard…'
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(58, 1, 0.055, 150)
const chase = new ChaseCamera()
const particles = bursts(scene)
const radar = $<HTMLCanvasElement>('#map').getContext('2d')!
const modal = $<HTMLDialogElement>('dialog')
const keys = new Set<string>()
// Keep a short tap until the host has actually taken a tick, even at 120 Hz.
const taps = new Map<string, { x: number; z: number }>()
function movement() {
  return { x: key('KeyD') - key('KeyA') + joystick.x, z: key('KeyS') - key('KeyW') + joystick.y }
}
let saves = 0

const labels = names.map(() => {
  const el = document.createElement('div')
  el.className = 'tag'
  el.hidden = true
  $('#labels').append(el)
  return el
})
const ready = initial()
// Pose the lobby independently so showing a frozen runner never affects a real match.
const lineup = [
  [-0.711, 10.125, -0.31],
  [-3.764, 6.23, -0.699],
  [0.989, 5.13, 0.87],
  [3.21, 6.137, 0.66],
  [4.56, 7.35, 2.72],
  [-20, 9, -1.87],
]
function stage(width: number) {
  const portrait = width < 1
  ready.players.forEach((p, i) => {
    const [x, z, a] = lineup[i]
    p.x = x * clamp(width / 1.61, 0.65, 1)
    p.z = z
    p.yaw = a
    if (portrait) {
      p.x *= 0.44
      if (i === 0) {
        p.x = -0.42
        p.z = z + 0.16
      }
      if (i === 1) {
        p.x = -2.817
        p.z = 5.32
      }
      if (i === 2) {
        p.x = 1.26
        p.z = -2.4
      }
      if (i === 3) p.x = 10
      if (i === 4) {
        p.x = Math.min(1.8, width * 4.2)
        p.z = 5.9
      }
    }
    p.frozen = i === 4
  })
}
let session: Session = new LocalHost()
let mode: 'lobby' | 'playing' | 'paused' | 'end' = 'lobby'
let first = false,
  yaw = 0,
  pitch = 0,
  now = 0,
  noticeEnd = 0
let joystick = { x: 0, y: 0 }
const graphics = $<HTMLSelectElement>('#graphics')
const graphicsKey = 'burf-pani.graphics'
try {
  const saved = localStorage.getItem(graphicsKey)
  if (saved === 'light' || saved === 'full') graphics.value = saved
} catch {
  /* Storage may be disabled. */
}
let lean = graphics.value === 'light'
let fps = 0
let slowWindows = 0
graphics.onchange = () => {
  try {
    localStorage.setItem(graphicsKey, graphics.value)
  } catch {
    /* session only */
  }
  lean = graphics.value === 'light'
  slowWindows = 0
  size()
}
let renderer: T.WebGLRenderer
const size = () => {
  renderer.setPixelRatio(
    Math.min(
      window.devicePixelRatio,
      lean ? 1 : 1.6,
      Math.sqrt((lean ? 1100000 : 3000000) / (innerWidth * innerHeight)),
    ),
  )
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
function hud() {
  const lobby = mode === 'lobby'
  for (const s of ['#brand', '#lobby', '#game-info', '#setup', '#help', '#settings', '#full'])
    $(s).hidden = !lobby
  if (!document.fullscreenEnabled) $('#full').hidden = true
  for (const s of ['#status', '#pause', '#match']) $(s).hidden = lobby
  $('#cross').hidden = !first
}
function switchView() {
  first = !first
  $('#camera b').textContent = $('#pov span').textContent = first ? '1st Person' : '3rd Person'
  $('#cross').hidden = !first
  chase.reset()
  effect(320, 470)
}
$('#pov').onclick = $('#camera button').onclick = switchView
let playRunner = false
$('#role button').onclick = () => {
  playRunner = !playRunner
  icon($('#role i'), playRunner ? 'runner' : 'ice')
  $('#role b').textContent = playRunner ? 'Runner' : 'Denner'
  effect(420, 750)
}
const teamsKey = 'burf-pani.teams'
let teams: TeamSizes = { ...DEFAULT_TEAMS }
try {
  const saved = JSON.parse(localStorage.getItem(teamsKey) ?? 'null')
  if (validTeams(saved)) teams = { chasers: saved.chasers, runners: saved.runners }
} catch {
  // Storage may be unavailable when running from a file.
}
function countLabel(n: number, role: string) {
  return n + ' ' + role + (n === 1 ? '' : 's')
}
function updateTeams() {
  $('#teams span').textContent =
    countLabel(teams.chasers, 'Chaser') + ' · ' + countLabel(teams.runners, 'Runner')
  $('#teamInfo span').textContent = 'You + ' + countLabel(teams.chasers + teams.runners - 1, 'CPU player')
  for (const side of ['chasers', 'runners'] as const) {
    const row = $('#' + side)
    row.querySelector('output')!.value = String(teams[side])
    const [minus, plus] = row.querySelectorAll('button')
    minus.disabled = teams[side] === 1
    plus.disabled = teams[side] === MAX_TEAMS[side]
  }
}
function setTeams(next: TeamSizes) {
  if (!validTeams(next)) return
  teams = next
  updateTeams()
  try {
    localStorage.setItem(teamsKey, JSON.stringify(teams))
  } catch {
    /* session only */
  }
}
for (const side of ['chasers', 'runners'] as const) {
  const [minus, plus] = $('#' + side).querySelectorAll('button')
  minus.onclick = () => setTeams({ ...teams, [side]: teams[side] - 1 })
  plus.onclick = () => setTeams({ ...teams, [side]: teams[side] + 1 })
}
$('#defaults').onclick = () => setTeams({ ...DEFAULT_TEAMS })
updateTeams()
function announce(text: string, seconds = 1.4) {
  noticeEnd = now + seconds
  $('#notice').textContent = text
}
function unlockPointer() {
  drag = -1
  if (document.pointerLockElement) document.exitPointerLock()
  keys.clear()
  taps.clear()
  joystick = { x: 0, y: 0 }
  $('#stick div').style.transform = ''
}
function lock() {
  if (touch || document.pointerLockElement) return
  // Embedded browsers may reject pointer lock. Free movement and dragging
  // still work there, and a click on the court retries capture.
  try {
    canvas.requestPointerLock?.()?.catch(() => {})
  } catch {
    /* unavailable */
  }
}
function options() {
  return { lead: playRunner ? Math.min(3, teams.chasers + teams.runners - 1) : 0, teams }
}
const room = setupRoom(options, begin, leave, announce, returnToLobby)
function multiplayer() {
  return session instanceof HostedMatch || session instanceof GuestMatch
}
function start() {
  begin(new LocalHost(options().lead, [0], Math.floor(Math.random() * 2 ** 32), teams))
}
let lastOnline = 0
function begin(next: Session) {
  session = next
  lastOnline = performance.now()
  if (session instanceof HostedMatch) hostTimer = window.setInterval(keepHostRunning, 16)
  $('#time').removeAttribute('data-waiting')
  $('#time').classList.toggle('online', room.isOnline())
  unlock()
  modal.close()
  keys.clear()
  taps.clear()
  saves = 0
  mode = 'playing'
  yaw = pitch = 0
  chase.reset()
  hud()
  if (!(session instanceof GuestMatch)) lock()
  updateScore(session.read())
  announce(session.read().players[session.localId].chaser ? 'Catch them!' : 'Run!', 1.15)
  effect(270, 750, 0.22)
}
$('#play').onclick = start
const invertTrackpad = $<HTMLInputElement>('#invertTrackpad')
const invertKey = 'burf-pani.invertTrackpad'
try {
  invertTrackpad.checked = localStorage.getItem(invertKey) !== 'false'
} catch {
  // The offline file can still use the default in storage-restricted browsers.
}
invertTrackpad.onchange = () => {
  try {
    localStorage.setItem(invertKey, String(invertTrackpad.checked))
  } catch {
    // Keep the switch active for this session even without persistent storage.
  }
}
function show(title: string, html: string, action: string, settings = false) {
  $('#standard').hidden = false
  $('#room').hidden = true
  modal.setAttribute('aria-labelledby', 'heading')
  $('#resume').hidden = false
  $('#exit').textContent =
    session instanceof HostedMatch
      ? 'End room'
      : session instanceof GuestMatch
        ? 'Leave room'
        : 'Back to lobby'
  $('#graphicsSettings').hidden = !settings
  $('#cameraSettings').hidden = !settings
  $('#teamSettings').hidden = !settings || mode !== 'lobby'
  $('#guide').hidden = title !== 'How to play'
  $('#heading').textContent = title
  $('#copy').innerHTML = html
  $('#resume').textContent = action
  $('#exit').hidden = mode === 'lobby'
  modal.showModal()
  // Keep long instructions at the top instead of scrolling to the first guide link.
  if (!$('#guide').hidden) {
    $('#heading').focus()
    modal.scrollTop = 0
  }
}
$('#settings').onclick = $('#teams').onclick = () => show('Settings', '', 'Done', true)
function instructions() {
  return touch
    ? '<p>Drag the stick to run and swipe to look. Hold ⚡ to sprint. Tap ↑ while running toward a bench or crates to vault. When frozen, tap Pani to call for help.' +
        (multiplayer() ? '' : ' Tap Swap to play as a teammate.') +
        '</p>'
    : '<section><span>Move</span><b>W A S D</b><span>Look around</span><b>Mouse / trackpad / arrows</b><span>Sprint</span><b>Hold Shift</b><span>Jump, vault or call</span><b>Space</b>' +
        (multiplayer() ? '' : '<span>Swap when frozen</span><b>E</b>') +
        '<span>Switch camera</span><b>V</b><span>Menu</span><b>Esc</b></section>'
}
function rules() {
  const teams = mode === 'lobby' ? options().teams : session.read().teams
  const goal = teams.runners === 1 ? 'Tag the runner' : 'Freeze all ' + teams.runners + ' runners at once'
  const rescue =
    teams.runners === 1
      ? 'Stay free until the bell.'
      : 'Keep one runner free until the bell. Stand beside a frozen friend for a second to free them. Call for Pani when frozen to alert teammates.'
  return (
    '<p><b>Chasers (Denners)</b> · ' +
    goal +
    ` in ${DURATION / 60} minutes. Tag by touch. Sprint for ${SPRINT_SECONDS} seconds.</p><p><b>Runners</b> · Sprint for ${RUNNER_SPRINT_SECONDS} seconds. ` +
    rescue +
    '</p>'
  )
}
$('#help').onclick = () =>
  show('How to play', rules() + instructions() + '<p>' + $('#teams span').textContent + '</p>', 'Got it')
function pause() {
  if (mode !== 'playing') return
  mode = 'paused'
  unlockPointer()
  if (multiplayer())
    show(
      'Match in progress',
      '<p><b>The clock keeps running.</b> You’re ' +
        names[session.localId] +
        '. Stars mark other human players.</p>' +
        (session instanceof GuestMatch ? '<p id="connection"></p>' : '') +
        instructions(),
      'Resume',
      true,
    )
  else show('Paused', rules() + instructions(), 'Resume', true)
}
$('#pause').onclick = pause
function resume() {
  modal.close()
  if (mode === 'end') {
    if (room.isOwner()) room.regroup()
    else if (!multiplayer()) start()
  } else if (mode === 'paused') {
    mode = 'playing'
    lock()
  }
}
modal.oncancel = (e) => {
  e.preventDefault()
  if (!$('#room').hidden) room.close()
  else if (mode === 'lobby') resume()
}
$('#resume').onclick = resume
$('#exit').onclick = leave
function leave() {
  room.reset()
  returnToLobby()
}
function returnToLobby() {
  clearInterval(hostTimer)
  mode = 'lobby'
  unlockPointer()
  session = new LocalHost()
  yaw = pitch = 0
  modal.close()
  hud()
}
function finish(f: Frame) {
  clearInterval(hostTimer)
  mode = 'end'
  unlockPointer()
  const runner = !f.players[session.localId].chaser
  const win = f.winner === (runner ? 'Runners' : 'Denner')
  const p = f.players[session.localId]
  const plays = runner ? saves : p.tags
  const action = runner ? 'save' : 'tag'
  show(
    win ? 'You won!' : 'Round over',
    '<p><b>' +
      (f.winner === 'Denner'
        ? f.teams.chasers === 1
          ? 'Denner'
          : 'Chasers'
        : f.teams.runners === 1
          ? 'Runner'
          : 'Runners') +
      ' won</b> · ' +
      (f.winner === 'Denner' ? 'Everyone froze!' : 'Time ran out!') +
      '</p><p>' +
      plays +
      ' ' +
      action +
      (plays === 1 ? '' : 's') +
      '</p><p>' +
      (runner ? 'Most frozen at once' : 'Best freeze') +
      ' · ' +
      f.peak +
      ' / ' +
      f.teams.runners +
      '</p>',
    room.isOwner() ? 'Team lobby' : 'Play again',
  )
  if (session instanceof GuestMatch && !room.isOwner()) {
    $('#resume').hidden = true
    $('#copy').insertAdjacentHTML(
      'beforeend',
      '<p id="waitForOwner">Waiting for the host to reopen the team lobby…</p>',
    )
  }
  effect(400, win ? 1300 : 80, 0.6)
}
window.addEventListener('blur', pause)
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause()
})
document.addEventListener('keydown', (e) => {
  if (!renderer || modal.open || (mode === 'lobby' && window.scrollY > 0)) return
  if (e.code === 'Escape') {
    e.preventDefault()
    pause()
    return
  }
  if (e.repeat) return
  if (e.code === 'KeyV') switchView()
  if (e.code === 'KeyP') {
    pause()
    return
  }
  if (
    mode === 'lobby' &&
    (e.code === 'Enter' || e.code === 'Space') &&
    document.activeElement === document.body
  ) {
    e.preventDefault()
    start()
    return
  }
  if (mode !== 'playing') return
  if (e.code === 'Space') e.preventDefault()
  if (e.code === 'KeyE' || e.code === 'Space') taps.set(e.code, movement())
  else keys.add(e.code)
})
document.addEventListener('keyup', (e) => keys.delete(e.code))
function look(x: number, y: number) {
  yaw -= x * 0.0034
  pitch = clamp(pitch - y * 0.0031, -0.79, 0.56)
}
let drag = -1,
  lastX = 0,
  lastY = 0
canvas.onpointerdown = (e) => {
  if (mode !== 'playing') return
  if (e.pointerType === 'mouse') {
    lock()
    return
  }
  drag = e.pointerId
  lastX = e.clientX
  lastY = e.clientY
  canvas.setPointerCapture(e.pointerId)
}
document.addEventListener('mousemove', (e) => {
  if (mode !== 'playing') return
  if (
    document.pointerLockElement === canvas ||
    (!touch && e.target === canvas) ||
    (e.buttons === 1 && drag < 0)
  )
    look(e.movementX, e.movementY)
})
// Trackpads also send two-finger motion as wheel events, including under
// pointer lock. Normalize line/page units and leave pinch-to-zoom alone.
document.addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'playing' || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const scale =
      (invertTrackpad.checked ? -1 : 1) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)
    look(clamp(e.deltaX * scale, -160, 160), clamp(e.deltaY * scale, -120, 120))
  },
  { passive: false },
)
canvas.onpointermove = (e) => {
  if (mode !== 'playing' || e.pointerId !== drag) return
  look((e.clientX - lastX) * 2, (e.clientY - lastY) * 2)
  lastX = e.clientX
  lastY = e.clientY
}
canvas.onlostpointercapture = (e) => {
  if (e.pointerId === drag) drag = -1
}
const stick = $('#stick')
function steer(e: PointerEvent) {
  const b = stick.getBoundingClientRect(),
    x = e.clientX - b.x - b.width / 2,
    y = e.clientY - b.y - b.height / 2
  const d = Math.max(40, Math.hypot(x, y))
  joystick = { x: x / d, y: y / d }
  $('#stick div').style.transform = 'translate(' + (40 * x) / d + 'px,' + (40 * y) / d + 'px)'
}
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId)
  steer(e)
}
stick.onpointermove = (e) => {
  if (stick.hasPointerCapture(e.pointerId)) steer(e)
}
stick.onlostpointercapture = () => {
  joystick = { x: 0, y: 0 }
  $('#stick div').style.transform = ''
}
for (const [s, k] of [
  ['#jump', 'Space'],
  ['#swap', 'KeyE'],
  ['#sprint', 'ShiftLeft'],
]) {
  $(s).onpointerdown = (e) => {
    $(s).setPointerCapture(e.pointerId)
    if (k === 'ShiftLeft') keys.add(k)
    else taps.set(k, movement())
  }
  $(s).onlostpointercapture = () => keys.delete(k)
}
const key = (k: string) => Number(keys.has(k))
function advance(dt: number) {
  yaw += (key('ArrowLeft') - key('ArrowRight')) * dt * 2.65
  pitch = clamp(pitch + (key('ArrowUp') - key('ArrowDown')) * dt * 1.7, -0.79, 0.56)
  const frame = session.read()
  const id = session.localId
  const before = frame.players[id]
  const { x: dx, z: dz } = taps.get('Space') ?? movement()
  session.send(id, {
    x: dx * Math.cos(yaw) + dz * Math.sin(yaw),
    z: dz * Math.cos(yaw) - dx * Math.sin(yaw),
    sprint: !before.frozen && !!(key('ShiftLeft') || key('ShiftRight')),
    jump: taps.has('Space'),
    relay: !multiplayer() && taps.has('KeyE') && before.frozen,
  })
  const old = frame.players.map((p) => p.frozen)
  const { call, tags, saves: previousSaves, vault } = before
  const { tick, left } = frame
  session.advance(dt)
  const f = session.read()
  if (session instanceof GuestMatch) {
    taps.clear()
    $('#time').toggleAttribute('data-waiting', session.stalled)
    if (mode === 'paused') {
      const connection = document.querySelector('#connection')
      if (connection)
        connection.textContent = session.stalled
          ? room.isOnline()
            ? 'Waiting for server…'
            : 'Waiting for host…'
          : session.responseMs
            ? (room.isOnline() ? 'Server response · ' : 'Host response · ') +
              Math.round(session.responseMs / 10) * 10 +
              ' ms · ' +
              session.updatesPerSecond +
              ' updates/s'
            : session.legacy
              ? 'Older host version · Refresh both games for smoother play'
              : 'Connected to host'
    }
  }
  if (f.tick === tick) return
  taps.clear()
  const me = f.players[session.localId]
  const switched = me.id !== id
  const rescued = switched ? 0 : me.saves - previousSaves
  const caught = switched ? 0 : me.tags - tags
  saves += rescued
  if (switched) {
    const ice = f.players[id]
    yaw = Math.atan2(me.x - ice.x, me.z - ice.z)
    pitch = 0
    chase.reset()
    announce('Go, ' + names[me.id] + '!', 0.85)
    effect(335, 850, 0.2)
  } else {
    if (!call && me.call) {
      announce('Pani!', 0.65)
      effect(440, 1050, 0.3)
    }
    if (!vault && me.vault) effect(210, me.vault.kind === 'bench' ? 525 : 380, 0.19)
    if (vault && !me.vault && !me.frozen) effect(115, 55, 0.11)
  }
  f.players.forEach((p) => {
    if (old[p.id] === p.frozen) return
    particles.trigger(p)
  })
  if (!switched) {
    if (old[id] !== me.frozen) {
      announce(me.frozen ? 'Burf!' : 'Pani! You’re free!', 0.85)
      effect(me.frozen ? 930 : 360, me.frozen ? 245 : 870, 0.27)
    } else if (caught || rescued) {
      const count = caught + rescued
      const move = caught ? 'Burf!' : 'Pani!'
      announce(move + (count > 1 ? ' ×' + count : ''), 0.8)
      effect(caught ? 930 : 360, caught ? 245 : 870, 0.27)
    } else if (me.chaser && f.players.some((p) => old[p.id] && !p.frozen)) {
      announce('Pani!', 0.6)
      effect(360, 870, 0.2)
    }
  }
  if (Math.ceil(f.left) < Math.ceil(left) && f.left <= 5 && !f.winner) effect(600, 480, 0.08)
  if (f.winner) finish(f)
}
function positionCamera(f: Frame, dt: number) {
  const lobby = mode === 'lobby',
    p = f.players[lobby ? 0 : session.localId],
    narrow = camera.aspect < 1
  camera.fov = first ? 78 : lobby ? (narrow ? 78 : 57) : 68
  camera.updateProjectionMatrix()
  if (first) {
    camera.position.set(
      lobby ? 0 : p.x,
      1.73 + (p.y ? p.y * (p.vault ? 0.62 : 1) : Math.sin(now * 12) * Math.min(p.moving, 8) * 0.005),
      lobby ? 12.3 : p.z,
    )
    camera.rotation.set(pitch - (lobby ? 0.075 : 0), yaw, 0, 'YXZ')
    return
  }
  if (lobby) {
    camera.position.set(0, narrow ? 2.58 : 2.28, narrow ? 14.98 : 14.46)
    camera.rotation.set(narrow ? -0.209 : -0.144, 0, 0, 'YXZ')
    return
  }
  const pose = chase.follow(p, yaw, pitch, dt)
  camera.position.set(pose.x, pose.y, pose.z)
  camera.rotation.set(pose.tilt, yaw, 0, 'YXZ')
}
function updateScore(f: Frame) {
  const sec = Math.ceil(f.left),
    me = f.players[session.localId]
  $('#time span').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')
  const ice = f.players.filter((p) => p.frozen).sort((a, b) => dist(me, a) - dist(me, b))
  const hunter = closestChaser(f.players, me)
  const denner = me.chaser
  const { runners } = f.teams
  const urgent = !denner && !me.frozen && !me.shield && dist(me, hunter) < 7
  $('#swap').hidden = multiplayer() || !me.frozen
  $('#sprint').hidden = me.frozen
  $('#jump').textContent = me.frozen ? 'Pani' : '↑'
  $('#jump').setAttribute('aria-label', me.frozen ? 'Call for Pani' : 'Jump')
  const caller = ice.find((p) => p.call && p !== me)
  const friend = ice.find((p) => p.thaw && dist(me, p) < 1.65 && clear(me, p, 0.025)) ?? caller ?? ice[0]
  $('#score span').textContent = ice.length + ' / ' + runners
  $('#time').classList.toggle('urgent', sec <= 10)
  const stamina = Math.round(me.energy * 100)
  const meter = $('#energy')
  meter.hidden = me.frozen
  meter.classList.toggle('low', stamina <= 20)
  meter.setAttribute('aria-valuenow', String(stamina))
  $('#energy b').textContent = stamina + '%'
  $('#energy div').style.width = me.energy * 100 + '%'
  $('#danger').style.opacity = urgent ? String(clamp((7 - dist(me, hunter)) / 5, 0, 1)) : '0'
  const arrow = $('#bearing')
  const target = denner
    ? f.players
        .filter((p) => !p.chaser && !p.frozen && !p.shield)
        .sort((a, b) => dist(me, a) - dist(me, b))[0]
    : urgent
      ? hunter
      : friend
  arrow.hidden = true
  if (!me.frozen && target && dist(me, target) > 1.6) {
    const angle = Math.atan2(target.x - me.x, me.z - target.z) + yaw
    const offscreen =
      Math.cos(angle) < Math.cos(Math.atan(camera.aspect * Math.tan((camera.fov * Math.PI) / 360)) * 0.9)
    if (offscreen) {
      arrow.hidden = false
      arrow.style.color = urgent ? '#f52a28' : denner ? '#ffe633' : '#28e6ff'
      arrow.style.transform = 'translate(-50%,-50%) rotate(' + angle + 'rad) translateY(-22vmin)'
    }
  }
  let objective = runners === 1 ? 'Tag the runner' : 'Freeze all ' + runners + ' runners by touch'
  if (me.frozen) {
    const helper = f.players.find((p) => p.helping === me.id)
    objective = me.thaw
      ? 'Thawing · ' + Math.floor(me.thaw * 100) + '%'
      : me.call
        ? helper
          ? names[helper.id] + ' is coming!'
          : 'Pani! Calling teammates…'
        : (touch ? 'Tap Pani for help' : 'Space to call Pani') +
          (multiplayer() ? '' : touch ? ' · Swap to play' : ' · E to swap')
  } else if (denner) {
    if (runners > 1 && ice.length === runners - 1)
      objective = 'Last runner! Find ' + names[f.players.find((p) => !p.frozen && !p.chaser)!.id]
    else if (ice.length)
      objective = runners - ice.length + ' still running · ' + me.tags + (me.tags === 1 ? ' tag' : ' tags')
  } else if (friend && friend.thaw && dist(me, friend) < 1.65 && clear(me, friend, 0.025)) {
    objective = 'Saving ' + names[friend.id] + ' · ' + Math.floor(friend.thaw * 100) + '%'
  } else if (me.shield) objective = 'Protected · ' + me.shield.toFixed(1) + 's'
  else if (urgent) objective = 'Denner close! Keep moving'
  else if (caller) objective = names[caller.id] + ' needs Pani! Stay beside them'
  else if (runners > 1 && ice.length === runners - 1) objective = 'Last one! Keep running'
  else if (friend) objective = 'Stay by ' + names[friend.id] + ' to thaw them'
  else if (runners === 1) objective = 'Stay free until the bell'
  else
    objective =
      f.teams.chasers === 1 ? 'Dodge the Denner · Rescue friends' : 'Dodge the chasers · Rescue friends'
  if (me.energy <= 0.01 && (key('ShiftLeft') || key('ShiftRight')) && !me.frozen)
    objective = touch ? 'Release ⚡ to recharge' : 'Release Shift to recharge'
  const obstacle = me.moving && planVault(me, -Math.sin(me.yaw), -Math.cos(me.yaw))
  if (obstacle)
    objective =
      me.energy < obstacle.cost
        ? 'Recover stamina to vault'
        : (touch ? 'Tap ↑' : 'Space') + ' to vault the ' + (obstacle.kind === 'bench' ? 'bench' : 'crates')
  $('#objective span').textContent = objective
}
function drawRadar(f: Frame) {
  const c = radar,
    me = f.players[session.localId]
  c.clearRect(0, 0, 300, 300)
  c.fillStyle = '#fff9e6'
  c.fillRect(0, 0, 300, 300)
  c.save()
  c.translate(150, 150)
  c.rotate(yaw)
  c.strokeStyle = '#223782'
  c.lineWidth = 2
  // Keep the corners and player markers inside the radar at every yaw.
  const scale = 133 / Math.hypot(X, Z)
  c.strokeRect(-X * scale, -Z * scale, 2 * X * scale, 2 * Z * scale)
  c.fillStyle = '#b89e81'
  blocks.forEach((b) =>
    c.fillRect((b.x - b.a) * scale, (b.z - b.b) * scale, b.a * 2 * scale, b.b * 2 * scale),
  )
  for (const p of f.players) {
    if (p.id === session.localId) continue
    if (p.call && !me.chaser) {
      c.save()
      c.lineWidth = 4
      c.strokeStyle = '#087eaf'
      c.beginPath()
      c.arc(p.x * scale, p.z * scale, 16 + 4 * Math.sin(f.tick * 0.12), 0, Math.PI * 2)
      c.stroke()
      c.restore()
    }
    if (room.humans.has(p.id)) {
      c.strokeStyle = '#172972'
      c.lineWidth = 3
      c.beginPath()
      c.arc(p.x * scale, p.z * scale, 12, 0, Math.PI * 2)
      c.stroke()
    }
    c.fillStyle = p.chaser ? '#ec2331' : p.frozen ? '#0dbee1' : '#172972'
    c.beginPath()
    c.arc(p.x * scale, p.z * scale, 8, 0, 7)
    c.fill()
  }
  c.translate(me.x * scale, me.z * scale)
  c.rotate(-yaw)
  c.fillStyle = '#ffbd23'
  c.beginPath()
  c.moveTo(0, -16)
  c.lineTo(-12, 12)
  c.lineTo(0, 7)
  c.lineTo(12, 12)
  c.closePath()
  c.fill()
  c.stroke()
  c.restore()
}
// Multiplayer menus release controls while the shared clock keeps running.
// Hidden tabs may lose animation frames, so give the host a timer fallback.
function updateOnline(ms = performance.now()) {
  if (ms <= lastOnline) return
  const elapsed = clamp((ms - lastOnline) / 1000, 0, 2)
  lastOnline = ms
  advance(elapsed)
}
let hostTimer = 0
function keepHostRunning() {
  if (performance.now() - lastOnline > 32) updateOnline()
}
async function boot() {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  size()
  window.addEventListener('resize', size)
  await stationery()
  const cutaway = courtyard(scene)
  // Create extra models on demand. Hide unused seats when returning to the
  // staged lobby or starting a smaller match, reusing them on later rounds.
  const kids: { group: T.Group; draw: ReturnType<typeof kid> }[] = []
  let activeCount = 0
  function ensureModels(count: number) {
    while (kids.length < count) {
      const group = new T.Group()
      group.visible = false
      scene.add(group)
      kids.push({ group, draw: kid(group, kids.length) })
    }
  }
  function resizeRoster(count: number) {
    ensureModels(count)
    kids.forEach(({ group }, i) => {
      group.visible = i < count
      if (!group.visible) labels[i].hidden = true
    })
    activeCount = count
  }
  // Take one portrait per player using their existing model. Reuse the
  // renderer, then restore the model before drawing the courtyard.
  const studio = new T.Scene()
  const lens = new T.OrthographicCamera(-0.76, 0.76, 0.76, -0.76, 0.1, 10)
  lens.position.set(0, 1.84, 4)
  const keyLight = new T.DirectionalLight(0xffebc8, 3.4)
  keyLight.position.set(3, 5, 4)
  studio.add(keyLight, new T.HemisphereLight(0xfffaff, 0xffdbbb, 2))
  const models = initial(0, MAX_TEAMS).players
  function portraits() {
    const missing = document.querySelectorAll<HTMLCanvasElement>('#roster [data-portrait]')
    if (!missing.length) return
    const ratio = renderer.getPixelRatio()
    const side = Math.min(224, canvas.width, canvas.height)
    const old = renderer.getViewport(new T.Vector4())
    renderer.setViewport(0, 0, side / ratio, side / ratio)
    for (const photo of missing) {
      const id = Number(photo.dataset.portrait)
      ensureModels(id + 1)
      const model = kids[id]
      const visible = model.group.visible
      studio.add(model.group)
      model.group.visible = true
      studio.background = new T.Color(['#ffc85b', '#86dfed', '#fbb69d', '#c6b6ff'][id % 4])
      model.draw(
        { ...models[id], x: 0, z: 0, yaw: Math.PI + (id % 2 ? 0.26 : -0.26) },
        1,
        0,
        false,
        false,
        false,
      )
      renderer.render(studio, lens)
      photo
        .getContext('2d')!
        .drawImage(canvas, 0, canvas.height - side, side, side, 0, 0, photo.width, photo.height)
      scene.add(model.group)
      model.group.visible = visible
      delete photo.dataset.portrait
    }
    renderer.setViewport(old)
  }
  // Performance mode bakes the courtyard once, leaving the soft contact
  // shadows attached to the moving models. Never bake players into the court.
  const casters: T.Object3D[] = []
  let lastShadow = -Infinity,
    previousLobby = false,
    cached = false
  function updateShadows(ms: number, lobby: boolean) {
    const baked = lean && !lobby
    const refresh = lobby !== previousLobby || baked !== cached
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate =
      refresh || (!baked && (graphics.value === 'full' || ms - lastShadow >= 32))
    if (refresh) {
      if (baked) {
        for (const { group } of kids)
          group.traverse((o) => {
            if (o.castShadow) {
              casters.push(o)
              o.castShadow = false
            }
          })
      } else {
        for (const o of casters) o.castShadow = true
        casters.length = 0
      }
    }
    if (renderer.shadowMap.needsUpdate) lastShadow = ms
    previousLobby = lobby
    cached = baked
  }
  let previous = performance.now()
  let sampleStart = previous,
    frames = 0
  function monitor(ms: number) {
    frames++
    if (ms - sampleStart >= 1000) {
      fps = Math.round((frames * 1000) / (ms - sampleStart))
      frames = 0
      sampleStart = ms
      if (mode === 'playing' && !document.hidden && graphics.value === 'auto' && !lean && fps < 45) {
        if (++slowWindows >= 2) {
          lean = true
          size()
        }
      } else slowWindows = 0
    }
    if (modal.open && !$('#graphicsSettings').hidden) {
      const el = $('#performanceInfo')
      const info =
        (fps ? fps + ' FPS · ' : '') +
        (lean ? 'Performance' : graphics.value === 'full' ? 'Full detail' : 'Balanced')
      if (el.textContent !== info) el.textContent = info
    }
  }
  function render(ms: number) {
    const dt = clamp((ms - previous) / 1000, 0, 0.1)
    previous = ms
    now = ms / 1000
    monitor(ms)
    if (multiplayer() && (mode === 'playing' || mode === 'paused')) updateOnline(ms)
    else if (mode === 'playing') advance(dt)
    const lobby = mode === 'lobby',
      f = lobby ? ready : session.display()
    if (activeCount !== f.players.length) resizeRoster(f.players.length)
    if (lobby) {
      if (modal.open && room.humans.size) portraits()
      stage(camera.aspect)
    }
    positionCamera(f, mode === 'playing' ? dt : 0)
    cutaway(!first && !lobby, camera, f.players[lobby ? 0 : session.localId], lobby)
    camera.updateMatrixWorld()
    particles.update(lobby ? 1 : mode === 'playing' ? dt : 0)
    const placements: { x: number; y: number }[] = []
    const local = f.players[lobby ? 0 : session.localId]
    const head = new T.Vector3(local.x, local.y + 2.42, local.z).project(camera)
    const headX = ((1 + head.x) * innerWidth) / 2,
      headY = ((1 - head.y) * innerHeight) / 2
    f.players.forEach((p) => {
      const npc = p.id !== (lobby ? 0 : session.localId)
      const camDist = Math.hypot(camera.position.x - p.x, camera.position.z - p.z)
      const offstage =
        lobby && (p.id > 4 || (camera.aspect < 1 && p.id === 3) || (camera.aspect < 0.7 && p.id === 2))
      const close = npc ? camDist < 0.83 || offstage : first
      kids[p.id].draw(p, dt, now, close, p.chaser, lobby)
      if (!npc) {
        labels[p.id].hidden = true
        return
      }
      const tag = labels[p.id]
      const pos = new T.Vector3(p.x, p.y + 2.61, p.z).project(camera)
      const x = ((pos.x + 1) * innerWidth) / 2,
        y = ((1 - pos.y) * innerHeight) / 2
      tag.hidden =
        lobby ||
        close ||
        Math.abs(pos.x) > 0.98 ||
        Math.abs(pos.y) > 0.92 ||
        Math.abs(pos.z) > 1 ||
        (!first &&
          Math.abs(x - headX) < innerHeight * 0.072 + 28 &&
          y > headY &&
          y < headY + innerHeight * 0.36) ||
        placements.some((a) => Math.abs(a.x - x) < 75 && Math.abs(a.y - y) < 33) ||
        (!lobby && y < 85)
      if (tag.hidden) return
      placements.push({ x, y })
      tag.className = 'tag' + (p.frozen ? ' ice' : p.chaser ? ' hunter' : '')
      const human = room.humans.has(p.id)
      const caption = p.frozen
        ? '❄ ' +
          (p.thaw
            ? Math.floor(p.thaw * 100) + '%'
            : p.call && !local.chaser
              ? names[p.id] + ' · Pani!'
              : names[p.id])
        : p.shield
          ? 'Safe · ' + p.shield.toFixed(1) + 's'
          : p.chaser
            ? local.chaser
              ? names[p.id] + ' · Ally'
              : human
                ? names[p.id] + ' · Denner'
                : 'DENNER'
            : names[p.id]
      tag.textContent = (human ? '★ ' : '') + caption
      tag.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)'
    })
    if (!lobby) {
      updateScore(f)
      if (now > noticeEnd) $('#notice').textContent = ''
      drawRadar(f)
    }
    updateShadows(ms, lobby)
    renderer.render(scene, camera)
    $('#loading').hidden = true
    requestAnimationFrame(render)
  }
  requestAnimationFrame(render)
  room.handleLink()
}
hud()
boot().catch((e) => {
  if (renderer) $('#loadStatus').textContent = 'The courtyard could not load. Refresh the page to try again.'
  else
    $('#loadStatus').textContent =
      'Playing requires WebGL 2. Try a browser with hardware acceleration enabled.'
  console.error(e)
})
