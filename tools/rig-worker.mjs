// Offline skinning and glTF animation export for the measured pump worker.
import { readFileSync, writeFileSync } from 'node:fs'
import { bakeVisibility } from './bake-visibility.mjs'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { Vector3 as V, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector.js'

const bundled = await build({
  stdin: {
    contents:
      "export { rig } from './src/pump/worker-rig.ts';export { runningStep } from './src/pump/worker-run.ts';export * from './src/pump/worker-motion.ts';export * from './src/pump/worker-dynamics.ts'",
    resolveDir: process.cwd()
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false
})
const mod = { exports: {} }
new Function('module', 'exports', 'require', bundled.outputFiles[0].text)(
  mod,
  mod.exports,
  createRequire(import.meta.url)
)
const {
  workerMotion,
  unhookPose,
  separation,
  ease,
  driveDistance,
  runningStep,
  strideOffset,
  recoveryClock,
  stepLength,
  runSpeed,
  WorkerDynamics,
  mixPose,
  releasePose
} = mod.exports
const input = readFileSync('art/station/worker-retopo.glb')
const jsonEnd = 20 + input.readUInt32LE(12)
const g = JSON.parse(input.subarray(20, jsonEnd))
const binary = Buffer.from(input.subarray(jsonEnd + 8))
const primitive = g.meshes[0].primitives[0],
  attr = primitive.attributes
const xyz = g.accessors[attr.POSITION]
const pos = new Float32Array(
  binary.buffer,
  binary.byteOffset + g.bufferViews[xyz.bufferView].byteOffset,
  xyz.count * 3
)
const chunks = [binary]
function append(data, type, componentType = 5126, meta = {}, target) {
  const size = { VEC3: 3, VEC4: 4, MAT4: 16, SCALAR: 1 }[type]
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  const view =
    g.bufferViews.push({ buffer: 0, byteOffset: g.buffers[0].byteLength, byteLength: bytes.length, target }) -
    1
  chunks.push(bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4))
  g.buffers[0].byteLength += Math.ceil(bytes.length / 4) * 4
  return g.accessors.push({ bufferView: view, count: data.length / size, type, componentType, ...meta }) - 1
}
// Repair degenerate source normals, and export a tangent basis for the normal map.
function read(index, Type, components) {
  const a = g.accessors[index]
  return new Type(
    binary.buffer,
    binary.byteOffset + g.bufferViews[a.bufferView].byteOffset + (a.byteOffset || 0),
    a.count * components
  )
}
const normals = read(attr.NORMAL, Float32Array, 3),
  uv = read(attr.TEXCOORD_0, Float32Array, 2),
  idx = read(primitive.indices, Uint32Array, 1)
const basis = Array.from({ length: xyz.count }, () => ({ t: V.Zero(), b: V.Zero(), n: V.Zero() }))
for (let i = 0; i < idx.length; i += 3) {
  const [a, b, c] = idx.subarray(i, i + 3)
  const edge = (k) => V.FromArray(pos, k * 3).subtract(V.FromArray(pos, a * 3))
  const u = (k) => uv[k * 2] - uv[a * 2],
    v = (k) => uv[k * 2 + 1] - uv[a * 2 + 1]
  const d = u(b) * v(c) - u(c) * v(b),
    p = edge(b),
    q = edge(c)
  const n = V.Cross(p, q)
  for (const k of [a, b, c]) {
    basis[k].n.addInPlace(n)
    if (Math.abs(d) < 1e-10) continue
    basis[k].t.addInPlace(p.scale(v(c) / d).subtract(q.scale(v(b) / d)))
    basis[k].b.addInPlace(q.scale(u(b) / d).subtract(p.scale(u(c) / d)))
  }
}
const tangents = new Float32Array(4 * xyz.count)
for (const [i, { n, t, b }] of basis.entries()) {
  const normal = V.FromArray(normals, i * 3)
  if (normal.lengthSquared() < 1e-8) normal.copyFrom(n.lengthSquared() ? n : V.Up())
  normal.normalize().toArray(normals, i * 3)
  let tangent = t.subtract(normal.scale(V.Dot(t, normal)))
  if (tangent.lengthSquared() < 1e-10)
    tangent = V.Cross(normal, Math.abs(normal.y) < 0.8 ? V.Up() : V.Right())
  tangent.normalize().toArray(tangents, i * 4)
  tangents[i * 4 + 3] = V.Dot(V.Cross(normal, tangent), b) < 0 ? -1 : 1
}
attr.TANGENT = append(tangents, 'VEC4', 5126, {}, 34962)
const skeleton = mod.exports.rig
const bind = skeleton.map(([, , x, y, z]) => new V(x, y, z))
const inverse = []
const gltfPosition = (v) => [v.x, v.y, -v.z]
for (const [i, [name, parent]] of skeleton.entries()) {
  const local = parent < 0 ? bind[i] : bind[i].subtract(bind[parent])
  inverse.push(...Matrix.Translation(-bind[i].x, -bind[i].y, bind[i].z).asArray())
  const children = skeleton.flatMap(([, p], k) => (p === i ? [k + 1] : []))
  g.nodes.push({ name, translation: gltfPosition(local), children: children.length ? children : undefined })
}
g.nodes[0].name = 'Pump worker'
g.nodes[0].skin = 0
g.scenes[0].nodes.push(15)
g.skins = [
  {
    name: 'Worker',
    skeleton: 15,
    joints: skeleton.map((_, i) => i + 1),
    inverseBindMatrices: append(new Float32Array(inverse), 'MAT4')
  }
]
const ids = new Uint8Array(xyz.count * 4),
  weights = new Float32Array(ids.length)
const smooth = (a, b, y) => {
  const u = Math.max(0, Math.min(1, (y - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
xyz.min = [Infinity, Infinity, Infinity]
xyz.max = [-Infinity, -Infinity, -Infinity]
for (let i = 0; i < xyz.count; i++) {
  for (let j = 0; j < 3; j++) {
    const v = (pos[3 * i + j] *= 1.78)
    xyz.min[j] = Math.min(xyz.min[j], v)
    xyz.max[j] = Math.max(xyz.max[j], v)
  }
  const x = Math.abs(pos[3 * i]),
    y = pos[3 * i + 1],
    left = pos[3 * i] < 0
  const z = -pos[3 * i + 2],
    side = +!left
  const a = left ? 2 : 7
  // Trace the gap in the scan up to the armpit. A single diagonal cut
  // drags ribs with the sleeve and passes through the belt on deep bends.
  const edge = Math.min(0.312, 0.22 + 0.55 * Math.max(0, 1.367 - y))
  const pit = smooth(edge - 0.019, edge + 0.021, x)
  const cap = smooth(0.161, 0.307, x + 0.23 * (y - 1.5)) * (1 - smooth(1.548, 1.68, y))
  const sleeve = (pit + (cap - pit) * smooth(1.36, 1.5, y)) * smooth(0.805, 0.87, y)
  const hand = 1 - smooth(1.02, 1.106, y)
  // Exclude the thumb on the inner edge of each glove from the fist curl.
  const fingers = (1 - smooth(0.955, 1.004, y)) * smooth(0.411, 0.448, x)
  const upper = smooth(1.216, 1.368, y)
  const elbow =
    (1 - smooth(0.012, 0.097, Math.abs(y - 1.29))) * smooth(-0.044, 0.092, z) * smooth(0.259, 0.332, x)
  const upperRoll = (1 - smooth(1.327, 1.531, y)) * smooth(0.199, 0.296, x)
  const lowerRoll = 1 - smooth(1.115, 1.247, y)
  const cuff = sleeve * (1 - elbow) * (1 - upper - hand)
  const arm = sleeve * (1 - elbow) * upper
  // The seat of the overalls wraps around the hip, including the inner
  // seam. Spread the bend above and below the crease when crouching.
  const fold = 0.97 + 0.038 * smooth(0.03, 0.16, x)
  const leg = (1 - sleeve) * (1 - smooth(fold - 0.194, fold + 0.176, y))
  const pelvis = 1 - sleeve - leg
  const boot = 1 - smooth(0.121, 0.227, y)
  const toe = 1 - smooth(-0.158, -0.05, z)
  const knee = (1 - smooth(0.012, 0.143, Math.abs(y - 0.55))) * (1 - smooth(-0.047, 0.066, z))
  const thigh = smooth(0.447, 0.66, y)
  // Keep the harness on the chest and leave the belt buckles on the pelvis.
  const lumbar = smooth(1.122, 1.257, y)
  const mid = smooth(1.19, 1.377, y)
  const rib = smooth(1.33, 1.51 - 0.139 * smooth(0.097, 0.23, x), y)
  const neck = smooth(1.57, 1.684, y) * (1 - smooth(0.088, 0.16, x))
  const head = smooth(1.661, 1.742, y)
  const collar = smooth(0.036, 0.207, x) * smooth(1.4, 1.595, y)
  const chest = pelvis * rib * (1 - head) * (1 - neck)
  const mix = [
    [a, arm * (1 - upperRoll)],
    [22 + side, arm * upperRoll],
    [a + 1, cuff * (1 - lowerRoll)],
    [24 + side, cuff * lowerRoll],
    [26 + side, sleeve * elbow],
    [12 + side, sleeve * hand * (1 - fingers)],
    [30 + side, sleeve * hand * fingers],
    [a + 2, leg * (1 - knee) * thigh],
    [28 + side, leg * knee],
    [a + 3, leg * (1 - knee) * (1 - thigh - boot)],
    [a + 4, leg * boot * (1 - toe)],
    [20 + side, leg * boot * toe],
    [14, pelvis * (1 - lumbar)],
    [0, pelvis * lumbar * (1 - mid)],
    [15, pelvis * mid * (1 - rib)],
    [16, chest * (1 - collar)],
    [18 + side, chest * collar],
    [17, pelvis * neck * (1 - head)],
    [1, pelvis * head]
  ]
    .filter(([, w]) => w > 1e-6)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
  const sum = mix.reduce((s, [, w]) => s + w, 0)
  for (const [j, [id, w]] of mix.entries()) {
    ids[i * 4 + j] = id
    weights[i * 4 + j] = w / sum
  }
}
// Diffuse along the surface, including duplicate vertices on UV seams.
// Nearby but disconnected surfaces (glove and hip, armpit and chest) never
// exchange weights. Keep the four strongest influences per vertex.
const welded = new Map()
const vertices = Array.from({ length: xyz.count }, (_, i) => {
  const key = pos.subarray(i * 3, i * 3 + 3).join(',')
  if (!welded.has(key)) {
    const w = new Float32Array(skeleton.length)
    for (let j = 0; j < 4; j++) w[ids[i * 4 + j]] += weights[i * 4 + j]
    // Do not blur across the wrist band, helmet or the forefoot hinge.
    const y = pos[i * 3 + 1]
    const rate = y > 1.735 ? 0 : y < 0.16 || (Math.abs(pos[i * 3]) > 0.36 && y < 1.12) ? 0.15 : 0.39
    // The armpit forms a continuous sheet in this scan. Relax the
    // transition along the underarm, not across the gap to the ribs.
    const x = Math.abs(pos[i * 3])
    const pit =
      smooth(0.119, 0.193, x) *
      (1 - smooth(0.259, 0.342, x)) *
      smooth(1.236, 1.367, y) *
      (1 - smooth(1.47, 1.578, y))
    welded.set(key, { w, next: w.slice(), rate, pit, neighbors: new Set() })
  }
  return welded.get(key)
})
for (let i = 0; i < idx.length; i += 3) {
  for (let j = 0; j < 3; j++) {
    const a = vertices[idx[i + j]],
      b = vertices[idx[i + ((j + 1) % 3)]]
    a.neighbors.add(b)
    b.neighbors.add(a)
  }
}
for (let pass = 0; pass < 33; pass++) {
  for (const { w, next, neighbors, rate: base, pit } of welded.values()) {
    const rate = pass < 5 ? base : pit * 0.581
    if (!rate || !neighbors.size) {
      next.set(w)
      continue
    }
    next.fill(0)
    for (const v of neighbors) for (let k = 0; k < w.length; k++) next[k] += v.w[k]
    for (let k = 0; k < w.length; k++) next[k] = w[k] * (1 - rate) + (rate * next[k]) / neighbors.size
  }
  for (const v of welded.values()) [v.w, v.next] = [v.next, v.w]
}
for (const [i, { w }] of vertices.entries()) {
  // Keep total sleeve and torso influences continuous when reducing
  // to four slots. Losing even a tiny piece of the torso at this seam
  // stretches a triangle when the hand reaches for the ground.
  const side = +(pos[3 * i] > 0)
  const a = side ? 7 : 2
  const shoulder = [a, a + 1, 22 + side, 24 + side, 26 + side]
  const trunk = [0, 15, 16, 17, 18 + side]
  function mergeSmall(group) {
    const ranked = group.filter((k) => w[k] > 0).sort((a, b) => w[b] - w[a])
    if (ranked.length <= 2) return
    const sum = ranked.reduce((sum, k) => sum + w[k], 0)
    const scale = sum / (w[ranked[0]] + w[ranked[1]])
    w[ranked[0]] *= scale
    w[ranked[1]] *= scale
    for (const k of ranked.slice(2)) w[k] = 0
  }
  if (
    pos[3 * i + 1] > 1.224 &&
    pos[3 * i + 1] < 1.56 &&
    shoulder.some((k) => w[k] > 0) &&
    trunk.some((k) => w[k] > 0)
  ) {
    mergeSmall(shoulder)
    mergeSmall(trunk)
  }
  const best = Array.from(w.keys())
    .sort((a, b) => w[b] - w[a])
    .slice(0, 4)
  const total = best.reduce((sum, id) => sum + w[id], 0)
  for (let j = 0; j < 4; j++) {
    ids[i * 4 + j] = best[j]
    weights[i * 4 + j] = w[best[j]] / total
  }
}
attr._VISIBILITY = append(bakeVisibility(pos, normals, idx), 'SCALAR', 5126, {}, 34962)
attr.JOINTS_0 = append(ids, 'VEC4', 5121, {}, 34962)
attr.WEIGHTS_0 = append(weights, 'VEC4', 5126, {}, 34962)
g.animations = []
function clip(name, duration, frames, pose) {
  const times = Float32Array.from({ length: frames + 1 }, (_, i) => (i * duration) / frames)
  const input = append(times, 'SCALAR', 5126, { min: [0], max: [times[frames]] })
  const tracks = skeleton.map(() => ({ rotation: [], translation: [] }))
  for (const t of times) {
    const keys = pose(t)
    // Motion solver returns model-space skin matrices. Convert back to
    // parent-local joint transforms, reflecting the Z axis into glTF.
    const absolute = keys.map((key, i) => Matrix.Translation(...bind[i].asArray()).multiply(key))
    for (const [i, [, parent]] of skeleton.entries()) {
      const m = parent < 0 ? absolute[i] : absolute[i].multiply(absolute[parent].clone().invert())
      const q = Quaternion.FromRotationMatrix(m).normalize()
      const r = [-q.x, -q.y, q.z, q.w],
        track = tracks[i]
      const flip = track.rotation.length && r.reduce((n, v, k) => n + v * track.rotation.at(k - 4), 0) < 0
      track.rotation.push(...r.map((v) => (flip ? -v : v)))
      track.translation.push(...gltfPosition(m.getTranslation()))
    }
  }
  const samplers = [],
    channels = []
  for (const [i, track] of tracks.entries())
    for (const path of ['rotation', 'translation']) {
      if (path === 'translation' && i !== 14) continue
      const output = append(new Float32Array(track[path]), path === 'rotation' ? 'VEC4' : 'VEC3')
      channels.push({ sampler: samplers.length, target: { node: i + 1, path } })
      samplers.push({ input, output, interpolation: 'LINEAR' })
    }
  g.animations.push({ name, samplers, channels })
}
const anchors = Array.from({ length: 4 }, () => V.Zero())
const pose = (t, escape, free, distance = 0) =>
  workerMotion(bind, anchors, t, 1, escape, free, distance, 0.6).joints
// Bake one unobstructed simulation for DCC previews. Gameplay simulates
// its own fall against the actual room. Export clips in place as before.
const launch = releasePose(bind)
clip('Break free', separation, 50, (t) => unhookPose(bind, pose(t, 0, t), launch, t))
// End the in-place recovery on the same left-foot phase as the loop.
// Solve the time on an empty floor and blend out the slight asymmetry of
// the live sprint over its final step. Playback in a DCC then needs no cut.
const reference = new WorkerDynamics(bind)
reference.advance(1)
const clock = (t) => recoveryClock(t - reference.landed)
let lo = 1,
  hi = 3
for (let n = 0; n < 32; n++) {
  const t = (lo + hi) / 2
  if (runningStep(driveDistance(clock(t))).phase < 2 + strideOffset) lo = t
  else hi = t
}
const run = (t) => pose(t, 4, 0, stepLength * 6 + t * runSpeed)
const simulation = new WorkerDynamics(bind)
let previous = 0
clip('Fall and recover', hi, Math.ceil(hi * 60), (t) => {
  if (simulation.recovery < 1) simulation.advance(t - previous)
  previous = t
  if (simulation.recovery === 0) return simulation.skin()
  const age = clock(t)
  const getUp = workerMotion(
    bind,
    anchors,
    t + separation,
    1,
    age,
    0,
    driveDistance(age),
    0.6,
    0,
    false,
    true
  ).joints
  if (simulation.recovery < 1) return mixPose(bind, simulation.skin(), getUp, simulation.recovery)
  if (t < hi - 0.22) return getUp
  return mixPose(bind, getUp, run(t - hi), ease(t, hi - 0.22, hi))
})
clip('Run', (stepLength * 2) / runSpeed, 48, run)
g.asset.generator = 'Abyss Echo / worker rig'
const raw = Buffer.from(JSON.stringify(g))
const json = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)])
const header = Buffer.alloc(20),
  bin = Buffer.alloc(8)
header.write('glTF')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(28 + json.length + g.buffers[0].byteLength, 8)
header.writeUInt32LE(json.length, 12)
header.write('JSON', 16)
bin.writeUInt32LE(g.buffers[0].byteLength)
bin.write('BIN', 4)
writeFileSync('art/station/worker-rigged.glb', Buffer.concat([header, json, bin, ...chunks]))
console.log(
  'Skinned vertices:',
  xyz.count,
  'Bones:',
  bind.length,
  'Clips:',
  g.animations.map((a) => a.name)
)
