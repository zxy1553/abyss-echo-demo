import { V } from './graphics'
import { Block, width, depth, height } from './world'

export function move(p: V, delta: V, r: number, blocks: Block[]) {
  const clamp = (x: number, n: number) => Math.min(n, Math.max(-n, x))
  p.x = clamp(p.x + delta.x, width - r)
  for (const b of blocks)
    if (Math.abs(p.x - b.x) < b.r + r && Math.abs(p.z - b.z) < (b.rz ?? b.r) + r - 0.00001)
      p.x = b.x + (p.x > b.x ? 1 : -1) * (b.r + r)
  p.z = clamp(p.z + delta.z, depth - r)
  for (const b of blocks)
    if (Math.abs(p.x - b.x) < b.r + r - 0.00001 && Math.abs(p.z - b.z) < (b.rz ?? b.r) + r)
      p.z = b.z + (p.z > b.z ? 1 : -1) * ((b.rz ?? b.r) + r)
}
export function surface(p: V, d: V, blocks: Block[]) {
  let t = 100,
    axis: 'x' | 'y' | 'z' = 'x'
  function plane(a: typeof axis, x: number, other?: 'x' | 'z', center = 0, r = 0) {
    const dist = (x - p[a]) / d[a]
    if (dist > 0.00001 && dist < t && (!other || Math.abs(p[other] + dist * d[other] - center) <= r)) {
      t = dist
      axis = a
    }
  }
  plane('x', d.x > 0 ? width : -width)
  plane('z', d.z > 0 ? depth : -depth)
  plane('y', d.y > 0 ? height : 0)
  for (const b of blocks)
    for (const sign of [-1, 1]) {
      plane('x', b.x + sign * b.r, 'z', b.z, b.rz ?? b.r)
      plane('z', b.z + sign * (b.rz ?? b.r), 'x', b.x, b.r)
    }
  return { t, axis: axis as 'x' | 'y' | 'z' }
}
export function sphere(p: V, d: V, center: V, r: number) {
  const relative = center.subtract(p),
    along = V.Dot(relative, d)
  const chord = r * r - relative.lengthSquared() + along * along
  if (chord < 0 || along < 0) return Infinity
  return Math.max(0, along - Math.sqrt(chord))
}
