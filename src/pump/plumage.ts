import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Mesh, Node, V, pi } from '../graphics'

export type Shape = 'carrier' | 'crown' | 'skimmer' | 'husk'
const { sin, cos } = Math
// Bony rays, overlapping scales and thin membranes. UV.x follows the growth
// rings of each ray, UV.y identifies the material and its position on the arc.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform float time,flare,bite;
varying vec2 tex;
varying vec3 pt,n;
void main(){
  vec3 p=position;
  tex=uv;
  float u=fract(uv.y);
  float blade=step(1.,uv.y)*(1.-step(2.,uv.y));
  float bend=u*u*(.05*sin(time*3.8+position.y*4.+position.x)+flare*.18);
  p.x+=sign(p.x)*(bend+blade*u*(.57*flare-.44*bite));
  p.y+=u*(bend+blade*(.65*flare-.22*bite));
  p.z-=u*(.44*flare+blade*1.14*bite);
  if(uv.y>=3.){
    float phase=position.y*2.35+time*2.2-position.z*3.;
    p.x+=.038*u*sin(u*12.+position.y*4.+time*1.7);
    p.x+=u*u*(.075*sin(phase)+.09*sign(position.x)*flare);
    p.y+=u*u*(.156*sin(phase-.48)+.047*sin(phase*2.05));
    p.z+=u*.128*cos(phase);
  }
  n=normalize(mat3(world)*normal);
  pt=(world*vec4(p,1.)).xyz;
  gl_Position=worldViewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
varying vec2 tex;
varying vec3 pt,n;
uniform vec3 eye;
uniform float flare;
void main(){
 vec3 v=normalize(eye-pt);
 vec3 N=normalize(n); if(dot(N,v)<0.)N=-N;
 float t=fract(tex.y),a=6.283185*tex.x;
 float ridges=.5+.5*sin(a*8.+t*4.+1.4*sin(26.*t));
 float ring=.5+.5*cos(83.*t+1.4*cos(3.*a)+sin(14.*t));
 float rim=pow(1.-clamp(dot(N,v),0.,1.),2.);
 vec3 l=normalize(vec3(-.55,.76,-.41));
 vec3 k=normalize(vec3(.67,.31,.75));
 vec3 col=mix(vec3(.032,.027,.044),vec3(.109,.16,.185),ridges*.38+.33*t);
 if(tex.y>=1.&&tex.y<2.)col=mix(col,vec3(.72,.53,.31),smoothstep(.43,.96,t)*(.68+.32*ridges));
 if(tex.y>=2.&&tex.y<3.)col=mix(vec3(.133,.026,.018),vec3(.67,.227,.092),ridges*.15+.62*t);
 col*=.84+.16*ring;
 col*=.24+max(dot(N,l),0.)*vec3(1.18,.75,.59)+max(dot(N,k),0.)*vec3(.48,1.,1.36);
 col+=vec3(.28,.53,.65)*pow(max(0.,dot(N,normalize(k+v))),22.)*(.3+.45*ring);
 col+=vec3(.67,.34,.155)*pow(max(0.,dot(N,normalize(l+v))),37.)*(.21+.55*ridges);
 col+=vec3(.064,.13,.144)*rim;
 col*=smoothstep(0.,.38,t)*.66+.34;
 if(tex.y>=2.&&tex.y<3.)col+=vec3(.97,.17,.04)*(.14+.83*flare)*sin(t*3.14);
 if(tex.y>=3.){
   col*=vec3(.64,.73,.8);
   col+=vec3(.37,.124,.052)*pow(max(0.,dot(N,l)),2.)*(.2+.48*ring);
   col+=vec3(.3,.53,.53)*pow(max(0.,dot(N,normalize(k+v))),11.)*(.22+.78*ring);
   col+=vec3(.39,.2,.103)*smoothstep(.83,1.,t);
 }
 gl_FragColor=vec4(mix(col,vec3(.021,.055,.068),.76*smoothstep(6.,25.,distance(pt,eye))),1.);
}`

export function plumage(body: Node, shape: Shape) {
  const scene = body.getScene()
  const mesh = new Mesh(shape + '-carina', scene)
  mesh.parent = body
  mesh.isPickable = false
  const mat = new ShaderMaterial(
    'chitin',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: ['world', 'worldViewProjection', 'eye', 'time', 'flare', 'bite']
    }
  )
  mesh.material = mat
  mat.backFaceCulling = false
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  function ray(a: V, b: V, c: V, d: V, width: number, depth: number, kind = 0) {
    const rows = kind === 3 ? 23 : kind === 1 ? 21 : 12,
      sides = kind === 3 ? 6 : 12
    const arc = (u: number) => V.Hermite(a, b.subtract(a).scale(3), d, d.subtract(c).scale(3), u)
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        center = arc(t)
      const axis = arc(t + 0.002)
        .subtract(arc(t - 0.002))
        .normalize()
      const edge = V.Cross(axis, new V(0, 0, 1)).normalize(),
        across = V.Cross(edge, axis)
      const taper =
        (0.52 + 0.48 * sin(pi * (0.16 + 0.84 * t))) * Math.pow(1.002 - t, kind === 0 ? 0.62 : 0.88)
      for (let i = 0; i <= sides; i++) {
        const angle = (2 * pi * i) / sides + 0.33 * t
        const flute = 1 + 0.09 * cos(4 * angle + 3 * t) + 0.025 * sin(37 * t)
        const p = center
          .add(edge.scale(width * cos(angle) * taper * flute))
          .add(across.scale(depth * sin(angle) * taper * flute))
        positions.push(p.x, p.y, p.z)
        uvs.push(i / sides, kind + 0.998 * t)
        const k = positions.length / 3 - 1
        if (i && j) indices.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1)
      }
    }
  }
  for (const side of [-1, 1]) {
    const q = (x: number, y: number, z: number) => new V(x * side, y, z)
    const low = shape === 'skimmer'
    const fan = shape === 'crown' || shape === 'husk'
    for (let i = 0; i < 8; i++) {
      const y = 2.88 - i * 0.196
      const x = 0.69 + 0.46 * sin((1.99 * i) / 7)
      const reach = (low ? 0.99 : fan ? 0.69 : 0.49) * (1 - (0.46 * i) / 8)
      const fall = 0.22 + 0.052 * i
      ray(
        q(x, y, 0.08),
        q(x + 0.24, y + 0.19, -0.19),
        q(x + reach, y - 0.15, -0.33),
        q(x + reach, y - fall, -0.11),
        0.169,
        0.132
      )
      ray(
        q(x, y - 0.058, -0.11),
        q(x + 0.13, y + 0.01, -0.29),
        q(x + 0.24, y - 0.22, -0.38),
        q(x + 0.28, y - 0.4, -0.28),
        0.061,
        0.045,
        2
      )
    }
    // Filaments trail behind the waterline and whip past the armoured crest.
    // Their roots stay inside the shell, clear of the exposed host.
    if (!low) {
      for (let i = 0; i < 8; i++) {
        const k = i / 7,
          L = 0.5 + 0.39 * cos(i * 71 + side),
          h = 2.64 - k * 1.42
        ray(
          q(0.82 + 0.27 * k, h, 0.18),
          q(1.64 + L * 0.37, h + 0.29 + 0.47 * sin(i * 7.24 + side), -0.36),
          q(1.61 + L * 0.8, h - 0.3 - i * 0.13, 0.05),
          q(1.24 + L, h - 0.31 - 0.12 * i + 0.4 * sin(i * 3.4 + side), -0.28 + 0.46 * cos(i)),
          0.067 - 0.031 * k,
          0.047 - 0.02 * k,
          3
        )
      }
      for (let i = 0; i < 5; i++) {
        const x = 1.1 + 0.14 * sin(i * 18),
          y = 1.28 + i * 0.134
        ray(
          q(x, y, -0.12),
          q(1.72, y - 0.3, 0.28),
          q(1.38 + 0.17 * i, 0.48, -0.86),
          q(1.53 + 0.15 * i, 0.055 + 0.11 * sin(i), -0.55 + 0.68 * cos(i)),
          0.082 - 0.013 * i,
          0.045,
          3
        )
      }
      if (!fan)
        for (let i = 0; i < 5; i++) {
          const u = i * 0.16
          ray(
            q(0.15 + u, 2.76 - u * 0.32, 0.06),
            q(0.29 + u, 3.04, 0.24),
            q(0.45 + u * 1.3, 3.32 - 0.39 * u + 0.22 * sin(i * 6.7 + side), 0.15),
            q(0.58 + u * 1.76, 3.19 - 0.41 * u + 0.31 * cos(i * 4 + side), -0.24),
            0.074 - 0.048 * u,
            0.043,
            3
          )
        }
    }
    if (fan) {
      for (let i = 0; i < 7; i++) {
        const u = i / 6
        const x = 0.19 + 0.89 * u
        const y = 2.83 - 0.44 * u
        const rise = (shape === 'crown' ? 1.39 : 0.95) * (0.95 + 0.14 * sin(6 * i + side) - 0.58 * u)
        ray(
          q(x, y, 0.1),
          q(x + 0.29, y + 0.69, -0.44),
          q(0.89 + 1.43 * u, y + rise + 0.44, 0.15),
          q(0.64 + 1.86 * u, y + rise, 0.62 - 0.58 * u),
          0.195,
          0.11,
          i % 3 === 1 ? 1 : 0
        )
      }
    }
    if (low || shape === 'crown') {
      const h = low ? 1.07 : 1.95
      ray(
        q(0.91, h, 0.06),
        q(2.47, h + 0.96, -0.81),
        q(2.03, h + 0.04, -1.93),
        q(0.77, h - 0.64, -2.26),
        0.31,
        0.23,
        1
      )
      for (let i = 0; i < 5; i++) {
        const f = i / 5
        ray(
          q(1.67 - 0.59 * f, h + 0.32 - 0.68 * f, -1.07 - f),
          q(1.59 - 0.55 * f, h + 0.24 - 0.71 * f, -1.32 - f),
          q(1.28 - 0.53 * f, h + 0.12 - 0.67 * f, -1.24 - f),
          q(1.18 - 0.54 * f, h + 0.17 - 0.72 * f, -1.1 - f),
          0.083,
          0.061,
          1
        )
      }
    }
  }
  const data = new VertexData()
  VertexData.ComputeNormals(positions, indices, normals)
  Object.assign(data, { positions, indices, normals, uvs })
  data.applyToMesh(mesh)
  return (time: number, lift: number, bite: number) => {
    mat
      .setFloat('time', time)
      .setFloat('flare', lift)
      .setFloat('bite', bite)
      .setVector3('eye', scene.activeCamera!.position)
  }
}
