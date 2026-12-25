import { Vector3 as V, Quaternion as Q } from '@babylonjs/core/Maths/math.vector.js'
import {
  separation,
  fallTravel,
  leadPlant,
  workerMotion,
  suitScale,
  stepLength,
  strideOffset
} from '../src/pump/worker-motion.ts'
import { WorkerDynamics, releasePose, mixPose, parent, unhookPose } from '../src/pump/worker-dynamics.ts'
import { runningStep, sampleRun, driveDistance, catchDistance, secondStep } from '../src/pump/worker-run.ts'
import { exitPath, exitTarget, clearRun } from '../src/pump/evacuation.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const file = readFileSync(new URL('../art/station/worker-rigged.glb', import.meta.url))
const end = 20 + file.readUInt32LE(12)
const doc = JSON.parse(file.subarray(20, end))
const skin = doc.skins[0]
function data(id) {
  const a = doc.accessors[id],
    view = doc.bufferViews[a.bufferView]
  const ArrayType = { 5121: Uint8Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType]
  return new ArrayType(
    file.buffer,
    file.byteOffset + end + 8 + view.byteOffset,
    view.byteLength / ArrayType.BYTES_PER_ELEMENT
  )
}
test('worker has one connected skeleton and consistent inverse bind transforms', () => {
  assert.equal(doc.nodes.find((n) => n.mesh === 0).skin, 0)
  assert.equal(skin.joints.length, 32)
  const visited = new Set()
  const inverse = data(skin.inverseBindMatrices)
  function visit(index, parent) {
    assert.ok(!visited.has(index))
    visited.add(index)
    const node = doc.nodes[index]
    const world = node.translation.map((v, i) => v + parent[i])
    const id = skin.joints.indexOf(index)
    assert.ok(id >= 0)
    world.forEach((v, k) => assert.ok(Math.abs(v + inverse[id * 16 + 12 + k]) < 1e-5))
    for (const child of node.children ?? []) visit(child, world)
  }
  visit(skin.skeleton, [0, 0, 0])
  assert.equal(visited.size, skin.joints.length)
})
test('baked occlusion covers the whole suit with both shadows and lit surfaces', () => {
  const attr = doc.meshes[0].primitives[0].attributes
  const light = data(attr._VISIBILITY)
  assert.equal(light.length, doc.accessors[attr.POSITION].count)
  assert.ok(light.every((v) => v >= 0 && v <= 1))
  assert.ok(light.some((v) => v < 0.24) && light.some((v) => v > 0.9))
})
test('worker skin weights normalize at every vertex and use all joints', () => {
  const attr = doc.meshes[0].primitives[0].attributes
  const indices = data(attr.JOINTS_0),
    weights = data(attr.WEIGHTS_0)
  const used = new Set()
  assert.equal(indices.length, doc.accessors[attr.POSITION].count * 4)
  assert.equal(weights.length, indices.length)
  for (let i = 0; i < indices.length; i += 4) {
    let total = 0
    for (let k = i; k < i + 4; k++) {
      assert.ok(indices[k] < skin.joints.length && weights[k] >= 0)
      if (weights[k] > 0) used.add(indices[k])
      total += weights[k]
    }
    assert.ok(Math.abs(total - 1) < 1e-5)
  }
  assert.equal(used.size, skin.joints.length)
})
test('escape clips contain timed poses for the entire rig and a seamless run cycle', () => {
  assert.deepEqual(
    doc.animations.map((a) => a.name),
    ['Break free', 'Fall and recover', 'Run']
  )
  for (const clip of doc.animations) {
    const rotated = new Set()
    for (const channel of clip.channels) {
      const { input, output } = clip.samplers[channel.sampler]
      const time = data(input),
        keys = data(output)
      assert.ok(time.length > 1 && time.every((t, i) => (i === 0 ? t === 0 : t > time[i - 1])))
      assert.ok(keys.every(Number.isFinite))
      const rotation = channel.target.path === 'rotation'
      if (rotation) rotated.add(channel.target.node)
      const width = rotation ? 4 : 3
      assert.equal(keys.length, time.length * width)
      if (clip.name === 'Run') {
        const last = keys.slice(-width)
        for (let i = 0; i < width; i++) assert.ok(Math.abs(last[i] - keys[i]) < 0.0001)
      }
    }
    assert.deepEqual(rotated, new Set(skin.joints))
  }
})

