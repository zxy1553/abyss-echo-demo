import { Scene, V, Mat, hex, node, batch, box, cyl, rod, ring, ball, paint, pi } from '../graphics'
import { decal, halo } from './material'

export const bayFront = -2.7
export const bays = [-1, 1].map((side) => new V(side * 4.95, 1.34, bayFront - 0.45))
export const bayGate = (index: number) => ({ x: bays[index].x, z: bayFront, r: 2.62, rz: 0.16 })
export const corridorGate = { x: 0, z: bayFront, r: 1.74, rz: 0.22 }
export const wardWalls = [-1, 1].flatMap((side) => [
  { x: side * 2.02, z: 0.63, r: 0.34, rz: 3.42 },
  { x: side * 8.62, z: 0.63, r: 1.12, rz: 3.42 },
  { x: side * 4.95, z: 3.85, r: 2.64, rz: 0.2 },
  { x: side * 8.01, z: -8.38, r: 0.79, rz: 2.17 },
  { x: side * 8.02, z: 9.36, r: 0.82, rz: 1.9 }
])

// Two flooded isolation bays share a pressure interlock. The player can
// inspect both through the grilles before committing to a release handle.
export function isolationWard(s: Scene) {
  const root = node(s),
    frame = node(s, root),
    lights = node(s, root)
  const ceramic = new Mat('porcelain', s)
  ceramic.diffuseColor = hex('#92ada7')
  const steel = paint(s, '#617575', 0.42),
    dark = paint(s, '#19292b', 0.28),
    green = paint(s, '#29605b', 0.34),
    oxide = paint(s, '#8d4624', 0.28),
    bone = paint(s, '#c4c4a8', 0.2),
    rubber = paint(s, '#11191d', 0.16)
  const amber = paint(s, '#ff9538', 0, 1),
    mint = paint(s, '#83decc', 0, 0.91),
    glass = paint(s, '#425b58', 0.5)
  const sign = (x: number, y: number, z: number, text: string, w: number, h: number, color = '#b8d6ce') => {
    box(frame, dark, x, y, z + 0.055, w + 0.13, h + 0.1, 0.094)
    decal(lights, x, y, z, w, h, (c) => {
      c.fillStyle = '#102327'
      c.fillRect(0, 0, 512, 512)
      c.strokeStyle = '#526965'
      c.lineWidth = 6
      c.strokeRect(4, 6, 504, 500)
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold 307px Bahnschrift, Microsoft YaHei, sans-serif'
      c.fillText(text, 256, 276, 464)
    })
  }
  function strip(x: number, y: number, z: number, w: number, warm = false) {
    box(frame, dark, x, y + 0.065, z + 0.044, w + 0.24, 0.194, 0.269)
    box(frame, warm ? amber : mint, x, y, z - 0.109, w, 0.056, 0.074)
    halo(lights, x, y, z - 0.17, w * 1.55, 0.76, warm ? '#ff8533' : '#74ffea', 0.24)
  }
  // Low beams, overhead oxygen lines and rows of inspection lights.
  box(frame, dark, 0, 5.72, 0, 20, 0.52, 30)
  for (const z of [-14.3, 14.52]) box(frame, ceramic, 0, 2.7, z, 20, 5.8, 0.39)
  for (const d of [-1, 1]) {
    box(frame, ceramic, d * 9.49, 2.7, 0, 0.38, 5.8, 30)
    box(frame, green, d * 9.25, 0.78, 0, 0.2, 1.62, 30)
    for (let i = 0; i < 3; i++)
      cyl(frame, [steel, green, oxide][i], d * (2.55 + i * 0.47), 4.97, 0, 0.22 + i * 0.083, 29)
    for (const z of [-12, -8, -4, 1, 6, 10, 14]) {
      box(frame, steel, 0, 5.27, z, 18.7, 0.42, 0.19)
      box(frame, dark, d * 9.05, 2.58, z, 0.42, 5.35, 0.5)
      box(frame, dark, d * 3.07, 4.68, z, 1.73, 0.105, 0.35)
      for (let i = 0; i < 5; i++) cyl(frame, steel, d * (5.1 + i * 0.19), 4.93, z, 0.052, 0.91, 'y')
      strip(d * 5.6, 4.57, z, 2.35, z === 1)
    }
    for (const z of [-9.45, -7.29, 8.52, 10.23]) {
      // Wards are lined with wheeled gurneys, infusion poles and ribbed screens.
      const x = d * 8
      box(frame, dark, x, 0.596, z, 2.22, 0.107, 1.17)
      box(frame, bone, x, 0.736, z, 2.09, 0.212, 1.03)
      box(frame, green, x - d * 0.126, 0.868, z, 1.18, 0.064, 1.05)
      ball(frame, bone, x + d * 0.702, 0.89, z, 0.553, 0.22, 0.77)
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          cyl(frame, steel, x + end * 0.946, 0.63, z + side * 0.484, 0.049, 1.14, 'y')
          ring(frame, rubber, x + end * 0.946, 0.125, z + side * 0.484, 0.166, 0.066, 'x')
        }
        cyl(frame, steel, x, 1.145, z + side * 0.484, 0.045, 1.91, 'x')
      }
      cyl(frame, steel, x - d * 0.89, 1.31, z + 0.57, 0.038, 2.62, 'y')
      cyl(frame, steel, x - d * 0.89, 2.561, z + 0.57, 0.038, 0.556, 'x')
      box(frame, glass, x - d * 0.7, 2.23, z + 0.57, 0.228, 0.51, 0.135)
      box(frame, bone, x - d * 0.7, 2.24, z + 0.493, 0.17, 0.162, 0.012)
      for (let i = 0; i < 15; i++) {
        const top = 4.48,
          low = 0.36 + 0.14 * Math.sin(i * 1.5 + z)
        box(
          frame,
          i % 2 ? green : glass,
          d * (7.37 + 0.044 * Math.cos(i)),
          (top + low) / 2,
          z - 0.47 + 0.092 * i,
          0.102,
          top - low,
          0.107
        )
      }
    }
    for (const z of [-13.46, 13.46]) {
      box(frame, rubber, d * 8.25, 1.25, z, 1.85, 2.64, 0.3)
      strip(d * 8.25, 2.64, z, 1)
    }
    box(frame, ceramic, d * 2.02, 2.49, 0.63, 0.68, 5.2, 6.84)
    box(frame, ceramic, d * 8.62, 2.49, 0.63, 2.24, 5.2, 6.84)
    box(frame, ceramic, d * 4.95, 2.49, 3.85, 5.28, 5.2, 0.4)
    box(frame, green, d * 4.95, 1.14, 3.6, 5.26, 2.27, 0.13)
    box(frame, dark, d * 4.95, 4.44, bayFront, 5.39, 1.76, 0.45)
    for (const dx of [-2.62, 2.62]) {
      const x = d * 4.95 + dx
      box(frame, steel, x, 1.85, bayFront, 0.24, 3.78, 0.53)
      for (let i = 0; i < 9; i++)
        box(frame, oxide, x, 0.17 + i * 0.36, bayFront - 0.27, 0.225, 0.111, 0.027).rotation.z = 0.39
    }
    sign(d * 4.95, 4.06, bayFront - 0.276, d < 0 ? '01   /   隔离' : '02   /   隔离', 2.4, 0.59, '#f6cf88')
    strip(d * 4.95, 3.57, bayFront - 0.25, 3.55, true)
    strip(d * 4.95, 3.88, 2.7, 2)
    for (let i = 0; i < 4; i++)
      cyl(frame, i % 2 ? green : steel, d * (3.13 + i * 0.91), 2.51, 3.41, 0.13, 5, 'y')
    for (const x of [d * 6.45, d * 3.46]) {
      box(frame, green, x, 3.49, 13.84, 1.48, 4.88, 0.72)
      for (let i = 0; i < 13; i++) box(frame, dark, x, 1.35 + i * 0.155, 13.45, 1.21, 0.061, 0.071)
      strip(x, 3.68, 13.38, 0.67)
    }
  }
  const doors = [...bays.map((b) => b.x), 0].map((x, i) => {
    const door = node(s, root)
    const w = i === 2 ? 3.38 : 5.17
    if (i === 2) {
      for (let j = 0; j < 15; j++) box(door, j % 2 ? steel : green, 0, 0.12 + j * 0.24, 0, w, 0.222, 0.2)
      for (const d of [-1, 1])
        for (let i = 0; i < 3; i++)
          box(door, bone, d * 0.36, 1.05 + i * 0.56, -0.122, 0.91, 0.109, 0.044).rotation.z = -d * 0.554
    } else {
      for (let j = -7; j <= 7; j++) if (j !== 0) box(door, steel, j * 0.347, 1.8, 0, 0.035, 3.61, 0.075)
      for (const y of [0.32, 0.78, 3.17]) box(door, steel, 0, y, 0, w, 0.078, 0.133)
      box(door, green, 0, 0.201, 0, w, 0.411, 0.22)
      const latch = i === 0 ? -1.734 : 1.734
      box(door, dark, latch, 1.36, -0.089, 0.57, 0.68, 0.153)
      cyl(door, oxide, latch, 1.36, -0.21, 0.32, 0.14)
      ring(door, amber, latch, 1.36, -0.286, 0.287, 0.041)
    }
    batch(door)
    door.position.set(x, 0, bayFront)
    return door
  })
  box(frame, green, 0, 4.45, bayFront, 3.63, 1.74, 0.51)
  sign(0, 4.04, bayFront - 0.314, '03   /   急救区', 2.69, 0.56)
  strip(0, 3.56, bayFront - 0.287, 2.83)
  for (const d of [-1, 1]) {
    box(frame, dark, d * 1.61, 2.62, 0.62, 0.126, 5.4, 6.54)
    for (let j = 0; j < 6; j++) box(frame, mint, d * 1.54, 0.56, -2.24 + j * 0.98, 0.073, 0.053, 0.438)
  }
  // Radio desk under an illuminated first-aid cross.
  box(frame, steel, 0, 1.02, 13.91, 3.34, 2.08, 0.73)
  box(frame, dark, 0, 1.49, 13.52, 2.87, 0.83, 0.16)
  sign(0, 1.5, 13.39, 'CH. 07    /    UPLINK', 2.52, 0.55)
  strip(0, 2.1, 13.46, 3.05)
  for (const d of [-1, 1]) {
    for (let i = 0; i < 7; i++)
      cyl(frame, i % 2 ? dark : steel, d * (1.84 + i * 0.138), 2.36, 13.86, 0.088, 4.72, 'y')
    rod(frame, steel, new V(d * 1.4, 2.02, 13.75), new V(d * 1.14, 4.53, 13.81), 0.048)
  }
  for (const a of [0, pi / 2]) box(frame, mint, 0, 3.43, 14.17, 0.29, 1.34, 0.14).rotation.z = a
  halo(lights, 0, 3.43, 13.92, 3.8, 3.8, '#79f2db', 0.22)
  const quarantine = node(s, root)
  for (let j = 0; j < 14; j++)
    box(quarantine, j % 2 ? green : steel, 0, 0.13 + j * 0.26, 0, 5.15, 0.252, 0.16)
  for (const d of [-1, 1])
    box(quarantine, oxide, 0, 1.83, -0.113, 2.05, 0.108, 0.086).rotation.z = d * pi * 0.25
  batch(quarantine)
  quarantine.setEnabled(false)
  batch(frame)
  root.setEnabled(false)
  return { root, doors, quarantine }
}
