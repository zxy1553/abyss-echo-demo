import { Scene, V, node, batch, paint, box, ring, cyl, rod, ball, pi } from '../graphics'
import { halo } from './material'

// A former pressure regulator. The circular cage has been pulled open from inside.
export function well(s: Scene) {
  const root = node(s),
    frame = node(s, root),
    lamps = node(s, root),
    nests = node(s, root),
    iris = node(s, root)
  const iron = paint(s, '#546266', 0.5),
    patina = paint(s, '#407373', 0.44),
    black = paint(s, '#1a242c', 0.27),
    brass = paint(s, '#99603c', 0.55)
  const gold = paint(s, '#ffc674', 0, 0.85),
    teal = paint(s, '#79eee3', 0, 0.78),
    tissue = paint(s, '#572f36', 0.42)
  for (const side of [-1, 1]) {
    box(frame, black, side * 10.44, 5, 0, 1, 13, 32)
    box(frame, iron, 0, 5, side * 15.27, 22, 13, 0.8)
    for (let i = -3; i <= 3; i++) {
      const z = i * 4.55
      box(frame, iron, side * 9.89, 4, z, 0.52, 10, 0.7)
      for (const y of [1, 5.9, 6.3]) cyl(frame, brass, side * 9.44, y, z, 0.23, 4.58)
      cyl(frame, black, side * 9.47, 3.3, z, 1.11, 9, 'y')
      cyl(frame, patina, side * 9.47, 2, z, 1.32, 0.28, 'y')
      box(frame, teal, side * 8.9, 3.42, z, 0.065, 1.58, 0.16)
      halo(lamps, side * 8.72, 3.42, z, 1.44, 3.74, '#3ccdeb', 0.44)
    }
    for (const x of [-7, -5, 5, 7]) {
      box(frame, black, x, 4, side * 14.62, 0.78, 11, 1.04)
      for (let k = 0; k < 4; k++) cyl(frame, brass, x + 0.11 * k, 2.2 + k * 0.69, side * 14, 0.22, 1.51, 'x')
      box(frame, gold, x, 4.24, side * 14, 0.17, 2.34, 0.27)
      halo(lamps, x, 4.24, side * 13.81, 2.55, 4.88, '#ff923f', 0.53)
    }
  }
  box(frame, black, 0, 10.1, 0, 22, 0.45, 33)
  for (let i = -5; i <= 5; i++) {
    box(frame, iron, 0, 8.71, i * 2.76, 20, 0.27, 0.48)
    for (const d of [-1, 1])
      rod(frame, black, new V(d * 9.6, 4.86, i * 2.76), new V(d * 6.27, 8.78, i * 2.76), 0.18)
  }
  for (const d of [2.8, 4, 6.7, 7.22, 8.72, 9.13])
    ring(frame, d === 7.22 ? teal : d === 4 ? gold : brass, 0, 4.67, 13.75, d, d === 7.22 ? 0.066 : 0.21)
  cyl(frame, black, 0, 4.67, 14.47, 9.07, 0.39)
  for (let i = 0; i < 32; i++) {
    const a = (2 * pi * i) / 32
    const pt = (r: number, z: number, angle = a) => new V(r * Math.cos(angle), r * Math.sin(angle), z)
    rod(iris, iron, pt(4.48, 0.07), pt(2.2, -0.02, a - 0.38), 0.16, 0.52)
    rod(iris, patina, pt(1.22, 0.08), pt(2.17, 0.18, a + 0.41), 0.05, 0.27)
    const p = pt(3.97, 0)
    ball(iris, i % 4 === 0 ? gold : black, p.x, p.y, -0.18, 0.153)
  }
  halo(lamps, 0, 4.67, 13.01, 9.24, 9.24, '#2ce4da', 0.18)
  for (const d of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const x = d * (6.46 + (i % 3)),
        z = i * 2.55 - 7,
        h = 1.4 + Math.sin(i * 13.16) * 0.75
      ball(nests, tissue, x, 0.34, z, 1.74, h * 1.68, 1.93)
      for (let j = -2; j <= 2; j++)
        rod(nests, black, new V(x + j * 0.34, 0, z - 0.7), new V(x + j * 0.26, h + 0.8, z), 0.27, 0.015)
      ball(nests, gold, x, h * 0.7, z - 0.8, 0.158)
      halo(nests, x, h * 0.7, z - 0.96, 1, 1, '#ff8640', 0.33)
    }
  batch(frame)
  batch(iris)
  iris.position.set(0, 4.67, 13.48)
  root.setEnabled(false)
  return { root, iris, nests }
}