test('recovery reference keeps hand, knee and boot targets planted', () => {
  const inv = data(skin.inverseBindMatrices)
  const bind = skin.joints.map((_, i) => new V(-inv[16 * i + 12], -inv[16 * i + 13], inv[16 * i + 14]))
  const positions = data(doc.meshes[0].primitives[0].attributes.POSITION)
  const soles = [[], []]
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i + 1] > 0.11) continue
    soles[positions[i] > 0 ? 1 : 0].push(new V(positions[i], positions[i + 1], -positions[i + 2]))
  }
  const fixed = new Map()
  for (let frame = 1; frame <= 106; frame++) {
    const t = frame / 60
    const { joints } = workerMotion(bind, [V.Zero(), V.Zero(), V.Zero(), V.Zero()], t, 1, t, 0, 0, 0.6)
    const at = (i, p = bind[i]) =>
      V.TransformCoordinates(p, joints[i])
        .scale(suitScale)
        .subtract(new V(0, 0, fallTravel(t)))
    const check = (i, start, end) => {
      if (t < start || t > end) return
      const pos = at(i)
      if (!fixed.has(i)) fixed.set(i, pos)
      assert.ok(V.Distance(fixed.get(i), pos) < 0.012, 'sliding joint ' + i + ' at ' + t)
    }
    check(12, 0.51, 0.94)
    check(13, 0.54, 1.08)
    check(10, 0.6, 1.22)
    check(6, 1.33, 1.76)
    for (const i of [0, 1]) {
      const lowest = Math.min(...soles[i].map((p) => at(i ? 11 : 6, p).y))
      assert.ok(lowest > -0.016, 'submerged boot at ' + t + ': ' + lowest)
      if (!i && t >= 1.33) assert.ok(lowest < 0.016, 'floating boot at ' + t)
    }
  }
})

