import * as T from 'three'
import {
  batch,
  box,
  blob,
  cyl,
  group,
  panel,
  surface,
  profile,
  taper,
  mesh,
  paint,
  type Parent,
} from './art.ts'
import { ink, iceSurface, icePool } from './illustration.ts'
import type { Player } from './game.ts'

const shirts = [
  '#ff2420',
  '#ffca14',
  '#4dae57',
  '#5287d1',
  '#fff3da',
  '#ed4967',
  '#ff9c0f',
  '#33a9c6',
  '#8465c8',
  '#e87523',
  '#259585',
  '#e04890',
]
const skins = [
  '#f49c52',
  '#ed9953',
  '#c9793e',
  '#feaf62',
  '#de864b',
  '#e59158',
  '#e99247',
  '#be703b',
  '#d68a51',
  '#9e502c',
  '#ecad71',
  '#bb6d36',
]
const black = '#241922',
  white = '#fff7e7',
  navy = '#29355b'

// Conform the drawing to a curved surface so it stays in place in profile.
function wrap(
  g: Parent,
  map: T.Texture,
  rx: number,
  rz: number,
  center: number,
  height: number,
  arc: number,
  front = false,
  round = 0,
) {
  const geometry = new T.PlaneGeometry(1, 1, 20, 12)
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) * arc,
      y = pos.getY(i) * height
    const r = round ? Math.sqrt(Math.max(0.001, 1 - (y * y) / (round * round))) : 1
    pos.setXYZ(i, Math.sin(a) * rx * r, y + center, Math.cos(a) * rz * r)
  }
  const m = new T.Mesh(geometry, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
  if (front) m.rotation.y = Math.PI
  g.add(m)
  return m
}
function face(id: number, scared = false) {
  return surface(320, 260, (c) => {
    c.scale(1.25, 1.25)
    c.lineJoin = c.lineCap = 'round'
    const stroke = (p: string, width: number, col = black) => {
      c.lineWidth = width
      c.strokeStyle = col
      c.stroke(new Path2D(p))
    }
    for (const s of [-1, 1]) {
      c.save()
      c.translate(128 + s * 59, scared ? 94 : 92)
      c.rotate(s * (scared ? 0.136 : -0.113))
      const eye = new Path2D(
        scared
          ? 'M-32 7 C-33 -42 24 -48 31 -1 Q36 32 3 34 Q-27 35 -32 7'
          : 'M-28 6 C-29 -33 18 -39 25 -6 C34 32 -22 34 -28 6',
      )
      c.fillStyle = '#fff7dc'
      c.fill(eye)
      c.strokeStyle = black
      c.lineWidth = 4
      c.stroke(eye)
      const gaze = scared ? -4 : id === 1 ? 6 : id === 3 ? -6 : 0
      c.fillStyle = '#542418'
      c.beginPath()
      c.ellipse(gaze, -1, 16, 20, 0, 0, 7)
      c.fill()
      c.fillStyle = black
      c.beginPath()
      c.ellipse(gaze, -4, 13, 17, 0, 0, 7)
      c.fill()
      c.fillStyle = 'white'
      c.beginPath()
      c.arc(gaze - 5, -11, 5, 0, 7)
      c.fill()
      c.scale(s, 1)
      stroke(scared ? 'M-29 -50 Q-8 -59 24 -43' : 'M-23 -39 Q0 -56 27 -35', 10)
      stroke('M-21 -14 Q4 -41 30 -8', 4)
      if (id === 1 || id === 5) stroke('M20 -16Q33 -15 36 -23', 5)
      c.fillStyle = '#e14b2f70'
      c.beginPath()
      c.ellipse(25, 38, 25, 10, 0, 0, 7)
      c.fill()
      stroke('M11 44l4 -10M20 45l5 -10M31 45l4 -9', 2.5, '#a63425aa')
      if (id === 2) {
        c.beginPath()
        c.arc(0, 0, 44, 0, 7)
        c.strokeStyle = '#231320'
        c.lineWidth = 10
        c.stroke()
        stroke('M-45 0 Q-55 -6 -66 0 M44 -5L80 -16', 9)
        stroke('M-33 -9Q-24 -32 -11 -31', 4, white)
      }
      c.restore()
    }
    stroke('M125 97Q106 119 133 118', 4, '#883616')
    stroke('M116 107L120 102', 3, '#ffe9a2')
    c.translate(128, 159)
    c.fillStyle = '#411623'
    const mouth = new Path2D(
      scared
        ? 'M-33 12Q-32 -26 0 -26Q33 -26 37 13Q35 21 20 17Q-2 12 -27 19Z'
        : 'M-54 -16 Q-8 -5 53 -23Q44 27 3 29Q-34 32 -54 -16',
    )
    c.fill(mouth)
    c.lineWidth = 5
    c.strokeStyle = black
    c.stroke(mouth)
    c.clip(mouth)
    c.fillStyle = white
    c.fill(
      new Path2D(
        scared ? 'M-25 -22Q0 -36 25 -22L18 -16L-19 -16Z' : 'M-55 -13 Q-4 -5 52 -23L44 -9Q-2 10 -44 -3Z',
      ),
    )
    c.fillStyle = '#ff7369'
    c.fill(new Path2D(scared ? 'M-20 20Q-12 0 2 9Q16 3 25 22Z' : 'M-29 27Q-23 12 1 18Q19 7 34 27L20 36H-30Z'))
  })
}
function head(body: Parent, id: number) {
  const h = group(body),
    skin = skins[id],
    hair = id === 2 ? '#382424' : '#251e26'
  const girl = [1, 5, 7, 9, 11].includes(id),
    cap = id === 3 || id === 6 || id === 10
  blob(h, skin, 0, 0, 0, 0.299, 0.307, 0.295)
  const grin = face(id),
    gasp = face(id, true)
  const expression = wrap(h, grin, 0.312, 0.307, 0, 0.465, 2.28, true, 0.31)
  for (const s of [-1, 1]) {
    blob(h, skin, s * 0.292, -0.039, 0.007, 0.074, 0.098, 0.066)
    blob(h, '#c45b31', s * 0.306, -0.036, -0.038, 0.044, 0.057, 0.025)
    blob(h, hair, s * 0.266, 0.11, 0.026, 0.061, 0.146, 0.156)
  }
  blob(h, hair, 0, 0.095, 0.105, 0.34, 0.343, 0.279)
  blob(h, hair, 0, 0.238, -0.013, 0.34, 0.197, 0.284)
  if (id === 2) {
    for (let i = 0; i < 13; i++) {
      const a = (i * 2 * Math.PI) / 13
      blob(
        h,
        hair,
        Math.sin(a) * 0.29,
        0.255 + 0.037 * Math.cos(3 * a),
        Math.cos(a) * 0.298,
        0.11,
        0.134,
        0.104,
      )
      if (i % 2) blob(h, hair, 0.195 * Math.sin(a), 0.36, 0.182 * Math.cos(a), 0.115, 0.118, 0.11)
    }
  } else if (!cap) {
    for (let j = 0; j < 2; j++) {
      const s = j ? -1 : 1
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.116
        const side = girl ? Math.sign(x || 1) : 1
        const a = 0.4 - 0.85 * x * x
        const b = (j ? 0.206 : 0.21) + 0.037 * Math.sin(i * 13 + j)
        const z = (j ? 0.266 : 0.29) - 1.39 * x * x
        taper(
          h,
          i % 2 ? '#30242b' : hair,
          [
            [x - 0.094 * side, a - 0.05, s * z * 0.35],
            [x, a - 0.054, s * z * 0.8],
            [x + 0.09 * side, (a + b) * 0.5, s * z],
            [x + (girl ? 0.117 : 0.173) * side, b, s * (z - 0.02)],
          ],
          [0.041, 0.081, 0.082, 0.071, 0.043, 0.002],
        )
      }
    }
    if (!girl) {
      // Locks break up the crown silhouette. The narrow tips echo the pen
      // strokes below the band without painting highlights on the skin.
      for (let i = 0; i < 3; i++) {
        const k = i * 0.064
        taper(
          h,
          i === 1 ? '#342527' : hair,
          [
            [-0.01 + k, 0.329, 0.006],
            [0.018 + k, 0.422, 0.03],
            [0.006 + k, 0.482 - k * 0.45, 0.074],
            [-0.08 + k * 2.87, 0.519 - k * 0.41, 0.096],
          ],
          [0.069, 0.061, 0.048, 0.025, 0.012, 0.001],
        )
      }
      taper(
        h,
        hair,
        [
          [0.01, 0.274, 0.036],
          [-0.136, 0.396, 0.126],
          [-0.273, 0.419, 0.136],
          [-0.381, 0.39, 0.127],
        ],
        [0.079, 0.077, 0.06, 0.045, 0.023, 0.001],
      )

      for (let i = -2; i <= 2; i++) {
        const x = i * 0.108,
          y = 0.37 - 0.86 * x * x
        taper(
          h,
          i % 2 ? '#33262a' : hair,
          [
            [x - 0.05, 0.241, 0],
            [x, y, 0.07],
            [x + 0.126, y + 0.044, 0.16],
            [x + 0.174, y + 0.08 + 0.06 * Math.sin(i * 4.1), 0.18],
          ],
          [0.08, 0.107, 0.078, 0.046, 0.018, 0.001],
        )
      }
    }
  }
  if (girl) {
    blob(h, shirts[id], 0, 0.256, 0.394, 0.093, 0.118, 0.086)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.049
      taper(
        h,
        i % 2 ? hair : '#35252a',
        [
          [x, 0.234, 0.415],
          [x, 0.367, 0.54],
          [x, 0.268, 0.68],
          [x, 0.128, 0.776],
          [x, 0.2 + i * 0.035, 0.988 + i * 0.027],
        ],
        [0.048, 0.085, 0.105, 0.099, 0.113, 0.075, 0.028, 0.002],
      )
    }
  }
  if (!girl && !cap && id !== 2) {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.094,
        z = 0.37 - 1.61 * x * x
      taper(
        h,
        i % 2 ? hair : '#372b2b',
        [
          [x + 0.092, 0.023, z - 0.019],
          [x, -0.024, z - 0.035],
          [x - 0.031, -0.092, z - 0.05],
          [x - 0.013, -0.193 + Math.abs(x) * 0.2, z - 0.127],
        ],
        [0.048, 0.079, 0.072, 0.054, 0.026, 0.001],
      )
    }
  }
  if (cap) {
    profile(
      h,
      shirts[id],
      0,
      0,
      0,
      [
        [0.143, 0.378],
        [0.195, 0.382],
        [0.312, 0.349],
        [0.397, 0.265],
        [0.45, 0.153],
        [0.47, 0],
      ],
      1.04,
    )
    blob(h, navy, 0, 0.181, -0.305, 0.336, 0.035, 0.249).rotation.x = 0.048
    blob(h, white, 0, 0.299, -0.34, 0.069, 0.067, 0.026)
    for (const side of [-1, 1]) {
      taper(
        h,
        white,
        [
          [side * 0.247, 0.146, -0.296],
          [side * 0.209, 0.318, -0.291],
          [side * 0.155, 0.411, -0.208],
          [0, 0.471, 0],
        ],
        [0.005, 0.007, 0.007, 0.006, 0.003],
      )
    }
    blob(h, navy, 0, 0.473, 0, 0.041, 0.022, 0.041)
  }
  const ties: T.Group[] = []
  if (id === 0) {
    const band = group(h, 0, 0.081, 0.034)
    band.rotation.z = -0.068
    profile(
      band,
      '#ff1816',
      0,
      0,
      0,
      [
        [-0.062, 0.322],
        [-0.049, 0.372],
        [0.029, 0.375],
        [0.065, 0.378],
        [0.069, 0.32],
      ],
      1.06,
      28,
    )
    blob(band, '#da1618', -0.209, 0.018, 0.341, 0.083, 0.078, 0.069)
    for (let i = 0; i < 2; i++) {
      const knot = group(band, -0.208, 0.018, 0.341)
      const ribbon = new T.PlaneGeometry(1, 1, 20, 2)
      const pos = ribbon.attributes.position
      for (let k = 0; k < pos.count; k++) {
        const t = 0.5 - pos.getX(k),
          v = pos.getY(k)
        pos.setXYZ(
          k,
          -t * (i ? 0.67 : 0.79),
          v * (0.066 + 0.12 * t) + Math.sin(t * 7) * 0.055,
          t * (i ? 0.47 : 0.315) + 0.033 * Math.sin(t * 9) + 0.043 * v * v,
        )
      }
      ribbon.computeVertexNormals()
      const strip = new T.Mesh(
        ribbon,
        new T.MeshLambertMaterial({ map: paint.map, side: T.DoubleSide, color: i ? '#ff2714' : '#e71018' }),
      )
      strip.castShadow = true
      knot.add(strip)
      ties.push(knot)
    }
  }
  ink(h, 0.79)
  return { h, ties, expression, grin, gasp }
}
// The jersey print wraps from one side seam to the other. Draw creases in
// pairs, a thin line of ink with a sliver of exposed paper on its upper lip.
function jerseyPrint(id: number, front: boolean) {
  return surface(384, 320, (c) => {
    c.lineCap = 'round'
    c.lineJoin = 'round'
    const seam = (path: string, w = 2) => {
      const line = new Path2D(path)
      c.strokeStyle = '#38132198'
      c.lineWidth = w
      c.stroke(line)
      c.translate(0, -3)
      c.strokeStyle = '#fff7bc9c'
      c.lineWidth = w * 0.58
      c.stroke(line)
      c.translate(0, 3)
    }
    for (const side of [-1, 1]) {
      c.save()
      if (side === 1) {
        c.translate(384, 0)
        c.scale(-1, 1)
      }
      seam('M46 292Q60 213 45 147L34 71')
      seam('M45 58Q75 74 72 136L44 160 M48 144Q83 133 114 149')
      seam('M51 49L153 17')
      seam('M60 240Q89 250 123 233M61 246L96 249', 1.7)
      c.restore()
    }
    seam('M32 298Q182 294 352 298')
    seam('M140 12Q193 49 245 12')
    seam('M259 248Q277 258 335 264 M263 113L310 83')
    c.translate(104, 47)
    c.scale(0.9, 1.09)
    c.fillStyle = white
    c.strokeStyle = black
    c.lineWidth = 6
    if (id === 0) {
      const mark = new Path2D('M25 17L176 14L176 45L96 185L47 185L126 56L25 58Z')
      c.fill(mark)
      c.clip(mark)
      for (let j = 0; j < 65; j++) {
        c.strokeStyle = j % 4 ? '#ce484123' : '#81142427'
        c.lineWidth = 0.54 + (j % 3) * 0.41
        c.beginPath()
        c.moveTo(-5, 5 * j)
        c.lineTo(202, j * 5 - 133 + 12 * Math.sin(j * 9))
        c.stroke()
      }
    } else if (id === 1) {
      c.translate(98, 98)
      c.beginPath()
      c.arc(0, 0, 42, 0, 7)
      c.stroke()
      for (let j = 0; j < 9; j++) {
        c.stroke(new Path2D('M0 56L3 85'))
        c.rotate((Math.PI * 2) / 9)
      }
    } else if (id === 4) {
      const mark = new Path2D('M94 9L151 9L104 77L148 77L42 187L76 103L42 104Z')
      c.fillStyle = '#187ed8'
      c.lineWidth = 3
      c.stroke(mark)
      c.fill(mark)
    } else if (id !== 3 || front) {
      c.font = '158px "Permanent Marker"'
      c.textAlign = 'center'
      c.fillText(String(id + 7), 98, 158, 154)
    }
  })
}
function shirtArt(g: T.Group, id: number, rings: number[][]) {
  // Keep the creases and number flush to the jersey even in side view.
  const sides = 24
  const print = jerseyPrint(id, true)
  for (const front of [true, false]) {
    const map = front || id !== 3 ? print : jerseyPrint(id, false)
    const geometry = new T.PlaneGeometry(1, 1, sides / 2, rings.length - 1)
    const { position, uv } = geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const [y, radius] = rings[Math.round(uv.getY(i) * (rings.length - 1))]
      const theta = position.getX(i) * Math.PI
      position.setXYZ(i, Math.sin(theta) * (radius + 0.005), y, Math.cos(theta) * (radius + 0.005) * 0.65)
      uv.setY(i, (y - 0.908) / 0.738)
    }
    const decal = new T.Mesh(geometry, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
    decal.rotation.y = front ? Math.PI : 0
    g.add(decal)
  }
}
export function kid(scene: Parent, id: number) {
  const root = group(scene),
    body = group(root),
    torso = group(body)
  const skin = skins[id],
    shirt = shirts[id],
    shorts = [1, 5].includes(id) ? '#762e82' : [2, 3].includes(id) ? '#a57b47' : navy
  const legs: T.Group[] = [],
    knees: T.Group[] = [],
    arms: T.Group[] = [],
    elbows: T.Group[] = [],
    hands: T.Group[] = []
  const hip = 0.979,
    thigh = 0.441
  for (const s of [-1, 1]) {
    const leg = group(body, s * 0.132, hip, 0),
      knee = group(leg, 0, -thigh, 0)
    legs.push(leg)
    knees.push(knee)
    blob(knee, skin, 0, 0, 0, 0.078)
    cyl(knee, skin, 0, -0.174, 0, 0.079, 0.354, 0.061)
    cyl(knee, white, 0, -0.325, 0, 0.076, 0.195, 0.072)
    for (let i = 0; i < 2; i++) cyl(knee, shorts, 0, -0.253 - i * 0.035, 0, 0.078, 0.016)
    blob(knee, shorts, 0, -0.425, -0.055, 0.107, 0.097, 0.184)
    blob(knee, white, 0, -0.449, -0.165, 0.101, 0.065, 0.095)
    profile(
      knee,
      white,
      0,
      -0.511,
      -0.069,
      [
        [-0.022, 0],
        [-0.02, 0.098],
        [-0.006, 0.113],
        [0.043, 0.112],
        [0.054, 0.094],
        [0.054, 0],
      ],
      1.79,
    )
    blob(knee, '#70483b', 0, -0.533, -0.067, 0.094, 0.009, 0.18)
    for (let j = 0; j < 3; j++)
      blob(knee, white, 0, -0.36 - j * 0.01, -0.091 - j * 0.031, 0.072, 0.012, 0.012)
    // Ridged soles and a two-tone heel show even on the trailing foot.
    for (let j = 0; j < 8; j++) {
      const width = 0.078 - 0.003 * (j - 3.5) ** 2
      blob(knee, '#392738', 0, -0.541, 0.069 - j * 0.04, width, 0.006, 0.009)
    }
    blob(knee, white, 0, -0.426, 0.117, 0.063, 0.017, 0.016)
    ink(knee)
    cyl(leg, skin, 0, -0.254, 0, 0.094, 0.393, 0.078)
    profile(
      leg,
      shorts,
      0,
      0,
      0,
      [
        [-0.34, 0.096],
        [-0.34, 0.143],
        [-0.27, 0.142],
        [-0.04, 0.136],
        [0.049, 0.121],
        [0.055, 0],
      ],
      1.14,
    )
    for (const z of [-0.029, 0.008]) cyl(leg, white, s * 0.139, -0.169, z, 0.011, 0.324)
    profile(
      leg,
      '#35202b',
      0,
      -0.331,
      0,
      [
        [-0.006, 0.144],
        [0.004, 0.145],
      ],
      1.14,
    )
    if (id === 3 || id === 2) {
      // Patch pockets on the two pairs of khaki shorts.
      const pocket = group(leg, s * 0.124, -0.169, 0.003)
      pocket.rotation.y = s * 1.571
      box(pocket, '#996739', 0, 0, 0.02, 0.18, 0.175, 0.044, 0.012)
      box(pocket, '#cc995a', 0, 0.055, 0.046, 0.182, 0.059, 0.013)
      blob(pocket, navy, 0, 0.046, 0.056, 0.014)
    }
    ink(leg)
    const arm = group(body, s * 0.304, 1.54, 0),
      elbow = group(arm, 0, -0.358, 0)
    arms.push(arm)
    elbows.push(elbow)
    blob(elbow, skin, 0, 0, 0, 0.068)
    cyl(elbow, skin, 0, -0.146, 0, 0.068, 0.296, 0.052)
    const fingers = group(elbow, 0, -0.369, 0)
    for (let i = -1; i <= 2; i++) {
      const dx = i - 0.5
      const knuckle = group(fingers, 0, 0, dx * 0.034)
      knuckle.rotation.x = -dx * 0.388
      const len = 0.143 - 0.031 * Math.abs(dx)
      cyl(knuckle, skin, 0, -len / 2, 0, 0.018, len, 0.021, 8)
      blob(knuckle, skin, 0, -len, 0, 0.021)
    }
    ink(fingers)
    hands.push(fingers)
    blob(elbow, skin, 0, -0.34, 0, 0.079, 0.098, 0.081)
    blob(elbow, skin, -s * 0.047, -0.321, -0.055, 0.045, 0.059, 0.041)
    for (let k = -1; k <= 1; k++) {
      blob(elbow, skin, k * 0.036, -0.366, -0.049, 0.032, 0.049, 0.037)
    }
    if (!id) cyl(elbow, white, 0, -0.241, 0, 0.061, 0.058)
    ink(elbow)
    cyl(arm, skin, 0, -0.19, 0, 0.08, 0.342, 0.067)
    const sleeve = id === 3 ? white : id === 4 ? '#377bc0' : shirt
    profile(
      arm,
      sleeve,
      0,
      0,
      0,
      [
        [-0.192, 0.083],
        [-0.191, 0.14],
        [-0.013, 0.127],
        [0.057, 0.094],
        [0.098, 0.047],
        [0.104, 0],
      ],
      1.15,
    )
    for (let i = 0; i < 2; i++)
      profile(
        arm,
        id === 3 ? navy : white,
        0,
        -0.135 - i * 0.04,
        0,
        [
          [-0.01, 0.142],
          [0.01, 0.141],
        ],
        1.15,
      )
    profile(
      arm,
      id === 0 ? '#a5131e' : navy,
      0,
      -0.191,
      0,
      [
        [-0.006, 0.138],
        [0.003, 0.141],
      ],
      1.15,
    )
    ink(arm)
  }
  blob(torso, shorts, 0, 0.965, 0, 0.252, 0.138, 0.139)
  cyl(torso, skin, 0, 1.684, 0, 0.091, 0.174, 0.097)
  const rings = [
    [0.91, 0.339],
    [0.955, 0.329],
    [1.114, 0.302],
    [1.384, 0.297],
    [1.538, 0.331],
    [1.599, 0.298],
    [1.646, 0.129],
  ]
  profile(torso, shirt, 0, 0, 0, [[0.908, 0.212], ...rings, [1.646, 0]], 0.65, 24)
  profile(
    torso,
    id === 4 ? navy : white,
    0,
    0,
    0,
    [
      [0.924, 0.339],
      [0.943, 0.334],
    ],
    0.65,
    24,
  )
  if (id === 2 || id === 6)
    for (let j = 0; j < 4; j++)
      profile(
        torso,
        '#ffefbf',
        0,
        1.028 + j * 0.149,
        0,
        [
          [-0.033, j === 0 ? 0.327 : j === 3 ? 0.322 : 0.308],
          [0.033, j === 0 ? 0.315 : j === 3 ? 0.331 : 0.307],
        ],
        0.65,
      )
  cyl(torso, white, 0, 1.639, 0, 0.112, 0.035, 0.16)
  if (id !== 2 && id !== 6) shirtArt(torso, id, rings)
  ink(torso, 1.03)
  const { h, ties, expression, grin, gasp } = head(body, id)
  const ice = group(root)
  // Unequal diamond facets catch different amounts of sky and leave the
  // centre clear enough to read the expression of the frozen runner.
  const gem = new T.OctahedronGeometry(1, 1)
  const pos = gem.attributes.position

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const r = 0.926 + 0.21 * Math.abs(y)
    pos.setXYZ(i, pos.getX(i) * r, Math.max(-0.731, y), pos.getZ(i) * r)
  }
  gem.computeVertexNormals()
  const crystal = new T.Mesh(gem, iceSurface)
  const pool = panel(ice, 0, 0.038, 0, 3.98, 3.98, icePool)
  pool.rotation.x = -Math.PI / 2
  pool.material.depthWrite = false
  crystal.scale.set(1.352, 1.84, 1.283)
  crystal.rotation.set(0.036, 0.33, -0.046)
  const glow = new T.Mesh(
    crystal.geometry,
    new T.MeshBasicMaterial({
      color: '#22bdfa',
      transparent: true,
      opacity: 0.75,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  glow.rotation.copy(crystal.rotation)
  glow.scale.copy(crystal.scale)
  glow.position.y = 1.239
  glow.renderOrder = 1
  ice.add(glow)
  crystal.position.y = 1.239
  crystal.renderOrder = 2
  ice.add(crystal)
  const edges = new T.LineBasicMaterial({ color: '#faffff', transparent: true, opacity: 0.91 })

  const flake = surface(128, 128, (c) => {
    c.translate(64, 64)
    c.strokeStyle = '#fff'
    c.lineWidth = 6
    c.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      c.stroke(new Path2D('M0 0L0 56M-14 26L0 41L14 26'))
      c.rotate(Math.PI / 3)
    }
  })
  for (const k of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const a = k * 0.68 + j * 2.094 + 0.49
      const snow = panel(
        ice,
        Math.sin(a) * 1.31,
        k === 1 ? 0.91 : 1.17,
        Math.cos(a) * 1.31,
        0.32,
        0.32,
        flake,
      )
      snow.renderOrder = 3
      snow.rotation.y = a
      snow.rotation.z = 0.38 * k
    }
  }
  const chips = group(ice)
  const shard = new T.OctahedronGeometry(1)
  const colors = ['#7ce8ff', '#dfedff', '#5ccaff', '#a1ffff']
  for (let i = 0; i < 64; i++) {
    const a = 2.4 * i,
      r = 1.02 + 0.087 * (i % 6),
      big = i < 15
    const w = big ? 0.079 + 0.052 * (i % 4) : 0.012 + 0.013 * (i % 3)
    const height = big ? 0.201 + (i % 5) * 0.095 : w * 1.648
    const y = big ? height * 0.57 : 0.14 + ((i * i * 37) % 55) * 0.041
    const chip = mesh(chips, shard, colors[i % 4], Math.sin(a) * r, y, Math.cos(a) * r)
    chip.scale.set(w, height, w)
    chip.rotation.set(0.51 * Math.cos(a), a * 0.18, -0.76 * Math.sin(a))
  }
  const frost = batch(chips, 0.77)
  frost.material = frost.material.clone()
  frost.material.emissive.set('#439ab8')
  frost.castShadow = false
  frost.add(new T.LineSegments(new T.EdgesGeometry(frost.geometry), edges))
  const flecks = []
  for (let i = 0; i < 129; i++) {
    const a = i * 2.39996
    const y = 0.07 + ((29 * i) % 79) / 36
    const r = 1.17 + 0.011 * (i % 45)
    flecks.push(Math.cos(a) * r, y, Math.sin(a) * r)
  }
  const glints = new T.BufferGeometry()
  glints.setAttribute('position', new T.Float32BufferAttribute(flecks, 3))
  ice.add(
    new T.Points(
      glints,
      new T.PointsMaterial({
        color: '#e9fbff',
        size: 0.031,
        transparent: true,
        opacity: 0.91,
        depthWrite: false,
      }),
    ),
  )
  const aura = new T.Mesh(
    new T.RingGeometry(0.72, 0.8, 40),
    new T.MeshBasicMaterial({ color: '#ffb115', side: T.DoubleSide }),
  )
  aura.rotation.x = -Math.PI / 2
  aura.position.y = 0.032
  root.add(aura)
  const shadow = panel(root, 0, 0.026, 0, 1.72, 1.27, shadowTex)
  shadow.rotation.x = -Math.PI / 2
  shadow.material.depthWrite = false
  let swing = 0,
    heading = 0
  return (p: Player, dt: number, t: number, first: boolean, denner: boolean, preview: boolean) => {
    root.position.set(p.x, 0, p.z)
    aura.visible = (denner || p.shield > 0) && !first && !preview
    aura.material.color.set(p.shield ? '#50fbff' : '#ff7221')
    body.visible = !first
    ice.visible = p.frozen && !first
    expression.material.map = p.frozen ? gasp : grin
    shadow.visible = !first
    const speed = preview ? 5 : p.moving
    const phase = preview
      ? [3.68, 4.25, 1.04, 4.11, 1, 2, 0.3, 3][id] + Math.sin(t * 1.7 + id) * 0.085
      : swing
    swing += dt * Math.min(9, speed) * 2.09
    const running = p.frozen ? 0 : Math.min(1, speed / 4.3)
    // Drive the entire pose from the host's crossing phase. A hurdle has
    // a lead and a trailing leg. A box vault uses a two-arm push and tuck.
    const v = p.vault
    const boxVault = v?.kind === 'boxes'
    const u = v ? v.tick / v.duration : 0
    const smooth = (start: number, end: number) => T.MathUtils.smoothstep(u, start, end)
    const airborne = smooth(0, 0.16) * (1 - smooth(0.79, 1))
    const tuck = smooth(0.09, 0.38) * (1 - smooth(0.58, 0.88))
    const plant = smooth(0.02, 0.23) * (1 - smooth(0.32, 0.54))
    const land = smooth(0.7, 0.88) * (1 - smooth(0.88, 1))
    // For a free jump, extend on ascent, gather the knees at the apex,
    // then reach with the opposite foot as gravity pulls the runner down.
    const jump = v ? 0 : T.MathUtils.smoothstep(p.y, 0, 0.85)
    const stride = T.MathUtils.lerp(Math.sin(phase) * running, 0.31 + p.vy * 0.15, jump)
    const lift = p.y > 0.04 ? 1 : running
    const turn = p.yaw - heading
    heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (preview ? 1 : 1 - Math.exp(-dt * 16))
    body.rotation.y = heading
    body.scale.set(1, preview && !id ? 1.089 : 1, 1)
    body.position.y = p.y + (p.frozen ? 0 : 0.012 * Math.sin(t * 4 + id))
    const lean =
      lift * (preview ? (id ? 0.481 : 0.35) : 0.32) +
      (boxVault ? 0.75 * plant + 0.24 * tuck : 0.27 * tuck) +
      0.25 * land +
      0.1 * jump

    torso.rotation.x = -lean
    torso.rotation.y = -stride * 0.1 * (1 - airborne) + (boxVault ? 0 : 0.27 * tuck)
    torso.rotation.z = p.frozen ? -0.146 : preview && !id ? -0.122 : -0.036 * stride
    // Bend around the hips and move the shoulder sockets and neck with
    // the jersey. Limbs still swing independently in the runner's frame.
    torso.position.set(0, -hip, 0).applyQuaternion(torso.quaternion)
    torso.position.y += hip
    h.position.set(0, 1.948, 0).applyQuaternion(torso.quaternion).add(torso.position)
    h.rotation.y =
      preview && id !== 0 && !p.frozen ? [0, -1.31, 1.805, 1.422, 0, -1, 1, 1][id] : -stride * 0.12
    h.rotation.z = p.frozen ? -0.106 : 0.073 * Math.sin(phase)
    h.rotation.x = p.frozen ? 0.06 : -0.24 * plant + 0.14 * land
    ties.forEach((tie, i) => {
      tie.rotation.z = -0.19 + i * 0.42 + 0.07 * Math.sin(t * 4 + i)
      tie.scale.setScalar(preview ? (innerWidth < innerHeight ? 0.395 : 0.814) : 0.935)
    })
    let reach = 0
    legs.forEach((leg, i) => {
      const step = (i ? 1 : -1) * stride
      leg.rotation.x = step * 0.74 + 0.21 * lift
      leg.rotation.z = (i ? 1 : -1) * (0.08 + 0.083 * lift)
      knees[i].rotation.x =
        -lift * (0.32 + Math.max(0, -step) * 0.47 + Math.max(0, (i ? 1 : -1) * Math.cos(phase)) * 0.7)
      leg.rotation.x += 0.75 * jump
      knees[i].rotation.x -= 0.84 * jump
      if (v) {
        const lead = i === 1
        const thighAngle = boxVault
          ? 0.45 + 1.68 * tuck + 0.24 * land
          : lead
            ? 0.85 + 0.94 * tuck - 1.2 * smooth(0.58, 0.91)
            : -0.55 + 1.64 * smooth(0.24, 0.74)
        const bend = boxVault ? 0.76 + 1.52 * tuck : lead ? 0.87 - 0.5 * tuck : 1.06 + 1.14 * tuck
        leg.rotation.x = T.MathUtils.lerp(leg.rotation.x, thighAngle, airborne)
        leg.rotation.z += (i ? 1 : -1) * (boxVault ? 0.14 : lead ? 0.08 : 0.61) * tuck
        knees[i].rotation.x = T.MathUtils.lerp(knees[i].rotation.x, -bend - 0.42 * land, airborne)
      }
      if (preview && !p.frozen) {
        const lead = id === 1 ? i === 0 : i === 1
        leg.rotation.x = lead ? 0.997 : -0.317
        knees[i].rotation.x = lead ? -0.673 : -1.117
        if (!id) {
          leg.rotation.x = i ? -0.11 : 0.725
          knees[i].rotation.x = i ? -0.287 : -1.963
        }
      }
      const a = leg.rotation.x,
        b = a + knees[i].rotation.x
      reach = Math.max(
        reach,
        thigh * Math.cos(a) + 0.539 * Math.cos(b) + 0.06 * Math.sin(-b) + 0.196 * Math.abs(Math.sin(b)),
      )
      arms[i].position
        .set(i ? 0.294 : -0.294, 1.54, 0)
        .applyQuaternion(torso.quaternion)
        .add(torso.position)
      arms[i].rotation.x = p.frozen ? 0.26 : -step * 0.86 - 0.36 * lift
      arms[i].rotation.order = 'ZXY'
      arms[i].rotation.z = (i ? 1 : -1) * (p.frozen ? 1.194 : 0.135 + 0.33 * lift)
      elbows[i].rotation.x = p.frozen ? 0.318 : 0.15 + lift * 0.96
      elbows[i].rotation.z = p.frozen ? (i ? 1 : -1) * 1.43 : 0
      arms[i].rotation.z += (i ? 1 : -1) * jump * 0.64
      arms[i].rotation.x += jump * p.vy * 0.15
      if (v) {
        const drive = boxVault
          ? 1.28 - 1.35 * smooth(0.1, 0.28) - 0.98 * smooth(0.28, 0.55) + 1.53 * smooth(0.55, 0.87)
          : (i ? -1.36 : 0.87) * (1 - 1.6 * smooth(0.49, 0.94))
        arms[i].rotation.x = T.MathUtils.lerp(arms[i].rotation.x, drive, airborne)
        arms[i].rotation.z = (i ? 1 : -1) * (0.33 + (boxVault ? 0.68 * tuck - 0.3 * plant : 0.9 * tuck))
        elbows[i].rotation.x = T.MathUtils.lerp(
          elbows[i].rotation.x,
          boxVault ? 0.32 - 0.2 * plant : 0.69,
          airborne,
        )
      }
      hands[i].visible = p.frozen || (boxVault && plant > 0.3)
      hands[i].rotation.y = (i ? 1 : -1) * 1.37
      if (preview && id && !p.frozen) {
        const forward = id === 1 ? i === 1 : i === 0
        arms[i].rotation.x = forward ? 0.29 : -1.31
        arms[i].rotation.z = (i ? 1 : -1) * 0.39
        elbows[i].rotation.x = forward ? 1.196 : 0.87
      }
      if (preview && !id) {
        arms[i].rotation.x = i ? 0.31 : -1.047
        arms[i].rotation.z = i ? 0.82 : -0.914
        elbows[i].rotation.x = i ? 1.27 : 0.514
      }
    })
    if (!p.y) body.position.y = Math.max(-0.115, reach - hip + 0.024 * lift)
  }
}
const shadowTex = surface(128, 128, (c) => {
  const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#411835a0')
  grad.addColorStop(0.56, '#55223461')
  grad.addColorStop(1, '#65331000')
  c.fillStyle = grad
  c.fillRect(0, 0, 128, 128)
})

