import * as T from 'three'
import { surface } from './art.ts'
import { sunlight } from './illustration.ts'

// Keep the strokes on the individual sheet as it folds and turns.
export function foldedLeaf() {
  const verts = [
    0.03, 0.61, 0, -0.254, 0.383, 0.027, -0.393, 0.092, 0.048, -0.352, -0.153, 0.006, -0.2, -0.351, 0.043,
    -0.046, -0.652, 0.18, 0.21, -0.367, 0.063, 0.37, -0.139, 0.041, 0.341, 0.156, -0.053, 0.24, 0.361, -0.022,
    0, 0.22, 0.128, 0, -0.112, 0.195, 0, -0.362, 0.174,
  ]
  const faces = [
    0, 1, 10, 1, 2, 10, 2, 11, 10, 2, 3, 11, 3, 4, 11, 4, 12, 11, 4, 5, 12, 5, 6, 12, 6, 7, 12, 7, 11, 12, 7,
    8, 11, 8, 10, 11, 8, 9, 10, 9, 0, 10,
  ]
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  const indices = []
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2]
    indices.push(a, b, c, a, c, b)
  }
  g.setIndex(indices)
  const sheet = g.toNonIndexed()
  sheet.computeVertexNormals()
  const p = sheet.attributes.position,
    coords = []
  for (let i = 0; i < p.count; i++) coords.push(0.5 + p.getX(i) * 1.204, 0.5 + p.getY(i) * 0.746)
  sheet.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  sheet.userData.keepUV = true
  return sheet
}

let seed = 1234
const roll = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
const brush = surface(512, 512, (c) => {
  c.fillStyle = '#c8c8c8'
  c.fillRect(0, 0, 512, 512)
  c.lineCap = 'round'
  // Long split fibres in the bark, broken up by short, pale marks.
  for (let i = 0; i < 1050; i++) {
    const x = roll() * 554 - 21,
      y = roll() * 690 - 176,
      len = 26 + roll() * 227
    c.beginPath()
    c.moveTo(x, y)
    c.bezierCurveTo(
      x + 22 * roll() - 6,
      y + len * 0.34,
      x - 18 * roll(),
      y + len * 0.63,
      x + 12 * roll() - 6,
      y + len,
    )
    c.lineWidth = 1 + roll() ** 3 * 16
    c.strokeStyle = i % 3 ? '#fffcf73c' : '#2812228c'
    c.stroke()
  }
  for (let i = 0; i < 2400; i++) {
    const x = roll() * 512,
      y = roll() * 512
    c.fillStyle = i % 2 ? '#180f1742' : '#ffecaa52'
    c.fillRect(x, y, 1 + roll() * 2, 1 + roll() * 18)
  }
})
brush.wrapS = brush.wrapT = T.RepeatWrapping
const vein = surface(256, 256, (c) => {
  const fill = c.createLinearGradient(0, 0, 0, 256)
  fill.addColorStop(0, '#c1a779')
  fill.addColorStop(0.25, '#efdeac')
  fill.addColorStop(0.87, '#fffacc')
  fill.addColorStop(1, '#fffde0')
  c.fillStyle = fill
  c.fillRect(0, 0, 256, 256)
  c.lineCap = 'round'
  for (let i = 0; i < 4300; i++) {
    const x = roll() * 282,
      y = roll() * 292 - 16
    c.strokeStyle = i % 3 ? '#ffffff79' : '#52341255'
    c.lineWidth = 0.42 + roll() * 1.75
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - 26 * roll(), y + 34 * roll())
    c.stroke()
  }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      c.beginPath()
      c.moveTo(128, 33 + i * 32)
      c.quadraticCurveTo(128 + 43 * k, 60 + i * 32, 128 + 101 * k, 70 + i * 32)
      c.strokeStyle = '#69442485'
      c.lineWidth = 2.2
      c.stroke()
      c.translate(0, 2)
      c.strokeStyle = '#fffbc9e2'
      c.lineWidth = 1.31
      c.stroke()
      c.translate(0, -2)
    }
  }
  c.strokeStyle = '#75561d'
  c.lineWidth = 3.12
  c.stroke(new Path2D('M132 4 Q122 105 130 251'))
  c.strokeStyle = '#fff6a2'
  c.lineWidth = 3.49
  c.stroke(new Path2D('M129 4 Q119 105 127 251'))
})
export function treePaint(paint: T.MeshLambertMaterial) {
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.sunlight = { value: sunlight }
    shader.uniforms.veins = { value: vein }
    shader.uniforms.bark = { value: brush }
    shader.fragmentShader =
      `uniform vec3 sunlight;
      uniform sampler2D veins;
      uniform sampler2D bark;
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      // The midrib runs along each leaf's own UVs. Bark follows the trunk.
      bool foliage=vColor.g>vColor.b*1.5 && vColor.g>vColor.r*.57;
      bool timber=!foliage && vColor.g<.18 && vColor.r>.035;
      vec3 stock=texture2D(map,vMapUv).rgb;
      if(foliage)stock=texture2D(veins,vMapUv).rgb;
      if(timber)stock=texture2D(bark,vMapUv*vec2(3.,1.3)).rgb;
      diffuseColor.rgb*=stock;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 sun=mat3(viewMatrix)*sunlight;
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float light=dot(normal,sun);
      if(foliage){
        float transmission=max(0.,-light);
        outgoingLight+=diffuseColor.rgb*vec3(1.09,1.14,.75)*(.12+transmission*.85);
        outgoingLight+=vec3(.98,.79,.31)*pow(1.-min(1.,facing),5.)*smoothstep(.24,.9,abs(light));
      }else if(timber){
        outgoingLight*=1.26;
        outgoingLight+=stock*vec3(.16,.061,.023)*smoothstep(.02,.91,light);
      }
      #include <opaque_fragment>
    `,
        )
  }
}