function physicsRig(options = {}) {
  const inv = data(skin.inverseBindMatrices)
  const bind = skin.joints.map((_, i) => new V(-inv[i * 16 + 12], -inv[i * 16 + 13], inv[i * 16 + 14]))
  return new WorkerDynamics(bind, options)
}
test('simulation starts on the release pose and contacts the floor with knees and gloves', () => {
  const rig = physicsRig()
  const launch = releasePose(rig.bind)
  assert.equal(rig.bodies.length, 15)
  assert.equal(rig.world.constraints.length, 14)
  assert.ok(rig.bodies.every((b) => b.mass > 0 && b.shapes.length))
  for (const [i, m] of rig.skin().entries()) assert.ok(m.equalsWithEpsilon(launch[i], 1e-5))
  const releaseY = rig.pivot(14).y
  rig.advance(0.25)
  assert.equal(rig.landed, -1, 'an initial boot scrape cannot complete the rescue')
  rig.advance(0.066667)
  assert.ok(releaseY - rig.pivot(14).y > 0.58, 'weight must drop before sliding forward')
  assert.ok(Math.abs(rig.travel.z) < 0.38)
  rig.advance(0.28)
  assert.ok(rig.pivot(1).y < 0.37 && rig.pivot(1).y > 0.23, 'elbows should give without faceplant')
  rig.advance(0.1)
  assert.ok([5, 10].some((i) => rig.surfaces.has(i)))
  assert.ok(rig.hands.every((t) => t > rig.landed && t < 0.62))
  assert.ok(Math.abs(rig.hands[0] - rig.hands[1]) > 0.015)
  assert.ok(!rig.surfaces.has(1), 'helmet struck floor')
  assert.ok(rig.travel.z < -0.34 && rig.travel.z > -0.64)
  assert.ok(rig.pivot(14).y < 0.55 && rig.pivot(1).y > 0.3)
})
test('gravity, launch height and a rotated wall change the landing', () => {
  const normal = physicsRig(),
    high = physicsRig({ lift: 0.55 }),
    air = physicsRig({ gravity: 0, lift: 0.4 })
  for (const rig of [normal, high, air]) rig.advance(0.8)
  assert.ok(high.landed > normal.landed + 0.08)
  assert.ok(high.hands.every((hit, i) => hit > normal.hands[i]))
  assert.equal(air.landed, -1)
  assert.equal(air.recovery, 0)
  const blocked = physicsRig({
    origin: new V(1, 0, -1),
    yaw: Math.PI / 2,
    walls: [{ x: -0.25, z: -1, r: 0.1, rz: 2 }]
  })
  blocked.advance(0.65)
  assert.ok(blocked.travel.x > -0.42 && blocked.travel.x < 0.1)
  blocked.advance(1.25)
  assert.ok(blocked.landed > 0 && blocked.travel.x > normal.travel.z + 0.14)
  const supported = physicsRig({ walls: [{ x: 0, z: -0.85, r: 2, rz: 0.1 }] })
  supported.advance(0.67)
  assert.ok(supported.surfaces.has(6) && supported.surfaces.has(11) && supported.landed > 0)
})
test('substeps are frame-rate independent and skin bones do not stretch under load', () => {
  const slow = physicsRig(),
    fast = physicsRig()
  for (let n = 0; n < 30; n++) {
    slow.advance(1 / 30)
    for (let k = 0; k < 4; k++) fast.advance(1 / 120)
    assert.ok(V.Distance(fast.travel, slow.travel) < 1e-6)
    const bind = slow.bind,
      t = slow.clock
    const recovery = workerMotion(
      bind,
      Array.from({ length: 4 }, () => V.Zero()),
      t,
      1,
      t,
      0,
      0,
      0.6
    ).joints
    const m = mixPose(bind, slow.skin(), recovery, slow.recovery)
    for (let i = 0; i < skin.joints.length; i++) {
      const p = parent[i]
      if (p < 0) continue
      const socket = V.TransformCoordinates(bind[i], m[p])
      const joint = V.TransformCoordinates(bind[i], m[i])
      assert.ok(V.Distance(socket, joint) < 1e-5)
      assert.ok(
        Math.abs(V.Distance(joint, V.TransformCoordinates(bind[p], m[p])) - V.Distance(bind[i], bind[p])) <
          1e-5
      )
    }
  }
  assert.equal(slow.landed, fast.landed)
  assert.deepEqual(slow.hands, fast.hands)
})

test('boots plant and roll, shin folds in flight and both sides repeat a half-cycle apart', () => {
  const { bind } = physicsRig()
  const sample = (phase, side) => {
    const distance = (4 + phase - strideOffset) * 2 * stepLength
    const { joints } = workerMotion(
      bind,
      Array.from({ length: 4 }, () => V.Zero()),
      4,
      1,
      4,
      0,
      distance,
      0.6
    )
    const point = (i, at = bind[i]) => V.TransformCoordinates(at, joints[i]).scale(suitScale)
    const offset = side === 0 ? 0 : 5
    const pitch = (a, b) => {
      const delta = point(b).subtract(point(a))
      return Math.atan2(-delta.z, -delta.y)
    }
    const toe = point(20 + side, bind[6 + offset].add(new V(0, -0.129, -0.229)))
    toe.z -= distance
    return {
      toe,
      hip: point(14),
      ankle: point(6 + offset),
      knee: pitch(4 + offset, 5 + offset) - pitch(5 + offset, 6 + offset),
      elbow: pitch(3 + offset, 12 + side) - pitch(2 + offset, 3 + offset),
      arm: pitch(2 + offset, 3 + offset)
    }
  }
  for (const side of [0, 1]) {
    const at = (p) => sample(p + side * 0.5, side)
    const fixed = at(0.1).toe
    for (let i = 8; i <= 38; i++) {
      const toe = at(i / 100).toe
      assert.ok(Math.hypot(fixed.x - toe.x, fixed.z - toe.z) < 0.014, 'sliding toe during push')
    }
    assert.ok(at(0.14).hip.y + 0.045 < at(0.4).hip.y)
    assert.ok(at(0.58).ankle.y > 0.39 && at(0.58).knee > 1.7)
    assert.ok(at(0.31).knee < 0.74 && at(0.15).knee > at(0.31).knee + 0.22)
    assert.ok(at(0.94).arm < -0.75 && at(0.44).arm > 0.31)
    assert.ok(at(0.5).elbow - at(0.98).elbow > 0.5)
  }
  for (let i = 0; i < 40; i++) {
    const a = sample(i / 40, 0),
      b = sample(i / 40 + 0.5, 1)
    assert.ok(Math.abs(a.ankle.y - b.ankle.y) < 0.002)
    assert.ok(Math.abs(a.knee - b.knee) < 0.015)
  }
})