// Local visual feedback derived from changes in host snapshots.
export function bursts(scene: Parent) {
  const pool = Array.from({ length: 3 }, () => {
    const mesh = new T.InstancedMesh(new T.OctahedronGeometry(0.105), new T.MeshBasicMaterial(), 28)
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    return { age: 1, mesh }
  })
  let next = 0
  const transform = new T.Object3D()
  return {
    trigger(p: Player) {
      const b = pool[next++ % pool.length]
      b.age = 0
      b.mesh.position.set(p.x, 1.05, p.z)
      for (let i = 0; i < b.mesh.count; i++) {
        b.mesh.setColorAt(i, new T.Color(i % 3 === 0 ? '#ffffff' : p.frozen ? '#96f8ff' : '#1cc2ff'))
      }
      b.mesh.instanceColor!.needsUpdate = true
    },
    update(dt: number) {
      for (const b of pool) {
        b.age += dt
        b.mesh.visible = b.age < 0.66
        if (!b.mesh.visible) continue
        const t = b.age
        for (let i = 0; i < b.mesh.count; i++) {
          const a = i * 2.4,
            r = 0.53 + t * (1.4 + (i % 4) * 0.43)
          transform.position.set(
            Math.sin(a) * r,
            ((i % 9) - 3) * 0.18 + t * (i % 7) - 5 * t * t,
            Math.cos(a) * r,
          )
          transform.rotation.set(t * 5, a, a + t)
          transform.scale.setScalar(1 - t / 0.66)
          transform.updateMatrix()
          b.mesh.setMatrixAt(i, transform.matrix)
        }
        b.mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
