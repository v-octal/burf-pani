import * as T from 'three'
import { box, blob, cyl, group, rod, surface, type Parent } from './art.ts'

// A few reusable washes over the plaster. The shadow below each projecting
// sill and eave is painted onto the wall, so it survives in indirect light.
const washMaps = new Map<string, T.Texture>()
function limewash(balcony: boolean, ground: boolean, variant: number) {
  const key = [balcony, ground, variant].join()
  const cached = washMaps.get(key)
  if (cached) return cached
  let seed = 3781 + variant * 127
  const roll = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  const tex = surface(768, 280, (c) => {
    c.fillStyle = '#fff9f6'
    c.fillRect(0, 0, 768, 280)
    function wash(x: number, y: number, w: number, h: number, color: string) {
      const v = c.createLinearGradient(0, y, 0, y + h)
      v.addColorStop(0, color)
      v.addColorStop(1, 'transparent')
      c.fillStyle = v
      c.fillRect(x, y, w, h)
    }
    for (let i = 0; i < 1800; i++) {
      const x = roll() * 864 - 48,
        y = roll() * 328 - 24
      const r = roll() ** 4 * 68 + 2
      c.fillStyle = i % 3 ? '#50234a09' : '#faf2c838'
      c.beginPath()
      for (let j = 0; j < 7; j++) {
        const a = j * 0.898
        c.lineTo(x + Math.cos(a) * r * (0.5 + roll()), y + Math.sin(a) * r * (0.5 + roll()))
      }
      c.fill()
    }
    for (let i = 0; i < 48; i++) {
      let x = roll() * 768,
        y = roll() * 280
      c.strokeStyle = i % 3 ? '#53293a38' : '#fff9db9b'
      c.lineWidth = 0.35 + roll()
      c.beginPath()
      for (let j = 0; j < 10; j++) {
        c.lineTo(x, y)
        x += roll() * 9 - 3
        y += roll() * 8
      }
      c.stroke()
    }
    for (let i = 0; i < 5; i++) {
      const x = 7 + i * 189 + variant * 2
      c.fillStyle = '#56203820'
      c.fillRect(x, 0, 1.4, 280)
      c.fillStyle = '#fffcee72'
      c.fillRect(x + 2, 0, 1.1, 280)
    }
    wash(0, 0, 768, balcony ? 115 : 56, balcony ? '#35253fa6' : '#46234464')
    wash(0, 280, 768, -42, '#42173852')
    const rim = c.createLinearGradient(0, 0, 768, 0)
    rim.addColorStop(0, '#48234594')
    rim.addColorStop(0.08, '#5122450b')
    rim.addColorStop(0.81, '#39194300')
    rim.addColorStop(1, '#3a1b3859')
    c.fillStyle = rim
    c.fillRect(0, 0, 768, 280)
    for (const x of [146, 384, 622]) {
      const y = ground ? 42 : 65,
        w = ground ? 103 : 89
      c.fillStyle = '#31192e47'
      c.beginPath()
      c.moveTo(x - w, y - 8)
      c.lineTo(x + w, y - 8)
      c.lineTo(x + w - 28, y + 36)
      c.lineTo(x - w - 24, y + 36)
      c.fill()
      wash(x - w - 25, y + 35, 2 * w, 23, '#42193530')
      if (!ground) wash(x - 85, 232, 163, 29, '#2c132a80')
    }
    const pic = c.getImageData(0, 0, 768, 280)
    for (let i = 0; i < pic.data.length; i += 4) {
      const n = (roll() + roll() - 1) * 47
      for (let j = 0; j < 3; j++) pic.data[i + j] += n
    }
    c.putImageData(pic, 0, 0)
  })
  washMaps.set(key, tex)
  return tex
}
export function facade(p: Parent, w: number, f: number, wall: string, overhang: boolean, id: number) {
  const plaster = new T.Mesh(
    new T.PlaneGeometry(w, 3.25),
    new T.MeshLambertMaterial({
      color: wall,
      map: limewash(overhang, f === 0, (f + id) % 2),
    }),
  )
  plaster.receiveShadow = true
  plaster.position.set(0, f * 3.25 + 1.625, 0.014)
  p.add(plaster)
}
const walnut = '#63362d',
  ochre = '#d5a577',
  glaze = ['#233042', '#354355', '#342838', '#3a4f5e']
