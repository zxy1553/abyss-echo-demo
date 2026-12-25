import { Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'

type Wall = { x: number; z: number; r: number; rz?: number }
export const workerRadius = 0.34
const distance = (a: V, b: V) => Math.hypot(b.x - a.x, b.z - a.z)

// Test a swept worker against the same expanded rectangles used by move().
// Permit departure from a tangent contact after the physical slide.
export function clearRun(a: V, b: V, walls: Wall[], radius = workerRadius) {
  for (const w of walls) {
    let enter = 0,
      leave = 1
    for (const axis of ['x', 'z'] as const) {
      const delta = b[axis] - a[axis]
      const r = (axis === 'x' ? w.r : (w.rz ?? w.r)) + radius - 0.00001
      const offset = w[axis] - a[axis]
      if (Math.abs(delta) < 1e-9) {
        if (Math.abs(offset) >= r) {
          leave = -1
          break
        }
      } else {
        const t0 = (offset - r) / delta,
          t1 = (offset + r) / delta
        enter = Math.max(enter, Math.min(t0, t1))
        leave = Math.min(leave, Math.max(t0, t1))
      }
    }
    if (enter < leave) return false
  }
  return true
}

// A visibility graph is small here (four corners per pump, pillar or wall).
// Build it once after landing. A corner needs space for a turn, in addition
// to the clearance of the straight segments.
export function exitPath(start: V, door: V, walls: Wall[], width: number, depth: number) {
  if (clearRun(start, door, walls)) return [door]
  const nodes = [start, door]
  for (const w of walls)
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const extra = workerRadius + 0.224
        const p = new V(w.x + x * (w.r + extra), 0, w.z + z * ((w.rz ?? w.r) + extra))
        if (
          Math.abs(p.x) < width - workerRadius &&
          Math.abs(p.z) < depth - workerRadius &&
          clearRun(p, p, walls)
        )
          nodes.push(p)
      }
  const cost = nodes.map(() => Infinity)
  const prev = nodes.map(() => -1)
  const closed = new Set<number>()
  cost[0] = 0
  while (true) {
    let i = -1
    for (let k = 0; k < nodes.length; k++) if (!closed.has(k) && cost[k] < (i < 0 ? Infinity : cost[i])) i = k
    if (i < 0) return []
    if (i === 1) break
    closed.add(i)
    for (let k = 1; k < nodes.length; k++) {
      if (closed.has(k)) continue
      const next = cost[i] + distance(nodes[i], nodes[k])
      if (next >= cost[k] || !clearRun(nodes[i], nodes[k], walls)) continue
      prev[k] = i
      cost[k] = next
    }
  }
  const route: V[] = []
  for (let i = 1; i > 0; i = prev[i]) route.unshift(nodes[i])
  return route
}

// Round a corner only as far as the width of the passage allows. The
// actual velocity drives the feet, while the torso anticipates the bend.
export function exitTarget(at: V, path: V[], walls: Wall[]) {
  while (path.length > 1 && clearRun(at, path[1], walls, workerRadius + 0.05)) path.shift()
  const [turn, after] = path
  if (!after) return turn
  const ahead = 1.12 - distance(at, turn)
  if (ahead > 0) {
    const target = V.Lerp(turn, after, Math.min(1, ahead / distance(turn, after)))
    if (clearRun(at, target, walls, workerRadius + 0.025)) return target
  }
  return turn
}
