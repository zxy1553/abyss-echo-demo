import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { V, Scene, batch, node, paint, cyl, ring, pi } from '../graphics'
import type { sidearm } from './sidearm'
import {
  ejectionPhase,
  seatedPhase,
  reloadDuration,
  standardDrum,
  doubleDrum,
  type reloadMotion
} from './reload-motion'

export function reloadProps(scene: Scene, gun: ReturnType<typeof sidearm>) {
  const loader = node(scene, gun.root)
  const brass = paint(scene, '#cb914b', 0.54)
  const edge = paint(scene, '#e5c999', 0.46)
  const black = paint(scene, '#17232a', 0.29)
  const steel = paint(scene, '#69767a', 0.48)
  cyl(loader, black, 0, 0, -0.096, 0.736, 0.194)
  ring(loader, steel, 0, 0, -0.036, 0.73, 0.024)
  ring(loader, brass, 0, 0, -0.154, 0.72, 0.017)
  cyl(loader, steel, 0, 0, -0.29, 0.327, 0.22)
  cyl(loader, black, 0, 0, -0.457, 0.412, 0.193)
  ring(loader, brass, 0, 0, -0.544, 0.393, 0.021)
  for (let i = 0; i < 6; i++) {
    const a = (i * pi) / 3
    const x = 0.237 * Math.sin(a),
      y = 0.237 * Math.cos(a)
    cyl(loader, steel, x, y, -0.194, 0.085, 0.023)
  }
  const packs = [standardDrum, doubleDrum].map((slots) => {
    const rounds = node(scene, loader)
    for (const { x, y, scale: k } of slots) {
      cyl(rounds, brass, x, y, 0.221, 0.182 * k, 0.437)
      ring(rounds, edge, x, y, 0.034, 0.185 * k, 0.012)
      cyl(rounds, edge, x, y, 0.493, 0.169 * k, 0.119, 'z', 0.102 * k)
    }
    batch(rounds)
    return rounds
  })
  batch(loader)
  loader.setEnabled(false)
  const spent = doubleDrum.map(() => {
    const prop = node(scene)
    cyl(prop, brass, 0, 0, 0, 0.18, 0.418, 'z', 0.17, 12)
    cyl(prop, edge, 0, 0, -0.205, 0.2, 0.028)
    cyl(prop, black, 0, 0, -0.22, 0.067, 0.012)
    cyl(prop, black, 0, 0, 0.211, 0.135, 0.009)
    batch(prop)
    prop.scaling.setAll(0.107)
    prop.setEnabled(false)
    return prop
  })
  let release: Matrix | undefined
  let dropped: Matrix | undefined
  return (phase: number, state: ReturnType<typeof reloadMotion>, double: boolean) => {
    const slots = double ? doubleDrum : standardDrum
    loader.setEnabled(state.visible)
    const tilt = Quaternion.RotationYawPitchRoll(state.loaderTilt, state.loaderPitch, state.loaderRoll)
    const socket = new V(state.loaderX, state.loaderY, state.loaderZ)
    // After the fingers open, the empty carrier continues along the arc
    // of the withdrawing hand, independently of the closing cylinder.
    if (phase < 0.71 || !state.visible) dropped = undefined
    if (!dropped) {
      loader.parent = gun.root
      loader.scaling.setAll(1)
      loader.rotationQuaternion = tilt
      loader.position.copyFrom(socket)
      if (phase >= 0.71 && state.visible) dropped = loader.computeWorldMatrix(true).clone()
    }
    if (dropped) {
      const t = (phase - 0.71) * reloadDuration
      loader.parent = null
      loader.scaling.setAll(0.107)
      const base = Quaternion.FromRotationMatrix(dropped.getRotationMatrix())
      loader.rotationQuaternion = base.multiply(Quaternion.RotationYawPitchRoll(2.2 * t, -11 * t, 5 * t))
      loader.position
        .copyFrom(dropped.getTranslation())
        .addInPlaceFromFloats(-0.81 * t, -0.92 * t - 4.905 * t * t, -0.116 * t)
    }
    packs.forEach((pack, i) => pack.setEnabled(state.loaded && i === +double))
    gun.rims.setEnabled(phase < ejectionPhase || phase >= seatedPhase)
    // Once clear of the drum, retain the pose at ejection instead of
    // inheriting the wrist's turn toward the incoming loader.
    const active = phase >= ejectionPhase && phase < 0.624
    if (!active) release = undefined
    spent.forEach((prop, i) => prop.setEnabled(active && i < slots.length))
    if (!active) return
    release ??= gun.slide.computeWorldMatrix(true).clone()
    const orientation = Quaternion.FromRotationMatrix(release.getRotationMatrix())
    for (const [i, { x, y, scale }] of slots.entries()) {
      const prop = spent[i]
      prop.scaling.set(0.107 * scale, 0.107 * scale, 0.107)
      const origin = new V(x, y, -0.211)
      const t = Math.max(0, (phase - ejectionPhase) * reloadDuration - 0.005 * (i % 3))
      const free = Math.max(0, t - 0.048)
      const at = origin.add(new V(0, 0, -Math.min(0.048, t) * 10.5))
      prop.position.copyFrom(V.TransformCoordinates(at, release))
      prop.position.x -= free * (0.72 + 0.27 * Math.sin(2.4 * i))
      prop.position.y -= free * (0.51 + 0.32 * Math.cos(i * 1.7) + 4.9 * free)
      prop.position.z -= free * (0.36 + 0.084 * (i % 3))
      prop.rotationQuaternion = orientation.multiply(
        Quaternion.RotationYawPitchRoll(free * (4 + i * 1.7), free * (13 + 1.45 * i), 0)
      )
    }
  }
}