export function casement(p: Parent, x: number, y: number, id: number, awning: boolean, door = false) {
  const g = group(p, x, y, 0)
  const tall = door ? 2.48 : 1.854,
    span = door ? 1.736 : 1.533
  const frame = id % 4 === 2 ? '#6b846f' : '#af7956'
  const trim = ['#ffd498', '#f8c9a9', '#e1aaaa', '#ffe2af'][id % 4]
  // Light outer edges and dark inner returns around the recess.
  box(g, '#382437', 0, 0, 0.045, span + 0.25, tall + 0.225, 0.051)
  for (const k of [-1, 1]) {
    box(g, k < 0 ? '#985546' : '#cf956a', k * (span / 2 + 0.047), 0, 0.174, 0.125, tall + 0.19, 0.296)
    box(g, trim, k * (span / 2 + 0.075), 0, 0.328, 0.123, tall + 0.19, 0.041)
    box(g, frame, k * (span / 2 - 0.043), 0, 0.166, 0.068, tall, 0.113)
    box(g, k === 1 ? trim : walnut, 0, k * (tall / 2 + 0.046), 0.164, span + 0.28, 0.118, 0.344)
  }
  if (door) {
    for (const k of [-1, 1]) {
      const cx = span * 0.25 * k
      box(g, walnut, cx, 0, 0.093, span * 0.48, tall - 0.035, 0.079)
      for (let j = 0; j < 2; j++) {
        const cy = j * 1.033 - 0.517
        box(g, '#ab6943', cx, cy, 0.147, 0.671, 0.911, 0.044)
        box(g, '#573035', cx, cy, 0.172, 0.574, 0.808, 0.033)
        box(g, '#905130', cx, cy - 0.019, 0.196, 0.498, 0.75, 0.03)
      }
      blob(g, '#ffc355', k * 0.115, 0.02, 0.225, 0.052)
    }
  } else {
    for (const k of [-1, 1]) {
      const cx = span * 0.244 * k
      box(g, glaze[(id + (k > 0 ? 1 : 0)) % 4], cx, 0, 0.094, span * 0.462, tall - 0.044, 0.038)
      box(g, '#252132', cx, tall * 0.375, 0.122, span * 0.454, 0.368, 0.027)
      if (id % 3 === 0) {
        for (let j = 0; j < 3; j++) {
          box(
            g,
            j === 1 ? '#bb735c' : '#eeac7b',
            k * (0.66 - j * 0.074),
            -0.216,
            0.143,
            0.082,
            1.328,
            0.038,
          ).rotation.z = -k * 0.093
        }
      } else {
        for (const t of [0, 0.084])
          box(g, '#687485', cx + t, 0.014, 0.128, 0.017, 0.617, 0.013).rotation.z = -0.456
      }
    }
    box(g, ochre, 0, 0, 0.195, 0.062, tall, 0.076)
    box(g, frame, 0, tall * 0.233, 0.211, span, 0.068, 0.08)
    box(g, '#7e443a', 0, -tall * 0.5 - 0.065, 0.239, span + 0.317, 0.138, 0.578)
    box(g, trim, 0, -tall * 0.5 + 0.012, 0.267, span + 0.396, 0.088, 0.644)
    if (id % 4 === 2) {
      for (const k of [-1, 1]) {
        const shutter = group(g, k * (span / 2 + 0.13), 0.022, 0.35)
        shutter.rotation.y = -k * 0.49
        box(shutter, '#497269', k * 0.21, 0, 0, 0.421, tall, 0.063)
        for (let i = -4; i <= 4; i++)
          box(shutter, '#749389', k * 0.21, i * 0.18, 0.052, 0.369, 0.094, 0.058).rotation.x = 0.23
      }
    }
  }
  if (awning) {
    const hood = group(g, 0, tall / 2 + 0.194, 0.392)
    hood.rotation.x = 0.349
    box(hood, '#824135', 0, -0.068, -0.02, 2.114, 0.081, 0.922)
    for (let j = -4; j <= 4; j++) {
      const col = ['#c45649', '#e46b57', '#cf5d48'][(id + j + 6) % 3]
      box(hood, col, j * 0.241, 0, 0, 0.236, 0.102, 0.975)
      box(hood, '#f89e73', j * 0.241, 0.018, 0.486, 0.226, 0.035, 0.042)
    }
  }
}
export function tiledRoof(g: Parent, y: number) {
  // Four overlapping rows give the eave a scalloped terracotta edge.
  const roof = group(g, 0, y + 0.927, -0.261)
  roof.rotation.x = 0.361
  box(roof, '#733a34', 0, -0.084, 0, 9.424, 0.135, 2.565)
  for (let j = 0; j < 4; j++) {
    const z = 0.961 - j * 0.631
    box(roof, '#c75441', 0, j * 0.039, z, 9.51, 0.068, 0.677)
    for (let i = -12; i <= 12; i++) {
      const c = ['#cd503c', '#f3825b', '#e36c55', '#ef8d64'][(i + 16 + 3 * j) % 4]
      cyl(roof, c, i * 0.382, 0.037 + j * 0.039, z, 0.093, 0.688, 0.093, 6).rotation.x = Math.PI / 2
    }
  }
}

