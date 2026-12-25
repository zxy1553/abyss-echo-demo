import { standardDrum, doubleDrum } from './reload-motion'
import { CreateRibbon } from '@babylonjs/core/Meshes/Builders/ribbonBuilder'
import { Mesh, Scene, Node, Mat, V, node, paint, box, cyl, rod, ring, pi, batch } from '../graphics'

export const muzzle = new V(0, 0.237, 1.83)

export function sidearm(s: Scene) {
  const root = node(s),
    slide = node(s, root),
    hammer = node(s, root)
  const blue = paint(s, '#364b56', 0.56),
    steel = paint(s, '#63767a', 0.55),
    dark = paint(s, '#151c24', 0.29),
    brass = paint(s, '#c09354', 0.46),
    edge = paint(s, '#c1c2ad', 0.54),
    walnut = paint(s, '#793c24', 0.12),
    amber = paint(s, '#ffab43', 0, 0.92)
  function shell(parent: Node, mat: Mat, pathArray: V[][]) {
    const m = CreateRibbon('forging', { pathArray, closePath: true, sideOrientation: Mesh.DOUBLESIDE }, s)
    m.material = mat
    m.parent = parent
    m.isPickable = false
  }
  const loop = (n: number, fn: (angle: number) => V) =>
    Array.from({ length: n }, (_, i) => fn((2 * pi * i) / n))
  // Forged side profiles with stepped bevels. Points run along the barrel and up.
  function plate(p: Node, mat: Mat, w: number, outline: number[][], x = 0) {
    const mean = (k: number) => outline.reduce((a, b) => a + b[k], 0) / outline.length
    const z = mean(0),
      y = mean(1)
    shell(
      p,
      mat,
      [
        [-1, 0],
        [-1, 0.86],
        [-0.96, 0.93],
        [-0.8, 1],
        [0.8, 1],
        [0.96, 0.93],
        [1, 0.86],
        [1, 0]
      ].map(([u, r]) => outline.map(([a, b]) => new V(x + (u * w) / 2, y + (b - y) * r, z + (a - z) * r)))
    )
  }
  function screw(x: number, y: number, z: number, d: number) {
    const side = Math.sign(x)
    cyl(root, dark, x, y, z, d, 0.028, 'x')
    cyl(root, steel, x + 0.013 * side, y, z, d * 0.79, 0.023, 'x')
    box(root, dark, x + 0.025 * side, y, z, 0.006, d * 0.57, 0.012).rotation.x = y * 13 - z
  }
  // A continuous scalloped drum, with the flutes tapering out at both ends.
  const bands = [
    [-0.387, 0.36, 0],
    [-0.379, 0.39, 0],
    [-0.357, 0.402, 0],
    [-0.26, 0.402, 0],
    [-0.236, 0.402, 0.32],
    [-0.188, 0.402, 0.83],
    [-0.153, 0.402, 1],
    [0.284, 0.402, 1],
    [0.332, 0.402, 0.88],
    [0.356, 0.402, 0.49],
    [0.37, 0.389, 0.16],
    [0.38, 0.367, 0]
  ]
  shell(
    slide,
    steel,
    bands.map(([z, r, cut]) =>
      loop(144, (a) => {
        const radius = r - cut * 0.066 * Math.pow(Math.max(0, -Math.cos(a * 6) * 0.74 + 0.26), 0.82)
        return new V(radius * Math.sin(a), radius * Math.cos(a), z)
      })
    )
  )
  const rims = node(s, slide)
  cyl(slide, dark, 0, 0, 0, 0.663, 0.78)
  cyl(slide, blue, 0, 0, -0.391, 0.709, 0.012)
  cyl(slide, steel, 0, 0, -0.407, 0.187, 0.026)
  cyl(slide, dark, 0, 0, -0.426, 0.099, 0.014)
  for (const z of [-0.344, -0.311, 0.352]) ring(slide, z === -0.311 ? brass : dark, 0, 0, z, 0.8, 0.015)
  const faces = [standardDrum, doubleDrum].map((slots, i) => {
    const sockets = node(s, slide),
      caps = node(s, rims)
    for (const { x, y, scale: k } of slots) {
      cyl(sockets, dark, x, y, -0.398, 0.211 * k, 0.01)
      ring(sockets, steel, x, y, -0.402, 0.214 * k, 0.012)
      cyl(caps, brass, x, y, -0.414, 0.201 * k, 0.02)
      ring(caps, dark, x, y, -0.425, 0.139 * k, 0.011)
      cyl(caps, edge, x, y, -0.426, 0.073 * k, 0.012)
      cyl(sockets, dark, x, y, 0.381, 0.203 * k, 0.026)
      cyl(sockets, brass, x, y, 0.395, 0.155 * k, 0.01)
    }
    batch(sockets)
    batch(caps)
    sockets.setEnabled(i === 0)
    caps.setEnabled(i === 0)
    return { sockets, caps }
  })
  let activeFace = 0
  function setDrum(double: boolean) {
    if (activeFace === +double) return
    activeFace = +double
    faces.forEach(({ sockets, caps }, i) => {
      sockets.setEnabled(i === activeFace)
      caps.setEnabled(i === activeFace)
    })
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3
    box(slide, dark, 0.401 * Math.sin(a), 0.401 * Math.cos(a), -0.221, 0.071, 0.009, 0.097).rotation.z = -a
  }
  // Tapered octagonal shroud, recessed muzzle and ejector.
  const bore = muzzle.y
  cyl(root, blue, 0, bore, 1.075, 0.406, 1.31, 'z', 0.307, 12)
  for (const [z, d, len] of [
    [0.538, 0.439, 0.198],
    [0.655, 0.407, 0.032],
    [1.635, 0.337, 0.047],
    [1.734, 0.362, 0.142]
  ]) {
    cyl(root, steel, 0, bore, z, d, len, 'z', d, 16)
    ring(root, brass, 0, bore, z + len * 0.34, d, 0.014)
  }
  // Milled cooling slots and the spine of the old rescue-service revolver.
  for (const d of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 0.772 + i * 0.133,
        x = d * (0.2 - (z - 0.44) * 0.039)
      box(root, brass, x, bore + 0.009, z, 0.019, 0.084, 0.094).rotation.x = -0.16
      box(root, dark, x + d * 0.009, bore + 0.012, z, 0.011, 0.066, 0.081).rotation.x = -0.16
      box(root, steel, d * 0.142, 0.394, z, 0.022, 0.053, 0.067).rotation.x = -0.21
    }
    if (d === 1)
      for (const z of [0.69, 1.567]) {
        cyl(root, dark, 0, bore, z, z < 1 ? 0.42 : 0.36, 0.026, 'z', z < 1 ? 0.42 : 0.36, 16)
      }
    for (const z of [-0.3, -0.24, -0.18, -0.12, -0.06]) {
      box(root, dark, d * 0.141, 0.44, z, 0.014, 0.048, 0.023).rotation.x = -0.35
    }
  }
  for (const z of [0.14, 0.81, 1.26]) box(root, brass, 0, 0.459 - 0.014 * z, z, 0.21, 0.006, 0.03)
  cyl(root, dark, 0, bore, 1.809, 0.295, 0.039)
  ring(root, edge, 0, bore, 1.824, 0.239, 0.019)
  cyl(root, blue, 0, -0.012, 0.918, 0.204, 1.027, 'z', 0.147)
  cyl(root, steel, -0.101, 0.003, 0.938, 0.087, 0.954)
  for (const z of [1.27, 1.31, 1.35]) ring(root, brass, -0.101, 0.003, z, 0.087, 0.013)
  plate(root, blue, 0.352, [
    [0.385, -0.388],
    [0.385, 0.382],
    [0.572, 0.361],
    [0.692, 0.047],
    [0.535, -0.298]
  ])
  plate(root, blue, 0.275, [
    [-0.738, 0.318],
    [-0.541, 0.47],
    [1.754, 0.43],
    [1.754, 0.358],
    [0.389, 0.358],
    [0.346, 0.415],
    [-0.383, 0.415],
    [-0.43, 0.282]
  ])
  plate(root, blue, 0.346, [
    [-0.842, -0.201],
    [-0.771, 0.203],
    [-0.643, 0.39],
    [-0.424, 0.428],
    [-0.418, -0.42],
    [0.469, -0.404],
    [0.594, -0.314],
    [0.451, -0.515],
    [-0.385, -0.542],
    [-0.617, -0.44]
  ])
  cyl(root, blue, 0, 0, -0.478, 0.694, 0.116, 'z', 0.768)
  cyl(root, dark, 0, 0, -0.42, 0.75, 0.017)
  for (const d of [-1, 1]) {
    rod(root, brass, new V(d * 0.14, 0.444, -0.55), new V(d * 0.14, 0.403, 1.707), 0.018)
    rod(root, steel, new V(d * 0.174, -0.467, -0.424), new V(d * 0.174, -0.458, 0.418), 0.023)
    screw(d * 0.18, -0.013, 0.495, 0.124)
    screw(d * 0.178, -0.293, -0.546, 0.082)
    plate(
      root,
      steel,
      0.045,
      [
        [-0.776, -0.209],
        [-0.736, 0.132],
        [-0.605, 0.262],
        [-0.536, 0.211],
        [-0.535, -0.171],
        [-0.662, -0.273]
      ],
      d * 0.174
    )
    cyl(root, brass, d * 0.205, 0.038, -0.658, 0.178, 0.055, 'x')
    cyl(root, dark, d * 0.231, 0.038, -0.658, 0.14, 0.016, 'x')
    screw(d * 0.245, 0.038, -0.658, 0.12)
    for (let j = 0; j < 5; j++)
      box(root, dark, d * 0.201, -0.118, -0.728 + j * 0.032, 0.009, 0.094, 0.014).rotation.x = 0.34
  }
  // Rear notch, luminous sight beads and a checkered hammer spur.
  plate(root, dark, 0.079, [
    [1.379, 0.427],
    [1.54, 0.544],
    [1.654, 0.544],
    [1.665, 0.42]
  ])
  cyl(root, amber, 0, 0.506, 1.516, 0.045, 0.092)
  for (const d of [-1, 1]) {
    plate(
      root,
      dark,
      0.096,
      [
        [-0.594, 0.444],
        [-0.538, 0.55],
        [-0.427, 0.55],
        [-0.363, 0.437]
      ],
      d * 0.105
    )
    cyl(root, amber, d * 0.105, 0.507, -0.548, 0.032, 0.048)
  }
  plate(hammer, steel, 0.139, [
    [-0.059, -0.098],
    [-0.17, 0.208],
    [-0.364, 0.324],
    [-0.332, 0.39],
    [-0.076, 0.302],
    [0.049, 0.204],
    [0.085, -0.03]
  ])
  for (let i = 0; i < 7; i++)
    box(hammer, dark, 0, 0.391 - i * 0.009, -0.326 + i * 0.027, 0.148, 0.013, 0.014).rotation.x = 0.34
  // The guard and grip share a swept backstrap.
  for (let i = 0; i < 24; i++) {
    const pt = (a: number) => new V(0, -0.491 - 0.376 * Math.sin(a), -0.079 + 0.378 * Math.cos(a))
    rod(root, steel, pt((i * pi) / 24), pt(((i + 1) * pi) / 24), 0.062, 0.062, 12)
  }
  plate(root, blue, 0.271, [
    [-0.84, -0.31],
    [-0.59, -0.215],
    [-0.415, -0.441],
    [-0.42, -0.55],
    [-0.785, -0.573]
  ])
  const trigger = node(s, root)
  plate(trigger, brass, 0.093, [
    [-0.071, -0.465],
    [0.023, -0.465],
    [-0.099, -0.624],
    [-0.094, -0.681],
    [-0.057, -0.743],
    [0.006, -0.773],
    [-0.093, -0.757],
    [-0.151, -0.713],
    [-0.168, -0.66],
    [-0.151, -0.578]
  ])
  function grip(t: number, r: number) {
    return loop(
      40,
      (a) =>
        new V(
          (0.19 + 0.036 * t) * Math.sin(a) * r,
          -0.309 - 1.015 * t,
          -0.605 -
            0.448 * t -
            0.059 * Math.sin(pi * t) +
            (0.257 + 0.032 * Math.cos(2 * pi * t)) * Math.cos(a) * r
        )
    )
  }
  shell(
    root,
    walnut,
    Array.from({ length: 25 }, (_, i) => grip(i / 24, 1))
  )
  for (const t of [0, 0.93])
    shell(root, blue, [
      grip(t, 1),
      grip(t + 0.012, 1.064),
      grip(t + 0.072, 1.064),
      grip(t + 0.086, 1),
      grip(t + 0.086, 0)
    ])
  for (const t of [0.09, 0.91]) shell(root, brass, [grip(t, 1.014), grip(t + 0.014, 1.014)])
  for (const d of [-1, 1]) {
    cyl(root, brass, d * 0.201, -0.683, -0.814, 0.184, 0.04, 'x')
    cyl(root, dark, d * 0.22, -0.683, -0.814, 0.145, 0.015, 'x')
    for (const a of [0, pi / 2]) box(root, brass, d * 0.23, -0.683, -0.814, 0.01, 0.14, 0.024).rotation.x = a
    for (let i = 0; i < 9; i++) {
      const t = 0.526 + i * 0.039
      for (let k = -3; k < 3; k++) {
        const at = (j: number) => grip(t - j * 0.009, 1.006)[(d * 10 + j + 40) % 40]
        rod(root, dark, at(k), at(k + 1), 0.011)
      }
    }
  }
  const crane = node(s, root)
  rod(crane, steel, V.Zero(), new V(0.282, 0.34, 0), 0.103, 0.135, 18)
  cyl(crane, brass, 0.282, 0.34, 0, 0.135, 0.103)
  cyl(crane, blue, 0, 0, 0, 0.143, 0.146)
  rod(root, blue, new V(-0.282, -0.34, 0.411), new V(0, -0.346, 0.486), 0.138, 0.182)
  cyl(root, brass, -0.282, -0.34, 0.329, 0.074, 0.022)
  batch(root)
  batch(hammer)
  batch(trigger)
  batch(slide)
  batch(crane)
  crane.position.set(-0.282, -0.34, 0.419)
  hammer.position.set(0, 0.031, -0.676)
  return { root, hammer, slide, crane, trigger, rims, setDrum }
}
