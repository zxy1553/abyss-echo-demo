import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '../graphics'

// Branching fissures glow under a dark, wet membrane. Both variants share
// the same geometry and switch immediately at the point of contact.
function tissue(s: Scene, active: boolean) {
  const name = active ? 'resonating tissue' : 'living tissue'
  const cached = s.getMaterialByName(name)
  if (cached) return cached
  const shader = new ShaderMaterial(
    name,
    s,
    {
      vertexSource: `precision highp float;
 attribute vec3 position, normal;
 uniform mat4 worldViewProjection;
 varying vec3 n;
 void main(){
   n=normal;
   vec3 p=position*(1.+.092*sin(8.*n.x+3.*n.y)*cos(7.*n.z-4.*n.y));
   gl_Position=worldViewProjection*vec4(p,1.);
 }`,
      fragmentSource: `precision highp float;
 varying vec3 n;
 uniform vec3 blood;
 void main(){
   vec3 v=normalize(n);
   float ridge=sin(8.*v.x+2.2*v.y+.87*sin(9.*v.z-4.*v.y));
   float vein=cos(9.*v.y-2.1*ridge+1.3*sin(6.*v.x+v.z));
   float split=min(abs(ridge),abs(vein)+.28*smoothstep(-.55,.53,ridge));
   float pulse=pow(max(0.,-v.z),2.);
   float fire=.36*pulse+.74*smoothstep(.2,.82,split)+.38*pow(max(0.,vein),4.);
   vec3 c=mix(vec3(.065,.012,.012),blood*fire,smoothstep(.01,.23,split));
   float wet=max(0.,dot(v,normalize(vec3(-.33,.64,-.74))));
   c+=vec3(.94,.83,.7)*pow(wet,27.);
   gl_FragColor=vec4(c,1.);
 }`
    },
    { attributes: ['position', 'normal'], uniforms: ['worldViewProjection', 'blood'] }
  )
  shader.setVector3('blood', active ? new V(0.31, 1.4, 1.18) : new V(1.19, 0.41, 0.066))
  return shader
}
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { V, Node, paint, pi, node, ball } from '../graphics'
import { ease } from './creature'
import { halo } from './material'
import type { Encounter } from './rules'

// The visible knot is also the hit target. All three strands in its bundle
// follow the same moving bone and recoil towards the shell when severed.
export function grafts(body: Node, rule: Encounter) {
  const s = body.getScene()
  const flesh = paint(s, '#943c2d', 0.53),
    sheath = paint(s, '#4b2430', 0.67)
  const vessel = paint(s, '#882814', 0.54, 0.13),
    hot = tissue(s, false),
    cold = tissue(s, true),
    surge = paint(s, '#73e5c9', 0.42, 0.48)
  const knots = rule.bonds.map((_, i) => {
    const root = node(s, body)
    const core = ball(root, flesh, 0, 0, -0.067, 0.164, 0.196, 0.134, 14)
    core.rotation.z = i * 1.72
    for (let j = 0; j < 7; j++) {
      const angle = (j * 2 * pi) / 7
      const pod = ball(
        root,
        j % 2 ? flesh : vessel,
        Math.sin(angle) * 0.079,
        Math.cos(angle) * 0.085,
        -0.046,
        0.065,
        0.122 + 0.04 * Math.sin(i + j),
        0.095,
        6
      )
      pod.rotation.z = -angle + 0.4
    }
    const glow = halo(root, 0, 0, -0.139, 0.52, 0.52, '#ff742f', 0.39)
    root.setEnabled(false)
    return { root, core, glow, snapAt: -1 }
  })
  const cords = Array.from({ length: 12 }, (_, i) => {
    const anchor = i % 4,
      side = anchor === 0 ? -1 : 1,
      row = Math.floor(i / 4)
    const start = new V(
      side * (0.38 + 0.14 * anchor + 0.118 * row),
      2.72 - 0.45 * anchor - 0.145 * row,
      -0.33 - row * 0.099
    )
    const path = Array.from({ length: 14 }, (_, k) => start.add(new V(0, 0, -k * 0.06)))
    const width = (0.023 + 0.011 * row) * (anchor === 0 ? 0.85 : 1)
    const radiusFunction = (k: number) =>
      width * (1.33 - 0.61 * Math.sin((k * pi) / 13) + 0.19 * Math.cos(k * 2 + i))
    const tube = CreateTube('graft', { path, radiusFunction, tessellation: 7, updatable: true }, s)
    tube.parent = body
    tube.isPickable = false
    tube.material = row === 1 ? sheath : flesh
    tube.setEnabled(false)
    return { tube, anchor, side, start, path, radiusFunction, row }
  })
  const attachments = knots.map(() => new V())
  const rig = {
    knots,
    lit: -1,
    update(suit: Node, anchors: V[], open: number, t: number) {
      const visible = open > 0.11
      const vulnerable = rule.separable
      for (const [i, k] of knots.entries()) {
        const attached = rule.bonds[i] < 1
        const target = attachments[i]
        anchors[i].multiplyToRef(suit.scaling, target)
        target.addInPlace(suit.position)
        target.z -= 0.09
        const side = i === 0 ? -1 : 1
        // Lift the contact away from the coat so that it can be seen from the front.
        const active = rig.lit === i
        const wobble = active ? 0.031 : 0.006
        k.root.position
          .copyFrom(target)
          .addInPlaceFromFloats(
            side * (i < 2 ? 0.127 : i === 2 ? 0.082 : 0.173) + wobble * Math.sin(t * 73),
            i === 2 ? 0.013 : i === 3 ? -0.038 : 0.022 + wobble * Math.cos(t * 62),
            -0.075
          )
        k.root.setEnabled(visible && vulnerable && attached)
        if (!attached && k.snapAt < 0) k.snapAt = t
        k.core.material = active ? cold : hot
        k.root.scaling.setAll((1 + 0.08 * Math.sin(t * 5.8 + i * 2)) * (1 - 0.28 * rule.bonds[i]))
        k.glow.visibility = active ? 0 : 0.51 + 0.21 * Math.sin(t * 6 + i)
      }
      for (const [i, { tube, anchor, side, start, path, radiusFunction, row }] of cords.entries()) {
        const k = knots[anchor]
        const snap = k.snapAt < 0 ? 0 : ease(t, k.snapAt + 0.018 * row, k.snapAt + 0.155 + 0.018 * row)
        tube.setEnabled(visible && snap < 1)
        if (!tube.isEnabled()) continue
        const active = rig.lit === anchor
        tube.material = active && row === 1 ? surge : row === 1 ? sheath : flesh
        for (let j = 0; j < path.length; j++) {
          const u = (j / 13) * (1 - 0.99 * snap),
            p = path[j]
          if (u > 0.8) V.LerpToRef(k.root.position, attachments[anchor], (u - 0.8) * 5, p)
          else {
            const v = u / 0.8,
              sag = Math.sin(pi * v)
            V.LerpToRef(start, k.root.position, v, p)
            p.x += side * sag * (0.115 + 0.048 * Math.sin(t * 4 + i + v * 6))
            p.y -=
              sag *
              (0.16 +
                0.048 * Math.sin(t * 3 + i) +
                (active ? 0.065 * Math.sin(t * 82 - v * 16) : 0) -
                0.19 * snap)
            p.z -= sag * (0.115 + 0.054 * Math.cos(i + v * 9 + t * 3))
          }
        }
        CreateTube('graft', { path, instance: tube, radiusFunction })
      }
    }
  }
  return rig
}