test('retargeted capture is continuous at the wrap, including the delayed arm swing', () => {
  for (const arms of [false, true]) {
    const h = 0.00001,
      lo = sampleRun(1 - h, arms),
      mid = sampleRun(0, arms),
      hi = sampleRun(h, arms)
    for (let i = 0; i < mid.length; i++) {
      assert.ok(Math.abs(lo[i] - hi[i]) < 0.0006)
      assert.ok(Math.abs((lo[i] + hi[i] - 2 * mid[i]) / h) < 0.01)
    }
  }
})
test('first steps open up without a foot jump when the next stride length changes', () => {
  const bind = physicsRig().bind
  const sample = (d) => {
    const { joints } = workerMotion(
      bind,
      Array.from({ length: 4 }, () => V.Zero()),
      4,
      1,
      4,
      0,
      d,
      0.68,
      0,
      false,
      true,
      0.13
    )
    return joints.map((m, i) =>
      V.TransformCoordinates(bind[i], m)
        .scale(suitScale)
        .subtract(new V(0, 0, d))
    )
  }
  let previous = sample(0),
    step = runningStep(0)
  const lengths = [step.length]
  for (let i = 1; i <= 1400; i++) {
    const distance = i * 0.005,
      now = sample(distance),
      next = runningStep(distance)
    if (next.index !== step.index) {
      assert.equal(next.index, step.index + 1)
      lengths.push(next.length)
    }
    for (let j = 0; j < skin.joints.length; j++)
      assert.ok(V.Distance(previous[j], now[j]) < 0.032, 'pop at ' + distance + ' joint ' + j)
    previous = now
    step = next
  }
  assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2])
  assert.ok(new Set(lengths.slice(2)).size >= 4)
})

function poseAt(bind, t, d = 0) {
  return workerMotion(
    bind,
    Array.from({ length: 4 }, () => V.Zero()),
    t,
    1,
    t,
    0,
    d,
    0.746,
    0,
    false,
    true,
    0.175
  ).joints
}

test('the final pull carries downward velocity into the physical fall', () => {
  const rig = physicsRig()
  const { bind } = rig
  const launch = releasePose(bind)
  const dt = 1 / 180
  const before = unhookPose(bind, poseAt(bind, 0), launch, separation - dt)
  rig.advance(dt)
  const after = rig.skin()
  for (const k of [1, 2, 7, 12, 13, 14]) {
    const y = (m) => V.TransformCoordinates(bind[k], m[k]).y * suitScale
    const entering = (y(launch) - y(before)) / dt
    const leaving = (y(after) - y(launch)) / dt
    assert.ok(entering < -0.4 && Math.abs(entering - leaving) < 0.27, [k, entering, leaving].join(' '))
  }
})

test('weight transfers from palm to raised knee without a sudden elbow flip', () => {
  const { bind } = physicsRig()
  let prev = poseAt(bind, 0.96)
  for (let n = 1; n <= 44; n++) {
    const m = poseAt(bind, 0.96 + n / 60)
    for (const i of [2, 3, 12, 18, 22, 24, 26]) {
      const dot = Q.Dot(Q.FromRotationMatrix(m[i]), Q.FromRotationMatrix(prev[i]))
      assert.ok(Math.abs(dot) > Math.cos((11 * Math.PI) / 360), 'arm pop ' + i + ' frame ' + n)
    }
    prev = m
  }
})

