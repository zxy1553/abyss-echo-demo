import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh, Scene, V, Node, pi } from '../graphics'

const vertexSource = `
precision highp float;
attribute vec3 position,normal;
attribute vec2 uv;
attribute vec4 matricesIndices,matricesWeights;
uniform mat4 world,worldViewProjection;
uniform mat4 mBones[BonesPerMesh];
varying vec3 n,p,rest;
varying vec2 cloth;
void main(){
 mat4 skin=mBones[int(matricesIndices.x)]*matricesWeights.x+mBones[int(matricesIndices.y)]*matricesWeights.y;
 vec4 w=skin*vec4(position,1.);
 gl_Position=worldViewProjection*w;
 n=mat3(world)*mat3(skin)*normal;
 p=(world*w).xyz;
 rest=position;
 cloth=uv;
}`
const fragmentSource = `
precision highp float;
varying vec3 n,p,rest;
varying vec2 cloth;
uniform float flash,energy;
float hash(vec3 v){
 v=fract(v*.1031);v+=dot(v,v.yzx+31.32);return fract((v.x+v.y)*v.z);
}
void main(){
 vec3 N=normalize(n),V=normalize(-p);
 if(dot(N,V)<0.)N=-N;
 float material=cloth.x;
 float grit=hash(floor(rest*95.));
 float dust=hash(floor(rest*32.));
 float wear=sin(rest.x*15.+cos(rest.y*31.)+rest.z*32.);
 float seam=cloth.y;
 vec3 albedo=vec3(.135,.132,.122);
 float gloss=.21;
 if(material>.5){albedo=vec3(.064,.077,.079);gloss=.28;}
 if(material>1.5){albedo=vec3(.61,.258,.106);gloss=.13;}
 if(material>2.5){albedo=vec3(.42,.263,.117);gloss=.78;}
 if(material>3.5){albedo=vec3(.61,.531,.37);gloss=.17;}
 if(material>4.5){albedo=vec3(.195,.158,.122);gloss=.21;}
 float weave=sin(rest.y*181.+rest.x*70.)*sin(rest.z*148.-rest.y*31.);
 albedo*=.78+.33*grit+.17*dust+.065*wear+.065*weave;
 vec3 warm=normalize(vec3(-.62,.7,.21)),cool=normalize(vec3(.61,.68,-.45));
 float key=max(0.,dot(N,warm)),sky=max(0.,dot(N,cool));
 float edge=pow(1.-max(0.,dot(N,V)),3.);
 vec3 light=vec3(.28,.315,.32)+key*vec3(.88,.56,.26)+sky*vec3(.37,.66,.78);
 float metal=step(2.5,material)*(1.-step(3.5,material));
 vec3 h=reflect(-V,N);
 float rib=pow(max(0.,1.-abs(h.y-.4)),22.);
 vec3 c=albedo*light*(.84+.16*seam);
 c+=gloss*(.6+.4*grit)*(vec3(.25,.55,.63)*(.72*edge+pow(sky,6.)+.6*rib)+vec3(.89,.44,.15)*pow(key,8.));
 c+=metal*vec3(.44,.285,.073)*rib;
 c+=vec3(.07,.59,.49)*energy*max(0.,dot(N,vec3(.28,.75,.58)))*.38;
 c+=vec3(1.,.5,.13)*flash*max(0.,dot(N,vec3(-.12,.44,.88)))*.84;
 gl_FragColor=vec4(c,1.);
}`
const P = (x: number, y: number, z: number) => new V(x, y, z)
const between = V.Lerp
const unit = (a: V, b: V) => Quaternion.FromUnitVectorsToRef(a, b, Quaternion.Identity())
const move = (p: V) => Matrix.Translation(p.x, p.y, p.z)
type Section = { p: V; x: number; y: number; b: number; next?: number; mix?: number; ridge?: number }
type XYZ = [number, number, number]

