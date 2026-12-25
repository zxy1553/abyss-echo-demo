import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Mesh, Node, V, pi, Scene } from '../graphics'

// A folded mantle around the host, and a second, deeper bite exposed
// only after separation. The mouth and teeth share one surface per layer.
const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
uniform mat4 world,worldViewProjection;
uniform float time,spread,snap,deep,closure;
varying vec3 pt,norm,local;
varying vec2 st;
void main(){
 vec3 p=position;
 float wave=sin(time*3.42+p.y*4.2+p.x*2.7);
 float tug=deep*(.042*wave+.17*snap);
 // Ease the inner teeth in from the lining as the host falls clear.
 float fold=deep*(1.-smoothstep(.025*sin(4.*p.y+2.*p.x),.92+.075*cos(3.*p.y),closure));
 p.x*=1.+.53*fold;
 p.y+=(p.y-1.46)*.26*fold;
 p.z+=.57*fold;
 p.x*=1.-tug;
 p.y-=(p.y-1.46)*tug*.56;
 p.z+=.014*wave;
 p.z*=.52+.48*smoothstep(.08,.82,spread);
 p.z-=deep*.104*snap;
 st=uv;local=position;
 pt=(world*vec4(p,1.)).xyz;
 norm=normalize(mat3(world)*normal);
 gl_Position=worldViewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
varying vec3 pt,norm,local;
varying vec2 st;
uniform vec3 eye;
uniform float time,deep,impact,closure;
uniform vec3 contact,impactColor;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
void main(){
 vec3 n=normalize(norm),v=normalize(eye-pt);
 if(dot(n,v)<0.) n=-n;
 vec2 surface=local.xy+local.z*vec2(.57,-.31);
 float marbling=.56*noise(surface*21.)+.27*noise(surface*68.)+.17*noise(surface*164.);
 float pits=noise(surface*121.);
 n=normalize(n+vec3(pits-.5,marbling-.5,.0)*.29);
 vec3 k=normalize(vec3(-.53,.74,-.48));
 float shine=pow(max(0.,dot(normalize(v+k),n)),34.);
 float rim=pow(1.-clamp(dot(n,v),0.,1.),2.2);
 float warm=max(0.,dot(n,vec3(-.83,.14,-.48)));
 float cool=max(0.,dot(n,vec3(.82,.48,-.26)));
 float h=st.y;
 vec3 col;
 if(h>=0.){
   float grain=sin(43.98*st.x+2.5*h)+.58*sin(81.68*st.x+4.*h);
   float stain=smoothstep(.10,.59,h+.048*grain+.32*(marbling-.48));
   float chips=smoothstep(.63,.8,pits)*smoothstep(.47,.67,marbling);
   vec3 enamel=mix(vec3(.19,.072,.037),vec3(.825,.737,.552),stain);
   enamel*=.84+.036*grain+.31*marbling-.54*chips-.088*smoothstep(.72,.99,sin(h*77.+grain+7.*marbling));
   vec3 lit=vec3(.245,.229,.198)+vec3(.45,.42,.399)*max(0.,dot(n,k));
   lit+=vec3(.336,.144,.048)*warm+vec3(.083,.24,.285)*cool;
   col=enamel*lit*.91+.29*shine+rim*vec3(.118,.148,.148);
   col*=mix(.29,1.,smoothstep(.05,.42,h));
   col*=1.-.24*deep;
   col*=.89+.11*smoothstep(.12,.3,abs(grain));
   col+=vec3(.12,.089,.053)*shine*stain;
 }else{
   float r=clamp(-h-1.,0.,1.);
   float film=.52+.24*sin(52.*st.x-13.*r)+.19*sin(116.*st.x+5.*r);
   float pulse=.65+.23*sin(4.*time+8.*r)+.12*sin(st.x*51.);
   float vein=smoothstep(.83,.998,cos(127.*surface.y+13.*noise(surface*6.)+14.*marbling));
   col=mix(vec3(.042,.023,.034),vec3(.165,.043,.033),marbling)*(.28+.73*film)*(.41+warm+.56*cool);
   col*=.64+.74*marbling-.39*vein;
   col+=vec3(.45,.56,.61)*shine*film*marbling+rim*vec3(.025,.038,.048);
   float fold=sin(36.*st.x+sin(r*19.)+sin(st.x*101.)*1.33);
   col+=vec3(.12,.039,.031)*(.51+.44*fold)*(.41+.59*marbling);
   col+=vec3(.31,.32,.33)*pow(max(0.,dot(normalize(v+vec3(.14,.72,-.66)),n)),65.)*marbling;
   col*=smoothstep(.0,.4,r);
   col+=vec3(.42,.073,.019)*pulse*deep*exp(-abs(r-.25+.11*(marbling-.5))*10.)*(.36+.9*film);
 }
 if(impact>0.){
   vec3 offset=(pt-contact)*vec3(1.,1.,.47);
   float localGlow=exp(-3.6*dot(offset,offset));
   col+=impact*impactColor*localGlow*(.28+.42*marbling+.27*rim);
 }
 if(deep>.5){
   if(closure<=0.)discard;
   col*=smoothstep(0.,.92,closure);
 }
 gl_FragColor=vec4(mix(col,vec3(.023,.055,.072),.78*smoothstep(6.,26.,distance(eye,pt))),1.);
}`
const { sin, cos } = Math
// All encounters share two immutable meshes. Each mouth has its own motion.
const geometryCache = new WeakMap<Scene, Map<boolean, NonNullable<Mesh['geometry']>>>()
function layer(parent: Node, deep: boolean) {
  const scene = parent.getScene()
  const mesh = new Mesh(deep ? 'gullet' : 'mantle', scene)
  mesh.parent = parent
  mesh.isPickable = false
  const mat = new ShaderMaterial(
    'maw',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: [
        'world',
        'worldViewProjection',
        'eye',
        'deep',
        'time',
        'snap',
        'spread',
        'closure',
        'impact',
        'contact',
        'impactColor'
      ]
    }
  )
  mat.backFaceCulling = false
  mat.setFloat('deep', +deep)
  mesh.material = mat
  let cache = geometryCache.get(scene)
  if (!cache) {
    cache = new Map()
    geometryCache.set(scene, cache)
  }
  const geometry = cache.get(deep)
  if (geometry) {
    geometry.applyToMesh(mesh)
    return mat
  }
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  function grid(rows: number, cols: number, point: (t: number, u: number) => [V, number, number]) {
    const start = positions.length / 3
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const [v, x, y] = point(i / rows, j / cols)
        positions.push(v.x, v.y, v.z)
        uvs.push(x, y)
        if (i && j) {
          const n = start + i * (cols + 1) + j
          indices.push(n - cols - 2, n - 1, n, n - cols - 2, n, n - cols - 1)
        }
      }
  }
  // The empty throat narrows to an oblique slit. Radial folds bunch at the lip.
  grid(26, 144, (r, u) => {
    const a = u * pi * 2
    const fold =
      0.041 * sin(14 * a + 3 * r) +
      0.023 * cos(23 * a - 3 * r) +
      0.013 * sin(47 * a + 6 * r) +
      0.009 * sin(56 * a + 14 * r)
    const ridge = sin(26 * r + 1.6 * sin(4 * a))
    const x = deep ? 0.064 + 0.706 * r : 0.555 + 0.43 * r
    const y = deep ? 0.32 + 0.83 * r : 0.826 + 0.56 * r
    const z = deep ? -0.36 - 0.28 * sin(r * 2.46) : -0.45 - 0.12 * sin(r * pi)
    const slack = deep ? 0.12 * (1 - r) * sin(3 * a) : 0.018 * sin(4 * a)
    const center = deep ? Math.min(1, r * 13) : 1
    return [
      new V(
        ((x + fold * r) * cos(a) + slack) * center,
        1.46 + (y + fold) * sin(a) * center,
        z + (fold + 0.025 * ridge - 0.126 * cos(a) * sin(a)) * center
      ),
      u,
      -1 - (deep ? r : 0.47 + 0.53 * r)
    ]
  })
  // A fang sweeps an asymmetric, fluted cross-section along a cubic curve.
  function fang(a: V, b: V, c: V, d: V, radius: number, seed: number) {
    const curve = (t: number) => {
      const s = 1 - t
      return a
        .scale(s * s * s)
        .add(b.scale(3 * s * s * t))
        .add(c.scale(3 * s * t * t))
        .add(d.scale(t * t * t))
    }
    grid(17, 13, (t, u) => {
      const dir = curve(t + 0.002)
        .subtract(curve(t - 0.002))
        .normalize()
      const axis = V.Cross(dir, new V(0, 0, 1)).normalize()
      const binormal = V.Cross(axis, dir)
      const angle = u * 2 * pi + 0.27 * t + seed
      const r = radius * (1 - 0.99 * t) * (0.95 + 0.152 * sin(5.9 * t)) * (1 + 0.093 * cos(3 * angle + t))
      const p = curve(t)
        .add(axis.scale(cos(angle) * r))
        .add(binormal.scale(sin(angle) * r * 0.76))
      return [p, u + seed, t]
    })
  }
  // Staggered hooks follow the shell edges. Offset the opposite side by
  // part of a tooth and leave the center open for the trapped worker.
  for (const side of [-1, 1]) {
    const count = deep ? 9 : 7
    for (let i = 0; i < count; i++) {
      const seed = i * 4.793 + side * 1.3 + (deep ? 1.84 : 0)
      const t = (i + 0.5 + side * 0.134 + 0.126 * sin(seed)) / count
      const a = (t - 0.5) * 2.65
      const x = side * (deep ? 0.51 : 0.766) * cos(a)
      const y = 1.48 + (deep ? 0.744 : 1.18) * sin(a)
      const z = (deep ? -0.454 : -0.358) + 0.031 * sin(2 * seed)
      const len = (deep ? 0.321 : 0.507) * (0.9 + 0.225 * sin(seed) + 0.081 * cos(seed * 2.5))
      const down = a < -0.27 ? -1 : 1
      const tip = (deep ? 0.99 : 0.67) * (0.97 - 0.35 * Math.abs(sin(a)))
      const width = (deep ? 0.042 : 0.075) * (0.96 + 0.26 * cos(3.2 * seed))
      const root = new V(x + side * 0.048, y + down * 0.041, z)
      const heel = new V(x - side * len * 0.12, y - down * len * (0.39 + 0.172 * sin(seed)), z - 0.366)
      const elbow = new V(
        x - side * len * (tip + 0.106 + 0.21 * cos(seed)),
        y - down * len * (0.37 + 0.16 * sin(seed)),
        z - 0.552
      )
      const end = new V(
        x - side * len * tip,
        y - down * len * (deep ? 0.31 + 0.46 * Math.abs(sin(a)) : 0.92 + 0.18 * sin(seed * 2.6)),
        z - 0.425 + 0.058 * sin(seed)
      )
      // Swollen gum collars bury each tooth root in the mantle.
      grid(9, 13, (t, u) => {
        const a = u * 2 * pi
        const p = V.Lerp(root, heel, t * 0.68)
        const radius = width * (1.95 - 0.78 * t + 0.19 * cos(a * 3 + t * 9) + 0.09 * sin(t * 21 + seed))
        return [
          p.add(new V(cos(a) * radius, sin(a) * radius * 1.26, 0.017 * sin(a * 2))),
          u,
          -1.72 + 0.16 * t
        ]
      })
      fang(root, heel, elbow, end, width, seed)
      if (i % 3 !== 1) {
        const offset = new V(0.021 * side, 0.078 * down, 0.015)
        fang(
          root.add(offset),
          heel.add(offset),
          elbow.add(new V(side * 0.089, 0.083 * down, 0)),
          V.Lerp(elbow, end, 0.68).add(new V(0.071 * side, 0.104 * down, 0.05)),
          width * 0.46,
          seed * 2
        )
      }
    }
  }
  const data = new VertexData()
  VertexData.ComputeNormals(positions, indices, normals)
  Object.assign(data, { positions, indices, normals, uvs })
  data.applyToMesh(mesh)
  cache.set(deep, mesh.geometry!)
  return mat
}
export function maw(body: Node, jaw: Node) {
  const layers = [layer(body, false), layer(jaw, true)]
  let emerged = jaw.isEnabled() ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY
  layers[1].setFloat('closure', 0)
  return (time: number, spread: number, snap: number, impact: number, contact: V, color: V) => {
    if (!jaw.isEnabled()) emerged = Number.POSITIVE_INFINITY
    else if (emerged === Number.POSITIVE_INFINITY) emerged = time
    const closure = Math.max(0, Math.min(1, (time - emerged) / 0.39))
    for (const m of layers)
      m.setFloat('time', time)
        .setFloat('spread', spread)
        .setFloat('snap', snap)
        .setFloat('closure', closure)
        .setFloat('impact', impact)
        .setVector3('contact', contact)
        .setVector3('impactColor', color)
        .setVector3('eye', body.getScene().activeCamera!.position)
  }
}
