import * as T from 'three'
import { batch, paint, surface } from './art.ts'

// World-space afternoon light. The cut edges and the cast shadows rotate
// together when the player turns around.
export const sunlight = new T.Vector3(21, 23, -18).normalize()

// Pigment, paper showing through, and a second layer of crosshatching.
// Store these as masks, not RGB colour, so they can respond to the light.
function pencilStrokes() {
  let seed = 9862
  function next() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const tex = surface(512, 512, (c) => {
    c.fillStyle = 'black'
    c.fillRect(0, 0, 512, 512)
    c.lineCap = 'round'
    c.globalCompositeOperation = 'lighter'
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < 510; i++) {
        const x = next() * 680 - 100,
          y = next() * 690 - 70
        const dx = 23 + next() * 115,
          dy = dx * (pass === 2 ? 0.52 + next() * 0.6 : -0.62 - next() * 0.53)
        const lean = next() * 9 - 4.5
        for (let j = 0; j < 4; j++) {
          c.strokeStyle = ['#ff0000', '#00ff00', '#0000ff'][pass]
          c.globalAlpha = 0.085 + next() * 0.34
          c.lineWidth = 0.53 + next() * 1.835
          const off = j * (2.5 + next())
          c.beginPath()
          c.moveTo(x + next() * 12, y + off)
          c.quadraticCurveTo(x + dx * 0.45, y + dy * 0.45 + lean + off, x + dx, y + dy + off + next() * 3)
          c.stroke()
        }
      }
    }
  })
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.NoColorSpace
  return tex
}
const pigment = paint.clone()
pigment.map = pencilStrokes()
pigment.onBeforeCompile = (s) => {
  s.uniforms.sunlight = { value: sunlight }
  s.fragmentShader =
    'uniform vec3 sunlight;\n' +
    s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
    vec3 strokes=texture2D(map,vMapUv).rgb;
  `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
    vec3 sun=mat3(viewMatrix)*sunlight;
    float side=dot(normal,sun);
    float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float shade=1.-smoothstep(-.55,.45,side);
    float wax=smoothstep(.18,.66,strokes.g);
    float grain=strokes.r+.66*strokes.b*shade;
    outgoingLight *= (1.305-.68*grain);
    outgoingLight += wax * (vec3(.115,.092,.075)+.19*diffuseColor.rgb);
    // Thin reflected line and the broader golden rim on the lit edge.
    float rim=smoothstep(.34,.95,edge)*smoothstep(-.28,.67,side);
    outgoingLight+=vec3(1.,.59,.22)*rim*(.69+.65*wax);
    outgoingLight=mix(outgoingLight,vec3(1.,.91,.74),smoothstep(.78,.99,edge)*smoothstep(-.11,.5,side));
    #include <opaque_fragment>
  `,
      )
}

// Draw the reverse faces of the same articulated geometry as a pen line.
// Expand only across the image plane, leaving painted details unobstructed.
const contour = new T.ShaderMaterial({
  side: T.BackSide,
  uniforms: { sunlight: { value: sunlight } },
  vertexShader: `
    uniform vec3 sunlight;
    varying float backlit;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      vec3 n=normalize(normalMatrix*normal);
      float pressure=.94+.15*sin(38.*position.y+16.*position.x)+.08*cos(47.*position.z);
      float width=clamp(-v.z*.00123,.006,.011);
      v.xy+=n.xy*width*pressure;
      v.z-=.003;
      backlit=dot(n,mat3(viewMatrix)*sunlight);
      gl_Position=projectionMatrix*v;
    }`,
  fragmentShader: `
    varying float backlit;
    void main(){
      vec3 ink=mix(vec3(.034,.009,.012),vec3(1.,.84,.61),smoothstep(.43,.78,backlit));
      gl_FragColor=vec4(ink,1.);
      #include <colorspace_fragment>
    }`,
})
export function ink(part: T.Group, scale = 0.81) {
  const m = batch(part, scale)
  m.material = pigment
  const outline = new T.Mesh(m.geometry, contour)
  m.add(outline)
}

// The glints are drawn in triangle coordinates. They stay on the ice as
// the camera moves, with thin, broken ridges across the transparent centre.
export const iceSurface = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { sunlight: { value: sunlight }, fibre: { value: paint.map } },
  vertexShader: `
    varying vec3 bary;
    varying vec3 lightNormal;
    varying vec3 eye;
    varying vec3 point;
    void main(){
      int corner=gl_VertexID%3;
      bary=vec3(corner==0?1.:0.,corner==1?1.:0.,corner==2?1.:0.);
      vec4 v=modelViewMatrix*vec4(position,1.);
      eye=-v.xyz;
      point=position;
      lightNormal=normalMatrix*normal;
      gl_Position=projectionMatrix*v;
    }`,
  fragmentShader: `
    uniform vec3 sunlight;
    uniform sampler2D fibre;
    varying vec3 bary;
    varying vec3 lightNormal;
    varying vec3 eye;
    varying vec3 point;
    void main(){
      vec3 n=normalize(lightNormal);
      float edge=1.-max(0.,dot(n,normalize(eye)));
      float glint=max(0.,dot(n,mat3(viewMatrix)*sunlight));
      float wax=1.-texture2D(fibre,point.xy*1.15+point.z*.76).g;
      vec3 line=bary/max(vec3(.0001),fwidth(bary));
      float d=min(line.x,min(line.y,line.z));
      float strongest=max(bary.x,max(bary.y,bary.z));
      float tip=smoothstep(.77,1.,strongest);
      float bevel=1.-smoothstep(0.,.7+edge*2.7+tip*2.6,d);
      float highlight=pow(edge,1.75)+.32*glint+.35*tip;
      // Reserve the near-facing region for expressions and shirt graphics.
      float centre=1.-smoothstep(.08,.38,edge);
      float vein=bevel*(.44+.96*edge+.52*tip)*(1.-.88*centre);
      vec3 color=mix(vec3(.04,.49,.86),vec3(.88,1.,1.),highlight+wax);
      color+=vec3(.82,.59,.46)*(vein+.38*tip);
      float opacity=.107+.75*highlight+vein+.196*wax;
      gl_FragColor=vec4(color,clamp(opacity,.08,.98));
      #include <colorspace_fragment>
    }`,
})
export const icePool = surface(192, 192, (c) => {
  const gradient = c.createRadialGradient(96, 96, 0, 96, 96, 96)
  gradient.addColorStop(0, '#71cffa61')
  gradient.addColorStop(0.5, '#48c4fff3')
  gradient.addColorStop(0.64, '#cbfcffa8')
  gradient.addColorStop(1, '#88ecff00')
  c.fillStyle = gradient
  c.fillRect(0, 0, 192, 192)
})
