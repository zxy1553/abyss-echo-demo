import { Scene, V, pi, node, paint, box, cyl, ball, ring, rod, batch, DynamicTexture } from './graphics'
import { Weapon } from './game'

function walnut(s: Scene) {
  const m = paint(s, '#ab5934', 0.28)
  if (m.diffuseTexture) return m
  const t = new DynamicTexture('walnut', 256, s, true),
    c = t.getContext() as CanvasRenderingContext2D
  c.fillStyle = '#f2cead'
  c.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 460; i++) {
    c.strokeStyle = 'rgba(75,26,18,' + Math.random() * 0.34 + ')'
    c.lineWidth = Math.random() * 2.1
    const x = Math.random() * 280 - 12
    c.beginPath()
    c.moveTo(x, 0)
    c.bezierCurveTo(x + 30, 50, x - 30, 160, x, 256)
    c.stroke()
  }
  t.update()
  m.diffuseTexture = t
  return m
}
export function weapon(s: Scene, w: Weapon, hand = false, customGrip = false) {
  const id = w.id,
    revolver = id === 0,
    shotgun = id === 1
  const root = node(s),
    body = node(s, root),
    slide = node(s, root),
    organ = node(s, root)
  const metal = paint(s, '#525c69', 0.65),
    silver = paint(s, '#818893', 0.66),
    iron = paint(s, '#252c36', 0.4)
  const black = paint(s, '#12171d', 0.15),
    rubber = paint(s, '#20232a', 0.08),
    wood = walnut(s)
  const gold = paint(s, '#cb8742', 0.59),
    amber = paint(s, '#ffaf40', 0.1, 0.9)
  const end = [2.13, 4.04, 2.25][id]
  const grip = id === 2 ? rubber : wood
  // Grip, trigger guard and checkering
  if (!customGrip) {
    for (let i = 0; i < 13; i++) {
      const t = i / 12
      const z = -0.51 - 0.32 * t - 0.12 * Math.sin(t * pi)
      cyl(
        body,
        i === 0 || i === 12 ? iron : grip,
        0,
        -0.26 - 0.081 * i,
        z,
        0.43 - 0.055 * Math.sin(t * pi),
        0.104,
        'y',
        0.43 - 0.055 * Math.sin(t * pi),
        16
      ).scaling.z = 1.44
      if (i > 1 && i < 11)
        for (const side of [-1, 1]) {
          box(body, grip, side * (0.2 - 0.026 * Math.sin(t * pi)), -0.26 - 0.081 * i, z, 0.015, 0.031, 0.29)
        }
    }
    for (const side of [-1, 1]) cyl(body, gold, side * 0.195, -0.74, -0.785, 0.114, 0.026, 'x')
  }
  ring(body, iron, 0, -0.365, -0.039, 0.54, 0.068, 'x').scaling.y = 1.32
  rod(body, metal, new V(0, -0.16, 0.02), new V(0, -0.46, -0.11), 0.115, 0.049)
  rod(body, silver, new V(0, -0.46, -0.11), new V(0, -0.5, -0.055), 0.052, 0.026)
  box(body, iron, 0, -0.16, -0.15, 0.38, 0.16, 1.2)
  if (revolver) {
    box(body, metal, 0, 0.023, -0.43, 0.43, 0.48, 0.43)
    box(body, silver, 0, 0.339, 0.063, 0.36, 0.076, 1.12)
    box(body, iron, 0, 0.391, -0.29, 0.26, 0.054, 0.39)
    box(body, metal, 0, 0.012, 0.466, 0.4, 0.57, 0.17)
    cyl(slide, iron, 0, 0.012, 0, 0.642, 0.672)
    for (let i = 0; i < 6; i++) {
      const a = (pi * i) / 3,
        x = Math.cos(a),
        y = Math.sin(a)
      cyl(slide, black, x * 0.273, y * 0.273 + 0.012, 0.109, 0.127, 0.394)
      cyl(slide, gold, x * 0.197, y * 0.197 + 0.012, -0.339, 0.139, 0.014)
      cyl(slide, iron, x * 0.197, y * 0.197 + 0.012, -0.35, 0.063, 0.016)
    }
    for (const z of [-0.31, 0.307]) cyl(slide, metal, 0, 0.012, z, 0.651, 0.035)
    cyl(body, silver, 0, 0.131, 1.318, 0.398, 1.63)
    box(body, metal, 0, -0.063, 1.29, 0.29, 0.21, 1.57)
    cyl(body, silver, 0, -0.14, 1.295, 0.228, 1.54)
    box(body, silver, 0, 0.344, 1.33, 0.19, 0.094, 1.61)
    for (let i = 0; i < 6; i++) box(body, iron, 0, 0.345, 0.734 + i * 0.226, 0.195, 0.054, 0.157)
    cyl(body, black, 0, 0.131, end + 0.008, 0.272, 0.018)
    cyl(body, iron, 0, -0.131, 2.073, 0.14, 0.01)
    rod(body, iron, new V(0, 0.19, -0.48), new V(0, 0.461, -0.77), 0.185, 0.106)
    box(body, metal, 0, 0.452, -0.768, 0.19, 0.088, 0.193).rotation.x = 0.18
    for (const side of [-1, 1]) {
      cyl(body, iron, side * 0.22, 0.076, -0.483, 0.125, 0.031, 'x')
      cyl(body, silver, side * 0.238, 0.076, -0.483, 0.07, 0.01, 'x')
      box(body, iron, side * 0.116, 0.453, -0.409, 0.074, 0.096, 0.157)
    }
    box(body, iron, 0, 0.438, 1.99, 0.062, 0.134, 0.191)
    box(body, amber, 0, 0.472, 1.89, 0.049, 0.052, 0.024)
  } else if (shotgun) {
    box(body, silver, 0, 0.02, -0.042, 0.648, 0.42, 1.13)
    for (const side of [-1, 1]) {
      const x = side * 0.194
      cyl(body, metal, x, 0.108, -0.101, 0.37, 0.991)
      cyl(slide, iron, x, 0.118, 2.192, 0.364, 3.68)
      cyl(slide, metal, x, 0.118, 0.674, 0.395, 0.559)
      cyl(slide, black, x, 0.118, end, 0.303, 0.018)
      for (const z of [0.43, 0.487, 0.956, 3.96])
        cyl(slide, z === 0.487 ? gold : metal, x, 0.118, z, 0.38, 0.027)
      box(body, iron, side * 0.334, -0.03, -0.02, 0.04, 0.205, 0.935)
      for (const z of [-0.425, -0.19, 0.242]) {
        cyl(body, gold, side * 0.36, -0.011, z, 0.091, 0.019, 'x')
        cyl(body, black, side * 0.372, -0.011, z, 0.042, 0.018, 'x')
      }
      rod(body, iron, new V(x, 0.187, -0.416), new V(x, 0.418, -0.685), 0.131, 0.091)
    }
    box(slide, metal, 0, 0.26, 2.196, 0.128, 0.063, 3.67)
    ball(slide, amber, 0, 0.312, 3.91, 0.074)
    cyl(slide, wood, 0, -0.108, 1.458, 0.472, 1.666, 'z', 0.389).scaling.x = 1.5
    for (let i = 0; i < 19; i++)
      cyl(slide, wood, 0, -0.103, 1.048 + i * 0.059, 0.497 - i * 0.0033, 0.027).scaling.x = 1.5
    cyl(body, wood, 0, 0.006, -0.868, 0.574, 0.68, 'z', 0.54).scaling.y = 0.84
    cyl(body, iron, 0, 0.007, -1.214, 0.61, 0.072).scaling.y = 0.87
    box(body, gold, 0, 0.299, -0.231, 0.093, 0.045, 0.539)
  } else {
    cyl(body, iron, 0, 0.126, 0.001, 0.464, 2.412)
    box(body, metal, 0, -0.044, -0.031, 0.416, 0.324, 2.189)
    box(body, rubber, 0, -0.218, -0.141, 0.388, 0.149, 1.739)
    box(body, iron, 0, -0.66, 0.572, 0.327, 1.055, 0.435).rotation.x = -0.135
    box(body, black, 0, -1.205, 0.666, 0.363, 0.151, 0.483).rotation.x = -0.135
    for (const sign of [-1, 1]) {
      box(body, black, sign * 0.161, -0.737, 0.59, 0.02, 0.822, 0.217).rotation.x = -0.135
      cyl(body, metal, sign * 0.209, 0.09, -1.187, 0.076, 1.91)
      cyl(body, black, sign * 0.21, 0.011, -0.461, 0.142, 0.068, 'x')
      box(body, amber, sign * 0.246, 0.019, -0.417, 0.018, 0.037, 0.139)
      box(body, black, sign * 0.204, 0.051, 0.331, 0.031, 0.132, 0.496)
      box(slide, metal, sign * 0.217, 0.058, 0.331, 0.04, 0.084, 0.327)
    }
    box(body, rubber, 0, -0.187, -2.127, 0.497, 0.948, 0.202)
    box(body, iron, 0, 0.117, -1.126, 0.49, 0.471, 0.182)
    cyl(body, black, 0, 0.037, 1.323, 0.519, 1.094, 'z', 0.421, 8)
    for (let i = 0; i < 13; i++)
      cyl(body, iron, 0, 0.037, 0.901 + 0.074 * i, 0.543 - i * 0.007, 0.041, 'z', 0.543 - i * 0.007, 8)
    cyl(body, metal, 0, 0.111, 2, 0.238, 0.5)
    cyl(body, iron, 0, 0.111, 2.129, 0.311, 0.226)
    cyl(body, black, 0, 0.111, end, 0.204, 0.029)
    box(body, iron, 0, 0.35, -0.151, 0.228, 0.087, 1.76)
    for (let i = 0; i < 19; i++) box(body, metal, 0, 0.414, -0.93 + i * 0.083, 0.294, 0.059, 0.048)
    for (const z of [-0.879, 1.797]) {
      ring(body, iron, 0, 0.55, z, 0.276, 0.067)
      box(body, iron, 0, 0.364, z, 0.118, 0.247, 0.141)
    }
    box(body, amber, 0, 0.494, 1.8, 0.035, 0.158, 0.046)
  }
  if (hand) {
    const glove = paint(s, '#34343a'),
      suit = paint(s, '#384651')
    ball(body, glove, 0.021, -0.841, -0.881, 0.749, 1.068, 0.937)
    for (let i = 0; i < 4; i++)
      ball(body, i % 2 ? rubber : glove, -0.105, -0.531 - 0.192 * i, -0.483, 0.614, 0.231, 0.43)
    ball(body, glove, -0.26, -0.59, -0.85, 0.268, 0.311, 0.884).rotation.x = -0.29
    rod(body, suit, new V(0.054, -1.226, -1.106), new V(0.842, -2.477, -2.64), 0.93, 1.264)
    if (!revolver) {
      rod(body, suit, new V(-0.249, -0.71, 1.32), new V(-1.6, -2.19, -1.581), 0.75, 1.074)
      ball(body, glove, -0.127, -0.455, 1.489, 0.802, 0.609, 0.934)
      for (let i = 0; i < 4; i++) ball(body, rubber, 0.23, -0.241, 1.207 + 0.177 * i, 0.284, 0.413, 0.18)
    }
  }
  const red = paint(s, '#ed263f', 0.3, 0.68),
    flesh = paint(s, '#78132f'),
    spore = paint(s, '#b2e94c', 0.32, 0.7)
  if (w.slots.includes(0)) {
    for (let k = 0; k < (w.evolved ? 8 : 4); k++) {
      const side = k % 2 ? 1 : -1
      let a = new V(side * 0.2, -0.61, -1.227)
      for (let i = 0; i < 12; i++) {
        const b = new V(
          side * (0.253 + 0.082 * Math.sin(i * 3 + k)),
          -0.53 + i * 0.076 + 0.085 * Math.sin(i + k),
          -1.21 + i * 0.125 + k * 0.047
        )
        rod(organ, k % 3 ? red : flesh, a, b, 0.047, 0.031)
        a = b
      }
    }
  }
  if (w.slots.includes(1)) {
    ball(organ, flesh, -0.285, 0.327, -0.533, 0.446, 0.459, 0.426)
    ball(organ, paint(s, '#ffe8bf'), -0.285, 0.327, -0.672, 0.338, 0.334, 0.279)
    ball(organ, paint(s, '#a05aff', 0.1, 0.88), -0.285, 0.33, -0.79, 0.211, 0.234, 0.107)
    ball(organ, black, -0.285, 0.33, -0.838, 0.064, 0.168, 0.06)
  }
  if (w.slots.includes(2))
    for (let i = 0; i < 12; i++) {
      const x = (i % 2 ? 1 : -1) * (0.299 + 0.08 * Math.sin(i)),
        y = 0.109 + 0.209 * Math.cos(i * 4),
        z = -0.48 + i * 0.117
      ball(organ, flesh, x, y, z, 0.32)
      ball(organ, spore, x * 1.27, y + 0.033, z - 0.047, 0.194)
    }
  if (w.slots.includes(3))
    for (let i = 0; i < 10; i++) {
      const sign = i % 2 ? 1 : -1,
        z = end - 0.97 + i * 0.098
      rod(
        organ,
        paint(s, '#48dffd', 0.65, 0.58),
        new V(0, 0.082, z),
        new V(sign * (0.246 + 0.252 * Math.sin(i * 7) ** 2), 0.283, z + 0.3),
        0.235,
        0,
        5
      )
    }
  if (w.evolved)
    for (const sign of [-1, 1])
      for (let i = 0; i < 7; i++) {
        rod(
          organ,
          flesh,
          new V(sign * 0.206, 0.157, i * 0.225),
          new V(sign * 0.505, 0.514 + 0.16 * Math.sin(i), i * 0.261),
          0.174,
          0.012
        )
      }
  batch(body)
  batch(slide)
  batch(organ)
  return { root, slide, organ }
}
