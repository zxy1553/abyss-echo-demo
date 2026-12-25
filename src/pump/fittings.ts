import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { V, Node, Mat, paint, ball, box, cyl, rod, ring, pi, node, batch } from '../graphics'
import { decal, halo } from './material'

const { cos, sin } = Math
function pipe(p: Node, m: Mat, radius: number, path: V[], segments = 12) {
  const mesh = CreateTube('conduit', { path, radius, tessellation: segments }, p.getScene())
  mesh.parent = p
  mesh.material = m
  mesh.isPickable = false
}
function chain(p: Node, m: Mat, x: number, y: number, z: number, links: number) {
  for (let i = 0; i < links; i++) {
    const link = CreateTorus('hoist', { diameter: 0.099, thickness: 0.025, tessellation: 10 }, p.getScene())
    link.parent = p
    link.material = m
    link.isPickable = false
    link.scaling.z = 1.73
    link.rotation.set(pi / 2, 0.38 + pi * 0.5 * (i % 2), 0)
    link.position.set(x + 0.018 * sin(i * 0.27), y + 0.135 * i, z)
  }
}
// A colony follows the old pressure line, stopping outside the moving valve wheel.
// Bundle the vines into the station meshes so they don't each need a draw call.
function infestation(p: Node) {
  const s = p.getScene(),
    husk = paint(s, '#352128', 0.58),
    root = paint(s, '#211f2a', 0.61)
  const vein = (points: number[][], radius: number, count: number) => {
    const knots = points.map((t) => new V(...t))
    for (let j = 0; j < count; j++) {
      const path: V[] = []
      const a = 2.4 * j
      const r = radius * (j === 0 ? 1 : 0.16 + 0.48 * (1 - j / count))
      for (let k = 0; k < points.length - 1; k++) {
        const steps = 11
        for (let i = 0; i < steps; i++) {
          const u = i / steps,
            t = k + u
          const v = V.CatmullRom(
            knots[Math.max(0, k - 1)],
            knots[k],
            knots[k + 1],
            knots[Math.min(knots.length - 1, k + 2)],
            u
          )
          const spread = j ? radius * (1.02 + 0.34 * sin(t * 2 + a)) : 0.008
          v.x += spread * cos(a + t * 2.36) + 0.025 * sin(a + 9 * t)
          v.y += spread * sin(3 * a + t * 1.33) + 0.019 * cos(a + 12 * t)
          v.z += spread * sin(a + t * 2.36)
          path.push(v)
        }
      }
      const m = CreateTube(
        'sinew',
        {
          path,
          tessellation: j ? 6 : 10,
          radiusFunction: (i) =>
            r *
            (1 + 0.15 * sin(i * 1.41 + a) + 0.086 * sin(i * 2.7)) *
            (0.055 + 0.945 * Math.sin((Math.PI * (i + 0.5)) / path.length) ** 0.49)
        },
        s
      )
      m.parent = p
      m.material = j % 3 === 1 ? husk : root
      m.isPickable = false
    }
  }
  vein(
    [
      [6.13, 4.3, 0.86],
      [5.44, 3.58, 0.34],
      [4.56, 3.03, -0.22],
      [4.15, 2.67, -0.42],
      [3.84, 1.84, -0.59],
      [4, 1.2, -0.72],
      [3.81, 0.53, -0.55],
      [3.3, -0.3, -0.26]
    ],
    0.159,
    9
  )
  vein(
    [
      [4.09, 2.56, -0.5],
      [4.57, 2.56, -0.62],
      [5.27, 2.67, -0.54],
      [6.48, 3.45, 0.26],
      [7.88, 4, 0.88]
    ],
    0.082,
    5
  )
  vein(
    [
      [4.02, 1.67, -0.54],
      [3.69, 1.39, -0.53],
      [3.35, 0.36, -0.49],
      [3.17, 0.13, -0.86],
      [2.84, -0.2, -1.18]
    ],
    0.053,
    4
  )
  vein(
    [
      [3.82, 0.94, -0.37],
      [4.77, 0.53, -0.64],
      [5.51, 0.68, -0.6],
      [6.39, 0.52, -0.52],
      [6.77, -0.19, -0.65]
    ],
    0.092,
    6
  )
  vein(
    [
      [4.74, 3, 0.25],
      [4.26, 3.95, 0.18],
      [4.16, 4.34, -0.18],
      [3.2, 4.7, -0.22],
      [2.9, 5.8, 0.26],
      [3.28, 7.76, 0.3]
    ],
    0.079,
    5
  )
  for (let i = 0; i < 26; i++) {
    const h = 1.06 + i * 0.062,
      x = 3.89 + 0.5 * (h - 1.63) ** 2 + 0.09 * sin(73 * i)
    const r = 0.07 + 0.082 * (1 + cos(3.5 * i))
    ball(p, i % 3 ? root : husk, x, h, -0.64 + 0.09 * cos(i * 1.1), r, r * 1.63, r).rotation.z =
      -0.42 * sin(i)
  }
}
export function fittings(p: Node, lights: Node, tiles: Mat) {
  const s = p.getScene()
  const black = paint(s, '#18211e', 0.16),
    iron = paint(s, '#495352', 0.25),
    teal = paint(s, '#345652', 0.27)
  const rust = paint(s, '#874527', 0.11),
    brass = paint(s, '#ae7843', 0.33)
  const amber = paint(s, '#fbb267', 0, 0.92),
    cold = paint(s, '#b4e4df', 0, 0.88)
  // A return fan behind the entry, clear of the view into the turbine hall.
  const fan = node(s)
  cyl(fan, teal, 0, 0, 0, 1, 0.36)
  for (let i = 0; i < 10; i++) {
    const a = (pi * i) / 5
    const blade = box(fan, black, sin(a) * 1.48, cos(a) * 1.48, 0, 0.68, 2.34, 0.13)
    blade.rotation.z = -a + 0.29
    blade.rotation.y = 0.13
  }
  batch(fan)
  fan.position.set(0, 3.66, -14.12)
  cyl(p, paint(s, '#2a494a', 0, 0.77), 0, 3.66, -14.48, 5.56, 0.08)
  for (const d of [5.55, 5.85, 6.36]) ring(p, d > 6 ? rust : black, 0, 3.66, -13.88, d, 0.18)
  for (let i = -5; i <= 5; i++) box(p, black, i * 0.57, 3.61, -13.7, 0.059, 6.4, 0.12)
  // Raised intake pipe with raking bends and bolted couplings.
  function riser(x: number, z: number, h: number, r: number, bend: number, metal: Mat) {
    const sign = Math.sign(x)
    const path = [new V(x, -0.28, z), new V(x, h, z)]
    for (let i = 1; i <= 16; i++) {
      const a = (pi * i) / 32
      path.push(new V(x + sign * bend * (1 - cos(a)), h + bend * sin(a), z))
    }
    path.push(new V(sign * 10.48, h + bend, z))
    pipe(p, metal, r, path, 28)
    for (const y of [0.52, h - 0.3]) {
      for (const offset of [-0.07, 0.055])
        cyl(p, rust, x, y + offset, z, 2 * r + 0.225, 0.099, 'y', 2 * r + 0.225, 28)
      for (let i = 0; i < 16; i++)
        cyl(
          p,
          iron,
          x + (r + 0.066) * cos((i * pi) / 8),
          y,
          z + (r + 0.066) * sin((i * pi) / 8),
          0.061,
          0.31,
          'y',
          0.061,
          6
        )
    }
    for (const t of [0.24, 0.44, 0.78])
      cyl(p, iron, x + sign * (bend + (10.2 - Math.abs(x) - bend) * t), h + bend, z, 2 * r + 0.14, 0.096, 'x')
  }
  // A is buried in old masonry. B exposes the impeller casing.
  box(p, tiles, -5, 3.83, 1.04, 2.72, 8.04, 2.86)
  for (const x of [-6.33, -3.67]) {
    box(p, iron, x, 3.28, -0.405, 0.114, 6.8, 0.076)
    for (let i = 0; i < 18; i++) cyl(p, rust, x, 0.22 + i * 0.36, -0.46, 0.057, 0.052, 'z', 0.057, 6)
  }
  for (const y of [0.23, 3.88, 4.04, 6.72]) box(p, black, -5, y, 1.04, 2.84, 0.099, 2.98)
  riser(-6.198, -0.58, 3.58, 0.228, 0.72, rust)
  for (const x of [-3.86, -4.01, -4.16]) {
    cyl(p, iron, x, 2.9, -0.5, 0.086, 6.2, 'y')
    for (const y of [0.66, 1.78, 3.72, 4.68]) cyl(p, rust, x, y, -0.5, 0.132, 0.137, 'y')
  }
  for (const z of [-2.5, 1.72, 6.1, 10.45]) riser(-9.24, z, 2.74, 0.65, 0.91, teal)
  box(p, tiles, 5, 0.295, 1, 2.82, 0.72, 2.815)
  box(p, iron, 5, 0.66, 1, 2.88, 0.123, 2.83)
  riser(5.13, 1.22, 3.27, 0.79, 1.39, teal)
  riser(5.96, 0.37, 2.89, 0.252, 0.96, rust)
  cyl(p, teal, 5, 1.56, 0.55, 2.39, 1.82)
  cyl(p, iron, 5, 1.56, -0.346, 2.59, 0.186)
  ring(p, rust, 5, 1.56, -0.445, 2.43, 0.065)
  for (let i = 0; i < 28; i++) {
    const a = (pi * i) / 14
    cyl(p, black, 5 + 1.138 * cos(a), 1.56 + 1.138 * sin(a), -0.496, 0.108, 0.15, 'z', 0.108, 6)
    if (i % 2 === 0)
      box(p, iron, 5 + 1.232 * cos(a), 1.56 + 1.232 * sin(a), 0.368, 0.16, 0.126, 1.37).rotation.z = a
  }
  infestation(p)
  // Separate valve housings and recessed gauge glass.
  for (const x of [-5, 5]) {
    for (const d of [1.41, 1.7]) ring(p, d > 1.5 ? iron : black, x, 1.56, -0.641, d, 0.069)
    for (let j = 0; j < 14; j++) {
      const a = (2 * pi * j) / 14
      cyl(p, rust, x + 0.78 * cos(a), 1.56 + 0.78 * sin(a), -0.683, 0.084, 0.091, 'z', 0.084, 6)
    }
    const gx = x + (x < 0 ? -0.653 : 0.78),
      gy = x < 0 ? 2.39 : 2.29
    cyl(p, iron, gx, gy, -0.54, 0.45, 0.32)
    ring(p, black, gx, gy, -0.698, 0.426, 0.047)
    ring(p, brass, gx, gy, -0.721, 0.393, 0.024)
    ring(p, iron, gx, gy, -0.707, 0.451, 0.012)
    cyl(p, black, gx, gy, -0.707, 0.049, 0.028)
    cyl(p, brass, gx, gy, -0.723, 0.034, 0.019, 'z', 0.037, 6)
    for (let i = 0; i < 4; i++) {
      const a = (i * pi) / 2 + pi / 4
      cyl(p, iron, gx + 0.212 * cos(a), gy + 0.212 * sin(a), -0.721, 0.021, 0.017, 'z', 0.021, 6)
    }
    decal(
      lights,
      gx,
      gy,
      -0.703,
      0.393,
      0.393,
      (c) => {
        const face = c.createRadialGradient(256, 288, 63, 256, 256, 256)
        face.addColorStop(0, '#d4c8a3')
        face.addColorStop(0.78, '#bca77e')
        face.addColorStop(1, '#302518')
        c.fillStyle = face
        c.fillRect(0, 0, 512, 512)
        c.translate(256, 256)
        c.textAlign = 'center'
        c.strokeStyle = '#8f2d16'
        c.lineWidth = 18
        c.beginPath()
        c.arc(0, 0, 222, -0.15, 0.785)
        c.stroke()
        c.fillStyle = '#201c18'
        for (let j = 0; j <= 60; j++) {
          const a = ((j - 30) * pi) / 40
          c.save()
          c.rotate(a)
          c.fillRect(j % 5 ? -2 : -4, -224, j % 5 ? 4 : 8, j % 5 ? 21 : 40)
          c.restore()
          if (j % 5 === 0) {
            c.font = 'bold 31px Arial'
            c.fillText(String(j / 5), 151 * sin(a), -151 * cos(a) + 10)
          }
        }
        c.font = 'bold 26px monospace'
        c.fillText('MPa', 0, 94)
        c.font = '19px monospace'
        c.fillText('CL 1.6', 0, 163)
        c.rotate(x < 0 ? 0.89 : -0.69)
        c.shadowColor = '#33251598'
        c.shadowBlur = 6
        c.shadowOffsetX = 6
        c.shadowOffsetY = 9
        c.beginPath()
        c.moveTo(0, -207)
        c.lineTo(14, 67)
        c.lineTo(-14, 67)
        c.fill()
      },
      'dial'
    )
  }
  // Cast brackets and instrument stems support the controls above B.
  for (const x of [4.86, 5.31]) {
    cyl(p, iron, x, 2.997, -0.334, 0.077, 1.21, 'y')
    cyl(p, rust, x, 3.536, 0.24, 0.081, 1.24)
  }
  for (const x of [4.86, 5.31]) cyl(p, rust, x, 3.132, -0.362, 0.08, 0.178)
  for (const x of [-5, 5]) {
    const side = Math.sign(x)
    cyl(p, iron, x + (side < 0 ? -0.653 : 0.78), 2.117, -0.484, 0.091, 0.458, 'y')
    for (let i = 0; i < 10; i++) {
      const a = (2 * pi * i) / 10
      cyl(p, iron, x + 0.201 * cos(a), 1.56 + 0.201 * sin(a), -0.791, 0.037, 0.071, 'z', 0.037, 6)
    }
    ring(p, black, x, 1.56, -0.753, 0.45, 0.04)
  }
  // The elevated maintenance access bridges the right-hand pipe and stairwell.
  for (const y of [4.66, 4.97]) box(p, rust, 7.27, y, 0.92, 5.84, 0.125, 1.89)
  box(p, iron, 7.27, 4.83, -0.064, 5.92, 0.27, 0.076)
  for (let i = 0; i < 15; i++) {
    const x = 4.33 + i * 0.415
    if (i % 3 === 0) cyl(p, rust, x, 5.49, -0.048, 0.067, 1.175, 'y')
    for (const y of [4.76, 4.9]) cyl(p, black, x, y, -0.117, 0.059, 0.036, 'z', 0.059, 6)
  }
  for (const y of [5.47, 6.04]) cyl(p, iron, 7.29, y, -0.048, 0.056, 5.95, 'x')
  for (const x of [4.39, 5.71, 8.34, 9.59]) rod(p, black, new V(x, 3.55, 1.72), new V(x, 4.68, -0.06), 0.128)
  // Rigging and a short drop chain help separate the ceiling from the background.
  chain(p, iron, -3.11, 3.35, 1.7, 35)
  chain(p, rust, -2.86, 4.11, 1.74, 29)
  chain(p, iron, 3.35, 2.62, 1.56, 42)
  chain(p, black, 6.76, 2.7, -0.036, 16)
  for (let i = 0; i < 3; i++) {
    const path = Array.from({ length: 30 }, (_, j) => {
      const u = j / 29
      return new V(
        -6.3 + u * 12.31,
        6.78 - 0.87 * u - 4 * u * (1 - u) * (0.91 + 0.85 * i),
        1.46 + 0.527 * i + 0.37 * sin(u * 3.9 + i)
      )
    })
    pipe(p, i === 0 ? rust : black, 0.021 + 0.007 * (i % 3), path)
  }
  for (const z of [-7, 9]) {
    for (let i = 0; i < 2; i++) cyl(p, i ? black : rust, 0, 6.86 + i * 0.335, z, 0.28, 20.7, 'x')
  }
  // Retaining wall and pipe racks beyond the walkable water line.
  for (const side of [-1, 1]) {
    box(p, tiles, side * 9.83, 4.34, 13.92, 1.11, 9.15, 1.17)
    for (let i = 0; i < 4; i++) {
      const z = 4.05 + i * 2.72
      box(p, iron, side * 9.32, 2.14, z, 0.247, 4.52, 0.248)
      box(p, rust, side * 9.32, 2.32, z, 1.28, 0.097, 0.18)
    }
    for (const y of [0.48, 1.29]) cyl(p, rust, side * 4.56, y, 13.94, 0.064, 6.07, 'x')
    for (let i = 0; i < 6; i++) cyl(p, iron, side * (1.54 + i * 1.19), 0.62, 13.94, 0.073, 1.44, 'y')
    box(p, iron, side * 5.8, 0.089, 13.94, 8.54, 0.22, 0.28)
  }
  for (let j = 0; j < 4; j++) {
    const z = 2.85 + j * 2.78
    const x = j === 1 ? -8.92 : 8.92
    cyl(p, black, x, 3.33, z, 0.323, 0.08, 'y')
    cyl(p, black, x, 2.89, z, 0.323, 0.08, 'y')
    cyl(p, iron, x + Math.sign(x) * 0.43, 3.33, z, 0.084, 0.88, 'x')
    for (const offset of [-0.123, 0.123]) cyl(p, iron, x + offset, 3.11, z - 0.105, 0.019, 0.397, 'y')
    cyl(p, j === 1 ? amber : cold, x, 3.11, z, 0.256, 0.38, 'y')
    halo(lights, x, 3.11, z - 0.14, 2.47, 2.19, j === 1 ? '#ff9a53' : '#7dcab9', 0.24)
  }
  return fan
}
