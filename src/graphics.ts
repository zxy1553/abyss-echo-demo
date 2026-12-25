import { Scene } from '@babylonjs/core/scene'
import { Engine } from '@babylonjs/core/Engines/engine'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Camera } from '@babylonjs/core/Cameras/camera'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector3 as V, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode as Node } from '@babylonjs/core/Meshes/transformNode'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { StandardMaterial as Mat } from '@babylonjs/core/Materials/standardMaterial'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture'
import '@babylonjs/core/Rendering/renderingGroup'
import '@babylonjs/core/Culling/ray'
export {
  V,
  Scene,
  Engine,
  FreeCamera,
  Mesh,
  Node,
  Mat,
  Color3,
  Color4,
  HemisphericLight,
  DirectionalLight,
  PointLight,
  DynamicTexture
}
export const hex = Color3.FromHexString
export const pi = Math.PI
export function node(scene: Scene, parent?: Node) {
  const n = new Node('', scene)
  n.parent = parent || null
  return n
}
export function paint(s: Scene, color: string, shine = 0.15, glow = 0) {
  const key = color + '/' + shine + '/' + glow
  const existing = s.getMaterialByName(key)
  if (existing) return existing as Mat
  const m = new Mat(key, s)
  m.diffuseColor = hex(color).scale(1 - glow)
  m.specularColor = Color3.White().scale(shine)
  m.specularPower = shine > 0.4 ? 50 : 20
  m.emissiveColor = hex(color).scale(glow)
  return m
}
function part(p: Node, m: Mesh, mat: Mat, x: number, y: number, z: number) {
  m.parent = p
  m.material = mat
  m.position.set(x, y, z)
  m.isPickable = false
  return m
}
export function box(p: Node, m: Mat, x: number, y: number, z: number, w: number, h: number, l: number) {
  return part(p, CreateBox('', { width: w, height: h, depth: l }, p.getScene()), m, x, y, z)
}
export function ball(
  p: Node,
  m: Mat,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  l = w,
  segments = 10
) {
  return part(
    p,
    CreateSphere('', { diameterX: w, diameterY: h, diameterZ: l, segments }, p.getScene()),
    m,
    x,
    y,
    z
  )
}
export function cyl(
  p: Node,
  m: Mat,
  x: number,
  y: number,
  z: number,
  d: number,
  h: number,
  axis = 'z',
  top = d,
  n = 24
) {
  const o = part(
    p,
    CreateCylinder('', { diameterBottom: d, diameterTop: top, height: h, tessellation: n }, p.getScene()),
    m,
    x,
    y,
    z
  )
  if (axis === 'z') o.rotation.x = pi / 2
  if (axis === 'x') o.rotation.z = -pi / 2
  return o
}
export function rod(p: Node, m: Mat, a: V, b: V, d: number, tip = d, n = 9) {
  const dir = b.subtract(a)
  const o = cyl(p, m, 0, 0, 0, d, dir.length(), 'y', tip, n)
  o.position.copyFrom(a.add(b).scale(0.5))
  o.rotationQuaternion = Quaternion.FromUnitVectorsToRef(V.Up(), dir.normalize(), Quaternion.Identity())
  return o
}
export function ring(p: Node, m: Mat, x: number, y: number, z: number, d: number, t: number, axis = 'z') {
  const o = part(
    p,
    CreateTorus('', { diameter: d, thickness: t, tessellation: 28 }, p.getScene()),
    m,
    x,
    y,
    z
  )
  if (axis === 'z') o.rotation.x = pi / 2
  if (axis === 'x') o.rotation.z = pi / 2
  return o
}
// Batch rigid components by material while keeping articulated parts independent.
export function batch(p: Node) {
  const groups = new Map<unknown, Mesh[]>()
  for (const mesh of p.getChildMeshes(true) as Mesh[]) {
    if (!groups.has(mesh.material)) groups.set(mesh.material, [])
    groups.get(mesh.material)!.push(mesh)
  }
  for (const meshes of groups.values())
    if (meshes.length > 1) {
      const m = Mesh.MergeMeshes(meshes, true, true)!
      m.parent = p
      m.isPickable = false
    }
}
export function studio(s: Scene) {
  s.clearColor = new Color4(0, 0, 0, 0)
  const fill = new HemisphericLight('sky', new V(0, 1, 0), s)
  fill.intensity = 0.79
  fill.groundColor = hex('#696074')
  const light = (dir: V, col: string, power: number) => {
    const l = new DirectionalLight('', dir, s)
    l.diffuse = hex(col)
    l.specular = hex(col)
    l.intensity = power
  }
  light(new V(-0.42, -0.93, 0.24), '#eef7ff', 1.12)
  light(new V(0.65, -0.4, -0.75), '#a2dcff', 1.62)
  light(new V(0.1, 0.85, 0.4), '#ffad67', 0.74)
}
export async function portraits(engine: Engine, create: (s: Scene, id: number) => Node, ids = [0, 1, 2]) {
  const images: string[] = []
  const s = new Scene(engine)
  studio(s)
  const camera = new FreeCamera('catalog', new V(10, 2.2, 3.1), s)
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA
  engine.setSize(960, 560)
  for (const id of ids) {
    const obj = create(s, id)
    obj.rotation.x = -0.24
    obj.computeWorldMatrix(true)
    const { min, max } = obj.getHierarchyBoundingVectors(true)
    const center = min.add(max).scale(0.5)
    camera.position.copyFrom(center.add(new V(10, 2.2, 3.1)))
    camera.setTarget(center)
    const w = Math.max([1.66, 2.96, 2.31][id], (max.y - min.y) * 0.88)
    camera.orthoLeft = -w
    camera.orthoRight = w
    camera.orthoTop = (w * 7) / 12
    camera.orthoBottom = (-w * 7) / 12
    await s.whenReadyAsync()
    s.render()
    images.push(engine.getRenderingCanvas()!.toDataURL())
    obj.dispose()
  }
  s.dispose()
  return images
}
