import { attach, suitJoints } from './worker-rig.ts'
import { Matrix, Quaternion, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import {
  runningStep,
  sampleRun,
  catchDistance,
  firstStep,
  secondStep,
  thirdStep,
  stepLength,
  strideOffset
} from './worker-run.ts'
export { stepLength, strideOffset, runSpeed, driveDistance } from './worker-run.ts'
const { sin, cos } = Math
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(t: number, start: number, end: number) {
  const u = Math.min(1, Math.max(0, (t - start) / (end - start)))
  return u * u * (3 - 2 * u)
}
// A resisted pull, recoil into the shell, then a stronger pull as the last graft tears.
export const lastBond = 1.29,
  prepare = lastBond - 0.107,
  separation = lastBond + 0.215,
  suitScale = 0.91
export const impact = 0.452,
  secondHand = 0.505,
  standing = 1.94
export const leadPlant = 1.32
const leadFootForward = 1.432,
  leadFootOffset = 0.175
// Local axes are +Y up, -Z toward the opening. Angles are absolute, in radians.
// Each row specifies seconds, pelvis height, back, head, then upper arm,
// forearm, thigh and shin for each side. The two palms land a beat apart.
type Frame = [number, number, number, number, number, number, number, number, number, number, number, number]
const keys: Frame[] = [
  [0, 0.824, -0.79, -0.41, 0.96, 1.44, 1.08, -0.63, -0.37, 0.47, 0.1, -1.16],
  [0.147, 0.739, -0.97, -0.46, 0.81, 1.34, 0.95, -0.81, -0.06, 0.85, 0.38, -1.48],
  [0.273, 0.696, -1.126, -0.54, 0.62, 0.96, 0.76, -1.04, 0.42, 0.68, 0.29, -1.55],
  [0.36, 0.64, -1.34, -0.69, 0.32, 0.54, 0.61, -1.32, 0.26, 0.59, 0.2, -1.59],
  [impact, 0.548, -1.505, -0.89, -0.17, 0.36, 0.55, -1.62, -0.22, 0.41, 0.19, -1.69],
  [0.568, 0.459, -1.68, -1.19, -0.88, 0.58, 0.74, -1.63, -1.09, 0.57, 0.68, -1.67],
  [0.712, 0.488, -1.564, -1.01, -0.82, 0.48, 0.72, -1.62, -0.92, 0.48, 0.6, -1.62],
  [0.89, 0.484, -1.573, -0.96, -0.76, 0.41, 0.65, -1.6, -0.83, 0.53, 0.57, -1.64],
  [1.075, 0.541, -1.479, -0.72, -0.37, 0.35, 0.61, -1.58, -0.56, 0.39, 0.39, -1.58],
  [1.24, 0.576, -1.288, -0.61, 0.02, 0.52, 1.35, -0.53, -0.27, 0.44, 0.21, -1.56],
  [1.39, 0.606, -1.207, -0.56, 0.08, 0.71, 1.39, -0.42, -0.18, 0.49, 0.14, -1.43],
  [1.535, 0.695, -1.049, -0.49, -0.19, 0.91, 1.1, -0.36, -0.34, 0.38, 0.06, -1.16],
  [1.735, 0.847, -0.756, -0.32, -0.34, 0.65, 0.64, -0.32, -0.08, 0.74, -0.1, -0.79],
  [standing, 0.966, -0.36, -0.177, -0.43, 0.63, 0.29, -0.21, 0.31, 1.18, -0.21, -0.58]
]
function sample(t: number) {
  const k = keys.findIndex((f) => f[0] > t)
  if (k < 0) return keys[keys.length - 1].slice()
  if (!k) return keys[0].slice()
  const a = keys[k - 1],
    b = keys[k],
    u = (t - a[0]) / (b[0] - a[0])
  // Cubic interpolation with shared tangents. Avoid stopping at each pose.
  const prev = keys[Math.max(0, k - 2)],
    next = keys[Math.min(keys.length - 1, k + 1)]
  const dt = b[0] - a[0]
  return a.map((v, i) => {
    const slope = (x: number, y: number, t: number) =>
      x * y > 0 ? Math.sign(x) * Math.min(Math.abs(t), 2 * Math.abs(x), 2 * Math.abs(y)) : 0
    const left = slope(v - prev[i], b[i] - v, (dt * (b[i] - prev[i])) / (b[0] - prev[0]))
    const right = slope(b[i] - v, next[i] - b[i], (dt * (next[i] - v)) / (next[0] - a[0]))
    return mix(v, b[i], u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * left - u * right)
  })
}
const point = V.TransformCoordinates
// Pivot in bind space, then move the pivot to its parent's animated position.
function joint(bind: V, target: V, pitch: number, roll = 0, yaw = 0) {
  const m = Matrix.RotationYawPitchRoll(yaw, pitch, roll)
  m.setTranslation(target.subtract(V.TransformNormal(bind, m)))
  return m
}
// Rotate each segment from its keyed orientation to a solved end point,
// preserving its twist and length even during the blend into contact.
function aimBone(bind: V, child: V, start: V, end: V, key: Matrix, weight: number) {
  const rest = V.TransformNormal(child.subtract(bind), key).normalize()
  const correction = Quaternion.FromUnitVectorsToRef(
    rest,
    end.subtract(start).normalize(),
    Quaternion.Identity()
  )
  const q = Quaternion.Slerp(Quaternion.Identity(), correction, weight).multiply(
    Quaternion.FromRotationMatrix(key)
  )
  const m = Matrix.Identity()
  q.toRotationMatrix(m)
  m.setTranslation(start.subtract(V.TransformNormal(bind, m)))
  return m
}
function reach(a: V, b: V, c: V, first: Matrix, second: Matrix, target: V, pole: V, weight: number) {
  if (weight <= 0) return [first, second]
  const start = point(a, first),
    dir = target.subtract(start)
  const upper = V.Distance(a, b),
    lower = V.Distance(b, c)
  const length = Math.min(upper + lower - 0.001, Math.max(Math.abs(upper - lower) + 0.001, dir.length()))
  dir.normalize()
  const along = (upper * upper + length * length - lower * lower) / (2 * length)
  const perpendicular = pole.subtract(dir.scale(V.Dot(dir, pole))).normalize()
  const mid = start
    .add(dir.scale(along))
    .add(perpendicular.scale(Math.sqrt(Math.max(0, upper * upper - along * along))))
  const one = aimBone(a, b, start, mid, first, weight)
  const two = aimBone(
    b,
    c,
    point(b, one),
    point(b, one).add(start.add(dir.scale(length)).subtract(mid)),
    second,
    weight
  )
  return [one, two]
}

// One full cycle is two strides of the same length. Travel is measured on
// the ground, so the planted boot moves backwards as fast as the root moves.
// A foot stays over a single patch of floor from heel strike to toe-off.
// Roll around the heel first, then the ball. Measurements are in bind space.
const cycle = (2 * stepLength) / suitScale
const contactZ = -0.32 / suitScale
const pushAt = 0.38
// Flex the boot across its ball. Release the forefoot only after the
// heel has lifted, then relax the toes as the heel comes forward.
function toeBend(p: number) {
  return 0.363 * (ease(p, 0.223, 0.41) - ease(p, 0.41, 0.589))
}
function supportFoot(p: number) {
  const heel = 0.094 * (1 - ease(p, 0, 0.077))
  const roll = ease(p, 0.218, 0.467)
  const pitch = heel - 1.06 * roll - 0.48 * toeBend(p)
  const z0 = pitch > 0 ? 0.094 : -0.229
  const dy = pitch > 0 ? 0.135 : 0.129
  const z = contactZ + p * cycle + z0 * (1 - cos(pitch)) + dy * sin(pitch)
  // Offset the ankle by the change of the contact point on the toe cap.
  const dz = -0.229 + 0.147,
    dyToe = -0.129 + 0.108
  const toe = pitch + toeBend(p)
  const correction = dz * (cos(pitch) - cos(toe)) + dyToe * (sin(pitch) - sin(toe))
  return { z: z + correction, y: sole(pitch) - 0.054 * toeBend(p), pitch }
}
const lastPlant = supportFoot(pushAt)
const nextPlant = supportFoot(0)
// Swing keys are relative to the runner. Each derivative is per cycle.
// The toe comes off last. Fold the shin, drive the knee up, then unfold
// the lower leg and sweep the heel back to match floor speed at contact.
const flight = [
  [pushAt, lastPlant.z, lastPlant.y, lastPlant.pitch, 0.94, 1.01, -7.7],
  [0.462, 0.572, 0.368, -1.224, 0.59, 1.6, -3.8],
  [0.545, 0.452, 0.51, -1.24, -1.52, 0.93, 1.95],
  [0.622, 0.266, 0.502, -0.937, -2.85, -0.61, 5.75],
  [0.719, -0.04, 0.387, -0.355, -3.22, -1.36, 5.46],
  [0.815, -0.305, 0.277, 0.052, -2.02, -1.05, 2.77],
  [0.908, -0.405, 0.219, 0.197, -0.036, -0.48, -0.13],
  [1, nextPlant.z, nextPlant.y, nextPlant.pitch, cycle, 0, 0]
]
function footPath(phase: number, side: number) {
  const p = phase % 1
  let z, y, pitch
  if (p <= pushAt) {
    ;({ z, y, pitch } = supportFoot(p))
  } else {
    const i = flight.findIndex((k) => k[0] >= p)
    const a = flight[i - 1],
      b = flight[i],
      span = b[0] - a[0]
    const u = (p - a[0]) / span,
      v = 1 - u
    const curve = (k: number) =>
      a[k] * v * v * (1 + 2 * u) + b[k] * u * u * (1 + 2 * v) + span * u * v * (v * a[k + 3] - u * b[k + 3])
    z = curve(1)
    y = curve(2)
    pitch = curve(3)
  }
  const width = 0.118 + 0.038 * (ease(p, 0.38, 0.59) - ease(p, 0.63, 0.93))
  return { target: new V(side * width, y, z), pitch }
}
// The pelvis carries momentum out of the shell until the arms brake the
// slide. Load the knees before moving forward over the planted boot.
export function fallTravel(t: number) {
  const coast = Math.min(0.36, t),
    braking = Math.min(0.26, Math.max(0, t - 0.36))
  return 2.05 * (coast + braking - (braking * braking) / 0.52) + 0.242 * ease(t, 0.655, 1.88)
}

// Heights are in bind-pose units. Roll the toe onto the water when the
// heel comes up. The ankle target is offset by the boot sole, not its pivot.
function sole(pitch: number) {
  return Math.max(
    0.136 * cos(pitch) + 0.094 * sin(pitch),
    0.14 * cos(pitch) - 0.152 * sin(pitch),
    0.118 * cos(pitch) - 0.25 * sin(pitch),
    0.065 * cos(pitch) - 0.24 * sin(pitch)
  )
}
function landingFoot(t: number, side: number) {
  const left = side < 0
  const slide = ease(t, left ? 0.319 : 0.09, left ? 0.635 : 0.591)
  const fold = ease(t, left ? 0.164 : 0.018, left ? 0.476 : 0.368)
  const step = ease(t, 0.92, leadPlant)
  const forward = left
    ? 0.24 + 0.218 * ease(t, -0.048, 0.144) + 0.406 * slide + (leadFootForward - 0.864) * step
    : -0.255 + 1.073 * slide + 0.058 * ease(t, 0.57, 1.19)
  const pitch = left
    ? -0.27 * (1 - ease(t, 0, 0.137)) - 1.87 * fold * (1 - ease(t, 0.914, 1.227))
    : -1.93 + 0.84 * (1 - fold)
  const up = left
    ? 0.145 * (1 - ease(t, 0, 0.144)) + 0.034 * sin(Math.PI * step)
    : 0.072 * sin(Math.PI * slide)
  const x = side * (leadFootOffset + (left ? 0.205 * sin(Math.PI * step) : 0.033))
  return { target: new V(x, sole(pitch) + up, (fallTravel(t) - forward) / suitScale), pitch }
}

// The rear knee leaves the water before the boot. Uncurl the boot, tuck
// it beneath the pelvis and place it close enough to accept weight while
// still crouched. The last part follows travel so contact cannot drift away
// from the footfall cue. Both endpoints have the speed of a planted sole.
const catchReach = 0.2
export function launchPivot(t: number, distance: number) {
  const lead = new V(-leadFootOffset * suitScale, 0, fallTravel(t) - leadFootForward + distance - 0.097)
  const other = new V(0.118 * suitScale, 0, distance - catchDistance - catchReach - 0.075)
  return V.Lerp(lead, other, ease(distance, 0.399, catchDistance)).scaleInPlace(
    1 - ease(distance, catchDistance + secondStep * 0.66, catchDistance + secondStep * 0.86)
  )
}

function gatherRearBoot(t: number, distance: number, plant: ReturnType<typeof landingFoot>) {
  const u = 1 - (1 - distance / catchDistance) * (1 - 0.57 * ease(t, 1.47, 1.965))
  const sweep = ease(u, 0, 1)
  const lift = ease(t, 1.355, 1.61)
  const pitch = mix(plant.pitch + 0.69 * lift, nextPlant.pitch, ease(u, 0.026, 0.868))
  const dz = 0.24 * (cos(pitch) - cos(plant.pitch)) - 0.065 * (sin(pitch) - sin(plant.pitch))
  const strike = nextPlant.z + (0.32 - catchReach + distance - catchDistance) / suitScale
  plant.target.z = mix(plant.target.z + dz * (1 - ease(t, 1.43, 1.64)), strike, sweep)
  plant.target.x = mix(plant.target.x, 0.118, sweep)
  plant.target.y =
    sole(pitch) +
    mix(plant.target.y - sole(plant.pitch), 0, lift) +
    0.077 * (ease(u, 0, 0.45) - ease(u, 0.45, 1))
  plant.pitch = pitch
}

// During the first two steps the worker is still accelerating. Interpolate
// between the actual footprints in ground space. A full-speed ankle arc
// scaled to the short stance would yank the shin back at the stride change.
function pushOff(t: number, distance: number, p: number, lead: boolean) {
  const from = lead ? 0 : catchDistance
  const to = catchDistance + secondStep + (lead ? 0 : thirdStep)
  const liftAt = from + (lead ? catchDistance - (1 - 2 * pushAt) * firstStep : 2 * pushAt * secondStep)
  const forward = lead ? leadFootForward - fallTravel(t) : catchReach
  const width = lead ? leadFootOffset : 0.118
  const start = (distance - from - forward) / suitScale
  if (p <= pushAt) {
    const boot = supportFoot(p)
    const roll = lead ? ease(p, 0.16, 0.21) : 1
    const z = start + roll * (boot.z - contactZ - p * cycle)
    return { target: new V(lead ? -width : width, mix(sole(0), boot.y, roll), z), pitch: boot.pitch * roll }
  }
  const u = Math.min(1, Math.max(0, (distance - liftAt) / (to - liftAt)))
  const takeoff = start + lastPlant.z - contactZ - pushAt * cycle
  const strike = nextPlant.z + (distance - to) / suitScale
  const z = mix(takeoff, strike, ease(u, 0, 1) + 0.32 * u * (1 - u) ** 2)
  const pitch =
    lastPlant.pitch -
    0.259 * ease(u, 0, 0.203) +
    (nextPlant.pitch - lastPlant.pitch + 0.259) * ease(u, 0.17, 0.822) +
    0.052 * (ease(u, 0.68, 0.828) - ease(u, 0.828, 1))
  const crest = lead ? 0.45 : 0.505
  const y = mix(lastPlant.y, crest, ease(u, 0, 0.293)) + (nextPlant.y - crest) * ease(u, 0.293, 1)
  const x = mix(width, 0.118, ease(u, 0, 0.87)) + 0.025 * Math.sin(Math.PI * u) ** 2
  return { target: new V(lead ? -x : x, y, z), pitch }
}

export function workerMotion(
  bind: V[],
  anchors: V[],
  time: number,
  open: number,
  escape: number,
  freeing: number,
  runDistance: number,
  turn: number,
  absorption = 0,
  struggling = false,
  live = false,
  corner = 0
) {
  const [lumbar] = bind,
    hip = bind[14]
  const captive = escape <= 0
  const repair = captive ? ease(freeing, 0.14, separation) : 1

  const pull = (u: number) =>
    ease(u, 0.2, 0.58) -
    0.98 * ease(u, 0.62, 0.86) +
    1.1 * ease(u, 0.94, 1.36) -
    1.12 * ease(u, 1.4, separation)
  const heave = pull(freeing),
    drag = pull(freeing - 0.092)
  const bound = captive ? 1 - ease(freeing, 1.38, separation) : 0
  const frame = sample(escape)
  const slumped = 1 - ease(escape, 0, 0.28)
  const run = ease(escape, 1.586, 1.962)
  const limp = ease(absorption, 0.74, 1)
  const breath = (1 - limp) * slumped * (sin(time * 3.68) + 0.34 * sin(time * 6.08))
  const strain = slumped * (1 - open)
  const gait = runningStep(runDistance, live)
  const phase = gait.phase
  const torso = sampleRun(phase)
  const opposite = sampleRun(phase + 0.5)
  const bodyYaw = 0.57 * torso[5]
  const load = live ? 1 - ease(runDistance, 0.15, 2.32) : 0
  const effort = live ? 0.063 * sin(runDistance * 1.31) + 0.045 * sin(runDistance * 0.54 + 0.29) : 0
  const angle = phase * Math.PI * 2
  const drive = cos(angle + 0.59)
  const launch = run * (1 - ease(runDistance, 0.4, 1.85))
  // The former graft is on the right. Protect that side for the first
  // step, then release the arm into the swing as balance returns.
  const guard = ease(escape, 1.315, 1.859) * (1 - ease(runDistance, 0.43, 1.811))
  const catchBalance = ease(escape, 1.49, 1.96) * (1 - ease(runDistance, 0.38, 1.25))
  const checkBack =
    run * (ease(runDistance, 0.69, 1.57) - ease(runDistance, 1.87, 2.999)) * Math.tanh(2.2 * turn)
  const settling = live ? (1 - ease(runDistance, 0.16, 1.5)) * run : 0
  const shake = bound * (0.055 * sin(time * 4.74) + 0.028 * sin(time * 8.9)) * open
  const slump = ease(escape, impact, 0.585) - ease(escape, 0.585, 0.91)
  const push = ease(escape, 0.89, 1.28) - ease(escape, 1.31, 1.76)
  // Let the pelvis yield to the supporting boot before toe-off. A tiny
  // amount of knee flexion prevents the two-bone solve snapping straight
  // on longer strides. The support side switches twice per cycle.
  const stance = phase % 0.5
  const compression =
    (ease(stance, 0.165, 0.302) - ease(stance, 0.302, 0.421)) *
    (0.016 + 0.44 * Math.max(0, gait.length - stepLength))
  const pushHeight =
    0.851 +
    0.048 * ease(runDistance, 0.1, 0.461) -
    0.038 * ease(runDistance, 0.46, 0.695) +
    0.083 * ease(runDistance, 0.695, 1.277)
  const capturedHeight = (0.837 + 0.595 * (torso[0] - 0.77) + 0.004 * sin(2 * angle - 2.53)) / suitScale
  const height =
    bound * (0.053 + 0.064 * drag) +
    mix(
      frame[1] + 0.017 * breath,
      live ? mix(pushHeight, capturedHeight, ease(runDistance, 0.73, 1.46)) : capturedHeight,
      run
    ) -
    0.019 * launch +
    0.011 * settling -
    run * compression
  const back =
    bound * (0.46 - 0.46 * heave + shake) +
    mix(
      frame[2] + 0.18 * strain + 0.051 * breath,
      -0.366 + 0.62 * (torso[4] + 0.51) - 0.03 * corner * corner + effort * 0.23,
      run
    ) -
    0.1 * (ease(escape, 0.95, 1.215) - ease(escape, 1.215, 1.47)) -
    0.131 * launch -
    0.117 * guard
  const gaze =
    -0.85 * limp +
    bound * (0.29 + 0.46 * pull(freeing + 0.074) - 0.19 * sin(freeing * 9) + shake * 1.6) +
    mix(
      sample(Math.max(0, escape - 0.052))[3] - 0.24 * strain + 0.107 * breath - 0.16 * slump + 0.146 * push,
      -0.095 + 0.28 * (torso[4] + 0.51) - 0.026 * cos(2 * angle - 2.85),
      run
    ) -
    0.081 * launch -
    0.183 * guard +
    0.072 * Math.abs(checkBack)
  const lean =
    -0.24 * limp +
    bound * (0.28 - 0.4 * heave + shake) +
    slumped * (-0.19 + 0.029 * breath) +
    0.095 * slump -
    0.19 * push -
    0.155 * guard +
    (0.81 * torso[6] + 0.105 * corner + 0.018 * sin(angle + 0.53)) * run
  const twist =
    bound * (0.14 + 0.37 * heave - 0.185 * drag + shake) -
    0.17 * slump +
    0.24 * push +
    (bodyYaw + 0.119 * cos(angle + 0.545) + 0.13 * corner) * run -
    0.238 * checkBack +
    0.15 * guard
  const shift =
    0.03 * slumped +
    bound * (0.068 * drag + shake * 0.64) +
    0.026 * slump -
    0.087 * (ease(escape, 1.24, 1.57) - ease(escape, 1.61, 1.926)) +
    0.033 * (ease(escape, 0.87, 1.08) - ease(escape, 1.1, 1.3)) -
    (0.025 * cos(angle - 0.84) + 0.025 * corner) * run
  const waist = joint(
    hip,
    new V(shift, height, 0.02),
    mix(back * (0.37 + 0.61 * ease(-back, 0.76, 1.44)), 0.46 * torso[1] - 0.085 * load, run),
    mix(lean * 0.44, torso[3] * 0.419 - 0.022 * sin(angle + 0.43), run),
    mix(-twist * 0.5, -0.145 * drive + 0.24 * torso[2], run)
  )

  // The planted rear knee fixes the hip's height along a circular arc.
  // Let the pelvis move over that contact before taking weight on the boot.
  const grounded = ease(escape, 0.47, 0.588) * (1 - ease(escape, 1.275, 1.445))
  const kneeAnchor = new V(0.16, 0.113, (fallTravel(escape) - 1.178) / suitScale)
  if (grounded > 0) {
    const pivot = point(bind[9], waist)
    const span =
      V.DistanceSquared(bind[9], bind[10]) - (pivot.x - kneeAnchor.x) ** 2 - (pivot.z - kneeAnchor.z) ** 2
    const rise = kneeAnchor.y + Math.sqrt(Math.max(0, span)) - pivot.y
    waist.addTranslationFromFloats(0, rise * grounded, 0)
  }

  // The belt follows the planted leg. The rib cage counters that rotation
  // and rounds forward under load, then leads the turn before take-off.
  const bones: Matrix[] = []
  bones[14] = waist
  const round =
    0.091 * slumped +
    0.113 * slump +
    0.15 * push +
    run * (0.123 + 0.038 * load + 0.021 * sin(angle * 2 - 0.41))
  const spine = (bones[0] = joint(
    lumbar,
    point(lumbar, waist),
    back + round * 0.74,
    lean * 0.63,
    twist * (0.73 - 0.62 * run) - 0.025 * run * sin(angle)
  ))
  attach(bind, bones, 15, Quaternion.RotationYawPitchRoll(twist * 0.79, back - 0.08 * round, lean * 0.94))
  attach(
    bind,
    bones,
    16,
    Quaternion.RotationYawPitchRoll(
      twist + run * 0.047 * sin(angle + 0.11) + 0.123 * push * turn,
      back - round,
      lean + run * 0.04 * sin(angle - 0.88)
    )
  )
  const chest = bones[16]

  const glance = (ease(escape, 0.79, 1.16) - ease(escape, 1.48, 2.06)) * turn
  const headTurn =
    slumped * 0.115 * sin(time * 2.87) +
    bound * (0.39 * pull(freeing + 0.102) - 0.19) +
    glance * 0.58 +
    run * (0.041 * sin(angle - 0.39) + 0.23 * corner) -
    0.83 * checkBack
  const headPitch = gaze - run * (0.048 + 0.029 * cos(angle * 2 - 0.13)) + 0.061 * push
  attach(
    bind,
    bones,
    17,
    Quaternion.RotationYawPitchRoll(
      0.58 * headTurn + 0.42 * twist,
      mix(back - round, headPitch, 0.47),
      lean * 0.89
    )
  )
  attach(bind, bones, 1, Quaternion.RotationYawPitchRoll(headTurn, headPitch, lean * (1.16 - 0.66 * run)))
  const helmet = bones[1]
  for (const side of [-1, 1]) {
    const i = side < 0 ? 4 : 8
    const lead = side < 0
    const swing = (lead ? 1 : -1) * drive
    const limb = lead ? torso : opposite
    const offset = lead ? 2 : 7
    const [shoulder, elbow, pelvis, knee, ankle] = bind.slice(offset, offset + 5)
    const wrist = bind[lead ? 12 : 13]
    const claw =
      bound *
      (lead
        ? -0.77 * pull(freeing + 0.051) - 0.44 * (1 - open) + 0.19 * sin(time * 5.31)
        : -0.52 + 0.99 * drag + 0.35 * repair + 0.074 * sin(time * 3.6))
    const trail = bound * (lead ? 0.16 * sin(time * 5.1 - 0.75) : 0.39 * pull(freeing - 0.17))
    const flail = ease(escape, 0.03, 0.23) - ease(escape, 0.23, 0.53)
    const catchAt = lead ? impact : secondHand
    const brace =
      ease(escape, catchAt - 0.182, catchAt) * (1 - ease(escape, lead ? 0.927 : 1.13, lead ? 1.305 : 1.578))
    // Sliding collarbones: on impact the shoulders brace above the hands.
    // Then retract one shoulder and reach with the other. The sockets move
    // before solving the arms, so the planted hands still stay in place.
    const j = lead ? 0 : 1
    const limbPhase = phase + 0.5 * j
    const pullBack = cos(limbPhase * 2 * Math.PI + 0.575)
    const forward =
      -0.197 * pullBack * run +
      0.146 * brace +
      bound * 0.19 * claw +
      0.075 * flail +
      (lead ? 0.151 : 0) * push
    const lift =
      0.141 * brace +
      0.062 * slump +
      0.085 * flail +
      bound * (0.081 + 0.11 * heave) +
      run * (0.053 - 0.071 * pullBack + 0.043 * cos(2 * angle + 0.95) + 0.085 * load)
    const clavicle = Quaternion.FromRotationMatrix(chest).multiply(
      Quaternion.RotationYawPitchRoll(side * forward, 0, side * lift)
    )
    attach(bind, bones, 18 + j, clavicle)
    const socket = point(shoulder, bones[18 + j])
    let arm = joint(
      shoulder,
      socket,
      mix(frame[i] + claw + 0.28 * flail - 0.24 * push, -0.31 - 0.68 * swing, run),
      side *
        (-0.245 + 0.29 * flail + 0.32 * push + bound * (lead ? 0.55 + 0.55 * heave : 0.55 - 0.32 * drag)),
      twist * 0.48
    )
    let forearm = joint(
      elbow,
      point(elbow, arm),
      mix(frame[i + 1] + claw + trail + 0.06 * breath - 0.27, 0.83 - 0.55 * swing, run),
      side * (-0.232 + bound * (lead ? 0.46 + 0.35 * heave : 0.61) - 0.105 * run),
      twist * 0.78
    )
    const handDepth = (fallTravel(escape) - fallTravel(catchAt)) / suitScale - (lead ? 0.75 : 0.729)
    ;[arm, forearm] = reach(
      shoulder,
      elbow,
      wrist,
      arm,
      forearm,
      new V(
        side * (lead ? 0.31 : 0.255),
        0.022 + 0.31 * (1 - ease(escape, catchAt - 0.19, catchAt)),
        handDepth
      ),
      new V(side * 0.72, 0, 1),
      brace
    )
    if (struggling || limp > 0) {
      // Reach out with the free hand. A fused worker hangs from the shoulder grafts.
      const wave = sin(6.1 * time)
      const start = socket
      const grab = new V(side * (0.22 + 0.16 * wave), 0.17 + 0.23 * cos(4.3 * time), -0.64 + 0.12 * wave)
      const hanging = new V(side * 0.1, -0.71, -0.09)
      const offset = V.Lerp(grab, hanging, limp)
      ;[arm, forearm] = reach(
        shoulder,
        elbow,
        wrist,
        arm,
        forearm,
        start.add(offset),
        new V(side * 0.66, -0.28, 0.4),
        lead && struggling ? 1 - ease(freeing, lastBond, separation) : limp
      )
    }
    if (run > 0) {
      // The elbow opens on the backswing. The forearm follows the shoulder
      // rather than rotating the entire arm about a single pivot.
      // The worker's coat and tank restrict the large backswing in the
      // source sprint. Keep its elbow timing and cross-body wrist path.
      const sweep = sampleRun(limbPhase - 0.069, true)
      const elbowDrive = sampleRun(limbPhase - 0.1, true)
      const amplitude = 0.675 + 0.018 * load + effort * 0.38 + 0.032 * side * corner
      const covered = !lead ? guard : 0
      const pitch = mix(sweep[7] * amplitude + 0.121 - 0.081 * load, -0.13, 0.46 * covered)
      const lower = mix(
        0.62 +
          (0.79 + 0.34 * effort) * elbowDrive[8] +
          0.057 * load +
          0.066 * side * corner -
          0.202 * pullBack,
        1.64,
        0.6 * covered
      )
      const out =
        side * (-0.04 - 0.34 * sweep[9] + 0.076 * load + 0.071 * covered + (lead ? 0.269 * catchBalance : 0))
      const cross = -side * (0.103 + 0.458 * elbowDrive[10] + 0.51 * covered)
      const elbowAt = socket
      arm = aimBone(shoulder, elbow, elbowAt, elbowAt.add(new V(out, -cos(pitch), -sin(pitch))), arm, run)
      const wristAt = point(elbow, arm)
      forearm = aimBone(
        elbow,
        wrist,
        wristAt,
        wristAt.add(new V(cross, -cos(lower), -sin(lower))),
        forearm,
        run
      )
    }
    const thighAngle = bound * (lead ? 0.35 * drag : -0.52 * heave) + mix(frame[i + 2], limb[14], run)
    const shinAngle = mix(frame[i + 3], limb[15], run)
    let thigh = joint(pelvis, point(pelvis, waist), thighAngle, side * 0.072 * (1 - run))
    let shin = joint(knee, point(knee, thigh), shinAngle)
    const footPhase = (phase + (lead ? 0 : 0.5)) % 1
    const takeoff = gait.index - Number((gait.index % 2 === 0) !== lead)
    let stride
    if (live && (takeoff === 0 || takeoff === 1)) {
      stride = pushOff(escape, runDistance, footPhase, lead)
    } else {
      stride = footPath(footPhase, side)
      // Preserve exact support. Let the take direct the airborne part of
      // the arc, including the lagging heel and the forward knee drive.
      const airborne = ease(footPhase, 0.407, 0.607) - ease(footPhase, 0.79, 0.965)
      stride.target.z = mix(stride.target.z, limb[12] * 0.951, airborne * 0.81)
      stride.target.y = mix(stride.target.y, 0.125 + 0.945 * limb[11], airborne * 0.76)
      stride.pitch = mix(stride.pitch, limb[13] * 0.727, airborne * 0.76)
      const kick = ease(footPhase, 0.38, 0.503) - ease(footPhase, 0.508, 0.668)
      stride.target.z += 0.031 * kick
      stride.target.y += 0.009 * kick
      stride.pitch -= 0.13 * kick

      // Preserve the take-off stride across the other foot's landing. The
      // swing can span two different step lengths, especially at launch.
      const departing = footPhase < 0.5 ? gait.length : gait.previous
      const drift = (departing - stepLength) / suitScale
      stride.target.z +=
        drift * 2 * footPhase * (1 - ease(footPhase, 0.38, 0.665)) +
        ((gait.length - stepLength) / suitScale) * 2 * (footPhase - 1) * ease(footPhase, 0.832, 1)
    }
    const plant = landingFoot(escape, side)
    plant.target.z += runDistance / suitScale
    if (live && takeoff === -1) gatherRearBoot(escape, runDistance, plant)
    if (!live && lead && takeoff === 0 && !captive) {
      const wide = 1 - ease(footPhase, pushAt, 0.74)
      stride.target.x = mix(stride.target.x, -leadFootOffset, wide)
      stride.target.z +=
        wide * ((fallTravel(escape) - leadFootForward) / suitScale - contactZ - strideOffset * cycle)
    }
    const follow = lead
      ? ease(escape, leadPlant, 1.54)
      : live
        ? Number(takeoff >= 0)
        : ease(escape, 1.55, 1.94)
    const goal = V.Lerp(plant.target, stride.target, follow)
    const pitch = mix(plant.pitch, stride.pitch, follow)
    goal.y = Math.max(goal.y, sole(pitch) - 0.054 * follow * toeBend(footPhase))
    const support = captive ? 0 : 1
    ;[thigh, shin] = reach(
      pelvis,
      knee,
      ankle,
      thigh,
      shin,
      goal,
      new V(side * (0.14 - 0.095 * run + 0.25 * sin(Math.PI * ease(escape, 0.91, 1.365))), 0, -1),
      support
    )
    // The knee pads bear weight until the front foot steps through.
    // Resolve the knee against the floor, then swing the shin about that
    // contact. Keeping the ankle on the same spot would stretch the leg.
    const kneel = ease(escape, 0.348, 0.464) * (1 - ease(escape, lead ? 0.895 : 1.24, lead ? 1.115 : 1.442))
    if (kneel > 0) {
      const start = point(pelvis, waist)
      const length = V.Distance(pelvis, knee)
      const bend = point(knee, thigh)
      const pad = lead ? 0.118 : 0.113
      const dx = side * 0.194 - start.x
      const down = Math.min(start.y - pad, Math.sqrt(length * length - dx * dx - 0.0009))
      const depth = Math.sqrt(Math.max(0.0009, length * length - dx * dx - down * down))
      const supportPoint = new V(start.x + dx, start.y - down, start.z - depth)
      if (!lead) V.LerpToRef(supportPoint, kneeAnchor, grounded, supportPoint)
      const ground = lead ? ease(escape, 0.404, 0.512) : ease(escape, 0.406, 0.502)
      const intoFloor = ease(pad - bend.y, -0.044, 0.022)
      const hold = (ground + (1 - ground) * intoFloor) * kneel
      thigh = aimBone(pelvis, knee, start, supportPoint, thigh, hold)
      const pivot = point(knee, thigh)
      const raise = goal.y - pivot.y
      const soleTarget = new V(
        goal.x,
        goal.y,
        pivot.z +
          Math.sqrt(Math.max(0.001, V.DistanceSquared(knee, ankle) - raise * raise - (goal.x - pivot.x) ** 2))
      )
      shin = aimBone(knee, ankle, pivot, V.Lerp(goal, soleTarget, hold), shin, 1)
    }
    const boot = joint(
      ankle,
      point(ankle, shin),
      mix(Math.min(0, shinAngle + 0.43), pitch, support),
      0,
      -side * 0.08 * run
    )
    // Push off the raised thigh with the free hand. Follow the moving
    // joint so the wrist stays on the fabric through the weight transfer.
    const onKnee = lead ? ease(escape, 0.953, 1.416) - ease(escape, 1.455, 1.886) : 0
    if (onKnee > 0) {
      // Sweep outside the rising knee. Reaching straight at a target beside
      // the shoulder made the elbow flip around its pole during the handoff.
      const around = 1 - ease(escape, 1.103, 1.435)
      const support = point(knee, thigh).add(
        new V(-0.062 - 0.115 * around, 0.121 - 0.277 * around, 0.099 - 0.187 * around)
      )
      ;[arm, forearm] = reach(
        shoulder,
        elbow,
        wrist,
        arm,
        forearm,
        support,
        new V(-0.87, 0.188, 0.84),
        onKnee
      )
    }
    if (!lead && guard > 0) {
      const ribs = point(new V(0.127, 1.32, -0.178), chest)
      ;[arm, forearm] = reach(
        shoulder,
        elbow,
        wrist,
        arm,
        forearm,
        ribs,
        V.TransformNormal(new V(0.64, -0.59, 0.75), chest),
        guard
      )
    }
    // The glove hangs with its thumb forward in the bind pose. Pronate
    // about its own long axis before pitching it forward to plant the palm.
    const palm = Matrix.RotationY(side * 1.49)
      .multiply(Matrix.RotationX(1.34))
      .multiply(Matrix.RotationY(-side * 0.16))
    // These points also drive the ends of the living restraints in the shell.
    anchors[side < 0 ? 0 : 1].copyFrom(socket)
    if (side > 0) {
      anchors[2].copyFrom(point(wrist, forearm)).addInPlace(new V(0.11, 0.095, 0.21).scale(1 - repair))
      anchors[3].copyFrom(point(new V(0.158, 0.82, -0.06), thigh))
    }
    const hand = Matrix.Identity()
    Quaternion.Slerp(
      Quaternion.FromRotationMatrix(forearm),
      Quaternion.FromRotationMatrix(palm),
      Math.max(brace, onKnee * 0.81)
    ).toRotationMatrix(hand)
    if (run > 0) {
      // The glove trails the wrist through reversal instead of behaving
      // like a rigid extension of the sleeve.
      const wristTrack = sampleRun(phase + (lead ? 0 : 0.5) - 0.14, true)
      const lag = (wristTrack[8] - limb[8]) * 0.115
      hand.multiplyToRef(
        Matrix.RotationYawPitchRoll(side * 0.1 * run, run * (0.111 + lag), side * 0.13 * run),
        hand
      )
    }
    if (!lead && guard > 0) {
      // Lay the fingers across the jacket, making room for the thumb.
      const cover = Quaternion.FromRotationMatrix(chest).multiply(
        Quaternion.RotationYawPitchRoll(-0.31, 0.02, -1.608)
      )
      Quaternion.Slerp(Quaternion.FromRotationMatrix(hand), cover, guard).toRotationMatrix(hand)
    }
    hand.setTranslation(point(wrist, forearm).subtract(V.TransformNormal(wrist, hand)))
    bones[12 + j] = hand
    bones[offset] = arm
    bones[offset + 1] = forearm
    bones[offset + 2] = thigh
    bones[offset + 3] = shin
    bones[offset + 4] = boot
    const toe = follow * toeBend(footPhase)
    const grip =
      bound * (0.23 + 0.22 * heave) +
      0.26 * (1 - brace) * flail +
      0.104 * onKnee +
      run * (0.65 + 0.092 * pullBack + 0.13 * load)
    suitJoints(bind, bones, side, toe, grip * (lead ? 1 - 0.45 * catchBalance : 1 - 0.842 * guard))
  }

  return { repair, joints: bones, helmet, spine, gaze, headTurn, lean, back }
}
