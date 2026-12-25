import {
  Scene,
  V,
  pi,
  node,
  paint,
  box,
  ball,
  cyl,
  rod,
  ring,
  batch,
  Mat,
  Color3,
  hex,
  DynamicTexture,
  HemisphericLight,
  DirectionalLight,
  PointLight
} from './graphics'
import { stages } from './game'
export const width = 12,
  depth = 16,
  height = 9
export type Block = { x: number; z: number; r: number; rz?: number }
export function layout(stage: number, boss: boolean): Block[] {
  const blocks: Block[] = []
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      blocks.push({ x: x * (boss ? 6 : 4.6) + z * (stage % 2), z: z * (boss ? 5.6 : 4.4), r: 1.13 })
    }
  return blocks
}
// Soft pools of light and contact shadows share one radial opacity map.
function falloff(s: Scene, color: string, strength: number) {
  const name = 'soft' + color + strength
  const cached = s.getMaterialByName(name)
  if (cached) return cached as Mat
  const m = new Mat(name, s)
  let t = s.textures.find((v) => v.name === 'radial')
  if (!t) {
    const tex = new DynamicTexture('radial', 128, s, true)
    const c = tex.getContext() as CanvasRenderingContext2D
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'white')
    g.addColorStop(0.32, '#ffffff96')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    tex.update()
    t = tex
  }
  m.disableLighting = true
  m.emissiveColor = hex(color)
  m.opacityTexture = t
  m.alpha = strength
  if (color !== '#000000') m.alphaMode = 1
  return m
}
function tile(s: Scene, floor: boolean) {
  const t = new DynamicTexture('plate', 512, s, true)
  const c = t.getContext() as CanvasRenderingContext2D
  c.fillStyle = '#0e181e'
  c.fillRect(0, 0, 512, 512)
  c.fillStyle = '#647682'
  c.fillRect(2, 2, 508, 508)
  const g = c.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, floor ? '#24343c' : '#23313a')
  g.addColorStop(0.55, floor ? '#303e45' : '#45545d')
  g.addColorStop(1, '#263640')
  c.fillStyle = g
  c.fillRect(4, 5, 505, 504)
  for (let i = 0; i < 19000; i++) {
    c.fillStyle = Math.random() < 0.5 ? '#d6e9ff10' : '#02030416'
    c.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 5, Math.random() * 4)
  }
  for (const x of [20, 492])
    for (const y of [20, 492]) {
      c.fillStyle = '#131c24'
      c.fillRect(x - 5, y - 5, 10, 10)
      c.fillStyle = '#8594a1'
      c.fillRect(x - 4, y + 4, 8, 2)
    }
  for (const x of [48, 374]) {
    for (let i = 0; i < 7; i++) {
      c.fillStyle = '#0d151c'
      c.fillRect(x + i * 14, 454, 8, 28)
      c.fillStyle = '#7e8c93'
      c.fillRect(x + i * 14, 482, 8, 2)
    }
  }
  if (!floor) {
    c.fillStyle = '#1a2731'
    c.fillRect(0, 103, 512, 7)
    c.fillRect(358, 110, 7, 402)
    c.fillStyle = '#ac6938'
    c.fillRect(0, 377, 512, 16)
    c.fillStyle = '#7e8a89'
    c.font = 'bold 36px monospace'
    c.fillText(' //  B-07', 28, 77)
  }
  t.update()
  t.wrapU = t.wrapV = 1
  t.uScale = floor ? 8 : 1
  t.vScale = floor ? 10 : 1
  const m = new Mat('tile', s)
  m.diffuseTexture = t
  m.specularColor = Color3.White().scale(floor ? 0.27 : 0.05)
  return m
}
export function room(s: Scene, blocks: Block[], stage: number, boss: boolean) {
  const root = node(s)
  s.clearColor = hex('#071820').toColor4()
  s.fogMode = Scene.FOGMODE_EXP2
  s.fogColor = hex('#10242d')
  s.fogDensity = 0.031
  const fill = new HemisphericLight('fill', new V(0, 1, 0), s)
  fill.intensity = 0.69
  fill.diffuse = hex('#b9dcf1')
  fill.groundColor = hex('#515b68')
  fill.specular = Color3.Black()
  const key = new DirectionalLight('top', new V(0.4, -1, 0.28), s)
  key.intensity = 0.79
  key.diffuse = hex('#9dc3dd')
  key.specular = hex('#8fc1ce')
  const dark = paint(s, '#17212a'),
    metal = paint(s, '#37434a'),
    edge = paint(s, '#647781'),
    orange = paint(s, '#d58032')
  const warm = paint(s, '#ffb04f', 0, 1),
    cold = paint(s, '#82f7ff', 0, 1),
    lamp = paint(s, '#e0ffff', 0, 1)
  const accent = boss ? stages[stage].color : '#ff9542'
  const bio = paint(s, accent, 0, 1)
  const panel = tile(s, false)
  const amber = falloff(s, '#ff8033', 0.52),
    cyan = falloff(s, '#2beaff', 0.27)
  const shadow = falloff(s, '#000000', 0.85)
  box(root, tile(s, true), 0, -0.16, 0, 24, 0.32, 32)
  box(root, dark, 0, 9.2, 0, 24, 0.4, 32)
  for (const sign of [-1, 1]) {
    for (let i = -14; i < 16; i += 4) {
      box(root, panel, sign * 12.24, 4.5, i, 0.48, 9, 4)
      box(root, dark, sign * 11.94, 4.5, i - 2, 0.36, 9, 0.44)
      box(root, metal, sign * 11.69, 3, i - 2, 0.22, 6, 0.26)
      box(root, amber, sign * 11.5, 2.55, i - 2, 0.01, 5.06, 2.41)
      box(root, amber, sign * 11.06, 0.018, i - 2, 4.81, 0.005, 3.49)
      box(root, warm, sign * 11.553, 2.55, i - 2, 0.06, 2, 0.108)
      box(root, dark, sign * 11.85, 0.39, i, 0.32, 0.78, 4)
      box(root, edge, sign * 11.71, 0.81, i, 0.33, 0.08, 4)
      if (i % 8 === 2)
        for (let k = 0; k < 7; k++) box(root, dark, sign * 11.95, 3.15 + k * 0.15, i, 0.14, 0.088, 2.3)
    }
    for (let i = -10; i <= 10; i += 4) {
      box(root, panel, i, 4.5, sign * 16.24, 4, 9, 0.48)
      box(root, dark, i - 2, 4.5, sign * 15.86, 0.43, 9, 0.37)
    }
    for (const y of [5.5, 5.97, 7.5]) cyl(root, metal, sign * 11.53, y, 0, 0.39, 32)
    for (const x of [2.75, 2.87, 10.67])
      box(root, x === 2.87 ? edge : orange, sign * x, 0.004, 0, 0.06, 0.008, 32)
    for (let z = -14; z < 16; z += 2) box(root, edge, sign * 2.49, 0.005, z, 0.22, 0.011, 0.041)
    for (const x of [3.41, 9.6]) {
      box(root, dark, sign * x, 4.5, 15.57, 0.94, 9, 0.86)
      box(root, edge, sign * x, 4.5, 15.093, 0.42, 9, 0.14)
      box(root, bio, sign * x, 2.9, 14.998, 0.17, 4, 0.09)
    }
    rod(root, metal, new V(3.4 * sign, 4.9, 15.34), new V(0, 8.35, 15.34), 0.93, 0.93, 4)
    rod(root, bio, new V(3.4 * sign, 4.9, 14.95), new V(0, 8.35, 14.95), 0.09)
    for (let z = -12; z < 16; z += 6) {
      box(root, metal, 0, 8.76, z, 24, 0.44, 0.48)
      rod(root, metal, new V(sign * 11.84, 4.4, z), new V(sign * 7.42, 8.73, z), 0.623, 0.81, 4)
      box(root, lamp, sign * 4.83, 8.51, z, 4, 0.07, 0.264)
    }
    for (let z = -13; z <= 13; z += 13) {
      for (let k = 0; k < 2 + stage; k++) {
        let prev = new V(sign * 11.86, 0.1, z + k * 0.36)
        for (let j = 1; j <= 7; j++) {
          const cur = new V(
            sign * (11.76 - 0.35 * Math.sin(j + k)),
            j * 1.19,
            z + k * 0.36 + Math.cos(j * 0.83 + k) * 0.71
          )
          rod(root, paint(s, '#1f1b25'), prev, cur, 0.32 - 0.03 * j, 0.33 - 0.033 * j)
          if (j % 3 === 1) ball(root, bio, cur.x, cur.y, cur.z, 0.19)
          prev = cur
        }
      }
    }
  }
  for (const { x, z, r } of blocks) {
    box(root, shadow, x, 0.016, z, 6.6, 0.003, 6.6)
    box(root, dark, x, 4.5, z, 2 * r, 9, 2 * r)
    for (const side of [-1, 1]) {
      box(root, metal, x + side * r, 4.5, z, 0.07, 9, 1.74)
      box(root, metal, x, 4.5, z + side * r, 1.74, 9, 0.07)
      box(root, cyan, x, 3.8, z + side * (r + 0.11), 3.37, 1.57, 0.01)
      box(root, cyan, x + side * (r + 0.11), 3.8, z, 0.01, 1.57, 3.37)
      box(root, cold, x, 3.8, z + side * (r + 0.05), 1.34, 0.066, 0.046)
      box(root, cold, x + side * (r + 0.05), 3.8, z, 0.046, 0.066, 1.34)
      for (const side2 of [-1, 1])
        box(root, edge, x + side * (r - 0.08), 4.5, z + side2 * (r - 0.08), 0.18, 9, 0.18)
    }
    for (const y of [0.18, 1.04, 4.45, 7.55])
      box(root, y === 1.04 ? orange : dark, x, y, z, 2.45, y === 1.04 ? 0.16 : 0.36, 2.45)
    for (let i = -3; i <= 3; i++)
      for (const sign of [-1, 1])
        box(root, orange, x + i * 0.388, 0.008, z + 1.44 * sign, 0.184, 0.015, 0.37).rotation.y = -0.5
  }
  box(root, dark, 0, 2.8, 15.81, 6.2, 5.6, 0.38)
  for (const side of [-1, 1]) {
    box(root, metal, side * 1.398, 2.37, 15.47, 2.71, 4.74, 0.31)
    for (const y of [0.7, 3.95]) box(root, dark, side * 1.398, y, 15.245, 2.7, 0.15, 0.21)
    for (let i = 0; i < 8; i++)
      box(root, orange, side * (0.256 + 0.329 * i), 0.381, 15.28, 0.156, 0.47, 0.045).rotation.z = side * 0.47
  }
  const label = new DynamicTexture('number', 256, s, true),
    c = label.getContext() as CanvasRenderingContext2D
  c.fillStyle = '#16212b'
  c.fillRect(0, 0, 256, 256)
  c.fillStyle = '#b6c5ce'
  c.font = 'bold 149px Bahnschrift,Arial'
  c.textAlign = 'center'
  c.fillText('0' + (stage + 1), 128, 173)
  label.update()
  const signMat = new Mat('door', s)
  signMat.diffuseTexture = label
  signMat.emissiveTexture = label
  signMat.specularColor = Color3.Black()
  box(root, signMat, 0, 2.49, 15.243, 2.29, 2.29, 0.065)
  box(root, bio, 0, 4.98, 15.46, 4.53, 0.14, 0.22)
  const lampLight = new PointLight('altar', new V(0, 3.54, 12.32), s)
  lampLight.diffuse = hex(accent)
  lampLight.range = 11
  lampLight.intensity = 1.9
  const centerLight = new PointLight('shaft', new V(0, 5.6, 0), s)
  centerLight.diffuse = hex('#87e6ff')
  centerLight.intensity = 1.35
  centerLight.range = 13
  batch(root)
  const gate = node(s)
  for (const sign of [-1, 1]) box(gate, cold, sign * 2.886, 2.43, 15.209, 0.17, 4.86, 0.22)
  box(gate, cold, 0, 4.984, 15.132, 5.88, 0.21, 0.22)
  gate.setEnabled(false)
  return () => {
    gate.setEnabled(true)
    lampLight.diffuse = hex('#5affda')
  }
}

