import { Mat, Scene, V, batch, box, cyl, node, paint, rod } from '../graphics'
import { decal, halo } from './material'

export const threshold = 3.9
export const gateBlock = { x: 0, z: threshold, r: 3.18, rz: 0.19 }
export const bulkhead = [-1, 1].map((side) => ({ x: side * 6.8, z: threshold, r: 3.7, rz: 0.44 }))

// Vertical intake screen. Open ironwork preserves the light shaft from the high hall.
export function lockgate(s: Scene, tiles: Mat) {
  const frame = node(s),
    screen = node(s),
    lights = node(s)
  const steel = paint(s, '#506164', 0.43),
    seam = paint(s, '#172326', 0.29)
  const oxide = paint(s, '#8c4826', 0.33),
    brass = paint(s, '#c58c42', 0.36)
  const lit = paint(s, '#9dded4', 0, 0.89)
  for (const d of [-1, 1]) {
    box(frame, tiles, 6.98 * d, 3.92, 0, 7.2, 8.4, 0.54)
    box(frame, steel, d * 3.3, 3.83, 0, 0.39, 8.4, 0.78)
    for (const x of [3.13, 3.46]) box(frame, seam, d * x, 3.83, 0, 0.089, 8.46, 0.93)
    for (let i = 0; i < 17; i++) {
      cyl(frame, oxide, 3.31 * d, 0.28 + i * 0.42, -0.41, 0.091, 0.083, 'z', 0.091, 6)
    }
    for (const side of [-1, 1]) {
      for (const h of [0.39, 1.09, 3.76, 5.45]) box(frame, seam, d * 6.86, h, side * 0.31, 6.97, 0.1, 0.12)
      for (const x of [4.46, 5.27, 7.83]) cyl(frame, oxide, d * x, 3.91, side * 0.39, 0.126, 8, 'y')
      for (const h of [1.57, 3.53, 4.97]) cyl(frame, steel, d * 4.46, h, side * 0.39, 0.215, 0.13, 'y')
      box(frame, seam, d * 2.36, 4.48, side * 0.41, 1.15, 0.19, 0.18)
      box(frame, lit, d * 2.36, 4.432, side * 0.517, 0.91, 0.048, 0.03)
      halo(lights, d * 2.36, 4.44, side * 0.55, 2.6, 0.94, '#71d8d0', 0.31)
    }
    box(frame, oxide, d * 3.33, 0.62, 0, 0.56, 1.26, 0.97)
    box(frame, seam, d * 3.33, 1.22, 0, 0.599, 0.11, 1.02)
    for (let i = 0; i < 4; i++)
      box(frame, brass, d * 3.33, 0.24 + i * 0.247, -0.496, 0.376, 0.079, 0.024).rotation.z = 0.54
    rod(frame, steel, new V(d * 0.06, 5.63, 0), new V(d * 3.06, 7.52, 0), 0.17)
  }
  for (const h of [4.76, 5.57, 7.61]) box(frame, seam, 0, h, 0, 6.3, 0.26, 0.79)
  box(frame, steel, 0, 5.15, 0, 6.13, 0.58, 0.59)
  box(frame, seam, 0, 5.12, -0.34, 2.9, 0.64, 0.15)
  decal(lights, 0, 5.12, -0.426, 2.7, 0.48, (c) => {
    c.fillStyle = '#96b1a8'
    c.textAlign = 'center'
    c.font = 'bold 346px Bahnschrift, sans-serif'
    c.fillText('02   /   INTAKE', 256, 398, 475)
  })
  box(screen, seam, 0, 0.39, 0, 6.28, 0.86, 0.22)
  for (let i = -12; i <= 12; i++) {
    const thick = i % 4 === 0
    box(screen, thick ? steel : seam, i * 0.253, 2.58, 0, thick ? 0.076 : 0.032, 4.72, thick ? 0.23 : 0.104)
  }
  for (const h of [0.11, 0.85, 2.97, 4.52]) box(screen, oxide, 0, h, 0, 6.29, 0.105, 0.292)
  for (let i = -6; i <= 6; i++) {
    cyl(screen, steel, i * 0.48, 0.83, -0.161, 0.064, 0.046, 'z', 0.064, 6)
    box(screen, brass, i * 0.48, 0.48, -0.126, 0.197, 0.44, 0.022).rotation.z = -0.56
  }
  batch(screen)
  batch(frame)
  frame.position.z = screen.position.z = lights.position.z = threshold
  return screen
}
