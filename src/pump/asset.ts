import { rig } from './worker-rig'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { V } from '../graphics'
// For the bundled assets only. Attributes are tightly packed floats except
// for byte-sized joint indices. The worker's bind pose uses translations only.
type FileLayout = {
  bufferViews: { byteOffset: number; byteLength: number }[]
  accessors: { bufferView: number; count: number }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  nodes: { mesh?: number; name?: string; translation?: [number, number, number] }[]
  skins?: { joints: number[]; inverseBindMatrices: number }[]
  images: { bufferView: number }[]
}
export function unpack(bytes: Uint8Array) {
  const h = new DataView(bytes.buffer, bytes.byteOffset)
  if (h.getUint32(0, true) !== 0x46546c67 || h.getUint32(8, true) !== bytes.length)
    throw Error('Corrupt GLB asset')
  const len = h.getUint32(12, true)
  const doc: FileLayout = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len)))
  function view(i: number) {
    const v = doc.bufferViews[i],
      start = 28 + len + v.byteOffset
    return bytes.subarray(start, start + v.byteLength)
  }
  const skin = doc.skins?.[0]
  const bind: V[] = []
  if (skin) {
    // The worker's bind transforms are translations. Flip glTF +Z to our -Z.
    const inv = new Float32Array(view(doc.accessors[skin.inverseBindMatrices].bufferView).slice().buffer)
    for (let i = 0; i < skin.joints.length; i++)
      bind.push(new V(-inv[i * 16 + 12], -inv[i * 16 + 13], inv[i * 16 + 14]))
    if (bind.length !== rig.length || skin.joints.some((node, i) => doc.nodes[node].name !== rig[i][0]))
      throw Error('Wrong worker skeleton')
  }
  const pieces = doc.nodes
    .filter((n) => n.mesh !== undefined)
    .map((n) => {
      const { attributes, indices } = doc.meshes[n.mesh!].primitives[0]
      const read = (i: number) => view(doc.accessors[i].bufferView)
      const v = new VertexData()
      const floats = (id: number, flip = false) => {
        const arr = new Float32Array(read(id).slice().buffer)
        if (flip) for (let i = 2; i < arr.length; i += 3) arr[i] *= -1
        return arr
      }
      if (skin) {
        v.matricesIndices = Float32Array.from(read(attributes.JOINTS_0))
        v.matricesWeights = floats(attributes.WEIGHTS_0)
      }
      v.positions = floats(attributes.POSITION, true)
      v.normals = floats(attributes.NORMAL, true)
      v.uvs = floats(attributes.TEXCOORD_0)
      v.indices = new Uint32Array(read(indices).slice().buffer)
      const [x, y, z] = n.translation ?? [0, 0, 0]
      const visibility = attributes._VISIBILITY === undefined ? undefined : floats(attributes._VISIBILITY)
      return { visibility, name: n.name ?? 'piece', pivot: new V(x, y, -z), v }
    })
  return { pieces, bind, images: doc.images.map((im) => view(im.bufferView)) }
}
