import { CreateLathe } from '@babylonjs/core/Meshes/Builders/latheBuilder'
import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { Mat, Mesh, Node, V, batch, box, cyl, node, paint, pi, ring } from '../graphics'
import { lampPositions } from './layout'
import { halo } from './material'

const { sin, cos } = Math

function turned(parent: Node, material: Mat, profile: number[][], tessellation = 48) {
  const mesh = CreateLathe(
    'turned',
    {
      shape: profile.map(([r, h]) => new V(r, h, 0)),
      tessellation,
      sideOrientation: Mesh.DOUBLESIDE
    },
    parent.getScene()
  )
  mesh.parent = parent
  mesh.material = material
  mesh.isPickable = false
  return mesh
}

// Leave the pressed lens unbatched. The optical shader needs coordinates relative to its filament.
export function lens(parent: Node, at: V, distant = false) {
  const s = parent.getScene()
  const glass = (s.getMaterialByName('prismGlass') as Mat) || new Mat('prismGlass', s)
  const bulb = turned(
    parent,
    glass,
    [
      [0, -0.246],
      [0.06, -0.241],
      [0.102, -0.225],
      [0.136, -0.192],
      [0.155, -0.146],
      [0.161, -0.081],
      [0.161, 0.102],
      [0.154, 0.15],
      [0.145, 0.163],
      [0.145, 0.215],
      [0, 0.215]
    ],
    distant ? 16 : 48
  )
  bulb.position.copyFrom(at)
  const size = distant ? 0.81 : 1
  bulb.scaling.setAll(size)
  const glow = halo(parent, at.x, at.y, at.z, 2.08 * size, 2.08 * size, '#ff811f', distant ? 0.28 : 0.32)
  // Keep the soft glare in front of the cage even when looking straight up.
  s.onBeforeRenderObservable.add(() => {
    const eye = s.activeCamera!.position
    eye.subtractToRef(at, glow.position)
    glow.position
      .normalize()
      .scaleInPlace(0.36 * size)
      .addInPlace(at)
  })
}

export function worklight(parent: Node, index: number) {
  const s = parent.getScene(),
    metal = node(s, parent),
    at = lampPositions[index]
  const iron = paint(s, '#263536', 0.48),
    rim = paint(s, '#66513d', 0.55),
    wire = paint(s, '#312d24', 0.44)
  const enamel = paint(s, '#35504b', 0.47)
  const tube = (m: Mat, path: V[], radius: number) => {
    const mesh = CreateTube('bend', { path, radius, tessellation: radius > 0.02 ? 16 : 8 }, s)
    mesh.parent = metal
    mesh.material = m
    mesh.isPickable = false
  }
  cyl(metal, iron, 0, 0.634, 0.631, 0.284, 0.087)
  ring(metal, rim, 0, 0.634, 0.59, 0.235, 0.013)
  for (let k = 0; k < 4; k++) {
    const a = pi * 0.25 + k * pi * 0.5
    cyl(metal, rim, 0.092 * cos(a), 0.634 + 0.092 * sin(a), 0.577, 0.032, 0.036, 'z', 0.032, 6)
  }
  // Swan-neck conduit and threaded compression fittings.
  const neck = [new V(0, 0.634, 0.62), new V(0, 0.634, 0.18)]
  for (let i = 1; i <= 10; i++) {
    const a = (i * pi) / 20
    neck.push(new V(0, 0.454 + 0.18 * cos(a), 0.18 - 0.18 * sin(a)))
  }
  neck.push(new V(0, 0.361, 0))
  tube(iron, neck, 0.038)
  cyl(metal, rim, 0, 0.634, 0.535, 0.124, 0.09, 'z', 0.124, 8)
  for (const h of [0.428, 0.453, 0.475]) cyl(metal, rim, 0, h, 0, 0.105, 0.014, 'y')
  cyl(metal, iron, 0, 0.391, 0, 0.142, 0.079, 'y', 0.134, 8)
  turned(metal, enamel, [
    [0.223, 0.163],
    [0.227, 0.196],
    [0.203, 0.212],
    [0.195, 0.274],
    [0.17, 0.324],
    [0.109, 0.353],
    [0.088, 0.372],
    [0.045, 0.372]
  ])
  for (const h of [0.193, 0.22, 0.25]) ring(metal, iron, 0, h, 0, 0.434 - (h - 0.193) * 0.54, 0.021, 'y')
  const shade = index ? 0.319 : 0.439
  turned(metal, enamel, [
    [shade, 0.131],
    [shade - 0.015, 0.148],
    [shade - 0.069, 0.178],
    [0.232, 0.198],
    [0.207, 0.234]
  ])
  ring(metal, iron, 0, 0.132, 0, shade * 2, 0.023, 'y')
  ring(metal, rim, 0, 0.129, 0, shade * 2 - 0.026, 0.009, 'y')
  cyl(metal, iron, 0, 0.153, 0, 0.39, 0.037, 'y')
  ring(metal, rim, 0, 0.134, 0, 0.345, 0.023, 'y')
  // Bowed ribs share one continuous return under the glass.
  for (let k = 0; k < 4; k++) {
    const a = (pi * (k + 0.46)) / 4
    const path = [new V(0.194 * cos(a), 0.171, 0.194 * sin(a))]
    for (let j = 0; j <= 16; j++) {
      const b = (j * pi) / 16
      path.push(new V(0.194 * cos(b) * cos(a), -0.08 - 0.208 * sin(b), 0.194 * cos(b) * sin(a)))
    }
    path.push(new V(-0.194 * cos(a), 0.171, -0.194 * sin(a)))
    tube(wire, path, index ? 0.012 : 0.009)
    for (const side of [1, -1]) {
      cyl(metal, rim, 0.21 * side * cos(a), 0.141, 0.21 * side * sin(a), 0.035, 0.052, 'y', 0.034, 6)
    }
  }
  for (const y of [0.076, -0.098]) ring(metal, wire, 0, y, 0, 0.398, 0.017, 'y')
  ring(metal, iron, 0, -0.221, 0, 0.297, 0.019, 'y')
  cyl(metal, rim, 0, -0.29, 0, 0.096, 0.032, 'y', 0.111, 8)
  if (index) {
    // The right fixture has no masonry behind it. Tie the socket into the pump frame.
    box(metal, iron, 0, 0.467, 0.717, 0.327, 0.69, 0.089)
    cyl(metal, iron, 0, 0.63, 1.34, 0.131, 1.35)
    cyl(metal, iron, 0.53, 0.632, 2, 0.121, 1.17, 'x')
    cyl(metal, rim, 0, 0.63, 0.83, 0.181, 0.084)
    cyl(metal, iron, 0, -0.194, 0.716, 0.113, 1.38, 'y')
  }
  batch(metal)
  metal.position.copyFrom(at)
  lens(parent, at)
}