// The core and outer shell share a hit sphere. Orbiting spines telegraph an attack.
export function creature(s: Scene, kind: number, r: number) {
  const root = node(s),
    shell = node(s, root),
    halo = node(s, root)
  const tone = kind < 0 ? (kind === -1 ? '#ff553b' : '#ffc147') : stages[kind].color
  const hot = paint(s, tone, 0.05, 1),
    pupil = paint(s, '#fff6cc', 0.1, 1)
  const bone = paint(s, '#968b78', 0.32),
    armor = paint(s, '#2c3042', 0.54),
    char = paint(s, '#221725', 0.21)
  const skin = paint(
    s,
    ['#983438', '#5d407f', '#657434', '#358b9c', '#974524'][kind] || '#623238',
    0.35,
    0.12
  )
  const eye = (x: number, y: number, z: number, size: number) => {
    ball(shell, char, x, y, z, size * 1.33, size * 1.16, size)
    ball(shell, hot, x, y, z - size * 0.22, size, size * 0.84, size * 0.96)
    ball(shell, pupil, x, y, z - size * 0.64, size * 0.32, size * 0.58, size * 0.291)
  }
  ball(shell, skin, 0, 0.02, 0, 1.72, 1.59, 1.48)
  eye(0, 0.07, -0.565, kind === 1 ? 0.93 : 0.73)
  for (const a of [-1, 1]) {
    rod(shell, armor, new V(0.055 * a, 0.359, -0.802), new V(0.906 * a, 0.61, -0.376), 0.2, 0.417)
    rod(
      shell,
      kind === 3 ? hot : bone,
      new V(a * 0.681, 0.39, -0.19),
      new V(a * 0.94, kind < 0 ? 0.99 : 1.35, 0.158),
      0.369,
      0.008,
      6
    )
    rod(shell, armor, new V(a * 0.697, -0.12, -0.329), new V(a * 0.556, -0.67, -0.521), 0.537, 0.293, 6)
    rod(shell, bone, new V(a * 0.556, -0.67, -0.521), new V(a * 0.256, -0.93, -0.861), 0.264, 0.012)
    for (let i = 0; i < 3; i++) {
      rod(
        shell,
        bone,
        new V(a * (0.09 + i * 0.137), -0.337, -0.642),
        new V(a * (0.076 + i * 0.126), -0.512 - i * 0.065, -0.728),
        0.129,
        0.005
      )
    }
    if (kind === 0 || kind === 4 || kind === -1) {
      ball(shell, skin, a * 0.931, -0.065, 0.055, 0.843, 0.914, 0.919)
      rod(shell, armor, new V(a * 1.031, -0.29, 0.082), new V(a * 1.106, -0.986, -0.514), 0.491, 0.304)
      for (let k = 0; k < 3; k++)
        rod(
          shell,
          bone,
          new V(a * (0.986 + k * 0.13), -0.89, -0.493),
          new V(a * (0.795 + k * 0.102), -1.143, -0.802),
          0.15,
          0.009
        )
    }
  }
  if (kind === 4) {
    // A three-eyed crown and a folding fan of blades distinguish the final guardian.
    eye(0, 0.82, -0.5, 0.48)
    for (const sign of [-1, 1]) {
      eye(0.52 * sign, 0.64, -0.55, 0.32)
      for (let k = 0; k < 5; k++) {
        const a = new V(sign * (0.62 + 0.11 * k), 0.22 - 0.13 * k, 0.38)
        const b = new V(sign * (1.38 + 0.21 * k), 1.54 - 0.48 * k, 0.93)
        rod(shell, armor, a, b, 0.5, 0.028, 4)
        rod(shell, hot, a.add(new V(0, 0.03, -0.185)), b, 0.084, 0.016)
      }
      for (let k = 0; k < 3; k++) {
        rod(
          shell,
          hot,
          new V(sign * (0.127 + 0.25 * k), 0.655, -0.033),
          new V(sign * (0.152 + 0.308 * k), 1.69 - 0.201 * k, 0.27),
          0.271,
          0.001,
          4
        )
      }
    }
  }
  if (kind === 0)
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ball(shell, skin, sign * (0.73 + i * 0.232), 0.248, 0.125, 0.713, 0.82, 0.86)
        rod(
          shell,
          bone,
          new V(sign * (0.617 + i * 0.232), 0.412, 0.103),
          new V(sign * (0.874 + i * 0.332), 0.854 - i * 0.085, 0.079),
          0.24,
          0.001
        )
        ball(shell, hot, sign * (0.765 + i * 0.204), 0.31, -0.286, 0.108)
      }
    }
  const count = kind === 1 ? 8 : kind === 2 ? 10 : kind === 3 ? 9 : kind === 4 ? 12 : 6
  for (let i = 0; i < count; i++) {
    const a = (i * pi * 2) / count,
      x = Math.cos(a),
      y = Math.sin(a)
    if (kind === 1) {
      ball(halo, armor, x * 1.24, y * 1.24, 0, 0.484)
      ball(halo, hot, x * 1.24, y * 1.24, -0.16, 0.315)
    } else if (kind === 2) {
      ball(halo, skin, x * 0.98, y * 0.98, 0.176, 0.647)
      ball(halo, hot, x * 1.082, y * 1.082, -0.032, 0.267)
    } else {
      rod(
        halo,
        kind === 3 ? hot : armor,
        new V(x * 0.632, y * 0.632, 0.278),
        new V(x * 1.344, y * 1.344, 0.44),
        0.44,
        0,
        5
      )
      ball(halo, hot, x * 0.925, y * 0.925, 0.21, 0.171)
    }
  }
  if (kind >= 0) ring(halo, hot, 0, 0, 0.284, kind === 4 ? 2.94 : 2.234, 0.041)
  batch(shell)
  batch(halo)
  root.scaling.setAll(r)
  const shadow = box(node(s), falloff(s, '#000000', 0.86), 0, 0.026, 0, 3.56 * r, 0.004, 3.56 * r)
  box(root, falloff(s, tone, 0.37), 0, 0.07, -1.13, 1.71, 1.71, 0.01)
  return { root, shell, halo, shadow }
}