test('clavicles advance independently and the sole flexes after heel lift', () => {
  const { bind } = physicsRig()
  const travel = [[], []]
  const angle = (a, b) =>
    2 * Math.acos(Math.min(1, Math.abs(Q.Dot(Q.FromRotationMatrix(a), Q.FromRotationMatrix(b)))))
  let bend = 0
  for (let i = 0; i < 105; i++) {
    const distance = 3 + i * 0.025
    const bones = poseAt(bind, 4, distance)
    const inv = bones[16].clone().invert()
    for (let side = 0; side < 2; side++) {
      const shoulder = side ? 7 : 2
      const socket = V.TransformCoordinates(bind[shoulder], bones[shoulder])
      travel[side].push(V.TransformCoordinates(socket, inv).z)
      const flex = angle(bones[6 + side * 5], bones[20 + side])
      bend = Math.max(flex, bend)
      const phase = (runningStep(distance).phase + 0.5 * side) % 1
      if (phase < 0.21) assert.ok(flex < 0.002)
      assert.ok(angle(bones[12 + side], bones[30 + side]) > 0.48)
    }
  }
  for (const arc of travel) assert.ok(Math.max(...arc) - Math.min(...arc) > 0.058)
  assert.ok(bend > 0.32 && bend < 0.39)
})

// Mirror the shader's dual-quaternion blend. Socket tests alone cannot
// catch vertices from the glove being weighted to the leg.
function dress(bones) {
  const attr = doc.meshes[0].primitives[0].attributes
  const indices = data(attr.JOINTS_0),
    weights = data(attr.WEIGHTS_0),
    pos = data(attr.POSITION)
  const rotation = bones.map((m) => Q.FromRotationMatrix(m))
  const dual = bones.map((m, i) => {
    const v = m.getTranslation()
    return new Q(v.x, v.y, v.z, 0).multiply(rotation[i]).scaleInPlace(0.5)
  })
  const q = new Q(),
    d = new Q(),
    tmp = new Q()
  return Array.from({ length: pos.length / 3 }, (_, i) => {
    const start = i * 4
    q.set(0, 0, 0, 0)
    d.set(0, 0, 0, 0)
    for (let j = start; j < start + 4; j++) {
      const id = indices[j]
      const w = weights[j] * (Q.Dot(rotation[indices[start]], rotation[id]) < 0 ? -1 : 1)
      rotation[id].scaleToRef(w, tmp)
      q.addInPlace(tmp)
      dual[id].scaleToRef(w, tmp)
      d.addInPlace(tmp)
    }
    const inv = 1 / q.length()
    q.scaleInPlace(inv)
    d.scaleInPlace(2 * inv).multiplyToRef(q.conjugate(), tmp)
    const p = new V(pos[3 * i], pos[3 * i + 1], -pos[3 * i + 2])
    return p.applyRotationQuaternion(q).addInPlaceFromFloats(tmp.x, tmp.y, tmp.z)
  })
}

test('weighted suit triangles stay connected through the fall, kneel and first strides', () => {
  const sim = physicsRig()
  const { bind } = sim
  sim.advance(0.31)
  const mesh = doc.meshes[0].primitives[0]
  const triangles = data(mesh.indices),
    positions = data(mesh.attributes.POSITION)
  const rest = Array.from({ length: positions.length / 3 }, (_, i) => V.FromArray(positions, 3 * i))
  const samples = [
    sim.skin(),
    poseAt(bind, 1.21),
    poseAt(bind, 1.36),
    poseAt(bind, 2.8, 0.45),
    poseAt(bind, 3, 1.63),
    poseAt(bind, 4, 4.36)
  ]
  for (const [sample, bones] of samples.entries()) {
    const skin = dress(bones)
    let worst = 0
    for (let k = 0; k < triangles.length; k++) {
      const i = triangles[k],
        j = triangles[k % 3 === 2 ? k - 2 : k + 1]
      worst = Math.max(worst, V.Distance(skin[i], skin[j]) - V.Distance(rest[i], rest[j]))
    }
    assert.ok(worst < (sample < 3 ? 0.095 : 0.061), 'stretched edge ' + worst + ' at ' + sample)
  }
})

