import * as T from 'three'
import {
  batch,
  blob,
  box,
  cyl,
  group,
  paint,
  rand,
  rod,
  sign,
  mesh,
  taper,
  surface,
  type Parent,
} from './art.ts'
import { props, X, Z } from './game.ts'
import { boom } from './camera.ts'
import { foldedLeaf, treePaint } from './foliage.ts'
import { facade, casement, tiledRoof, laundry } from './facades.ts'
import { sunlight } from './illustration.ts'
const cream = '#ffe9b7',
  wood = '#99472b',
  dark = '#35304a',
  mint = '#12978b',
  red = '#ee4034',
  gold = '#ffa916'
const leaf = ['#8caa32', '#d1db4a', '#b5c139', '#476032', '#f0da35']
function shade(p: Parent, x: number, z: number, w: number, h: number) {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), shadowMat)
  m.position.set(x, 0.018, z)
  m.rotation.x = -Math.PI / 2
  p.add(m)
  return m
}
const shadowMat = new T.MeshBasicMaterial({
  map: surface(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 32)
    g.addColorStop(0, '#441834ac')
    g.addColorStop(1, '#54183700')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  }),
  transparent: true,
  depthWrite: false,
})
function ground(g: Parent) {
  const map = surface(2048, 2048, (c) => {
    c.fillStyle = '#f3dfd6'
    c.fillRect(0, 0, 2048, 2048)
    for (let i = 0; i < 16000; i++) {
      c.strokeStyle = i % 2 ? '#ffe8bb59' : '#85412413'
      c.lineWidth = 0.35 + rand()
      const x = rand() * 2048,
        y = rand() * 2048
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + rand() * 41, y - rand() * 20)
      c.stroke()
    }
    for (let y = 12; y < 2048; y += (31 * 37) / (2 * Z + 3)) {
      c.fillStyle = '#455bbeb3'
      c.fillRect(0, y, 2048, 1.43)
    }
    // The outside running lane follows the two red margins of the notebook.
    for (const x of [148, 156, 1892, 1900]) {
      c.fillStyle = '#ec42639a'
      c.fillRect(x, 0, 2.1, 2048)
    }
    // Rounding the corners and marking strides gives the far side a readable
    // scale even in first person. Paint directly onto the paper texture.
    c.save()
    c.strokeStyle = '#c63f4180'
    c.lineWidth = 3
    for (const inset of [67, 133]) {
      c.beginPath()
      c.roundRect(inset, inset, 2048 - 2 * inset, 2048 - 2 * inset, 320 - inset)
      c.stroke()
    }
    c.translate(1024, 1024)
    for (let side = 0; side < 4; side++) {
      c.rotate(Math.PI / 2)
      c.beginPath()
      for (let j = -8; j <= 8; j++) {
        c.moveTo(j * 84, -957)
        c.lineTo(j * 84, j % 4 ? -943 : -891)
      }
      c.stroke()
    }
    c.restore()
    for (let i = 0; i < 70; i++) {
      const x = rand() * 2048,
        y = rand() * 2048
      c.fillStyle = i % 2 ? '#bf998014' : '#fffdf721'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + rand() * 200, y - rand() * 210)
      c.lineTo(x + rand() * 200, y + rand() * 200)
      c.fill()
    }
    c.strokeStyle = c.fillStyle = '#1b368e'
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 1.6
    function mark(x: number, y: number, angle: number, path: string, scale = 1) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.scale(scale, scale)
      c.stroke(new Path2D(path))
      c.translate(1, -0.45)
      c.globalAlpha = 0.5
      c.stroke(new Path2D(path))
      c.restore()
    }
    function hop(x: number, y: number, angle: number) {
      c.save()
      c.translate(x, y)
      c.rotate(angle)
      c.scale(0.76, 0.76)
      c.font = '700 30px Kalam'
      c.textAlign = 'center'
      let n = 1
      for (let i = 0; i < 5; i++)
        for (const left of i % 2 ? [-58, 0] : [-29]) {
          mark(left, -54 * i, 0, 'M0 0L58 1L57 54L0 54Z')
          c.fillText(String(n++), left + 29, 41 - 54 * i)
        }
      mark(0, -216, 0, 'M-32 0Q-16 -56 31 0')
      c.restore()
    }
    hop(1155, 1540, -0.286)
    hop(742, 460, 2.83)
    hop(1514, 899, 1.58)
    const smile =
      'M0 -32C42 -34 47 30 0 32C-44 34 -41 -30 0 -32 M-12 -13l-1 7 M10 -13l1 7M-17 6Q-4 29 17 7 M0 -43l2 -17M33 -27l13 -12M42 0l19 -1 M33 30l9 15M-2 42l0 19M-31 32l-12 12 M-42 0l-14 -1 M-32 -28l-12 -14'
    const star = 'M0 -32L8 -9L33 -6L12 8L21 33L-1 16L-25 30L-15 5L-33 -13L-8 -10Z'
    const kid =
      'M0 -12C-18 -14 -14 -37 0 -36C16 -33 13 -13 0 -12L-4 13L-20 32M-4 13l14 4 3 22M-2 -9l-22 9 -5 -6M-2 -9L16 -2L25 -13M-13 -32l-4 -8M-9 -35l-1 -9'
    mark(886, 1532, 0.2, kid, 0.829)
    mark(728, 1480, -0.15, smile, 0.53)
    mark(1061, 1534, -0.2, star, 0.411)
    mark(1252, 1509, -0.24, smile, 0.576)
    mark(1096, 1468, 0.24, star, 0.55)
    for (let i = 0; i < 54; i++) {
      const x = rand() * 1760 + 144,
        y = rand() * 1750 + 150
      if (y > 1150 && x > 700 && x < 1440) continue
      mark(
        x,
        y,
        rand() * 6,
        [star, kid, smile, 'M-32 -11L19 -30L9 14L-3 0L-9 11L-9 -3L19 -30L-3 0'][i % 4],
        rand() * 0.7 + 0.42,
      )
    }
    c.setLineDash([10, 7])
    c.stroke(new Path2D('M206 1030 Q405 724 840 898 C1300 1130 1267 604 955 765 S1278 1285 1845 884'))
    const data = c.getImageData(0, 0, 2048, 2048)
    for (let i = 0; i < data.data.length; i += 4) {
      const n = (rand() + rand() - 1) * 28
      for (let j = i; j < i + 3; j++) data.data[j] += n
    }
    c.putImageData(data, 0, 0)
  })
  const floor = new T.Mesh(new T.PlaneGeometry(2 * X + 3, 2 * Z + 3), new T.MeshLambertMaterial({ map }))
  floor.rotation.x = -Math.PI / 2
  floor.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Warm white stock in sunlight, cooler reflected sky under the trees.
      float light=smoothstep(.025,.44,reflectedLight.directDiffuse.r);
      outgoingLight*=mix(vec3(.876,.856,.98),vec3(1.05,.97,.96),light);
      #include <opaque_fragment>
    `,
    )
  }
  floor.receiveShadow = true
  g.add(floor)
  // Continue the pavement under the shopfronts, including the angled homes.
  const pavement = new T.Mesh(
    new T.PlaneGeometry(2 * (X + boom + 8), 2 * (Z + boom + 8)),
    new T.MeshLambertMaterial({ color: '#c4a087' }),
  )
  pavement.position.y = -0.02
  pavement.receiveShadow = true
  pavement.rotation.x = -Math.PI / 2
  g.add(pavement)
  return floor
}
function paperGliders(scene: T.Scene) {
  const fleet = group(scene)
  // Fold each wing to a slightly different angle along its centre crease.
  for (const [x, y, z, s, tilt] of [
    [2.64, 6.91, 0, 1.14, -0.32],
    [-6.8, 8.6, -10, 0.93, 0.14],
    [10, 7.5, 10, 1.4, -0.12],
    [-9, 6.7, 12, 1, 0.25],
  ]) {
    const plane = group(fleet, x, y, z)
    plane.rotation.z = -tilt
    plane.rotation.y = -0.32
    plane.scale.setScalar(s)
    for (const k of [-1, 1]) {
      const tip = [0.84, 0, 0],
        ridge = [-0.56, 0.08, k * 0.12],
        valley = [-0.48, -0.34, 0],
        corner = [-0.85, 0.16, k * 0.74]
      for (const [verts, tint] of [
        [[...tip, ...ridge, ...corner], '#fff9f4'],
        [[...tip, ...ridge, ...valley], '#c4c9e4'],
      ] as const) {
        const geo = new T.BufferGeometry()
        geo.setAttribute(
          'position',
          new T.Float32BufferAttribute(
            [...verts, ...verts.slice(3, 6), ...verts.slice(0, 3), ...verts.slice(6)],
            3,
          ),
        )
        geo.computeVertexNormals()
        plane.add(new T.Mesh(geo, new T.MeshLambertMaterial({ color: tint })))
      }
      rod(plane, '#747db4', ridge, tip, 0.011)
    }
    if (x === 2.64) {
      const point = (t: number) => [
        x - t * 4.37 - 1.101 * Math.sin(2 * Math.PI * t),
        y - 0.39 - 0.88 * t - 0.39 * Math.cos(2 * Math.PI * t),
        z - 0.3,
      ]
      for (let i = 0; i < 24; i++) rod(fleet, '#fffefa', point(0.16 + i / 28), point(0.18 + i / 28), 0.018)
    }
  }
  const gliders = batch(fleet)
  gliders.material = gliders.material.clone()
  gliders.material.emissive.set('#c8c1ca')
}
const leafSheet = foldedLeaf()
function foliage(g: Parent, x: number, y: number, z: number, size: number, color: string) {
  const l = mesh(g, leafSheet, color, x, y, z)
  l.scale.setScalar(size)
  l.rotation.set(rand() * 1.8 - 0.97, rand() * 6.28, rand() * 2.9 - 1.45)
}
function pot(g: Parent, x: number, y: number, z: number, s: number) {
  cyl(g, '#c05232', x, y + 0.18 * s, z, 0.24 * s, 0.4 * s, 0.16 * s, 18)
  cyl(g, '#fa8750', x, y + 0.36 * s, z, 0.26 * s, 0.08 * s)
  cyl(g, '#593e2e', x, y + 0.399 * s, z, 0.211 * s, 0.021 * s)
  for (const [dy, r, c] of [
    [0.31, 0.232, '#84261d'],
    [0.208, 0.212, '#f79955'],
    [0.175, 0.208, '#f79955'],
    [0.052, 0.18, '#8f2f23'],
  ] as const)
    cyl(g, c, x, y + dy * s, z, r * s, 0.014 * s, r * s, 18)
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4
    const top = [
      x + Math.sin(a) * s * 0.32,
      y + (0.72 + 0.25 * Math.cos(i * 7)) * s,
      z + Math.cos(a) * s * 0.32,
    ]
    rod(g, '#738038', [x, y + 0.39 * s, z], top, 0.016 * s)
    for (let j = 0; j < 3; j++)
      foliage(
        g,
        top[0] + Math.cos(j * 2) * s * 0.074,
        top[1] - 0.075 * j * s,
        top[2],
        s * 0.294,
        leaf[(i + j) % 5],
      )
  }
}
function tree(g: Parent, s: number, count = 49) {
  const p = group(g)
  p.scale.setScalar(s)
  const bark = '#914921',
    shade = '#60321e',
    rim = '#d6843c'
  // The base turns twice before dividing. Leave spaces between the
  // branches so the shopfronts are visible through the crown.
  taper(
    p,
    bark,
    [
      [0, 0.03, 0],
      [-0.19, 1.08, 0.041],
      [0.037, 1.926, 0],
      [0.586, 2.865, -0.011],
      [1.59, 3.98, 0.09],
      [2.52, 5.44, 0.13],
    ],
    [0.69, 0.52, 0.424, 0.413, 0.392, 0.345, 0.303, 0.259, 0.19, 0.114, 0.033],
    11,
  )
  taper(
    p,
    shade,
    [
      [-0.111, 1.178, 0],
      [0.014, 1.902, 0],
      [-0.484, 2.79, 0.142],
      [-1.72, 3.67, 0.44],
      [-2.43, 4.62, 0.372],
    ],
    [0.32, 0.36, 0.351, 0.29, 0.232, 0.19, 0.123, 0.063],
  )
  for (let k = 0; k < 6; k++) {
    const a = k * 1.047
    const x = Math.sin(a),
      z = Math.cos(a)
    taper(
      p,
      k % 2 ? bark : shade,
      [
        [-0.164 + x * 0.218, 1.147, z * 0.209],
        [x * 0.471 - 0.127, 0.629, z * 0.451],
        [x * 0.89, 0.388, z * 0.876],
      ],
      [0.192, 0.168, 0.121, 0.072, 0.021],
    )
  }
  for (let k = -2; k <= 2; k++) {
    const x = k * 0.117,
      z = Math.sqrt(0.418 ** 2 - x * x)
    taper(
      p,
      k % 2 ? shade : rim,
      [
        [x - 0.182, 0.582, z + 0.085],
        [x - 0.191, 1.18, z + 0.047],
        [x - 0.037, 1.76, z + 0.006],
        [x + 0.239, 2.286, z - 0.048],
        [x + 0.46, 2.635, z - 0.104],
      ],
      [0.006, 0.028, 0.033, 0.01, 0.018, 0.025, 0.011, 0.001],
      4,
    )
  }
  const clusters = [
    [2.87, 4.5, 0.31],
    [1.71, 5.547, -1.638],
    [-0.52, 5.071, -2.217],
    [-2.606, 4.6, 0.172],
    [-1.29, 5.533, 1.82],
    [0.823, 5.77, 1.76],
    [-0.07, 6.737, -0.3],
    [2.19, 6.253, 0.496],
    [-2.148, 6.04, -1.087],
  ]
  for (const [index, [cx, cy, cz]] of clusters.entries()) {
    const x = cx + rand() * 0.31,
      y = cy + rand() * 0.58,
      z = cz + rand() * 0.42
    const side = Math.sign(cx)
    const base = [side * 0.235, 2.22 + 0.131 * (index % 4), 0]
    const elbow = [x * 0.612, y - 1.708, z * 0.537]
    const joint = [x * 0.825, y - 1.044, z * 0.834]
    taper(
      p,
      index % 2 ? shade : bark,
      [base, elbow, joint, [x, y, z]],
      [0.231, 0.201, 0.167, 0.117, 0.084, 0.013],
    )
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + index
      const tx = x + Math.cos(a) * 1.08,
        tz = z + Math.sin(a) * 1.08
      taper(
        p,
        bark,
        [joint, [(x + tx) / 2, y - 0.66, (z + tz) / 2], [tx, y + 0.056, tz]],
        [0.095, 0.059, 0.032, 0.004],
        5,
      )
    }
    for (let j = 0; j < count; j++) {
      const a = j * 2.39996 + index
      const v = (2 * j) / count - 1
      const r = (1.208 + rand() * 0.501) * Math.sqrt(1 - v * v)
      const light = v + 0.28 * Math.cos(a) + rand() * 0.81
      const color =
        light < -0.31 ? leaf[3] : light < 0.17 ? leaf[0] : light < 0.81 ? leaf[2] : leaf[j % 2 ? 1 : 4]
      foliage(p, x + Math.cos(a) * r, y + v * 1.163, z + Math.sin(a) * r, 0.688 + rand() * 0.629, color)
    }
    for (let k = 0; k < 6; k++) {
      const a = k * 2.39
      foliage(
        p,
        x + Math.cos(a) * 1.58,
        y - 0.847 - rand() * 0.51,
        z + Math.sin(a) * 1.729,
        0.466 + rand() * 0.31,
        leaf[k % 5],
      )
    }
  }
}
function bench(g: Parent) {
  for (const x of [-1.34, 1.34]) {
    // Bent wrought iron supports and a continuous curved armrest.
    taper(
      g,
      dark,
      [
        [x, 0, -0.391],
        [x, 0.412, -0.269],
        [x, 0.476, 0.24],
        [x, 0, 0.423],
      ],
      [0.061, 0.041, 0.048, 0.046, 0.047, 0.04, 0.061],
    )
    taper(
      g,
      dark,
      [
        [x, 1.377, -0.434],
        [x, 0.51, -0.279],
        [x, 0.461, 0.311],
        [x, 0.909, 0.333],
        [x, 0.923, -0.343],
      ],
      Array(17).fill(0.039),
    )
    for (const z of [-0.391, 0.423]) blob(g, dark, x, 0.038, z, 0.123, 0.043, 0.089)
    blob(g, '#cb8742', x, 0.928, 0.01, 0.071, 0.035, 0.302)
    blob(g, cream, x, 1.393, -0.434, 0.052)
  }
  for (let j = 0; j < 4; j++) {
    box(g, j % 2 ? wood : '#b15b31', 0, 0.56, -0.257 + 0.186 * j, 3.178, 0.096, 0.171, 0.028)
    for (const x of [-1.34, 1.34]) blob(g, '#d19d6b', x, 0.61, -0.257 + 0.186 * j, 0.024, 0.011, 0.024)
  }
  for (let i = 0; i < 3; i++) {
    const z = -0.262 - i * 0.042,
      y = 0.83 + i * 0.229
    box(g, i % 2 ? '#b36038' : '#c76a34', 0, y, z, 3.19, 0.195, 0.097, 0.033).rotation.x = -0.185
    for (const x of [-1.34, 1.34]) blob(g, cream, x, y, z + 0.048, 0.027, 0.027, 0.018)
  }
}
function crate(g: Parent, x: number, y: number, z: number) {
  const p = group(g, x, y, z)
  if (y > 1) p.rotation.y = 0.179
  box(p, '#6b4129', 0, -0.43, 0, 0.98, 0.093, 0.987)
  for (const k of [-1, 1]) {
    for (const side of [-1, 1]) box(p, '#854125', 0.421 * side, 0, 0.423 * k, 0.134, 1.03, 0.133)
    for (let j = 0; j < 4; j++) {
      const tint = j % 2 ? '#cf8246' : '#e0934a',
        h = -0.392 + j * 0.261
      box(p, tint, 0, h, k * 0.501, 1.055, 0.216, 0.08, 0.013)
      box(p, tint, k * 0.5, h, 0, 0.077, 0.214, 0.928, 0.014)
      for (const side of [-1, 1]) blob(p, wood, 0.417 * side, h, k * 0.544, 0.022, 0.022, 0.011)
    }
  }
  if (y > 1) {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        blob(p, (i + j) % 2 ? '#ffd421' : '#ff8d26', 0.285 * i, 0.459, 0.282 * j, 0.153, 0.17, 0.162)
        foliage(p, i * 0.27, 0.631, j * 0.298, 0.131, leaf[0])
      }
  }
}
function treeRing(g: Parent, w: number) {
  cyl(g, '#ac694d', 0, 0.22, 0, w * 0.544, 0.44, w * 0.53, 24)
  cyl(g, '#715231', 0, 0.445, 0, w * 0.493, 0.022, w * 0.492, 24)
  for (let i = 0; i < 22; i++) {
    const a = (i * Math.PI) / 11,
      b = group(g, Math.sin(a) * w * 0.523, 0, Math.cos(a) * w * 0.523)
    b.rotation.y = a
    box(b, ['#d48e76', '#e8a185', '#e0a18b'][i % 3], 0, 0.225, 0, w * 0.146, 0.438, 0.166, 0.02)
    box(b, '#ffc397', 0, 0.488, 0, w * 0.149, 0.089, 0.261, 0.023)
    if (i % 2 === 0) foliage(b, 0, 0.586, -0.224, 0.264, leaf[i % 4])
  }
}
function wheel(g: Parent, x: number, z: number, spoked = false) {
  const w = group(g, x, 0.415, z)
  if (spoked) w.rotation.y = Math.PI / 2
  function disc(c: string, r: number, d: number) {
    cyl(w, c, 0, 0, 0, r, d, r, 24).rotation.z = Math.PI / 2
  }
  mesh(
    w,
    new T.TorusGeometry(spoked ? 0.381 : 0.304, spoked ? 0.037 : 0.116, 8, 24),
    dark,
    0,
    0,
    0,
  ).rotation.y = Math.PI / 2
  if (spoked) {
    for (let i = 0; i < 8; i++) cyl(w, dark, 0, 0, 0, 0.012, 0.776, 0.012, 5).rotation.x = (i * Math.PI) / 8
  } else {
    disc('#baa289', 0.22, 0.158)
    disc('#56473c', 0.137, 0.175)
  }
  disc(cream, 0.068, spoked ? 0.112 : 0.207)
}
function auto(g: Parent) {
  const green = '#0b7450',
    amber = '#ffb411',
    trim = '#ffdb83'
  for (const x of [-0.904, 0.904]) wheel(g, x, -1.04)
  wheel(g, 0, 1.31)
  box(g, green, 0, 0.74, -0.222, 2.01, 0.49, 2.98, 0.141)
  box(g, trim, 0, 0.493, -0.168, 2.035, 0.073, 2.93, 0.031)
  box(g, green, 0, 1.025, 1.02, 1.961, 0.908, 1.033, 0.281)
  box(g, amber, 0, 1.435, 1.074, 1.971, 0.213, 0.958, 0.106)
  box(g, green, 0, 1.06, -1.04, 2.01, 0.681, 1.28, 0.146)
  box(g, '#382533', 0, 1.673, -1.482, 1.965, 1.374, 0.38, 0.185)
  box(g, '#613734', 0, 1.711, -1.172, 1.786, 0.638, 0.188, 0.084).rotation.x = -0.18
  box(g, '#57382e', 0, 1.204, 0.304, 0.872, 0.237, 0.577, 0.074)
  box(g, '#875241', 0, 1.529, 0.068, 0.843, 0.672, 0.154, 0.072).rotation.x = 0.115
  rod(g, dark, [0, 1.252, 0.837], [0, 1.766, 0.681], 0.054)
  rod(g, dark, [-0.52, 1.765, 0.681], [0.52, 1.765, 0.681], 0.044)
  box(g, '#d89325', 0, 1.801, -1.698, 1.96, 1.082, 0.079, 0.038)
  box(g, walnut, 0, 1.941, -1.747, 1.442, 0.501, 0.071, 0.031)
  box(g, '#8891ad', 0, 1.941, -1.781, 1.337, 0.402, 0.056, 0.021)
  box(g, green, 0, 1.153, -1.692, 1.939, 0.534, 0.137, 0.052)
  box(g, gold, 0, 1.022, -1.768, 0.588, 0.214, 0.043)
  for (const k of [-1, 1]) {
    box(g, '#a21817', k * 0.782, 1.082, -1.77, 0.184, 0.281, 0.065, 0.03)
    box(g, '#ffc75d', k * 0.782, 1.139, -1.808, 0.154, 0.076, 0.014)
    box(g, '#ffdc82', k * 0.986, 0.979, -0.83, 0.064, 0.044, 0.993)
    box(g, trim, k * 1.018, 0.943, -0.202, 0.043, 0.039, 2.383)
    box(g, walnut, k * 0.997, 0.681, -0.029, 0.029, 0.226, 0.888)
    box(g, '#33815a', k * 1.021, 0.687, -0.029, 0.037, 0.199, 0.837)
    for (const z of [-1.096, -0.347, 0.461, 1.028]) {
      cyl(g, trim, k * 1.012, 0.727, z, 0.026, 0.474)
      blob(g, cream, k * 1.036, 0.858, z, 0.021)
    }
    for (let j = 0; j <= 12; j++) {
      const a = (j * Math.PI) / 12
      blob(g, cream, k * 1.092, 2.31, -1.358 + j * 0.192, 0.017)
      rod(
        g,
        trim,
        [k * 1.025, 0.419 + 0.464 * Math.sin(a), -1.04 + 0.464 * Math.cos(a)],
        [k * 1.025, 0.419 + 0.464 * Math.sin(a + 0.241), -1.04 + 0.464 * Math.cos(a + 0.241)],
        0.024,
      )
    }
    rod(g, dark, [k * 0.884, 1.852, 1.285], [k * 1.117, 2.036, 1.27], 0.023)
    box(g, walnut, k * 1.112, 2.012, 1.279, 0.166, 0.262, 0.101, 0.04)
    box(g, '#f6e6bf', k * 1.111, 2.012, 1.327, 0.121, 0.217, 0.035, 0.016)
    rod(g, trim, [k * 0.909, 1.531, 1.527], [k * 0.915, 2.287, 1.285], 0.022)
  }
  box(g, '#6b4237', 0, 1.413, -0.977, 1.747, 0.19, 0.688, 0.089)
  box(g, '#412d31', 0, 2.299, -0.158, 2.032, 0.22, 2.705, 0.107)
  box(g, amber, 0, 2.417, -0.158, 2.168, 0.407, 2.996, 0.196)
  box(g, trim, 0, 2.303, -0.158, 2.177, 0.058, 2.91, 0.026)
  for (const k of [-1, 1]) {
    box(g, cream, k * 1.072, 2.334, -0.18, 0.04, 0.04, 2.667)
    box(g, amber, k * 0.982, 1.778, -1.303, 0.108, 1.115, 0.568, 0.052)
    box(g, trim, k * 1.023, 1.372, -0.97, 0.056, 0.074, 1.332)
    cyl(g, trim, k * 0.975, 1.59, 0.463, 0.039, 1.5)
    cyl(g, trim, k * 0.966, 1.663, -0.36, 0.034, 1.31)

    box(g, trim, k * 0.722, 1.286, 1.533, 0.247, 0.128, 0.082, 0.026)
    box(g, '#ff6b16', k * 0.722, 1.286, 1.567, 0.191, 0.095, 0.043, 0.02)
  }
  box(g, trim, 0, 2.33, 1.347, 1.903, 0.048, 0.074)
  const window = group(g, 0, 1.887, 1.394)
  window.rotation.x = -0.311
  box(window, amber, 0, 0, 0, 1.95, 0.964, 0.19, 0.09)
  box(window, dark, 0, 0, 0.071, 1.769, 0.854, 0.112, 0.054)
  box(window, '#fff4ff', 0, 0, 0.11, 1.679, 0.793, 0.063, 0.031)
  for (let i = -3; i <= 3; i++)
    box(window, i % 2 ? '#9298c1' : '#e6e3ef', i * 0.191, 0, 0.145, 0.021, 0.774, 0.01).rotation.z = -0.556
  rod(window, dark, [-0.43, -0.409, 0.16], [-0.693, 0.365, 0.16], 0.018)
  for (const [c, r, z] of [
    [dark, 0.241, 1.55],
    [trim, 0.217, 1.617],
    [cream, 0.176, 1.639],
  ] as const)
    cyl(g, c, 0, 1.116, z, r, 0.103, r, 24).rotation.x = Math.PI / 2
  blob(g, '#fffcdf', 0, 1.116, 1.704, 0.157, 0.157, 0.033)
  rod(g, '#b89774', [-0.152, 1.116, 1.739], [0.152, 1.116, 1.739], 0.009)
  blob(g, '#fffefa', -0.052, 1.19, 1.74, 0.044, 0.045, 0.009)
  const fender = new T.CylinderGeometry(0.491, 0.491, 0.494, 21, 1, true, -1.445, 2.87)
  mesh(g, fender, green, 0, 0.415, 1.323).rotation.set(-Math.PI / 2, 0, -Math.PI / 2)
  for (const k of [-1, 1]) {
    const line = Array.from({ length: 12 }, (_, j) => {
      const a = j * 0.258 - 1.436
      return [k * 0.25, 0.415 + 0.493 * Math.cos(a), 1.323 + 0.493 * Math.sin(a)]
    })
    taper(g, trim, line, Array(15).fill(0.019), 5)
    rod(g, '#9b7247', [k * 0.15, 0.406, 1.31], [k * 0.158, 0.888, 1.13], 0.051)
  }
}
function umbrella(g: Parent) {
  const n = 16,
    arc = (2 * Math.PI) / n
  const center = group(g, 0, 0, 0)
  // Sewn radial panels bow between the ribs. Each one has its own
  // underside, swung lower edge and thin sunlit seam.
  const rings = [
    [0.016, 3.531],
    [0.417, 3.464],
    [0.933, 3.29],
    [1.364, 3.106],
    [1.733, 2.864],
    [1.719, 2.701],
  ]
  for (let j = 0; j < n; j++) {
    const panel = group(center)
    panel.rotation.y = j * arc
    const verts: number[] = [],
      faces: number[] = []
    rings.forEach(([r, h], i) => {
      for (let k = 0; k <= 6; k++) {
        const a = (arc * k) / 6,
          sag = Math.sin((k * Math.PI) / 6)
        const y = h + (sag * (i === 5 ? -0.09 : 0.044) * r) / 1.7
        const radius = r + (i === 5 ? 0.016 : 0.03) * sag
        verts.push(Math.sin(a) * radius, y, Math.cos(a) * radius)
        const v = i * 7 + k
        if (i && k) faces.push(v - 8, v - 1, v, v - 8, v, v - 7)
      }
    })
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    mesh(panel, geo, j % 2 ? '#ffbe21' : '#f0351c', 0, 0, 0)
    const under = geo.clone()
    under.setIndex(faces.slice().reverse())
    under.computeVertexNormals()
    mesh(panel, under, j % 2 ? '#bc6025' : '#981e11', 0, 0, 0)
    for (let k = 0; k < rings.length - 1; k++) {
      const [r, h] = rings[k],
        [end, height] = rings[k + 1]
      rod(panel, '#ffdc77', [0, h, r], [0, height, end], 0.012)
    }
    if (j % 2 === 0) {
      rod(panel, walnut, [0, 2.475, 0], [0, 3.06, 1.33], 0.021)
      rod(panel, walnut, [0, 3.062, 1.31], [0, 2.841, 1.733], 0.021)
    }
  }
  blob(center, gold, 0, 3.536, 0, 0.096)
}
const walnut = '#683d31'
function snackJar(g: Parent, x: number, z: number) {
  const p = group(g, x, 1.36, z)
  const rim = '#e9e2d2'
  for (const y of [0.044, 0.896]) {
    mesh(p, new T.TorusGeometry(0.426, 0.031, 5, 24), rim, 0, y, 0).rotation.x = Math.PI / 2
    mesh(p, new T.TorusGeometry(0.422, 0.023, 5, 24), '#8598a4', 0, y + 0.041, 0).rotation.x = Math.PI / 2
  }
  for (let j = 0; j < 4; j++) {
    const side = group(p)
    side.rotation.y = (Math.PI * j) / 2
    taper(
      side,
      rim,
      [
        [0, 0.04, 0.429],
        [0, 0.207, 0.481],
        [0, 0.68, 0.478],
        [0, 0.895, 0.424],
      ],
      [0.012, 0.024, 0.016, 0.015, 0.004],
    )
    taper(
      side,
      '#fff9cf',
      [
        [0.07, 0.63, 0.478],
        [0.073, 0.728, 0.462],
        [0.071, 0.822, 0.445],
      ],
      [0.003, 0.019, 0.004],
    )
  }
  for (let j = 0; j < 27; j++) {
    const a = j * 2.4,
      r = Math.sqrt((j % 9) / 9) * 0.36
    blob(
      p,
      j % 3 ? '#ffc427' : '#ee8821',
      Math.sin(a) * r,
      0.153 + Math.floor(j / 9) * 0.168,
      Math.cos(a) * r,
      0.108,
      0.104,
      0.105,
    )
  }
  cyl(p, '#9a725a', 0, 0.926, 0, 0.442, 0.073, 0.444, 24)
  cyl(p, cream, 0, 0.97, 0, 0.398, 0.029, 0.429, 24)
  blob(p, walnut, 0, 1.018, 0, 0.093, 0.06, 0.093)
}
function cart(g: Parent) {
  for (const x of [-1.026, 1.026]) {
    rod(g, walnut, [x, 0.412, -0.846], [x, 0.412, 0.846], 0.057)
    for (const z of [-0.784, 0.784]) {
      wheel(g, x, z, true)
      cyl(g, dark, x, 0.639, z, 0.046, 0.55)
    }
  }
  box(g, '#663826', 0, 0.957, 0, 2.817, 0.636, 1.429, 0.042)
  for (const k of [-1, 1]) {
    for (let i = -5; i <= 5; i++) {
      box(g, ['#ac602d', '#cb7637', '#c87c37'][(i + 6) % 3], i * 0.251, 0.993, k * 0.72, 0.242, 0.507, 0.058)
      for (const y of [0.807, 1.175]) blob(g, walnut, i * 0.251, y, k * 0.752, 0.017)
    }
    for (const y of [0.736, 1.235]) box(g, '#e79c4d', 0, y, k * 0.751, 2.871, 0.086, 0.045)
    for (const x of [-1.379, 1.379]) box(g, walnut, x, 0.975, k * 0.764, 0.071, 0.634, 0.075)
  }
  box(g, '#6b3428', 0, 1.292, 0, 3.071, 0.112, 1.603, 0.027)
  box(g, '#ffd78c', 0, 1.354, 0, 3.09, 0.045, 1.621)
  cyl(g, '#864d30', 0, 2.28, 0, 0.048, 2.459)
  cyl(g, cream, 0, 2.479, 0, 0.076, 0.089)
  snackJar(g, -0.868, 0.106)
  const urn = group(g, 0.546, 1.366, 0.113)
  // A hammered steel urn with the highlights drawn in narrow vertical strips.
  const steel = [
    '#cfaf90',
    '#e9dfcd',
    '#ffe9c4',
    '#a98573',
    '#977567',
    '#806358',
    '#745659',
    '#bd9487',
    '#987f72',
    '#dda57b',
    '#f7d9a9',
    '#fff5db',
  ]
  for (let j = 0; j < 24; j++) {
    const shell = new T.LatheGeometry(
      [
        [0.015, 0.331],
        [0.092, 0.426],
        [0.53, 0.416],
        [0.633, 0.382],
        [0.68, 0.391],
      ].map(([h, r]) => new T.Vector2(r, h)),
      1,
      (j * Math.PI) / 12,
      Math.PI / 12 + 0.0003,
    )
    mesh(urn, shell, steel[j % 12], 0, 0, 0)
  }
  cyl(urn, '#69483c', 0, 0.661, 0, 0.438, 0.06, 0.437, 24)
  cyl(urn, '#ffe8be', 0, 0.713, 0, 0.316, 0.074, 0.452, 24)
  blob(urn, walnut, 0, 0.784, 0, 0.082, 0.069, 0.082)
  for (const k of [-1, 1]) {
    cyl(g, cream, 1.182, 1.51, k * 0.381, 0.108, 0.271, 0.078)
    cyl(g, '#875033', 1.182, 1.648, k * 0.381, 0.088, 0.01)
  }
  umbrella(g)
}
function trailingPlant(p: Parent, x: number, y: number, z: number) {
  for (let k = -1; k <= 1; k++) {
    const n = k ? 5 : 9
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + k
      const size = 0.51 - 0.023 * j
      const stemX = x + k * 0.339 + 0.103 * Math.sin(a)
      rod(
        p,
        '#516025',
        [stemX, y - j * 0.18, z],
        [stemX + 0.153 * Math.sin(a), y - j * 0.18 - 0.21, z + 0.137],
        0.017,
      )
      foliage(p, stemX, y - j * 0.18, z + 0.117, size, leaf[(j + 3 + k) % 5])
      foliage(
        p,
        stemX + 0.22 * Math.cos(a),
        y + 0.086 - j * 0.18,
        z + 0.219,
        size * 0.78,
        leaf[(j + 2 + k) % 5],
      )
    }
  }
}
const walls = ['#ecb578', '#ffb6a3', '#f4c6b3', '#f7bf8e', '#fad687', '#e78a73', '#b8c7b3']
function building(g: Parent, x: number, w: number, id: number) {
  const p = group(g, x, 0, -2 - rand() * 0.7)
  const levels = id >= 20 ? 2 : id === 1 || id === 3 || id === 4 ? 3 : id === 2 ? 2 : 2 + (id % 3) + (id % 2),
    h = levels * 3.25
  const wall = walls[id % walls.length]
  const hasBalcony = (floor: number) =>
    floor < levels && (id === 2 || id === 4 || (id !== 3 && (id + floor) % 3 !== 0))
  if (id === 3) {
    p.position.z -= 1.28
    p.scale.y = 0.956
  }
  if (id === 2) {
    p.position.z -= 1.04
    p.scale.y = 1.112
  }
  if (id < 5) {
    p.rotation.y = (2 - id) * 0.184 + (id === 3 ? -0.272 : id === 2 ? 0.271 : 0)
    p.position.z += Math.abs(id - 2) * 0.684
  }
  p.rotation.z = (rand() - 0.5) * 0.022
  box(p, wall, 0, h / 2, -2.4, w, h, 4.8)
  // Party walls sit behind the angled houses, closing the return at each end.
  box(p, '#916057', 0, h * 0.486, -3.194, w + 2.38, h * 0.97, 1.412)
  for (let f = 0; f < levels; f++)
    facade(p, w, f, id === 3 && f === 2 ? '#efb0a7' : wall, hasBalcony(f + 1), id)
  for (const k of [-1, 1]) {
    box(p, '#915345', k * w * 0.492, h / 2, 0.079, 0.119, h, 0.167)
    box(p, '#f6b991', k * w * 0.479, h / 2, 0.067, 0.113, h, 0.126)
  }
  const pipeX = (id % 2 ? -1 : 1) * w * 0.449
  cyl(p, '#714741', pipeX, h / 2, 0.207, 0.067, h, 0.067, 8)
  for (let i = 0; i < levels; i++) cyl(p, '#ce8f67', pipeX, 0.785 + i * 3.25, 0.207, 0.089, 0.11)
  if (id % 2 || id === 4) trailingPlant(p, -pipeX * 0.846, h + 0.311, 0.433)
  if (id === 3) trailingPlant(p, pipeX + 0.477, 6.55, 0.463)
  if (id % 2 === 0) tiledRoof(p, h)
  box(p, '#93493f', 0, h - 0.123, 0.134, w + 0.141, 0.254, 0.56)
  box(p, '#ffd7aa', 0, h + 0.024, 0.136, w + 0.307, 0.098, 0.778)
  box(p, id % 2 ? '#ee897b' : wall, 0, h + 0.333, 0.084, w + 0.078, 0.588, 0.427)
  box(p, cream, 0, h + 0.669, 0.082, w + 0.1, 0.116, 0.457)
  if ((id % 3 && id !== 2) || id === 3) {
    cyl(p, '#352b34', -1, h + 1.18, -1.25, 0.956, 2.22, 0.956, 24)
    for (let i = 0; i < 5; i++) cyl(p, '#886855', -1, h + 0.6 + i * 0.4, -1.25, 1.0, 0.085, 1, 24)
    cyl(p, dark, -1, h + 2.373, -1.25, 0.59, 0.2)
    rod(p, '#522f29', [-1, h + 1.297, -0.35], [-1, h + 1.297, 0.423], 0.058)
    rod(p, '#522f29', [-1, h + 1.297, 0.423], [-1, h - 0.387, 0.423], 0.058)
    rod(p, '#522f29', [-1, h - 0.387, 0.423], [pipeX, h - 0.387, 0.31], 0.045)
    if (id === 3) {
      cyl(p, dark, 1.85, h + 1.39, -1.2, 1.03, 2.585, 1.03, 22)
      for (let j = 0; j < 5; j++) cyl(p, '#725b51', 1.85, h + 0.72 + j * 0.422, -1.2, 1.064, 0.066, 1.064, 22)
      cyl(p, dark, 1.85, h + 2.72, -1.2, 0.635, 0.218)
    }
    rod(p, dark, [1, h, 0], [1, h + 2.6, 0], 0.035)
    for (let i = 0; i < 3; i++) box(p, dark, 1, h + 2 + i * 0.21, 0, 0.95, 0.038, 0.04)
  }
  for (let f = 1; f < levels; f++) {
    const y = f * 3.25
    const balcony = hasBalcony(f)
    box(p, '#a4594a', 0, y - 0.067, 0.033, w, 0.154, 0.187)
    box(p, cream, 0, y + 0.018, 0.063, w, 0.086, 0.273)
    for (const i of [-1, 0, 1]) {
      const xx = i * w * 0.31
      casement(p, xx, y + 1.54, id * 3 + f + i, !balcony, balcony && i === 0)
      if (!balcony && i === 1 && id !== 3) {
        box(p, '#ded2b8', xx - 0.62, y + 0.57, 0.46, 0.99, 0.67, 0.62)
        cyl(p, '#747879', xx - 0.75, y + 0.57, 0.79, 0.25, 0.05).rotation.x = Math.PI / 2
      }
    }
    if (balcony) {
      box(p, '#914b43', 0, y + 0.031, 0.57, w - 0.43, 0.292, 1.469)
      box(p, cream, 0, y + 0.19, 0.562, w - 0.317, 0.132, 1.574)
      for (const side of [-1, 1]) {
        box(p, wall, side * (w / 2 - 0.292), y + 0.622, 0.623, 0.17, 1.203, 1.29)
        box(p, cream, side * (w / 2 - 0.292), y + 1.31, 0.623, 0.22, 0.118, 1.39)
        box(p, '#d38065', side * (w / 2 - 0.452), y - 0.281, 0.518, 0.225, 0.198, 1.274).rotation.x = -0.721
      }
      box(p, wall, 0, y + 0.48, 1.18, w - 0.38, 0.45, 0.18)
      for (let i = -9; i <= 9; i++) {
        const bx = (i * (w - 0.52)) / 18
        cyl(p, wall, bx, y + 0.94, 1.2, 0.059, 0.52, 0.125, 6)
        cyl(p, wall, bx, y + 1.13, 1.2, 0.143, 0.183, 0.059, 6)
      }
      box(p, wall, 0, y + 1.24, 1.2, w - 0.38, 0.143, 0.26)
      box(p, cream, 0, y + 1.338, 1.2, w - 0.315, 0.062, 0.345)
      box(p, '#a45545', 0, y + 0.712, 1.213, w - 0.48, 0.044, 0.184)
      if (id > 4 && (id + f) % 2)
        for (let i = 0; i < 4; i++)
          box(
            p,
            [mint, red, cream, gold][i],
            i * 0.91 - 1.55,
            y + 1.16,
            1.3,
            0.69,
            0.82 + rand() * 0.62,
            0.064,
          )
      pot(p, w * 0.36, y + 0.38, 0.83, 1.32)
      trailingPlant(p, w * 0.364, y + 1.48, 1.353)
    }
  }
  if (id < 5) {
    for (const k of [-1, 0, 1]) {
      const xx = k * 2.84
      const isDoor = k === 0 || (k === -1 && id % 2 === 1)
      casement(p, xx, 1.519, id + 3 + k, true, isDoor)
      if (isDoor) {
        box(p, '#ad6854', xx, 0.109, 0.475, 2.271, 0.218, 1.29)
        box(p, cream, xx, 0.238, 0.326, 2.072, 0.148, 1.086)
      }
    }
    pot(p, w * 0.438, 0, 0.83, 2.07)
  } else {
    box(p, '#31505a', 0, 1.45, 0.1, w * 0.76, 2.9, 0.16)
    if (id % 3 === 0) {
      const label = ['CHAI  •  POINT', 'GUPTA  STORES', 'FRESH LIME', 'DAIRY', 'KIRANA'][id % 5]
      sign(p, 0, 2.82, 0.26, w * 0.78, 0.87, label, id % 2 ? '#cf3523' : '#007c7d')
      for (let i = -7; i <= 7; i++) {
        const color = i % 2 ? cream : id % 2 ? red : mint
        box(p, color, i * 0.51, 2.33, 0.97, 0.512, 0.12, 1.5).rotation.x = 0.22
        box(p, color, i * 0.51, 2.05, 1.68, 0.512, 0.28, 0.09)
      }
      box(p, '#522d2a', 0, 0.53, 0.42, w * 0.68, 1, 0.61)
      for (let j = -7; j <= 7; j++)
        box(p, j % 2 ? '#a35428' : '#bd662f', j * 0.407, 0.529, 0.721, 0.391, 0.909, 0.077)
      box(p, '#ffd69d', 0, 1.023, 0.515, 6.353, 0.091, 0.82)
      for (const k of [-1, 1]) {
        cyl(p, '#753925', k * 3.356, 1.14, 1.328, 0.048, 2.186)
        box(p, '#62392d', k * 2.845, 1.622, 0.281, 0.994, 0.086, 0.372)
        for (let j = -1; j <= 1; j++)
          cyl(p, [gold, mint, red][j + 1], k * 2.854 + 0.267 * j, 1.862, 0.29, 0.101, 0.411)
      }
      for (let i = 0; i < 13; i++) {
        const x = i * 0.41 - 2.46
        const h = 0.23 + 0.098 * Math.sin(i * 4)
        cyl(p, [gold, '#8eb535', '#ec6724'][i % 3], x, 1.2, 0.665, 0.143, h)
        cyl(p, cream, x, 1.2 + h / 2, 0.665, 0.154, 0.045)
      }
    } else {
      for (let i = 0; i < 17; i++)
        box(p, id % 2 ? '#36888a' : '#966654', 0, 0.09 + i * 0.158, 0.21, w * 0.75, 0.135, 0.1)
      box(p, cream, 0, 2.89, 0.18, w * 0.85, 0.18, 0.85)
      box(p, wood, 0, 2.727, 0.334, w * 0.748, 0.157, 0.119)
      for (const k of [-1, 1]) {
        box(p, '#713735', k * 3.464, 1.404, 0.289, 0.163, 2.819, 0.254)
        box(p, cream, k * 3.568, 1.404, 0.303, 0.054, 2.819, 0.27)
      }
      box(p, dark, 0, 0.334, 0.325, 0.686, 0.066, 0.151)
      box(p, cream, 0, 0.223, 0.339, 0.142, 0.161, 0.048)
    }
  }
  pot(p, -w * 0.435, 0, 0.62, 1.8)
  batch(p)
}
function garland(p: Parent, z: number, y: number, dip: number, angle: number) {
  const g = group(p, 0, y, z)
  g.rotation.y = angle
  const count = Math.ceil((X + 1) / (0.9 * Math.cos(angle)))
  const h = (x: number) => dip * ((x / (count * 0.9)) ** 2 - 1)
  const palette = ['#ff4d3f', '#ffc122', '#12bbaf', '#ff7934', '#fc4272', '#38abee']
  for (let i = -count; i < count; i++) {
    const x = i * 0.9
    rod(g, dark, [x, h(x), 0], [x + 0.9, h(x + 0.9), 0], 0.023)
    if (z === -8.6 && i >= 4 && i < 10) {
      if (i % 2) continue
      const fabric = group(g, x + 0.846, h(x + 0.846), 0)
      fabric.rotation.z = 0.156
      laundry(fabric, i)
      continue
    }
    const piece = cyl(g, palette[(i + count) % 6], x + 0.45, h(x + 0.45) - 0.395, 0, 0.407, 0.84, 0.001, 4)
    piece.scale.z = 0.18
    piece.rotation.z = 0.18 * (rand() - 0.5) + x * 0.016
  }
}
export function courtyard(scene: T.Scene) {
  scene.background = new T.Color('#93dcfc')
  scene.fog = new T.FogExp2('#f4bbb7', 0.0138)
  const sky = new T.Mesh(
    new T.SphereGeometry(102, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { grain: { value: paint.map } },
      vertexShader: `
        varying vec3 dir;
        void main(){
          dir=position/102.;
          gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
        }`,
      fragmentShader: `
        uniform sampler2D grain;
        varying vec3 dir;
        void main(){
          vec3 ray=normalize(dir);
          float cloud=texture2D(grain,ray.xy*.93+ray.z*.66).r;
          vec3 sky=mix(vec3(1.,.79,.68),vec3(.215,.545,.98),smoothstep(.025,.292,ray.y));
          float d=distance(ray,normalize(vec3(.758,.379,-1.)));
          float glow=exp(-d*d*10.);
          sky=mix(sky,vec3(1.,.893,.84),glow);
          sky+=vec3(.249,.27,.28)*exp(-d*d*81.);
          sky+=vec3(.173,.15,.069)*exp(-d*d*570.);
          gl_FragColor=vec4(sky*(.94+.081*cloud),1.);
        }`,
    }),
  )
  scene.add(sky)
  const hemi = new T.HemisphereLight('#d2caff', '#ffd6ba', 1.18)
  scene.add(hemi)
  const fill = new T.DirectionalLight('#ffecdc', 1.48)
  fill.position.set(-0.4, 0.63, 9)
  scene.add(fill)
  const sun = new T.DirectionalLight('#fff0d2', 4.45)
  sun.position.copy(sunlight).multiplyScalar(52)
  sun.castShadow = true
  const courtSpan = Math.ceil(Math.hypot(X, Z)) + 3
  Object.assign(sun.shadow.camera, {
    left: -courtSpan,
    right: courtSpan,
    bottom: -courtSpan,
    top: courtSpan,
    near: 0.2,
    far: 105,
  })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 1.767
  sun.shadow.bias = -0.00022
  sun.shadow.normalBias = 0.022
  scene.add(sun)
  const floor = ground(scene)
  paperGliders(scene)
  const scenery = group(scene)
  const park = group(scene)
  const paving = group(scene)
  const obstacles: {
    paint: T.MeshLambertMaterial
    x: number
    z: number
    w: number
    d: number
    margin: number
  }[] = []
  function fadeable(g: T.Group, w: number, d: number, isTree: boolean) {
    const margin = isTree ? 1.55 : 0.58
    const mesh = batch(g)
    const paint = mesh.material.clone()
    if (isTree) treePaint(paint)
    else {
      // Catch sunlight on rounded edges, and strengthen the broken coloured
      // pencil marks on the wood and rickshaw paint.
      paint.onBeforeCompile = (s) => {
        s.uniforms.sunlight = { value: sunlight }
        s.fragmentShader =
          'uniform vec3 sunlight;\n' +
          s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          float stroke=1.-sampledDiffuseColor.g;
          outgoingLight*=1.23-.41*stroke;
          outgoingLight+=vec3(.107,.086,.052)*smoothstep(.22,.72,stroke);
          float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float facing=dot(normal,mat3(viewMatrix)*sunlight);
          outgoingLight=mix(outgoingLight,mix(vec3(.031,.009,.019),vec3(1.,.833,.56),smoothstep(-.12,.68,facing)),smoothstep(.63,1.,edge)*.91);
          #include <opaque_fragment>
        `,
          )
      }
    }
    paint.transparent = true
    paint.alphaTest = 0.001
    mesh.material = paint
    const { x, z } = g.getWorldPosition(new T.Vector3())
    obstacles.push({ paint, x, z, w, d, margin })
  }
  const lobbyProps: ((staged: boolean, portrait: boolean) => void)[] = []
  const featured = new Set<string>()
  for (const [kind, x, z, w, d] of props) {
    const g = group(scene, x, 0, z)
    shade(g, 0, 0, w * 2, d * 2)
    if (kind === 'auto') {
      shade(g, 0, 1.31, 0.741, 0.81)
      for (const side of [-1, 1]) shade(g, side * 0.904, -1.04, 0.721, 0.81)
    }
    if (kind === 'cart') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) shade(g, sx * 1.026, sz * 0.784, 0.861, 0.619)
    }
    if (kind === 'bench') for (const sx of [-1, 1]) shade(g, sx * 1.34, 0, 0.746, 1.612)
    // Arrange the diorama for the title. Restore the exact simulation transforms on Play.
    const titleProp = (kind === 'auto' || kind === 'cart') && !featured.has(kind)
    if (titleProp) featured.add(kind)
    lobbyProps.push((staged, portrait) => {
      g.visible = !staged || kind === 'tree' || titleProp
      if (!g.visible) return
      g.position.set(x, 0, z)
      g.rotation.y = 0
      g.scale.setScalar(1)
      if (staged) {
        if (kind === 'auto') {
          g.position.set(-6.19, 0, 6.55)
          g.rotation.y = 1.431
          g.scale.setScalar(0.85)
        }
        if (kind === 'cart') {
          g.position.set(portrait ? 7 : 3.82, 0, -4.57)
          g.rotation.y = -0.286
        }
        if (kind === 'tree' && x > 0) {
          g.position.set(25, 0, -11)
          g.scale.setScalar(0.89)
        }
        if (kind === 'tree' && z > 0) {
          g.position.set(-5.725, 0, 3.055)
          g.scale.setScalar(0.942)
        }
      }
    })
    switch (kind) {
      case 'tree':
        treeRing(g, w)
        tree(g, 1.16)
        break
      case 'bench':
        bench(g)
        break
      case 'cart':
        cart(g)
        break
      case 'auto':
        auto(g)
        break
      case 'planter':
        pot(g, 0, 0, 0, 3.5)
        break
      case 'boxes':
        crate(g, -0.56, 0.52, 0)
        crate(g, 0.56, 0.52, 0)
        crate(g, 0.28, 1.56, 0.05)
        break
    }
    fadeable(g, w, d, kind === 'tree')
  }
  for (let i = 0; i < 4; i++) {
    const side = group(scenery)
    side.rotation.y = (i * Math.PI) / 2
    const halfWidth = i % 2 ? Z : X
    const edge = group(side, 0, 0, -(i % 2 ? X : Z) - 0.65)
    const houses = group(edge)
    for (let j = -2; j <= 2; j++) building(houses, j * 9.08, 9.03, i * 5 + j + 2)
    // Continue the street with two shorter corner houses so the shops
    // and windows stay at a familiar scale when the courtyard grows.
    for (const end of [-1, 1]) building(houses, end * 3 * 9.08, 9.03, 20 + 2 * i + Number(end > 0))
    // Leave the whole camera orbit clear, even with the player against the curb
    // looking straight back into the court. The angled row projects farther out.
    const setback = boom + (i === 0 ? 2.8 : 0)
    const utilities = group(edge)
    const street = (staged: boolean) => {
      const distance = staged ? 0 : setback
      houses.position.z = -distance
      houses.scale.set((halfWidth + distance + 3) / (3.5 * 9.08), 1, 1)
      utilities.position.z = staged ? 0 : -boom
      if (staged && i === 0) {
        houses.position.z = Z - 10.61
        houses.scale.set(0.879, 0.929, 1)
      }
    }
    street(false)
    lobbyProps.push(street)

    const curb = group(paving)
    curb.rotation.y = side.rotation.y
    curb.translateZ(edge.position.z)
    // The two long strips include the corners. The other pair ends flush
    // against them, so their top faces never overlap or flicker.
    function strip(color: string, start: number, end: number, height: number) {
      const span = halfWidth + (i % 2 ? start : end)
      box(curb, color, 0, height / 2, 0.65 - (start + end) / 2, 2 * span, height, end - start)
    }
    // The sidewalk starts behind the stripes. Sharing their front plane
    // makes the two materials fight for the same pixels as the camera moves.
    const curbFront = 0.36,
      curbDepth = 0.2,
      curbBack = curbFront + curbDepth,
      inner = 2.55,
      outer = boom + 0.25
    strip('#c4a087', curbBack, inner, 0.15)
    strip('#817580', inner, outer, 0.04)
    strip('#d8b094', outer, boom + 6, 0.15)
    const lane = 0.65 - (inner + outer) / 2
    for (let j = -halfWidth; j <= halfWidth; j += 3) box(curb, '#ffdc93', j, 0.046, lane, 1.46, 0.012, 0.105)
    const blocks = 2 * halfWidth + 1
    const width = (2 * (halfWidth + (i % 2 ? curbFront : curbBack))) / blocks
    const center = 0.65 - (curbFront + curbBack) / 2
    for (let j = -halfWidth; j <= halfWidth; j++)
      box(curb, j % 2 ? '#474253' : '#fff0cd', j * width, 0.085, center, width, 0.17, curbDepth)
    for (const x of i === 0 ? [-22, 21] : [-20, -6, 17]) {
      const t = group(edge, x, 0, -0.9)
      tree(t, 0.71 + rand() * 0.423, 31)
      scene.attach(t)
      // Keep the ice silhouette clear of the two far-corner canopies.
      if (t.position.x > 15 && t.position.z < -10)
        lobbyProps.push((staged) => {
          t.visible = !staged
        })
      // Account for the canopy when the camera passes just beside the trunk.
      fadeable(t, 3.5, 3.5, true)
    }
    for (const x of [-9, 9]) {
      cyl(utilities, '#64505a', x, 4, -0.19, 0.096, 8, 0.14)
      box(utilities, dark, x, 7.67, -0.17, 1.17, 0.12, 0.12)
    }
    const segments = Math.ceil((halfWidth + boom + 3) / 1.5)
    for (let j = -segments; j < segments; j++) {
      const h = (n: number) => 7.57 - 1.45 * Math.abs(Math.cos(n * 0.26))
      for (const offset of [0, 0.36])
        rod(utilities, dark, [j * 1.5, h(j) + offset, 0], [(j + 1) * 1.5, h(j + 1) + offset, 0], 0.024)
    }
    batch(utilities)
  }
  garland(park, -4, 14.6, 2.7, -0.18)
  garland(park, -8.6, 8.86, 3.33, 0.14)
  garland(park, 11, 10, 2.4, 0.24)
  batch(park).castShadow = false
  batch(paving)
  installSceneryPaint(scenery)
  const cutaway = installSceneryPaint(park, true)
  let wasStaged = false,
    wasPortrait = false
  return (active: boolean, camera: T.Camera, player: { x: number; z: number }, staged: boolean) => {
    const portrait = staged && camera instanceof T.PerspectiveCamera && camera.aspect < 1
    if (staged !== wasStaged || portrait !== wasPortrait) {
      // Tighten the shadow map around the title lineup, then restore full
      // court coverage for gameplay. This retains the shoelace and leaf edges.
      const span = staged ? 16 : courtSpan
      floor.scale.set(staged ? 37 / (2 * X + 3) : 1, staged ? 37 / (2 * Z + 3) : 1, 1)
      Object.assign(sun.shadow.camera, { left: -span, right: span, bottom: -span, top: span })
      sun.shadow.camera.updateProjectionMatrix()
      lobbyProps.forEach((move) => move(staged, portrait))
      wasPortrait = portrait
      wasStaged = staged
    }
    cutaway.value = active
    // Fade each foreground prop as one object, keeping its ground shadow as a cue.
    const dx = camera.position.x - player.x,
      dz = camera.position.z - player.z
    const length = Math.hypot(dx, dz) || 1
    obstacles.forEach(({ paint, x, z, w, d, margin }) => {
      if (!active) {
        paint.opacity = 1
        return
      }
      const along = ((x - player.x) * dx + (z - player.z) * dz) / length
      const side = Math.abs((x - player.x) * dz - (z - player.z) * dx) / length
      const width = (Math.abs(dz) * w + Math.abs(dx) * d) / (2 * length)
      const depth = (Math.abs(dx) * w + Math.abs(dz) * d) / (2 * length)
      const away = T.MathUtils.smoothstep(side, width + margin, width + margin + 0.75)
      const inFront = T.MathUtils.smoothstep(along, 0, 0.7)
      const pastCamera = T.MathUtils.smoothstep(along, length + depth + margin, length + depth + margin + 0.7)
      paint.opacity = 1 - inFront * (1 - away) * (1 - pastCamera)
    })
  }
}

