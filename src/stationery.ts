// Draw each scrap at high resolution once. The HTML buttons remain the hit targets.
type Pen = CanvasRenderingContext2D
const blue = '#111d81'
const red = '#e3061c'
let seed = 315
function roll() {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}
function penLine(c: Pen, coords: number[], weight: number, ink = blue) {
  c.strokeStyle = ink
  c.lineWidth = weight
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  c.moveTo(coords[0], coords[1])
  for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
  c.stroke()
}
function ripped(c: Pen, w: number, h: number, rough: number) {
  c.beginPath()
  const points = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
    [0, 0],
  ]
  for (let i = 0; i < 4; i++) {
    const [x, y] = points[i],
      dx = points[i + 1][0] - x,
      dy = points[i + 1][1] - y
    const n = Math.ceil(Math.hypot(dx, dy) / 1.6)
    let jitter = 0
    for (let j = 0; j < n; j++) {
      jitter = 0.84 * jitter + (roll() - 0.5) * rough
      const off = jitter + rough * (roll() - 0.5)
      c.lineTo(x + (dx * j) / n + (dy ? off : 0), y + (dy * j) / n + (dx ? off : 0))
    }
  }
  c.closePath()
}
function tape(c: Pen, x: number, y: number, w: number, h: number, angle: number) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.translate(-w / 2, -h / 2)
  c.shadowColor = '#4825055c'
  c.shadowBlur = 3
  c.shadowOffsetY = 2
  c.fillStyle = 'rgba(242,198,114,.88)'
  ripped(c, w, h, 0.95)
  c.fill()
  c.clip()
  c.shadowColor = 'transparent'
  for (let i = 0; i < h; i += 0.6) {
    penLine(c, [0, i, w, i + roll() * 3], roll(), i % 2 < 1 ? '#fffbcc5a' : '#b3751326')
  }
  c.restore()
}
function lettering(c: Pen, word: string, x: number, y: number, w: number, h: number, ink: string) {
  const inkCanvas = document.createElement('canvas')
  inkCanvas.width = 1000
  inkCanvas.height = 360
  const s = inkCanvas.getContext('2d')!
  s.font = '270px "Permanent Marker"'
  const m = s.measureText(word)
  s.save()
  s.scale(
    966 / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    330 / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent),
  )
  s.fillStyle = s.strokeStyle = ink
  s.lineWidth = 4
  s.lineJoin = 'round'
  s.strokeText(word, m.actualBoundingBoxLeft + 10, m.actualBoundingBoxAscent + 10)
  s.fillText(word, m.actualBoundingBoxLeft + 10, m.actualBoundingBoxAscent + 10)
  s.save()
  s.resetTransform()
  s.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 2400; i++) {
    const X = roll() * 1100,
      Y = roll() * 430 - 40
    penLine(
      s,
      [X, Y, X - 30, Y + 21 + roll() * 7, X - 52 - roll() * 70, Y + 40 + roll() * 33],
      0.62 + roll() * 4.2,
      i % 3 ? '#fff5dd76' : '#0b0b2633',
    )
  }
  s.restore()
  s.lineWidth = 5
  s.strokeText(word, m.actualBoundingBoxLeft + 10, m.actualBoundingBoxAscent + 10)
  s.restore()
  c.drawImage(inkCanvas, x, y, w, h)
}
function scrap(w: number, h: number, type: string) {
  const sheet = document.createElement('canvas'),
    scale = 2,
    pad = 18
  sheet.width = (w + pad * 2) * scale
  sheet.height = (h + pad * 2) * scale
  const c = sheet.getContext('2d')!
  const brand = type === 'brand',
    play = type === 'play'
  c.scale(scale, scale)
  c.translate(pad, pad)
  c.save()
  ripped(c, w, h, brand || play ? 4 : 1.8)
  c.strokeStyle = '#fffbef'
  c.lineWidth = 3
  c.stroke()
  c.fillStyle = play ? '#ffeb03' : '#fff3ed'
  c.fill()
  c.clip()
  if (!play) {
    for (let y = 9; y < h; y += brand ? 24 : 16) penLine(c, [-5, y, w + 5, y + 1], 1.18, '#6076ba8b')
    if (w > 80) penLine(c, [w * 0.12, -8, w * 0.12 - 1, h + 8], 1.3, '#e5436180')
  } else {
    for (let i = 0; i < 900; i++) {
      const x = roll() * w,
        y = roll() * h
      penLine(c, [x, y, x + 30, y - 17], roll() * 3, '#fff89634')
    }
  }
  c.restore()
  if (brand) {
    lettering(c, 'BURF', 47, 1, 301, 103, '#0518a0')
    lettering(c, 'PANI', 93, 97, 260, 102, red)
    for (let i = 0; i < 6; i++) {
      c.save()
      c.translate(55, 144)
      c.rotate((i * Math.PI) / 3)
      penLine(c, [0, 0, 0, 31], 3)
      penLine(c, [-6, 17, 0, 23, 6, 17], 3)
      c.restore()
    }
    for (let i = 0; i < 3; i++) {
      penLine(c, [36, 59 + i * 13, 13 + i * 4, 45 + i * 22], 3)
      penLine(c, [344, 86 + i * 9, 363 + i * 4, 75 + i * 17], 3)
    }
    penLine(c, [167, 200, 240, 193, 334, 195], 3, red)
    tape(c, 34, 8, 110, 28, -0.51)
  } else if (play) {
    lettering(c, 'PLAY', 95, 8, 195, 83, blue)
    penLine(c, [295, 42, 311, 34], 2.5)
    penLine(c, [297, 53, 317, 52], 2.5)
    penLine(c, [297, 65, 312, 74], 2.5)
    c.fillStyle = red
    penLine(c, [38, 20, 87, 55, 37, 85, 38, 20], 5)
    c.fill()
    c.stroke()
    penLine(c, [43, 29, 69, 49, 44, 72, 62, 48, 48, 44], 2, '#ffeb975d')
    penLine(c, [30, 36, 16, 21], 3)
    penLine(c, [25, 51, 8, 48], 3)
    penLine(c, [25, 63, 14, 71], 3)
    penLine(c, [165, 96, 226, 90, 291, 89, 246, 92], 4, red)
    tape(c, w - 19, 6, 73, 20, 0.47)
  } else if (type === 'choice') {
    tape(c, 14, 2, 58, 17, -0.53)
    tape(c, w - 12, 4, 52, 16, 0.65)
  } else if (type === 'icon') tape(c, 15, 2, 46, 13, -0.25)
  // Irregular paper fibres across both the ink and the backing.
  const pixels = c.getImageData(0, 0, sheet.width, sheet.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = (roll() + roll() - 1) * 32
    for (let j = i; j < i + 3; j++) pixels.data[j] += v
  }
  c.putImageData(pixels, 0, 0)
  const layer = document.createElement('div')
  layer.className = 'scrap'
  layer.setAttribute('aria-hidden', 'true')
  layer.style.inset = '-' + (100 * pad) / h + '% -' + (100 * pad) / w + '%'
  layer.style.backgroundImage = 'url(' + sheet.toDataURL() + ')'
  return layer
}
export async function stationery() {
  await Promise.all([document.fonts.load('80px "Permanent Marker"'), document.fonts.load('700 26px Kalam')])
  function mount(selector: string, w: number, h: number, kind = 'plain') {
    const piece = scrap(w, h, kind)
    document.querySelectorAll(selector).forEach((el) => el.append(piece.cloneNode()))
  }
  mount('#brand', 380, 207, 'brand')
  mount('#play', 328, 105, 'play')
  mount('.choiceButton', 298, 68, 'choice')
  mount('nav button', 56, 54, 'icon')
  mount('#status .pill,#pov', 124, 53)
  mount('#teams', 263, 49, 'choice')
  mount('#multiplayer', 204, 48, 'choice')
  mount('#objective', 310, 43)
}