test('the recovered wrist guards the injured side, then releases into the running swing', () => {
  const { bind } = physicsRig()
  const gap = (t, d) => {
    const pose = poseAt(bind, t, d)
    return V.Distance(
      V.TransformCoordinates(bind[13], pose[13]),
      V.TransformCoordinates(new V(0.127, 1.32, -0.178), pose[16])
    )
  }
  for (const d of [0.02, 0.16, 0.35]) assert.ok(gap(1.98, d) < 0.005)
  assert.ok(Math.max(...[2, 2.25, 2.5, 2.75, 3].map((d) => gap(3, d))) > 0.25)
})

test('both skinned boot soles hold the floor from heel strike to toe-off', () => {
  const { bind } = physicsRig()
  const pos = data(doc.meshes[0].primitives[0].attributes.POSITION)
  for (const side of [0, 1]) {
    const sole = []
    for (let i = 0; i < pos.length; i += 3)
      if (pos[i + 1] < 0.11 && pos[i] > 0 === Boolean(side)) sole.push(i / 3)
    for (const p of [0.02, 0.13, 0.246, 0.3, 0.35, 0.38]) {
      const d = (4 + p + side * 0.5 - strideOffset) * stepLength * 2
      const pose = workerMotion(
        bind,
        Array.from({ length: 4 }, () => V.Zero()),
        4,
        1,
        4,
        0,
        d,
        0.5
      )
      const skin = dress(pose.joints)
      const contact = Math.min(...sole.map((i) => skin[i].y)) * suitScale
      assert.ok(Math.abs(contact) < 0.012, 'sole height ' + contact + ' at ' + p)
    }
  }
})

test('cloth rings survive triangulation and have no open or doubled seams', () => {
  const mesh = doc.meshes[0].primitives[0]
  const { panels, triangleBase, quadCount } = mesh.extras
  const indices = data(mesh.indices)
  const pos = data(mesh.attributes.POSITION)
  assert.deepEqual(panels.map((p) => p.name).sort(), ['Leg.L', 'Leg.R', 'Sleeve.L', 'Sleeve.R', 'Waist'])
  let offset = 0
  for (const p of panels) {
    assert.equal(p.start, offset)
    assert.ok(p.rows > 20 && p.columns >= 32)
    offset += (p.rows - 1) * p.columns
  }
  assert.equal(offset, quadCount)
  assert.equal(indices.length, (triangleBase + 2 * quadCount) * 3)
  // Count geometric edges after welding the vertices duplicated by UV seams.
  const welded = new Map()
  const ids = Array.from({ length: pos.length / 3 }, (_, i) => {
    const key = pos.subarray(i * 3, i * 3 + 3).join(',')
    if (!welded.has(key)) welded.set(key, welded.size)
    return welded.get(key)
  })
  const directed = new Set()
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = ids[indices[i + j]],
        b = ids[indices[i + ((j + 1) % 3)]]
      const edge = a * welded.size + b
      assert.ok(a !== b && !directed.has(edge))
      directed.add(edge)
    }
  }
  for (const edge of directed)
    assert.ok(directed.has((edge % welded.size) * welded.size + Math.floor(edge / welded.size)))
  for (let i = 0; i < quadCount; i++) {
    const t = (triangleBase + i) * 3,
      u = t + quadCount * 3
    assert.equal(indices[t], indices[u])
    assert.equal(indices[t + 2], indices[u + 1])
  }
})

