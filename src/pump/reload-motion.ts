import { poseCurve, ramp } from './pose-curve.ts'

export const reloadDuration = 1.23
export const latchPhase = 0.855
export const ejectionPhase = 0.294
export const seatedPhase = 0.596

// Right wrist path in camera space (metres), then the gun's pitch, yaw
// and roll. The wrist comes in before the barrel turns, and absorbs the
// impulse at the end of each movement. No pauses at the working poses.
const wrist = poseCurve([
  [0, 0.088, -0.207, 0.396, -0.062, -0.106, -0.048],
  [0.093, 0.112, -0.219, 0.369, -0.139, -0.211, -0.172],
  [0.175, 0.143, -0.184, 0.324, -0.272, -0.384, 0.067],
  [0.24, 0.146, -0.152, 0.308, -0.432, -0.295, 0.321],
  [0.288, 0.13, -0.129, 0.302, -0.607, -0.152, 0.423],
  [0.337, 0.114, -0.15, 0.306, -0.487, -0.067, 0.448],
  [0.44, 0.079, -0.196, 0.33, -0.025, 0.263, 0.36],
  [0.505, 0.065, -0.186, 0.347, 0.126, 0.396, 0.258],
  [0.563, 0.061, -0.174, 0.354, 0.166, 0.438, 0.201],
  [0.608, 0.064, -0.17, 0.369, 0.178, 0.444, 0.128],
  [0.66, 0.076, -0.176, 0.355, 0.136, 0.392, 0.08],
  [0.744, 0.102, -0.167, 0.323, -0.062, 0.115, 0.163],
  [0.799, 0.13, -0.15, 0.324, -0.176, -0.131, 0.22],
  [0.858, 0.078, -0.159, 0.35, -0.294, -0.319, -0.14],
  [0.902, 0.063, -0.18, 0.379, -0.207, -0.256, -0.188],
  [0.965, 0.086, -0.21, 0.399, -0.073, -0.115, -0.047],
  [1, 0.09, -0.208, 0.397, -0.064, -0.105, -0.047]
])

// Loader relative to the open cylinder. Bring it in on a diagonal,
// register on the sockets, seat, then ease the empty holder clear.
const pack = poseCurve([
  [0.244, -1.79, -2.96, -1.18, 0.22, 0.39, -0.36],
  [0.322, -1.71, -2.32, -1.34, 0.31, 0.48, -0.322],
  [0.4, -1.097, -1.024, -1.46, 0.247, 0.391, -0.211],
  [0.468, -0.25, -0.199, -1.286, 0.084, 0.132, -0.071],
  [0.511, 0, 0, -1.096, 0, 0, 0],
  [0.543, 0, 0, -0.92, 0, 0, 0],
  [0.586, 0, 0, -0.441, 0, 0, 0],
  [0.612, 0, 0, -0.441, 0, 0, 0],
  [0.656, 0, 0, -1.063, 0, 0, 0.043],
  [0.695, -0.18, -0.095, -1.246, -0.063, 0.096, 0.207],
  [0.739, -0.659, -0.43, -1.289, -0.14, 0.227, 0.46]
])

// Free hand grip centre displacement in decimetres, then angles and finger
// opening. The loader owns the contact between the pickup and release.
const support = poseCurve([
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0.062, -0.081, 0.06, 0.054, -0.04, -0.047, -0.049, 0.22],
  [0.135, -0.403, 0.238, 0.163, -0.078, -0.237, -0.185, 0.643],
  [0.181, -0.951, -0.116, 0.12, -0.213, -0.309, -0.343, 0.816],
  [0.261, -2.24, -1.829, -0.651, -0.74, -0.029, -0.354, 0.453],
  [0.33, -2.4, -1.97, -1, -0.918, 0.041, -0.363, 0],
  [0.671, -0.658, 0.669, -1.13, -0.941, -0.036, 0.067, 0.143],
  [0.716, -1.064, 0.413, -0.942, -0.738, -0.225, 0.16, 0.845],
  [0.761, -1.01, 0.608, -0.156, -0.449, -0.204, 0.114, 1],
  [0.797, -0.601, 0.732, 0.358, -0.206, -0.046, 0.078, 0.839],
  [0.854, -0.084, 0.498, 0.427, -0.09, 0.113, -0.076, 0.557],
  [0.93, -0.107, 0.106, 0.12, -0.047, 0.039, -0.07, 0.118],
  [1, 0, 0, 0, 0, 0, 0, 0]
])
const swing = poseCurve([
  [0, 0],
  [0.11, 0],
  [0.165, 0.617],
  [0.222, 1.81],
  [0.251, 1.773],
  [0.29, 1.79],
  [0.771, 1.79],
  [0.808, 1.557],
  [0.856, 0],
  [1, 0]
])
export function reloadMotion(phase: number) {
  const angle = swing(phase)[0]
  const drumX = 0.282 * (Math.cos(angle) - 1) - 0.34 * Math.sin(angle)
  const drumY = 0.282 * Math.sin(angle) + 0.34 * (Math.cos(angle) - 1)
  const [x, y, z, pitch, yaw, roll] = wrist(phase)
  const [dx, dy, loaderZ, loaderPitch, loaderTilt, loaderRoll] = pack(phase)
  const [hx, hy, hz, hp, hw, hr, open] = support(phase)
  const grasp = ramp(phase, 0.238, 0.307) - ramp(phase, 0.671, 0.737)
  const turn = ramp(phase, 0.547, 0.617) - ramp(phase, 0.645, 0.741)
  return {
    phase,
    angle,
    drumX,
    drumY,
    hold: ramp(phase, 0, 0.162) * (1 - ramp(phase, 0.893, 1)),
    gun: { x, y, z, pitch, yaw, roll },
    loaderX: drumX + dx,
    loaderY: drumY + dy,
    loaderZ,
    loaderTilt,
    loaderPitch,
    loaderRoll,
    visible: phase >= 0.278 && phase < 0.85,
    loaded: phase < seatedPhase,
    hand: { x: hx, y: hy, z: hz, pitch: hp, yaw: hw, roll: hr, open, grasp, turn },
    thumb: ramp(phase, 0.015, 0.138) - ramp(phase, 0.167, 0.266),
    index: ramp(phase, 0.008, 0.13) - ramp(phase, 0.85, 0.977)
  }
}

// The expedition's double-row upgrade has its own face and cartridge pack.
// All three props read the same socket locations, including after rotation.
function layout(count: number) {
  return Array.from({ length: count }, (_, id) => {
    const angle = (2 * Math.PI * id) / count
    const radius = count === 6 ? 0.237 : id % 2 ? 0.133 : 0.274
    return { x: radius * Math.sin(angle), y: radius * Math.cos(angle), scale: count === 6 ? 1 : 0.68 }
  })
}
export const standardDrum = layout(6)
export const doubleDrum = layout(10)
