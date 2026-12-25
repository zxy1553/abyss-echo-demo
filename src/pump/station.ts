import { Scene, V, pi, node, paint, box, cyl, rod, ring, batch, hex, Mat, ball } from '../graphics'
import { decal, halo } from './material'
import { handwheel, plaque } from './valve'
import { worklight, lens } from './worklight'
import { fittings } from './fittings'
import { lockgate, bulkhead } from './lockgate'
export const pumps = [
  { x: -5, z: 1, r: 1.43 },
  { x: 5, z: 1, r: 1.43 }
]
export const pillars = [-7, 7].flatMap((x) => [-6, 7].map((z) => ({ x, z, r: 0.61 })))
export const walls = [...pumps, ...pillars, ...bulkhead]
export const stations = [new V(-5, 1.56, -0.84), new V(5, 1.56, -0.84), new V(0, 1.48, 13.55)]
export function station(s: Scene) {
  const root = node(s),
    dark = paint(s, '#182029', 0.32),
    metal = paint(s, '#536161', 0.45),
    iron = paint(s, '#313938', 0.26),
    rust = paint(s, '#95522e', 0.34)
  const tiles = new Mat('porcelain', s)
  tiles.diffuseColor = hex('#a9aca0')
  tiles.specularColor = hex('#333333')
  const neon = paint(s, '#ed9d4c', 0, 1)
  const lights = node(s)
  const lamp = (x: number, y: number, z: number) => {
    cyl(root, dark, x, y + 0.25, z, 0.54, 0.13, 'y')
    ring(root, iron, x, y - 0.152, z, 0.334, 0.024, 'y')
    for (let i = 0; i < 6; i++)
      cyl(
        root,
        iron,
        x + Math.sin((i * pi) / 3) * 0.166,
        y + 0.017,
        z + Math.cos((i * pi) / 3) * 0.166,
        0.021,
        0.34,
        'y',
        0.021,
        6
      )
    lens(lights, new V(x, y, z), true)
  }
  for (const side of [-1, 1]) {
    box(root, tiles, side * 10.57, 4.8, 0, 0.52, 10, 30)
    if (side === -1) box(root, tiles, 0, 4.8, -14.86, 21, 10, 0.5)
    for (const y of [0.63, 1.37, 5.42, 6.22]) {
      cyl(root, y < 1 ? rust : iron, side * 9.48, y, 0, 0.62, 29)
      for (let z = -13; z < 15; z += 3.5) cyl(root, dark, side * 9.48, y, z, 0.77, 0.16)
    }
    box(root, iron, side * 8.61, 4.66, 0, 3.27, 0.34, 29)
    for (let z = -14; z < 15; z += 2) {
      box(root, dark, side * 7.09, 5.37, z, 0.076, 1.21, 0.086)
      rod(root, metal, new V(side * 9.86, 2.21, z), new V(side * 7.19, 4.52, z), 0.18)
    }
    for (const y of [5.22, 5.91]) cyl(root, rust, side * 7.09, y, 0, 0.083, 29)
    for (const x of [3.2, 4.03, 8.7]) cyl(root, iron, side * x, 7.56, 0, 0.72, 30)
    for (let z = -13; z <= 14; z += 6) {
      box(root, dark, 0, 8, z, 21, 0.4, 0.5)
      cyl(root, metal, side * 9.33, 3.51, z, 0.34, 7.2, 'y')
      lamp(side * 8.8, 3.05, z)
    }
  }
  box(root, dark, 0, 8.7, -5.3, 22, 0.35, 19.4)
  box(root, dark, 0, 13.51, 12.7, 24, 0.35, 19.7)
  for (const { x, z } of pillars) {
    box(root, tiles, x, 4, z, 1.21, 8, 1.21)
    for (const y of [0.39, 3.92, 5.11]) box(root, dark, x, y, z, 1.38, 0.22, 1.38)
    if (x > 0 || z < 0) lamp(x, 3.51, z - 0.82)
  }
  const wheels = []
  for (let i = 0; i < 2; i++) {
    const x = pumps[i].x
    cyl(root, dark, x, 1.56, -0.5, 1.72, 0.28)
    cyl(root, metal, x, 1.56, -0.68, 1.32, 0.13)
    wheels.push(handwheel(s, stations[i], i))
    worklight(lights, i)
    plaque(root, lights, i)
  }
  // The far hall lies beyond the safety railing. The side wings hide
  // the edges of the backdrop for oblique camera angles.
  const vista = new Mat('turbineHall', s)
  box(root, vista, 0, 7.6, 22, 48, 22, 0.1)
  for (const side of [-1, 1]) {
    box(root, tiles, side * 10.57, 6.75, 18.58, 0.52, 13.9, 7.16)
    box(root, tiles, side * 10.57, 11.67, 9.62, 0.52, 3.77, 10.76)
    box(root, iron, side * 9.63, 4, 16.1, 0.69, 8.4, 0.66)
    for (let j = 0; j < 4; j++) {
      cyl(root, rust, side * (9.52 - j * 0.38), 2.7, 17.1, 0.241, 6.42, 'y')
    }
  }
  // Trusses break up the deep hall silhouette above the water.
  for (const z of [8.6, 14.88]) {
    const h = z < 10 ? 7.6 : 9.9
    for (const y of [h, h + 1.12]) box(root, iron, 0, y, z, 20.82, 0.219, 0.369)
    for (let j = 0; j < 18; j++) {
      const x = -10.35 + j * 1.15
      rod(root, iron, new V(x, h + (j % 2) * 1.12, z), new V(x + 1.15, h + (1 - (j % 2)) * 1.12, z), 0.111)
    }
  }
  // Riveted radio alcove. Copper feeds, aerial and a shielded task light.
  box(root, tiles, 0, 0.39, 13.92, 2.99, 0.87, 0.869)
  box(root, iron, 0, 1.365, 13.88, 2.92, 1.18, 0.764)
  box(root, rust, 0, 1.976, 13.79, 3.083, 0.081, 0.963)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (0.68 + 0.145 * i)
      cyl(root, i % 2 ? iron : rust, x, 0.435, 13.464, 0.071, 0.91, 'y')
      cyl(root, dark, x, 0.593, 13.464, 0.117, 0.112, 'y')
    }
    for (const h of [0.916, 1.786])
      for (let i = 0; i < 6; i++) {
        cyl(root, metal, side * (0.14 + 0.21 * i), h, 13.332, 0.057, 0.078, 'z', 0.057, 6)
      }
    box(root, iron, side * 1.34, 1.376, 13.415, 0.057, 1.15, 0.115)
    cyl(root, iron, side * 1.363, 2.09, 13.67, 0.174, 0.197, 'y')
    cyl(root, metal, side * 1.363, 2.54, 13.67, 0.038, side > 0 ? 1.72 : 1.07, 'y')
  }
  cyl(root, iron, -0.85, 2.254, 13.585, 0.063, 0.556, 'y')
  cyl(root, iron, -0.85, 2.48, 13.302, 0.067, 0.622)
  box(root, iron, -0.85, 2.474, 13.037, 0.753, 0.147, 0.268)
  box(root, paint(s, '#96cac8', 0, 0.8), -0.85, 2.399, 13.037, 0.711, 0.059, 0.197)
  halo(lights, -0.85, 2.39, 12.91, 1.46, 0.948, '#82bdbe', 0.34)
  for (let i = 0; i < 8; i++) box(root, dark, 0.532, 1.17 + 0.072 * i, 13.326, 0.331, 0.039, 0.12)
  for (const h of [1.231, 1.58]) {
    cyl(root, iron, 0.954, h, 13.34, 0.32, 0.24)
    ring(root, rust, 0.954, h, 13.217, 0.267, 0.067)
    ball(root, h > 1.4 ? neon : paint(s, '#682517', 0.41), 0.954, h, 13.206, 0.193, 0.193, 0.15)
  }
  box(root, metal, 0, 1.4, 13.51, 2.61, 1.07, 0.27)
  box(root, dark, -0.43, 1.4, 13.35, 1.49, 0.86, 0.14)
  decal(lights, -0.43, 1.4, 13.266, 1.39, 0.73, (c) => {
    c.fillStyle = '#082622'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#73e8c2'
    c.font = 'bold 105px monospace'
    c.fillText('CH. 07', 50, 157)
    c.fillStyle = '#17817b'
    for (let j = 0; j < 32; j++) c.fillRect(32 + j * 15, 204, 1.5, 226)
    c.fillStyle = '#65d8b0'
    for (let i = 0; i < 55; i++) {
      const h = 49 + 144 * Math.sin(i * 0.7) ** 4
      c.fillRect(34 + i * 8, 325 - h / 2, 5, h)
    }
    c.fillStyle = '#060f1355'
    for (let i = 0; i < 512; i += 7) c.fillRect(0, i, 512, 2)
  })
  // Recessed emergency exits give the running workers a visible destination
  // and a human-height scale reference in both rooms.
  const unlit = paint(s, '#020608', 0, 1)
  const guide = paint(s, '#80e1b9', 0, 0.74)
  for (const end of [-1, 1])
    for (const d of [-1, 1]) {
      const x = 8.35 * d,
        z = end > 0 ? 13.34 : -13.85
      box(root, unlit, x, 1.13, z + end * 0.45, 1.56, 2.32, 0.11)
      box(root, iron, x, 2.41, z, 1.93, 0.38, 1.06)
      for (const side of [-1, 1]) {
        box(root, metal, x + side * 0.81, 1.12, z, 0.18, 2.31, 1.04)
        box(root, rust, x + side * 0.79, 1.16, z - end * 0.52, 0.068, 2.29, 0.061)
        for (let j = 0; j < 5; j++)
          cyl(root, dark, x + side * 0.84, 0.21 + j * 0.47, z - end * 0.56, 0.046, 0.054)
      }
      box(root, dark, x, 2.42, z - end * 0.539, 0.96, 0.252, 0.095)
      box(root, guide, x, 2.43, z - end * 0.596, 0.75, 0.056, 0.039)
      halo(lights, x, 2.43, z - end * 0.66, 1.51, 0.72, '#74e7bb', 0.21)
    }
  const fan = fittings(root, lights, tiles)
  batch(root)
  return { wheels, fan, gate: lockgate(s, tiles) }
}
