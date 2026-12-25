import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { V, Node, node, cyl, paint, ring, batch } from '../graphics'
import { halo } from './material'

// Lens sits inside the helmet's existing cast housing. Its reflector is
// bright on axis only, so a rescuer looking down never shows a white orb.
export function headlamp(root: Node) {
  const s = root.getScene(),
    mount = node(s, root)
  const black = paint(s, '#181c1a', 0.14)
  const rim = paint(s, '#6a583c', 0.34)
  cyl(mount, black, 0, 0, 0, 0.069, 0.022, 'z', 0.065, 32)
  ring(mount, rim, 0, 0, -0.01, 0.06, 0.005)
  ring(mount, black, 0, 0, -0.012, 0.05, 0.006)
  batch(mount)
  const lens = CreateDisc('helmet-reflector', { radius: 0.024, tessellation: 32 }, s)
  lens.parent = mount
  lens.position.z = -0.012
  lens.isPickable = false
  const glass = new ShaderMaterial(
    'headlamp-glass',
    s,
    {
      vertexSource: `
    precision highp float;
    attribute vec3 position;
    uniform mat4 worldViewProjection;
    varying vec2 at;
    void main(){at=position.xy/.024;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `
    precision highp float;
    varying vec2 at;
    uniform float lamp, facing;
    void main(){
      float r=length(at);
      float bulb=1.-smoothstep(.14,.4,r);
      float rings=.6+.4*cos(58.*r);
      float reflection=pow(max(0.,1.-abs(at.y-.16+.21*at.x)),9.);
      vec3 cold=vec3(.09,.123,.13)*(.4+.46*rings+.87*reflection);
      float glow=.23*rings+.14+1.42*bulb+.26*reflection;
      vec3 lit=vec3(1.,.78,.47)*glow*lamp*(.48+1.5*facing);
      gl_FragColor=vec4(cold+lit,1.);
    }`
    },
    { attributes: ['position'], uniforms: ['worldViewProjection', 'facing', 'lamp'] }
  )
  lens.material = glass
  const glow = halo(mount, 0, 0, -0.019, 0.32, 0.32, '#ffd395', 0.56, false)
  const hit = new V()
  return {
    hit,
    aim(head: Matrix, power: number) {
      mount.position.copyFrom(V.TransformCoordinates(new V(-0.003, 1.975, -0.202), head))
      mount.rotationQuaternion = Quaternion.FromRotationMatrix(head)
      const w = mount.computeWorldMatrix(true)
      const axis = V.TransformNormal(new V(0, 0, -1), w).normalize()
      const from = w.getTranslation()
      const view = s.activeCamera!.position.subtract(from).normalize()
      const facing = Math.pow(Math.max(0, V.Dot(view, axis)), 4)
      glass.setFloat('lamp', power).setFloat('facing', facing)
      glow.visibility = power * facing
      const d = from.y / Math.max(0.05, -axis.y)
      hit.set(
        from.x + d * axis.x,
        d < 1.7 && axis.y < -0.3 ? power / (1 + 2 * d * d) : 0,
        from.z + d * axis.z
      )
    }
  }
}