// Model space is decimetres, +Z along the bore. One weighted mesh per arm.
// Bones are bound in the closed grip. The wrist stays on the handle even as
// the elbow follows a different arc from the weapon during recoil.
export function gauntlet(scene: Scene, left: boolean) {
  const name = left ? 'support' : 'trigger'
  const rig = new Skeleton(name, name, scene)
  rig.useTextureToStoreBoneMatrices = false
  const positions: number[] = [],
    indices: number[] = [],
    uvs: number[] = [],
    weights: number[] = [],
    joints: number[] = []
  function loft(rows: Section[], material: number, reference = V.Up(), segments = 16) {
    let axis = reference
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const tangent = rows[Math.min(i + 1, rows.length - 1)].p
        .subtract(rows[Math.max(0, i - 1)].p)
        .normalize()
      if (Math.abs(V.Dot(axis, tangent)) > 0.98) axis = V.Right()
      const side = V.Cross(axis, tangent).normalize()
      axis = V.Cross(tangent, side).normalize()
      const start = positions.length / 3
      for (let j = 0; j < segments; j++) {
        const a = (2 * pi * j) / segments
        const ridge = 1 + (row.ridge ?? 0) * (Math.sin(5 * a + 0.64 * i) + 0.45 * Math.sin(9 * a - i))
        const v = row.p
          .add(side.scale(Math.cos(a) * row.x * ridge))
          .add(axis.scale(Math.sin(a) * row.y * ridge))
        positions.push(v.x, v.y, v.z)
        joints.push(row.b, row.next ?? row.b, 0, 0)
        const blend = row.mix ?? 0
        weights.push(1 - blend, blend, 0, 0)
        uvs.push(material, ridge)
        if (i) {
          const k = start + j,
            l = start + ((j + 1) % segments)
          indices.push(k - segments, l - segments, k, l - segments, l, k)
        }
      }
    }
  }
  const wrist = left ? P(-0.57, -1.11, -1.02) : P(0.26, -0.98, -1.335)
  const axis = left ? P(-0.65, -0.57, -0.58).normalize() : P(0.32, -0.42, -0.83).normalize()
  const elbow = wrist.add(axis.scale(2.84))
  const ulna = new Bone('forearm', rig, null, move(elbow))
  const palm = new Bone('wrist', rig, ulna, move(wrist.subtract(elbow)))
  const palmId = 1
  const sleeve = (d: number, r: number, wrinkle = 0): Section => ({
    p: wrist.add(axis.scale(d)),
    x: r,
    y: r * 0.935,
    b: 0,
    next: 1,
    mix: Math.max(0, Math.min(1, 0.76 - d * 3)),
    ridge: wrinkle
  })
  const band = (from: number, to: number, r: number, kind: number, edge = 0.018) => {
    loft(
      [sleeve(from, r - 0.038), sleeve(from + edge, r), sleeve(to - edge, r), sleeve(to, r - 0.035)],
      kind,
      V.Up(),
      32
    )
  }
  loft(
    [
      sleeve(-0.18, 0.294),
      sleeve(-0.08, 0.36),
      sleeve(0.06, 0.354),
      sleeve(0.14, 0.335),
      sleeve(0.22, 0.37),
      sleeve(0.34, 0.389),
      sleeve(0.6, 0.397)
    ],
    1,
    V.Up(),
    28
  )
  for (let i = 0; i < 4; i++) band(0.065 + i * 0.056, 0.11 + i * 0.056, 0.388 + i * 0.006, 0, 0.012)
  band(0.29, 0.51, 0.449, 1)
  band(0.3, 0.372, 0.457, 3)
  band(0.388, 0.421, 0.459, 4, 0.008)
  band(0.46, 0.531, 0.467, 3)
  const cloth = [sleeve(0.47, 0.412), sleeve(0.56, 0.477, 0.032)]
  for (let i = 0; i < 42; i++) {
    const d = i / 41
    cloth.push(
      sleeve(
        0.61 + 2.49 * d,
        0.484 + 0.139 * d + 0.028 * Math.sin(i * 1.7) * Math.exp(-d * 4),
        0.036 + 0.033 * Math.exp(-d * 6)
      )
    )
  }
  loft(cloth, 2, V.Up(), 32)
  band(0.74, 0.85, 0.56, 4)
  band(0.884, 0.932, 0.554, 1, 0.012)
  band(1.64, 1.78, 0.602, 1)
  const hand = left
    ? [
        wrist.add(axis.scale(0.13)),
        wrist,
        P(-0.55, -1.04, -0.87),
        P(-0.53, -0.96, -0.67),
        P(-0.475, -0.93, -0.47),
        P(-0.392, -0.92, -0.35)
      ]
    : [
        wrist.add(axis.scale(0.13)),
        wrist,
        P(0.23, -0.88, -1.17),
        P(0.26, -0.858, -0.966),
        P(0.31, -0.87, -0.743),
        P(0.31, -0.88, -0.607)
      ]
  const sizes = [
    [0.23, 0.29],
    [0.31, 0.346],
    [0.304, 0.39],
    [0.26, 0.421],
    [0.216, 0.382],
    [0.134, 0.29]
  ]
  loft(
    hand.map((p, i) => ({
      p,
      x: sizes[i][0],
      y: sizes[i][1],
      b: palmId,
      next: 0,
      mix: i === 0 ? 0.38 : i === 1 ? 0.16 : 0,
      ridge: 0.025
    })),
    0,
    V.Up(),
    24
  )
  // Ribbed leather reinforcement over the knuckles. Each pad follows
  // the back of the palm and tapers into the cuff.
  for (const h of [-0.61, -0.203, 0.203, 0.61]) {
    const pad = hand.slice(1).map((point, i) => {
      const [rx, ry] = sizes[i + 1]
      const edge = i === 0 || i === 4
      const p = point.add(P((left ? -1 : 1) * rx * Math.sqrt(1 - h * h), h * ry, 0))
      return { p, x: edge ? 0.004 : 0.047, y: edge ? 0.016 : 0.065, b: palmId }
    })
    loft(pad, 1, V.Up(), 12)
  }
  const digits: Bone[][] = []
  const thumbGrip: Quaternion[] = []
  function digit(id: string, coords: XYZ[], r: number) {
    const path = coords.map((v) => P(...v))
    // Oppose the thumb across the near side of a round handle. Preserve
    // each phalanx length by rotating its bind direction to the new line.
    if (left && id === 'thumb') {
      const arc = [path[0], P(-0.485, -0.532, -0.81), P(-0.193, -0.477, -0.645), P(0.019, -0.595, -0.511)]
      let parent = Quaternion.Identity()
      for (let i = 0; i < 3; i++) {
        const aim = unit(path[i + 1].subtract(path[i]).normalize(), arc[i + 1].subtract(arc[i]).normalize())
        thumbGrip.push(parent.conjugate().multiply(aim))
        parent = aim
      }
    }
    const bones: Bone[] = []
    const start = rig.bones.length
    for (let i = 0; i < 3; i++)
      bones.push(new Bone(id + i, rig, bones[i - 1] ?? palm, move(path[i].subtract(path[i - 1] ?? wrist))))
    digits.push(bones)
    const rows: Section[] = []
    for (let i = 0; i < 3; i++) {
      const b = start + i
      for (const [u, w] of [
        [0, 1.06],
        [0.17, 1.02],
        [0.31, 0.95],
        [0.68, 0.94],
        [0.82, 0.96],
        [0.9, 0.905]
      ]) {
        const radius = r * w * (1 - i * 0.079)
        rows.push({
          p: between(path[i], path[i + 1], u),
          x: radius,
          y: radius * 0.95,
          b,
          next: u < 0.3 ? (i ? b - 1 : 1) : Math.min(start + 2, b + 1),
          mix: u === 0 ? 0.5 : u === 0.17 ? 0.24 : u === 0.9 ? 0.32 : u === 0.82 ? 0.14 : 0,
          ridge: 0.019
        })
      }
    }
    for (const [u, w] of [
      [1, 0.67],
      [1.11, 0.42],
      [1.16, 0.018]
    ])
      rows.push({ p: between(path[2], path[3], u), x: r * w, y: r * w, b: start + 2 })
    loft(rows, 0, V.Up(), 14)
    for (const i of [0, 1]) {
      const startAt = i * 6
      const pad = rows.slice(startAt, startAt + 5).map((row, j) => ({
        ...row,
        x: row.x * (j === 0 || j === 4 ? 0.99 : 1.075),
        y: row.y * (j === 0 || j === 4 ? 0.99 : 1.075)
      }))
      loft(pad, 1, V.Up(), 14)
    }
  }
  if (left) {
    digit(
      'thumb',
      [
        [-0.56, -0.79, -0.93],
        [-0.54, -0.62, -0.64],
        [-0.47, -0.492, -0.337],
        [-0.376, -0.448, -0.073]
      ],
      0.136
    )
    for (let i = 0; i < 4; i++) {
      const y = -0.685 - 0.167 * i,
        z = -0.34 - i * 0.111
      digit(
        ['index', 'middle', 'ring', 'little'][i],
        [
          [-0.51, y, z - 0.16],
          [-0.414, y, z + 0.09],
          [-0.183, y - 0.038, z + 0.189],
          [0.034, y - 0.055, z + 0.2]
        ],
        0.102 - i * 0.005
      )
    }
  } else {
    digit(
      'thumb',
      [
        [0.015, -0.906, -1.24],
        [-0.24, -0.793, -1.16],
        [-0.338, -0.64, -0.931],
        [-0.302, -0.578, -0.68]
      ],
      0.14
    )
    digit(
      'index',
      [
        [0.302, -0.627, -0.662],
        [0.275, -0.585, -0.32],
        [0.168, -0.646, -0.077],
        [-0.04, -0.664, -0.047]
      ],
      0.113
    )
    for (let i = 0; i < 3; i++) {
      const y = -0.85 - 0.172 * i,
        z = -0.53 - i * 0.076
      digit(
        ['middle', 'ring', 'little'][i],
        [
          [0.326, y, z - 0.16],
          [0.238, y, z + 0.068],
          [-0.031, y - 0.019, z + 0.11],
          [-0.239, y, z - 0.036]
        ],
        0.112 - i * 0.009
      )
    }
  }
  const mesh = new Mesh(name + '-glove', scene)
  const data = new VertexData()
  const normals: number[] = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.positions = positions
  data.indices = indices
  data.uvs = uvs
  data.normals = normals
  data.matricesIndices = joints
  data.matricesWeights = weights
  data.applyToMesh(mesh)
  mesh.skeleton = rig
  mesh.isPickable = false
  mesh.alwaysSelectAsActiveMesh = true
  const mat = new ShaderMaterial(
    name + '-diving-suit',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: ['world', 'worldViewProjection', 'flash', 'energy']
    }
  )
  mat.backFaceCulling = false
  mesh.material = mat
  mesh.scaling.setAll(0.1)
  const side = left ? -1 : 1
  const grip = P(-0.203, -0.91, -0.475)
  const anchor = grip.subtract(wrist)
  const shoulder = P(side * 0.212, -0.217, -0.026)
  return {
    mesh,
    rig,
    pose(
      root: Node,
      shift: V,
      rotation: Quaternion,
      open: number,
      pull: number,
      flare: number,
      energy: number,
      clamp = 0,
      thumb = 0,
      point = 0,
      effort = 0
    ) {
      mesh.rotation.copyFrom(root.rotation)
      mesh.position.copyFrom(root.position)
      const matrix = mesh.computeWorldMatrix(true)
      const inv = matrix.clone().invert()
      // Turn the support hand about the object in the palm. The fingers
      // then stay on the grip as the wrist rolls and the elbow swings.
      const offset = left
        ? grip.add(shift).subtract(anchor.applyRotationQuaternion(rotation))
        : wrist.add(shift)
      const at = V.TransformCoordinates(offset, matrix)
      const line = at.subtract(shoulder)
      const d = Math.min(0.594, Math.max(0.115, line.length()))
      line.normalize()
      const pole = P(side * (0.69 + 0.31 * effort), -1, -0.18)
      const out = pole.subtract(line.scale(V.Dot(line, pole))).normalize()
      const along = (d * d + 0.284 ** 2 - 0.315 ** 2) / (2 * d)
      const bend = Math.sqrt(Math.max(0, 0.284 ** 2 - along * along))
      const elbowWorld = at.subtract(line.scale(along)).add(out.scale(bend))
      const towards = V.TransformCoordinates(elbowWorld, inv).subtract(offset).normalize()
      const twist = Quaternion.Slerp(Quaternion.Identity(), rotation, 0.57)
      const q = unit(axis.applyRotationQuaternion(twist), towards).multiply(twist)
      ulna.setPosition(offset.add(towards.scale(2.84)))
      ulna.setRotationQuaternion(q)
      palm.setRotationQuaternion(q.conjugate().multiply(rotation))
      for (let i = 0; i < digits.length; i++) {
        const [a, b, c] = digits[i]
        if (left && i === 0) {
          const spread = Quaternion.RotationYawPitchRoll(-0.212 * open, -0.103 * open, 0)
          a.setRotationQuaternion(Quaternion.Slerp(spread, thumbGrip[0], clamp))
          b.setRotationQuaternion(
            Quaternion.Slerp(Quaternion.RotationYawPitchRoll(-0.147 * open, 0, 0), thumbGrip[1], clamp)
          )
          c.setRotationQuaternion(Quaternion.Slerp(Quaternion.Identity(), thumbGrip[2], clamp))
        } else if (left) {
          const flex = open * (1.17 - 0.082 * i)
          const curl = clamp * (1.12 - 0.126 * i)
          a.rotation = P((i - 2.5) * 0.113 * flex + 0.075 * curl, 0.186 * curl - 0.46 * flex, 0.09 * flex)
          b.rotation = P(0, 0.286 * curl - 0.61 * flex, 0)
          c.rotation = P(0, 0.492 * curl - 0.35 * flex, 0)
        } else if (i === 1) {
          a.rotation = P(-0.134 * point, 0.316 * point - 0.22 * pull, 0.056 * point)
          b.rotation = P(0, 0.376 * point - 0.35 * pull, 0)
          c.rotation = P(0, 0.309 * point - 0.18 * pull, 0)
        } else if (i === 0) {
          a.rotation = P(-0.374 * thumb, -0.186 * thumb, 0.175 * thumb)
          b.rotation = P(0.138 * thumb, 0.242 * thumb, 0)
          c.rotation = P(0.25 * thumb, 0.214 * thumb, 0)
        } else {
          a.rotation = P(0, -0.041 * effort, 0)
          b.rotation = P(0, -0.06 * effort, 0)
          c.rotation = P(0, -0.078 * effort, 0)
        }
      }
      mat.setFloat('flash', flare).setFloat('energy', energy)
    }
  }
}