test('bracing the fall does not bounce the worker back into the shell', () => {
  const rig = physicsRig()
  let far = 0,
    back = 0
  for (let i = 0; i < 60; i++) {
    rig.advance(1 / 60)
    far = Math.min(far, rig.travel.z)
    back = Math.max(back, rig.travel.z - far)
  }
  assert.ok(back < 0.015, 'backslide ' + back)
  assert.ok(rig.recovery === 1 && rig.clock > 1.22, 'recovery clock ' + rig.clock)
})

test('a worker off the main aisle can sprint around a pillar without snagging it', () => {
  const walls = [{ x: 7, z: -6, r: 0.61 }],
    at = new V(6.8, 0, -3.25),
    door = new V(8.35, 0, -13.86)
  assert.equal(clearRun(at, door, walls), false)
  const path = exitPath(at, door, walls, 12, 16)
  assert.ok(path.length > 1)
  for (let i = 0; i < 200 && V.Distance(at, door) > 0.25; i++) {
    const step = exitTarget(at, path, walls).subtract(at)
    const next = at.add(step.scale(Math.min(1, 0.076 / step.length())))
    assert.ok(clearRun(at, next, walls))
    at.copyFrom(next)
  }
  assert.ok(V.Distance(at, door) < 0.26)
})

test('the first short catch takes weight before the second leg opens into a sprint', () => {
  const { bind } = physicsRig()
  const contacts = []
  let previous
  let fastest = 0
  let transfer = 0
  for (let frame = 0; frame <= 108; frame++) {
    const t = leadPlant + frame / 120
    const d = driveDistance(t)
    const m = poseAt(bind, t, d)
    const position = (i) =>
      V.TransformCoordinates(bind[i], m[i])
        .scale(suitScale)
        .subtract(new V(0, 0, fallTravel(t) + d))
    const step = runningStep(d)
    const right = position(11),
      left = position(6),
      hip = position(14)
    if (!previous || step.index !== previous.step) {
      contacts.push({ t, hip, boot: step.index % 2 ? right : left })
    }
    if (previous) {
      if (d < catchDistance) fastest = Math.max(fastest, V.Distance(right, previous.right) * 120)
      if (d < catchDistance + secondStep) fastest = Math.max(fastest, V.Distance(left, previous.left) * 120)
      if (Math.abs(d - catchDistance) < 0.16)
        transfer = Math.max(transfer, Math.abs(hip.y - previous.hip.y) * 120)
    }
    if (t > 1.41 && t < 1.73) assert.ok(V.Distance(contacts[0].boot, left) < 0.005)
    if (step.index === 1 && d - catchDistance > 0.16 && d - catchDistance < 0.34)
      assert.ok(Math.abs(right.z - contacts[1].boot.z) < 0.016)
    previous = { right, left, hip, step: step.index }
  }
  const [plant, catchStep, push] = contacts
  assert.ok(catchStep.t - plant.t > 0.48 && catchStep.t - plant.t < 0.62)
  assert.ok(push.t - catchStep.t > 0.19 && push.t - catchStep.t < 0.32)
  assert.ok(plant.boot.z - catchStep.boot.z < catchStep.boot.z - push.boot.z)
  assert.ok(catchStep.hip.y < 0.82 && push.hip.y > catchStep.hip.y + 0.03)
  assert.ok(fastest < 8.6, 'ankle speed ' + fastest)
  assert.ok(transfer < 0.92, 'pelvis speed ' + transfer)
})

test('the baked recovery ends on the first pose of the looping run', () => {
  const [, recover, run] = doc.animations
  for (const { target, sampler } of recover.channels) {
    const next = run.channels.find((c) => c.target.node === target.node && c.target.path === target.path)
    const rotation = target.path === 'rotation'
    const n = rotation ? 4 : 3
    const last = data(recover.samplers[sampler].output).slice(-n)
    const first = data(run.samplers[next.sampler].output).slice(0, n)
    const sign = rotation && Q.Dot(Q.FromArray(last), Q.FromArray(first)) < 0 ? -1 : 1
    for (let i = 0; i < n; i++)
      assert.ok(Math.abs(last[i] - first[i] * sign) < 0.0001, 'clip discontinuity at node ' + target.node)
  }
})
