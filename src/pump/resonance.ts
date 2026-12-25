import { CreateTube } from '@babylonjs/core/Meshes/Builders/tubeBuilder'
import { V, node, paint, type Node } from '../graphics'
import { halo } from './material'

// Project the weapon camera's muzzle onto the corresponding ray of the world camera.
export function resonance(parent: Node) {
  const root = node(parent.getScene(), parent)
  const glow = halo(root, 0, 0, 0, 0.48, 0.48, '#57f6e1', 0.81)
  const lines = [0.004, 0.0022, 0.0022].map((r, i) => {
    const path = Array.from({ length: 34 }, (_, j) => new V(0, 0, j * 0.1))
    const tube = CreateTube(
      'resonance',
      { path, tessellation: 5, radius: r, updatable: true },
      parent.getScene()
    )
    tube.parent = root
    tube.material = paint(parent.getScene(), i ? '#39cabb' : '#d6fff5', 0, i ? 0.72 : 1)
    tube.isPickable = false
    return { tube, path }
  })
  root.setEnabled(false)
  return {
    hide: () => root.setEnabled(false),
    trace(pos: V, dir: V, yaw: number, ratio: number, muzzle: V, end: V, t: number, contact: boolean) {
      const right = new V(Math.cos(yaw), 0, -Math.sin(yaw))
      const up = V.Cross(dir, right)
      const start = pos
        .add(dir.scale(muzzle.z))
        .add(right.scale(muzzle.x * ratio))
        .add(up.scale(muzzle.y * ratio))
      root.setEnabled(true)
      glow.position.copyFrom(end)
      glow.scaling.setAll((contact ? 1.16 : 0.55) + 0.16 * Math.sin(67 * t))
      for (const [i, { tube, path }] of lines.entries()) {
        for (let j = 0; j < path.length; j++) {
          const u = j / (path.length - 1)
          const phase = 25 * u - 27 * t + i * Math.PI
          const amp = Math.sin(Math.PI * u) * (i ? 0.021 + 0.008 * Math.sin(28 * t - u * 16) : 0.0025)
          const x = amp * Math.sin(phase),
            y = amp * Math.cos(phase)
          V.LerpToRef(start, end, u, path[j])
          path[j].addInPlaceFromFloats(x * right.x + y * up.x, y * up.y, x * right.z + y * up.z)
        }
        CreateTube('resonance', { path, instance: tube })
      }
    }
  }
}
