import { take } from './worker-take.ts'

// One periodic cubic spline over the capture, including the wrap between
// the two halves of the take. Read both limbs with a half-cycle offset.
// Remove the short velocity spike where the mirrored sprint halves join.
// Filter the arms separately so the planted boots keep their exact timing.
const swing = take.map((row, i) =>
  row.map((_, j) =>
    [1, 4, 6, 4, 1].reduce((v, k, o) => v + (k * take[(i + o - 2 + take.length) % take.length][j]) / 16, 0)
  )
)
export function sampleRun(phase: number, arms = false) {
  const keys = arms ? swing : take
  const index = phase * take.length
  const frame = Math.floor(index)
  const at = (offset: number) => keys[(frame + offset + take.length) % take.length]
  const u = index - frame,
    v = 1 - u
  const a = at(-1),
    b = at(0),
    c = at(1),
    d = at(2)
  const wa = (v * v * v) / 6,
    wb = (4 - 6 * u * u + 3 * u * u * u) / 6,
    wc = (4 - 6 * v * v + 3 * v * v * v) / 6,
    wd = (u * u * u) / 6
  return b.map((x, i) => wa * a[i] + wb * x + wc * c[i] + wd * d[i])
}
export const stepLength = 1.18,
  firstStep = 0.64,
  secondStep = 0.902,
  thirdStep = 1.076,
  strideOffset = 0.055,
  runSpeed = 4.58
export const catchDistance = (1 - 2 * strideOffset) * firstStep

// Integral of a smooth speed ramp. Frame deltas drive the controller, the
// absolute distance drives the same start in the gallery and exported clip.
export function driveDistance(t: number) {
  const duration = 0.82
  const elapsed = Math.max(0, t - 1.412)
  const u = Math.min(1, elapsed / duration)
  return runSpeed * (duration * u ** 3 * (1 - u / 2) + Math.max(0, elapsed - duration))
}

// Each landing has a distance, so ground contact and foot audio agree
// even if a wall shortens the movement of the character controller.
export function runningStep(distance: number, live = true) {
  let index = 0
  let length = live ? firstStep : stepLength
  let previous = length
  let offset = distance + 2 * strideOffset * length
  while (offset >= length) {
    offset -= length
    previous = length
    index++
    length = live
      ? index === 1
        ? secondStep
        : index === 2
          ? thirdStep
          : stepLength + 0.043 * Math.sin(index * 1.85) - 0.024 * Math.cos(index * 0.97)
      : stepLength
  }
  return { index, phase: (index + offset / length) * 0.5, offset, length, previous }
}
