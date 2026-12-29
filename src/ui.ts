export const $ = <E extends HTMLElement = HTMLElement>(s: string) => document.querySelector<E>(s)!
export const touch = matchMedia('(pointer:coarse)').matches
const paths: Record<string, string> = {
  friends:
    'M15 21v-2a6 6 0 0 0-12 0v2M9 3a4 4 0 1 0 .01 8A4 4 0 0 0 9 3M16 4a3.5 3.5 0 0 1 0 7M17 14q5 1 5 6',
  ice: 'M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3.34 7l17.32 10M3.34 17l17.32-10M4 10.5l4-1-1-4M20 13.5l-4 1 1 4M7 18.5l1-4-4-1M17 5.5l-1 4 4 1',
  runner: 'M13 6l-4 5 5 3-3 8M13 6l3 5 5-1M13 6L8 5 4 9M8 14l-2 4H2M16 2a1.4 1.4 0 1 0 .1 0',
  camera: 'M4 6h3l2-3h6l2 3h3q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V8q0-2 2-2M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  edit: 'M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L3 21ZM14 6L18 10M4 16L8 20',
  settings:
    'M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9M6 6a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M13 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M7 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
  arrows: 'M14 5l4 4-4 4M18 9H3M10 19l-4-4 4-4M6 15h15',
  play: 'M5 4 Q5 1 8 3 L21 11 Q23 12 21 13 L8 21 Q5 23 5 20Z',
  pause: 'M6 4h4v16H6zM15 4h4v16h-4z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.5Q12 13 12 14M12 17v.1',
  clock: 'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8v5l3 2M10 1h4',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 9q3 3 0 6M19 6q6 6 0 12',
  mute: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M16 15l6-6',
  full: 'M3 9V4h6M15 4h6v5M3 15v5h6M15 20h6v-5',
}
export function icon(el: HTMLElement, key: string) {
  el.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    paths[key] +
    '" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round" fill="' +
    (['play', 'pause'].includes(key) ? 'currentColor' : 'none') +
    '"/></svg>'
}
document.querySelectorAll<HTMLElement>('i[data-icon]').forEach((el) => icon(el, el.dataset.icon!))
let audio: AudioContext | undefined
export function unlock() {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
}
let on = true
export function effect(freq: number, to: number, duration = 0.13) {
  if (!on || !audio) return
  const t = audio.currentTime,
    o = audio.createOscillator(),
    v = audio.createGain()
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(to, t + duration)
  v.gain.setValueAtTime(0.065, t)
  v.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.connect(v).connect(audio.destination)
  o.start()
  o.stop(t + duration)
}
$('#sound').onclick = () => {
  unlock()
  on = !on
  icon($('#sound i'), on ? 'sound' : 'mute')
  $('#sound').setAttribute('aria-label', on ? 'Mute' : 'Unmute')
  effect(490, 640)
}
if (!document.fullscreenEnabled) $('#full').hidden = true
$('#full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