// Only the overhead garlands can cross the camera arm. A depth cut on
// buildings would slice through the walls when looking along a sideline.
function installSceneryPaint(scenery: T.Group, cutaway = false) {
  const enabled = { value: false }
  const materials = new Map<T.Material, T.Material>()
  scenery.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const original = obj.material
    if (!materials.has(original)) {
      const copy = original.clone() as T.Material
      copy.customProgramCacheKey = () => (cutaway ? 'garlands' : 'street')
      copy.onBeforeCompile = (shader) => {
        if (cutaway) {
          shader.uniforms.cutaway = enabled
          shader.uniforms.armLength = { value: boom }
          shader.fragmentShader =
            'uniform bool cutaway; uniform float armLength;\n' +
            shader.fragmentShader.replace(
              '#include <clipping_planes_fragment>',
              `
          #include <clipping_planes_fragment>
          if (cutaway) {
            // Perspective depth in world units. Dither only the transition band.
            float depth = 1.0 / gl_FragCoord.w;
            float visibility = smoothstep(armLength+0.18, armLength+0.55, depth);
            if (visibility < 1.0) {
            float noise = fract(52.982 * fract(dot(floor(gl_FragCoord.xy),vec2(0.06711,0.005837))));
            if (visibility <= noise) discard;
            }
          }
        `,
            )
        }
        // Flat shop signs have no lit view-position varying.
        if (!(original instanceof T.MeshLambertMaterial)) return
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec3 ray=normalize(-vViewPosition)*mat3(viewMatrix);
          float d=distance(ray,normalize(vec3(.758,.379,-1.)));
          float haze=exp(-d*d*17.)*smoothstep(5.,25.,length(vViewPosition));
          outgoingLight+=vec3(1.,.665,.374)*haze*.48;
          #include <opaque_fragment>
        `,
        )
      }
      materials.set(original, copy)
    }
    obj.material = materials.get(original)
  })
  return enabled
}
