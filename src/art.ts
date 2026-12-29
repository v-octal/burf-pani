import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Parent = T.Object3D
export function group(parent: Parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
const cube = new T.BoxGeometry(),
  ball = new T.SphereGeometry(1, 12, 8)
const mats = new Map<string, T.MeshLambertMaterial>()
export function mesh(p: Parent, geo: T.BufferGeometry, c: string, x: number, y: number, z: number) {
  if (!mats.has(c)) mats.set(c, new T.MeshLambertMaterial({ color: c, flatShading: false }))
  const m = new T.Mesh(geo, mats.get(c))
  m.position.set(x, y, z)
  p.add(m)
  m.castShadow = m.receiveShadow = true
  return m
}
export function box(
  p: Parent,
  c: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const m = mesh(p, r ? new RoundedBoxGeometry(w, h, d, 2, r) : cube, c, x, y, z)
  if (!r) m.scale.set(w, h, d)
  return m
}
export function blob(p: Parent, c: string, x: number, y: number, z: number, w: number, h = w, d = w) {
  const m = mesh(p, ball, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
export function cyl(
  p: Parent,
  c: string,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  b = r,
  n = 12,
) {
  return mesh(p, new T.CylinderGeometry(r, b, h, n), c, x, y, z)
}
export function rod(p: Parent, c: string, a: number[], b: number[], r: number) {
  const v = new T.Vector3().fromArray(a),
    u = new T.Vector3().fromArray(b)
  const mid = v.clone().lerp(u, 0.5)
  const m = cyl(p, c, mid.x, mid.y, mid.z, r, u.distanceTo(v), r, 6)
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), u.sub(v).normalize())
  return m
}
// A tile of uneven pencil hatching on fibrous stock. Use one map across batches
// so a whole building or an articulated limb can still be drawn in one call.
function pencil() {
  let state = 823
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const tex = surface(512, 512, (c) => {
    c.fillStyle = '#fdf9f3'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 5100; i++) {
      const x = next() * 600 - 80,
        y = next() * 610 - 20,
        length = next() * 68 + 10
      c.strokeStyle = i % 3 ? '#fffdfacc' : '#612f1c5a'
      c.lineWidth = 0.5 + next() * 2.4
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + length, y - length * (0.63 + next() * 0.35))
      c.stroke()
    }
    for (let i = 0; i < 70; i++) {
      const x = next() * 510,
        y = next() * 510
      c.fillStyle = i % 3 ? '#66412410' : '#fffefb38'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + next() * 160, y - next() * 150)
      c.lineTo(x + next() * 110, y + next() * 70)
      c.fill()
    }
    const pic = c.getImageData(0, 0, 512, 512)
    for (let i = 0; i < pic.data.length; i += 4) {
      const v = (next() + next() - 1) * 52
      for (let j = i; j < i + 3; j++) pic.data[j] += v
    }
    c.putImageData(pic, 0, 0)
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
export const paint = new T.MeshLambertMaterial({ vertexColors: true, flatShading: false, map: pencil() })
// Collapse rigid pieces into one draw call. Keep textures and animated groups separate.
export function batch(p: T.Group, paperScale = 3) {
  p.updateWorldMatrix(true, true)
  const inv = p.matrixWorld.clone().invert()
  const list: T.BufferGeometry[] = [],
    remove: T.Mesh[] = []
  p.traverse((m) => {
    if (
      !(m instanceof T.Mesh) ||
      !m.material.isMeshLambertMaterial ||
      m.material.map ||
      m.material.vertexColors
    )
      return
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    const localUV = g.userData.keepUV ? g.attributes.uv : undefined
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld))
    const n = g.attributes.position.count,
      colors = new Float32Array(n * 3)
    const uv = new Float32Array(n * 2)
    const pos = g.attributes.position,
      norm = g.attributes.normal
    // Project per triangle so the hatching follows a curved surface without smearing.
    let xFace = false,
      yFace = false
    for (let i = 0; i < n; i++) {
      m.material.color.toArray(colors, i * 3)
      if (localUV) {
        uv[2 * i] = localUV.getX(i)
        uv[2 * i + 1] = localUV.getY(i)
        continue
      }
      if (i % 3 === 0) {
        const nx = Math.abs(norm.getX(i) + norm.getX(i + 1) + norm.getX(i + 2)),
          ny = Math.abs(norm.getY(i) + norm.getY(i + 1) + norm.getY(i + 2)),
          nz = Math.abs(norm.getZ(i) + norm.getZ(i + 1) + norm.getZ(i + 2))
        xFace = nx > ny && nx > nz
        yFace = ny > nx && ny > nz
      }
      uv[2 * i] = (xFace ? pos.getZ(i) : pos.getX(i)) / paperScale
      uv[2 * i + 1] = (yFace ? pos.getZ(i) : pos.getY(i)) / paperScale
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    list.push(g)
    remove.push(m)
  })
  remove.forEach((m) => m.removeFromParent())
  const m = new T.Mesh(mergeGeometries(list), paint)
  m.castShadow = m.receiveShadow = true
  p.add(m)
  return m
}
export function surface(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const can = document.createElement('canvas')
  can.width = w
  can.height = h
  draw(can.getContext('2d')!)
  const t = new T.CanvasTexture(can)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function panel(g: Parent, x: number, y: number, z: number, w: number, h: number, texture: T.Texture) {
  const m = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map: texture, transparent: true }),
  )
  m.position.set(x, y, z)
  g.add(m)
  return m
}
export function sign(
  g: Parent,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  label: string,
  bg: string,
  fg = '#ffefbe',
) {
  return panel(
    g,
    x,
    y,
    z,
    w,
    h,
    surface(512, 128, (c) => {
      c.fillStyle = bg
      c.fillRect(0, 0, 512, 128)
      c.fillStyle = c.strokeStyle = fg
      c.lineWidth = 4
      c.strokeRect(7, 7, 498, 114)
      c.font = '76px "Permanent Marker", sans-serif'
      c.textAlign = 'center'
      c.fillText(label, 256, 94, 465)
    }),
  )
}
let seed = 3241
export function rand() {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}

// Rings are listed ankle to shoulder, or hem to neck. Each profile can be
// flattened in depth to form a garment, shoe or the brim of a cap.
export function profile(
  g: Parent,
  color: string,
  x: number,
  y: number,
  z: number,
  rings: number[][],
  depth = 1,
  n = 16,
) {
  const geo = new T.LatheGeometry(
    rings.map(([h, r]) => new T.Vector2(r, h)),
    n,
  )
  const m = mesh(g, geo, color, x, y, z)
  m.scale.z = depth
  return m
}

// A bent taper for curls, stems and branches. Transport the cross-section
// along the curve so it can turn through vertical without twisting.
export function taper(g: Parent, color: string, points: number[][], widths: number[], sides = 7) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  const steps = widths.length - 1
  const frames = path.computeFrenetFrames(steps, false)
  const verts: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= steps; i++) {
    const center = path.getPointAt(i / steps)
    for (let j = 0; j < sides; j++) {
      const a = (2 * Math.PI * j) / sides
      const v = center
        .clone()
        .addScaledVector(frames.normals[i], widths[i] * Math.cos(a))
        .addScaledVector(frames.binormals[i], widths[i] * Math.sin(a))
      verts.push(v.x, v.y, v.z)
      const k = i * sides + j,
        l = i * sides + ((j + 1) % sides)
      if (i < steps) indices.push(k, l, k + sides, l, l + sides, k + sides)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return mesh(g, geometry, color, 0, 0, 0)
}