// Cloth falls away from the line in uneven pleats. Draw the pattern before
// draping so the grid, border and little block prints bend with the fabric.
export function laundry(g: Parent, variant: number) {
  const len = variant === 6 ? 2.033 : variant === 4 ? 1.306 : 1.638
  const width = variant === 4 ? 1.095 : 1.434
  const print = surface(192, 224, (c) => {
    c.fillStyle = variant === 4 ? '#ffbb11' : variant === 6 ? '#f44135' : '#fff4e6'
    c.fillRect(0, 0, 192, 224)
    c.lineWidth = 3
    if (variant === 8) {
      c.strokeStyle = '#6280be'
      for (let j = -1; j < 10; j++) {
        c.strokeRect(0, j * 28 + 8, 192, 22)
        c.strokeRect(j * 24 + 6, 0, 18, 224)
      }
    } else {
      c.fillStyle = '#ffe8cd'
      for (const y of [5, 13, 209, 217]) c.fillRect(0, y, 192, 2)
      if (variant === 6) {
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 6; j++) {
            c.save()
            c.translate(i * 36 + 6 + (j % 2) * 16, j * 33 + 29)
            c.rotate(-0.75)
            c.fillRect(-2, -2, 6, 6)
            for (let k = 0; k < 4; k++) {
              c.fillRect(-1, 6, 4, 5)
              c.rotate(Math.PI / 2)
            }
            c.restore()
          }
      }
    }
    for (let j = 0; j < 290; j++) {
      c.fillStyle = j % 2 ? '#ffeedb18' : '#51132715'
      c.fillRect(j * 0.67, 0, 1.45, 224)
    }
  })
  const geometry = new T.PlaneGeometry(width, len, 20, 8)
  const { position, uv } = geometry.attributes
  for (let k = 0; k < position.count; k++) {
    const u = uv.getX(k),
      v = 1 - uv.getY(k)
    const a = u * 18 + v * 1.7 + variant
    position.setXYZ(
      k,
      position.getX(k) * (1 + 0.08 * v) - 0.13 * v * v,
      -v * len + 0.043 * v * Math.sin(a),
      (0.026 + 0.095 * v) * Math.cos(a) + 0.21 * v * v,
    )
  }
  geometry.computeVertexNormals()
  const cloth = new T.Mesh(geometry, new T.MeshLambertMaterial({ map: print, side: T.DoubleSide }))
  g.add(cloth)
  for (const k of [-1, 1])
    box(g, '#bc7135', k * (width * 0.44), 0, 0.029, 0.053, 0.178, 0.065).rotation.z = k * 0.119
}
