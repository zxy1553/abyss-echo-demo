import type { Ray } from '@babylonjs/core/Culling/ray'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { unpack } from './asset'
import { Mesh, Scene, V, node, paint, ball, rod, batch, pi } from '../graphics'
import { ease } from './creature'
import { plumage, type Shape } from './plumage'
import { maw } from './maw'
import { halo } from './material'
import packed from '../../art/shell-puppet.glb'

const asset = unpack(packed)
const vert = `
precision highp float;
attribute vec3 position, normal;
attribute vec2 uv;
uniform mat4 world, worldViewProjection;
varying vec2 st;
varying vec3 pt,norm,local;
void main(){
 st=uv;local=position;
 pt=(world*vec4(position,1.)).xyz;
 norm=normalize(mat3(world)*normal);
 gl_Position=worldViewProjection*vec4(position,1.);
}`
const frag = `
precision highp float;
varying vec2 st;
varying vec3 pt,norm,local;
uniform sampler2D skin,details,relief;
uniform vec3 eye,impactPoint,impactColor;
uniform float kind,time,crack,flash,pulse;
uniform vec3 organ;
void main(){
 vec3 col=texture2D(skin,st).rgb;
 vec2 mr=texture2D(details,st).bg;
 vec3 fine=texture2D(relief,st).rgb*2.-1.;
 vec3 n=normalize(norm);
 vec3 dx=dFdx(pt),dy=dFdy(pt);
 vec2 a=dFdx(st),b=dFdy(st);
 vec3 u=cross(dy,n),w=cross(n,dx);
 vec3 T=u*a.x+w*b.x, B=u*a.y+w*b.y;
 float k=inversesqrt(max(1e-10,max(dot(T,T),dot(B,B))));
 n=normalize(n*max(.28,fine.z)+.78*k*(T*fine.x+B*fine.y));
 vec3 v=normalize(eye-pt);
 float facing=dot(n,v);
 float rim=pow(1.-abs(clamp(facing,-1.,1.)),3.);
 vec3 key=normalize(vec3(-.42,.76,-.54));
 float ndl=max(0.,dot(n,key));
 vec3 halfV=normalize(key+v);
 float spec=pow(max(dot(n,halfV),0.),mix(76.,12.,mr.y));
 vec3 cold=normalize(vec3(.45,.54,.72));
 vec3 lit=vec3(.093,.124,.165)+vec3(.36,.46,.53)*ndl;
 lit+=vec3(.86,.351,.098)*max(0.,dot(n,vec3(-.87,.16,.43)));
 lit+=vec3(.185,.455,.53)*max(0.,dot(n,cold));
 vec3 c=col*lit+spec*(.098+.24*mr.x)*vec3(.83,.95,1.);
 c+=vec3(.11,.31,.34)*rim*(.33+.67*max(0.,n.y));
 c+=vec3(.088,.29,.32)*pow(max(0.,dot(normalize(cold+v),n)),21.);
 if(kind<.5 || kind>2.5){
   float relief=.5+.5*sin(137.*local.y+56.*local.z+6.*sin(local.x*17.+local.y*21.)+fine.x*3.);
   float groove=pow(relief,6.)*.38;
   c*=.94-.31*groove;
   c+=vec3(.048,.115,.138)*rim*(.28+.72*relief);
   c+=vec3(.175,.205,.227)*spec*relief;
   // A wet cuticle reflects the pale intake above and the cage lights on its flanks.
   vec3 reflected=reflect(-v,n);
   float lacquer=pow(max(0.,dot(reflected,normalize(vec3(.58,.65,.49)))),9.);
   float warm=pow(max(0.,dot(reflected,normalize(vec3(-.89,.31,.14)))),14.);
   float split=.49+.51*smoothstep(.12,.73,relief+.22*fine.g);
   float wet=clamp(.95-.63*mr.g+.16*fine.x,.12,1.);
   float line=exp(-abs(reflected.y-.55+.24*reflected.x)*22.);
   float edgeLight=pow(1.-clamp(abs(facing),0.,1.),2.)*max(.0,dot(n,cold));
   c=mix(c,c.ggg*vec3(.82,1.0,1.05),.29);
   c*=vec3(.79,.86,.83);
   c+=vec3(.4,.76,.8)*(.51*edgeLight+wet*split*(.64*lacquer+.34*line));
   c+=vec3(.85,.46,.19)*warm*wet*split*.62;
   c+=vec3(.92,.31,.038)*pow(max(0.,dot(n,normalize(vec3(.73,.62,-.28)))),5.)*exp(-2.8*distance(pt,organ))*pulse;
 }
 if(facing<-.02)c=mix(c*.12,vec3(.045,.032,.038),.45);
 c*=mix(.38,1.,smoothstep(0.,.68,pt.y));
 if(kind>.5 && kind<1.5){
   float gold=smoothstep(.08,.42,col.r-col.b);
   float vein=abs(sin(15.*local.x+3.*sin(9.*local.y)+2.*sin(17.*local.z)));
   vec3 hot=vec3(.98,.395,.047)*(.58+.16*sin(time*5.8))+vec3(.32,.27,.13)*spec;
   float fork=abs(sin(32.*local.y+5.*sin(8.*local.x)+11.*local.z+2.*fine.r));
   float vessels=1.-smoothstep(.015,.092,vein+.1*fork);
   c*=1.-gold*(.35+.56*vessels);
   c+=gold*hot*(.48+.23*n.y+.16*rim)*(.21+.79*smoothstep(.04,.31,vein))*(.71+.29*fork);
   c+=vec3(.29,.119,.05)*gold*rim;
   vec3 tissueCoord=local*12.;
   float stem=tissueCoord.x+.62*tissueCoord.y+sin(tissueCoord.y*1.7+tissueCoord.z)+.16*sin(tissueCoord.z*5.);
   float branch=sin(2.2*tissueCoord.y+sin(stem*.8)+.36*tissueCoord.z+abs(sin(stem))*.86);
   float vessels2=1.-smoothstep(.015,.20,min(abs(sin(stem)),abs(branch)+.08));
   vec3 membrane=mix(vec3(.54,.084,.012),vec3(1.38,.67,.1),clamp(.21+.61*facing+.26*pulse+.07*fork,0.,1.));
   c=mix(c,membrane*(.83+.27*pulse)*(1.-.62*vessels2)+vec3(.58,.56,.46)*spec,gold);
   c=mix(c,vec3(1.7,1.1,.57),crack*gold*(1.-smoothstep(.03,.11,vein)));
 }
 if(kind>1.5 && kind<2.5)c+=col*vec3(.46,.36,.27);
 if(kind>2.5)c+=vec3(.9,.22,.045)*crack*(.26+rim);
 if(flash>0.){
   vec3 offset=pt-impactPoint;
   float falloff=exp(-3.7*dot(offset,offset));
   c+=flash*impactColor*(falloff*(.44+.65*rim+.41*mr.x)+.19*rim);
 }
 c=mix(c,vec3(.022,.054,.075),smoothstep(4.,27.,distance(pt,eye))*.83);
 gl_FragColor=vec4(c,1.);
}`
function createRig(s: Scene) {
  const maps = asset.images.map((img, i) =>
    Texture.LoadFromDataString(
      'shell-' + i + '.jpg',
      img,
      s,
      true,
      false,
      false,
      Texture.TRILINEAR_SAMPLINGMODE,
      undefined,
      undefined,
      undefined,
      undefined,
      '.jpg'
    )
  )
  const masters = asset.pieces.map(({ name, pivot, v }) => {
    const mesh = new Mesh(name, s)
    v.applyToMesh(mesh)
    mesh.position.copyFrom(pivot)
    mesh.isPickable = false
    mesh.setEnabled(false)
    mesh.metadata = 'skip'
    return mesh
  })
  return { maps, masters }
}
const rigs = new WeakMap<Scene, ReturnType<typeof createRig>>()
export function carapace(s: Scene, host: boolean, shape: Shape = 'carrier') {
  let rig = rigs.get(s)
  if (!rig) {
    rig = createRig(s)
    rigs.set(s, rig)
  }
  const root = node(s),
    body = node(s, root),
    jaw = node(s, body),
    socket = node(s, body),
    lining = node(s, body)
  const mats = [0, 1, 2, 3].map((kind) => {
    const m = new ShaderMaterial(
      'shell-' + kind,
      s,
      { vertexSource: vert, fragmentSource: frag },
      {
        attributes: ['position', 'normal', 'uv'],
        uniforms: [
          'world',
          'worldViewProjection',
          'eye',
          'time',
          'kind',
          'pulse',
          'organ',
          'crack',
          'flash',
          'impactPoint',
          'impactColor'
        ],
        samplers: ['skin', 'details', 'relief']
      }
    )
    m.backFaceCulling = false
    m.setFloat('kind', kind)
    m.setTexture('skin', rig.maps[0]).setTexture('details', rig.maps[1]).setTexture('relief', rig.maps[2])
    return m
  })
  const parts: Record<string, Mesh> = {}
  for (const base of rig.masters) {
    const mesh = base.clone(base.name, body, true)
    mesh.metadata = null
    mesh.setEnabled(true)
    mesh.material =
      mats[base.name === 'Bladder' ? 1 : base.name === 'Sleeve' ? 2 : base.name === 'Hook' ? 3 : 0]
    parts[base.name] = mesh
  }
  const { ValveL, ValveR, Bladder: sac, Hook: hook, Sleeve: sleeve } = parts
  const rear = parts.LegRB.clone('LegLB', body, true)
  rear.scaling.x = -1
  rear.position.x *= -1
  const feet = [parts.LegLF, parts.LegRF, rear, parts.LegRB].map((m) => ({ m, p: m.position.clone() }))
  const valves = [ValveL, ValveR].map((m) => ({ m, p: m.position.clone() }))
  const handBase = sleeve.position.clone()
  const fins = plumage(body, shape)
  if (shape === 'skimmer') hook.setEnabled(false)
  const armor = [parts.Spine, ...(shape === 'skimmer' ? [] : [hook]), ValveL, ValveR, ...feet.map((f) => f.m)]
  const impactPoint = V.Zero(),
    localHit = V.Zero(),
    impactColor = V.Zero()
  let side = 0,
    force = 0,
    tall = 0
  const ink = paint(s, '#120f19', 0.19),
    red = paint(s, '#421920', 0.31)
  const breathe = maw(body, jaw)
  const shade = halo(root, 0, 0.026, 0.05, 4.88, 3.92, '#000000', 0.95, false)
  shade.rotation.x = pi / 2
  // Inner membrane hides the cut edges behind the hinged front plates.
  ball(lining, ink, 0, 1.48, 0.045, 2.01, 3.06, 0.73, 18)
  batch(lining)
  jaw.setEnabled(!host)
  ball(socket, ink, -0.125, -0.016, 0.025, 0.65, 0.75, 0.76)
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6
    rod(
      socket,
      red,
      new V(0.14, 0.31 * Math.cos(a), 0.3 * Math.sin(a)),
      new V(0.185, 0.155 * Math.cos(a), 0.147 * Math.sin(a)),
      0.09,
      0.015
    )
  }
  batch(socket)
  socket.position.copyFrom(sac.position)
  socket.setEnabled(!host)
  const glow = halo(sac, 0.02, 0, -0.32, 1.48, 1.48, '#ff7c16', 0.58)
  sac.setEnabled(host)
  sleeve.setEnabled(host)
  let cracked = false
  const torn = halo(socket, 0.043, 0.005, -0.352, 0.89, 0.89, '#de4815', 0.36)
  const socketRest = sac.position.clone()
  sac.position.x += 0.052
  sac.position.z -= 0.044
  return {
    root,
    body,
    sac,
    jaw,
    // Resolve the visible plates, legs and moving hook only on a shot, never on idle frames.
    armorDistance(ray: Ray) {
      let nearest = Infinity
      for (const mesh of armor) {
        mesh.computeWorldMatrix(true)
        const pick = ray.intersectsMesh(mesh)
        if (pick.hit) nearest = Math.min(nearest, pick.distance)
      }
      return nearest
    },
    strike(point: V, power: number, pulse: boolean) {
      V.TransformCoordinatesToRef(point, body.computeWorldMatrix(true).clone().invert(), localHit)
      force = power
      side = Math.max(-1, Math.min(1, localHit.x * 1.27))
      tall = Math.min(1, Math.max(0, (localHit.y - 0.44) * 0.5))
      if (pulse) impactColor.set(0.23, 0.84, 0.77)
      else impactColor.set(1, 0.42, 0.13)
    },
    crack() {
      cracked = true
    },
    pose(
      t: number,
      open: number,
      lift: number,
      sweep: number,
      walk: number,
      flinch: number,
      advance: number,
      collapse = 0,
      stride = t * 7
    ) {
      fins(t, lift, sweep)
      const breathing = Math.sin(t * 2.76)
      // Fast compression on the struck side, then a smaller delayed spring-back.
      const u = 1 - flinch
      const kick =
        force *
        (ease(u, 0, 0.09) * (1 - ease(u, 0.26, 0.77)) - 0.13 * ease(u, 0.54, 0.79) * (1 - ease(u, 0.8, 1)))
      const lag = force * ease(u, 0.055, 0.28) * (1 - ease(u, 0.41, 0.95))
      const recoil = kick * (0.72 + 0.44 * tall)
      body.rotation.set(
        recoil * 0.198 - 0.11 * sweep + 0.57 * collapse,
        -side * kick * 0.22,
        walk * (1 - ease(flinch, 0, 0.32)) * 0.036 * Math.sin(stride) +
          0.009 * breathing +
          side * kick * 0.14 +
          collapse * 0.19
      )
      body.position.set(
        walk * 0.055 * Math.sin(stride),
        0.022 * breathing + walk * 0.045 * Math.sin(stride * 2) - 0.125 * kick,
        -advance + 0.223 * kick
      )
      const flash = force * (1 - ease(u, 0.043, 0.31))
      if (flash > 0) V.TransformCoordinatesToRef(localHit, body.computeWorldMatrix(true), impactPoint)
      const heart = sac.isEnabled() ? 0.27 + 0.73 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.8), 3) : 0
      const origin = sac.computeWorldMatrix(true).getTranslation()
      for (const [i, m] of mats.entries()) {
        m.setVector3('organ', origin).setFloat('pulse', heart)
        m.setVector3('eye', s.activeCamera!.position)
        m.setFloat('time', t)
          .setVector3('impactPoint', impactPoint)
          .setVector3('impactColor', impactColor)
          .setFloat('flash', flash)
          .setFloat('crack', i === 3 ? lift : +cracked)
      }
      socket.setEnabled(!sac.isEnabled())
      socket.position.copyFrom(socketRest)
      breathe(t, open, lift - sweep * 0.86 + lag * 1.96 + collapse * 2.3, flash, impactPoint, impactColor)
      torn.scaling.setAll(0.73 + 0.22 * Math.sin(t * 4.1))
      valves.forEach(({ m, p }, i) => {
        const d = i ? 1 : -1
        const fold = kick * (0.59 + 0.41 * d * side)
        m.rotation.y = -d * (open * 0.84 + 0.012 * (1 + breathing) + 0.31 * fold - 0.14 * lag)
        m.rotation.z = -d * (open * 0.039 + 0.124 * fold + 0.25 * collapse)
        m.position.set(
          p.x + d * (0.202 * open + 0.087 * fold),
          p.y + 0.045 * open - 0.15 * fold,
          p.z + 0.1 * open + 0.204 * fold
        )
      })
      feet.forEach(({ m, p }, i) => {
        const phase = stride + (i === 1 || i === 2 ? pi : 0)
        m.rotation.x = Math.cos(phase) * 0.27 * walk - recoil * 0.15 + (i < 2 ? -1 : 1) * collapse * 0.67
        m.rotation.z = (i % 2 ? -1 : 1) * (0.105 * lag + 0.39 * collapse)
        m.position.z = p.z + 0.215 * Math.cos(phase) * walk
        m.position.y = p.y + Math.max(0, Math.sin(phase)) * 0.19 * walk
      })
      hook.rotation.set(
        0.055 * breathing + 0.28 * lift - 1.46 * sweep + kick * 0.47 - lag * 0.59 - collapse * 0.95,
        -0.31 * sweep,
        0.36 * lift - 0.29 * sweep + 0.38 * lag
      )
      sac.scaling.setAll((cracked ? 0.94 : 1) + 0.052 * Math.sin(t * 5.8) + 0.12 * lift)
      glow.scaling.setAll((cracked ? 1.24 : 0.9) + 0.39 * heart)
      const tug = 0.5 + 0.5 * Math.sin(t * 7.3)
      // The rig has a separate sleeve for the worker's distress signal. Retract it
      // while closed, then hand off to the worker as the plates separate.
      const signal = Math.min(1, open * 7, Math.max(0, (0.34 - open) * 6))
      sleeve.setEnabled(host && !jaw.isEnabled() && signal > 0)
      sleeve.scaling.setAll(0.54 + 0.46 * signal)
      sleeve.position.set(
        handBase.x - signal * 0.144,
        handBase.y + signal * (0.52 + 0.057 * tug),
        handBase.z - signal * 0.287 + 0.19 * (1 - signal)
      )
      sleeve.rotation.set(0.62 + 0.43 * tug, -0.27, -0.24 + 0.18 * breathing)
    }
  }
}
