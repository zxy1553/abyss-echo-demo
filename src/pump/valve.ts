import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { Mat, Node, Scene, V, batch, box, cyl, hex, node, paint, pi, ring } from '../graphics'
import { wheelPhase } from './layout'
import { decal } from './material'

export function handwheel(s: Scene, at: V, index: number) {
  const wheel = node(s)
  const red = new Mat('handwheel', s)
  red.diffuseColor = hex('#932d1c')
  red.specularColor = hex('#999999')
  const steel = paint(s, '#73746a', 0.64),
    brass = paint(s, '#96693a', 0.61),
    black = paint(s, '#182021', 0.32)
  const outer = CreateTorus('cast rim', { diameter: 1.237, thickness: 0.126, tessellation: 56 }, s)
  outer.parent = wheel
  outer.material = red
  outer.isPickable = false
  outer.rotation.x = pi / 2
  const phase = wheelPhase[index]
  for (let i = 0; i < 5; i++) {
    const angle = phase + (2 * pi * i) / 5
    const path = Array.from({ length: 15 }, (_, j) => {
      const u = j / 14,
        r = 0.108 + 0.508 * u
      const a = angle + 0.37 * (1 - u) * (1 - u)
      return new V(Math.cos(a) * r, Math.sin(a) * r, 0.009 - 0.061 * (1 - u) ** 2)
    })
    const spoke = CreateTube(
      'cast web',
      {
        path,
        radiusFunction: (j) => {
          const t = j / 14
          return 0.042 + 0.032 * (1 - t) ** 4 + 0.024 * t ** 7
        },
        tessellation: 14
      },
      s
    )
    spoke.material = red
    spoke.parent = wheel
    spoke.isPickable = false
    const bead = CreateTube(
      'ridge',
      {
        path: path.slice(1, -1).map((v, k) => v.add(new V(0, 0, -0.038 - 0.018 * (1 - k / 12) ** 4))),
        radius: 0.012,
        tessellation: 8
      },
      s
    )
    bead.material = red
    bead.parent = wheel
    bead.isPickable = false
  }
  cyl(wheel, black, 0, 0, 0.04, 0.216, 0.148)
  cyl(wheel, red, 0, 0, -0.048, 0.299, 0.125, 'z', 0.351, 40)
  ring(wheel, red, 0, 0, -0.102, 0.285, 0.033)
  cyl(wheel, black, 0, 0, -0.111, 0.224, 0.023)
  cyl(wheel, steel, 0, 0, -0.123, 0.2, 0.019)
  cyl(wheel, brass, 0, 0, -0.158, 0.163, 0.064, 'z', 0.176, 6)
  cyl(wheel, steel, 0, 0, -0.197, 0.086, 0.042)
  for (let j = 0; j < 3; j++) ring(wheel, black, 0, 0, -0.192 - j * 0.009, 0.086, 0.004)
  const x = 0.617 * Math.cos(phase),
    y = 0.617 * Math.sin(phase)
  cyl(wheel, red, x, y, 0, 0.15, 0.131)
  cyl(wheel, brass, x, y, -0.076, 0.124, 0.057, 'z', 0.127, 6)
  cyl(wheel, steel, x, y, -0.19, 0.062, 0.226)
  cyl(wheel, black, x, y, -0.203, 0.105, 0.158, 'z', 0.081)
  for (let j = 0; j < 9; j++) ring(wheel, black, x, y, -0.129 - j * 0.019, 0.082 + j * 0.003, 0.011)
  cyl(wheel, brass, x, y, -0.286, 0.107, 0.016)
  cyl(wheel, steel, x, y, -0.3, 0.045, 0.021, 'z', 0.045, 6)
  batch(wheel)
  wheel.scaling.setAll(0.78)
  wheel.position.copyFrom(at)
  return wheel
}

export function plaque(root: Node, lights: Node, index: number) {
  const s = root.getScene(),
    x = index ? 5.1 : -5.31,
    y = index ? 3.13 : 3.04
  const iron = paint(s, '#344440', 0.44),
    bolt = paint(s, '#77624a', 0.59)
  box(root, iron, x, y, -0.438, 0.791, 0.832, 0.09)
  const { position } = decal(
    lights,
    x,
    y,
    -0.489,
    0.764,
    0.797,
    (c) => {
      c.fillStyle = index ? '#263c3b' : '#342d23'
      c.fillRect(0, 0, 512, 512)
      c.strokeStyle = c.fillStyle = '#e3d2a4'
      c.lineWidth = 5
      c.beginPath()
      c.roundRect(15, 15, 482, 482, 15)
      c.stroke()
      c.textAlign = 'center'
      c.font = 'bold 368px Bahnschrift,Arial'
      c.fillText(index ? 'B' : 'A', 256, 373)
      c.font = 'bold 32px monospace'
      c.fillText(index ? 'P - 0 7 B' : 'P - 0 7 A', 256, 451)
      for (let j = 0; j < 2100; j++) {
        c.fillStyle = j % 4 ? '#28190660' : '#9955307d'
        c.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 6, 1 + Math.random() * 8)
      }
    },
    'plate'
  )
  for (const dx of [-0.326, 0.326])
    for (const dy of [-0.339, 0.339]) {
      cyl(root, iron, x + dx, y + dy, position.z - 0.004, 0.063, 0.014)
      cyl(root, bolt, x + dx, y + dy, position.z - 0.014, 0.043, 0.026, 'z', 0.051, 6)
    }
  for (const k of [-1, 1]) {
    cyl(root, iron, x + k * 0.386, y, -0.484, 0.016, 0.81, 'y')
    cyl(root, iron, x, y + k * 0.401, -0.484, 0.017, 0.778, 'x')
  }
}
