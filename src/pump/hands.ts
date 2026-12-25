import { gauntlet } from './gauntlet'
import { Matrix, Quaternion as Q } from '@babylonjs/core/Maths/math.vector'
import {
  Scene,
  Engine,
  V,
  pi,
  FreeCamera,
  node,
  paint,
  box,
  cyl,
  ball,
  rod,
  ring,
  batch,
  studio
} from '../graphics'
import { decal, surfaces, halo } from './material'

import { equipment } from './equipment'
import { unpack } from './asset'
import resonator from '../../art/station/resonator.glb'
import { sidearm } from './sidearm'
import { reloadProps } from './reload-props'
import { WeaponMotion, type Handling } from './weapon-motion'
import { discharge } from './discharge'
const device = unpack(resonator)

export function arms(engine: Engine, held = true) {
  const s = new Scene(engine)
  studio(s)
  s.autoClear = false
  s.autoClearDepthAndStencil = true
  const camera = new FreeCamera('tool', V.Zero(), s)
  camera.minZ = 0.025
  camera.fov = 1.038
  const gun = sidearm(s)
  const hold = new WeaponMotion()
  const scan = node(s),
    body = node(s, scan)
  const steel = paint(s, '#3a484a', 0.54),
    gold = paint(s, '#cd904e', 0.56),
    black = paint(s, '#1d2023', 0.105),
    enamel = paint(s, '#e6dbb8', 0.24)
  const on = paint(s, '#57fff3', 0, 1),
    dark = paint(s, '#1a4c50', 0.35),
    red = paint(s, '#f85e24', 0.24)

  const { mesh, mat } = equipment(scan, device, 'resonator', true)
  mesh.scaling.setAll(3.65)
  mesh.rotation.y = pi / 2
  mesh.position.set(-0.015, -1.443, 1.06)
  cyl(body, steel, 0, 0, -0.286, 1.13, 0.25)
  ring(body, gold, 0, 0, -0.407, 1.063, 0.083)
  ring(body, black, 0, 0, -0.43, 0.996, 0.032)
  const cells: ReturnType<typeof box>[] = []
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.236
    const x = 0.602 * Math.sin(a),
      y = 0.606 * Math.cos(a)
    box(body, steel, x, y, -0.32, 0.13, 0.11, 0.218).rotation.z = -a
    const cell = box(scan, dark, x, y, -0.436, 0.095, 0.056, 0.019)
    cell.rotation.z = -a
    cells.push(cell)
  }
  const carriage = node(s, scan)
  if (held) {
    cyl(body, black, 0, -0.98, 0.33, 0.5, 1.32, 'y')
    // Offset slide on the left cheek of the housing, visible past the dial.
    for (const y of [-0.21, 0.025]) {
      cyl(body, steel, -0.493, y, 1.694, 0.115, 1.875)
      for (const z of [0.806, 2.574]) {
        cyl(body, gold, -0.493, y, z, 0.168, 0.11)
        box(body, black, -0.372, y, z, 0.285, 0.111, 0.102)
      }
    }
    box(carriage, black, -0.593, -0.113, 0, 0.392, 0.396, 0.396)
    box(carriage, steel, -0.705, -0.09, 0, 0.286, 0.292, 0.378)
    for (const z of [-0.167, 0.167]) cyl(carriage, gold, -0.727, -0.12, z, 0.097, 0.292, 'x')
    cyl(carriage, black, -0.799, -0.679, 0, 0.405, 1.09, 'y')
    for (let i = 0; i < 11; i++) ring(carriage, steel, -0.799, -0.288 - i * 0.083, 0, 0.402, 0.026, 'y')
    for (const y of [-0.224, -1.166]) {
      cyl(carriage, steel, -0.799, y, 0, 0.475, 0.094, 'y')
      ring(carriage, gold, -0.799, y - 0.043, 0, 0.461, 0.043, 'y')
    }
    cyl(carriage, steel, -0.799, -0.073, 0, 0.437, 0.222, 'y')
    cyl(carriage, gold, -0.799, 0.045, 0, 0.371, 0.072, 'y')
    cyl(carriage, black, -0.799, 0.084, 0, 0.284, 0.024, 'y')
    batch(carriage)
  }
  batch(body)
  decal(scan, 0, 0, -0.438, 0.99, 0.99, (c) => {
    c.beginPath()
    c.arc(256, 256, 255, 0, 2 * pi)
    c.fillStyle = held ? '#c1ab80' : '#eadfbd'
    c.fill()
    c.strokeStyle = '#172e30'
    c.fillStyle = '#172e30'
    for (let i = -24; i <= 24; i++) {
      const a = (pi * i) / 34
      c.strokeStyle = i > 14 ? '#aa351b' : '#14292b'
      c.lineWidth = i % 4 === 0 ? 6 : 3
      c.beginPath()
      for (const r of [228, i % 4 === 0 ? 181 : 205]) c.lineTo(256 + r * Math.sin(a), 256 - r * Math.cos(a))
      c.stroke()
    }
    c.strokeStyle = '#14292b'
    c.lineWidth = 8
    c.beginPath()
    for (const [x, y] of [
      [29, 280],
      [124, 280],
      [155, 245],
      [176, 305],
      [195, 260],
      [207, 280],
      [292, 280],
      [320, 224],
      [341, 332],
      [364, 270],
      [394, 280],
      [478, 280]
    ])
      c.lineTo(x, y)
    c.stroke()
    c.textAlign = 'center'
    c.font = 'bold 36px Bahnschrift'
    c.fillText('R – 07', 256, 377)
  })
  const needle = node(s, scan)
  box(needle, red, 0, 0.184, -0.449, 0.02, 0.405, 0.012)
  cyl(needle, black, 0, 0, -0.463, 0.101, 0.041)
  const flash = discharge(s, gun.root)
  let shots = 0,
    firedAt = -10,
    pending = false
  const spark = halo(scan, 0, 0, 3.67, 1.21, 1.26, '#4effef', 0.85, false)
  const right = held ? gauntlet(s, false) : undefined
  const left = held ? gauntlet(s, true) : undefined
  const smooth = (t: number) => {
    const u = Math.min(1, Math.max(0, t))
    return u * u * (3 - 2 * u)
  }
  let displayedLoad = 0
  const props = held ? reloadProps(s, gun) : undefined
  const skin = surfaces(s, true, !held)
  skin.apply()
  gun.root.scaling.setAll(0.107)
  scan.scaling.setAll(0.078)
  return {
    s,
    camera,
    gun: gun.root,
    right,
    left,
    scan,
    muzzle() {
      return spark.computeWorldMatrix(true).getTranslation()
    },
    fire() {
      shots++
      pending = true
    },
    update(
      time: number,
      rescue: boolean,
      kick: number,
      aim: number,
      switching: number,
      loading: number,
      charge: number,
      moving: number,
      unsafe: boolean,
      emitting = false,
      handling?: Handling
    ) {
      if (pending) {
        firedAt = time
        pending = false
      }
      const age = time - firedAt
      const index = smooth((age - 0.057) / 0.132)
      const finger = 1 - smooth((age - 0.062) / 0.135)
      const snap = smooth(age / 0.044) * Math.exp(-Math.max(0, age - 0.044) * 14)
      const recoil = rescue ? kick * 0.48 : snap - 0.093 * Math.exp(-(((age - 0.204) / 0.055) ** 2))
      // Change the visible weapon only at the bottom of the holster arc.
      const useScan = held && switching > 0.5 ? !rescue : rescue
      const root = useScan ? scan : gun.root
      gun.root.setEnabled(!useScan)
      scan.setEnabled(useScan)
      const lower = smooth(2 * Math.min(switching, 1 - switching))
      // A cancelled reload stays in its last pose until the old weapon
      // drops below the frame. Never snap the cylinder shut in mid-air.
      if (useScan || !rescue) displayedLoad = useScan ? 0 : loading
      const {
        x,
        y,
        z,
        yaw,
        pitch,
        roll,
        draw,
        effort,
        trigger,
        cycle: reload
      } = hold.sample(
        time,
        handling ?? { yaw: 0, pitch: 0, strafe: 0, danger: true, dodging: false },
        moving,
        aim,
        displayedLoad,
        age,
        useScan ? { charge, emitting } : undefined
      )
      const hinge = useScan ? new V(0.026, -0.103, -0.032) : new V(0.026, -0.098, -0.1335)
      const pivot = V.TransformNormal(hinge, Matrix.RotationYawPitchRoll(yaw, pitch, roll))
      const vibration = emitting ? 0.00064 * Math.sin(72 * time) + 0.00039 * Math.sin(103 * time + 0.73) : 0
      root.rotation.set(
        pitch - 0.215 * recoil + 0.68 * lower + vibration,
        yaw + 0.018 * recoil - 0.21 * lower,
        roll + 0.049 * recoil + 0.31 * lower
      )
      root.position.set(
        x + 0.009 * recoil + 0.034 * lower,
        y + 0.012 * recoil - 0.337 * lower + vibration,
        z - 0.034 * recoil - 0.083 * lower
      )
      root.position
        .addInPlace(pivot)
        .subtractInPlace(
          V.TransformNormal(
            hinge,
            Matrix.RotationYawPitchRoll(root.rotation.y, root.rotation.x, root.rotation.z)
          )
        )
      gun.crane.rotation.z = reload.angle
      gun.slide.position.set(reload.drumX, reload.drumY, 0)
      const double = !!handling?.doubleDrum
      gun.setDrum(double)
      gun.slide.rotation.z = ((shots - 1 + index) * 2 * pi) / (double ? 5 : 6)
      props?.(1 - displayedLoad, reload, double)
      gun.trigger.position.z = -0.069 * finger
      const power = useScan ? charge : 0
      const flare = useScan ? 0 : Math.exp(-age * 26)
      const device = useScan ? new V(-0.015, 0.056, 1.106) : V.Zero()
      const hand = reload.hand
      right?.pose(
        root,
        device,
        Q.Identity(),
        0,
        useScan ? trigger : finger,
        flare,
        power,
        0,
        useScan ? 0.43 * effort : reload.thumb,
        reload.index,
        useScan ? effort : reload.hold
      )
      let handShift = new V(hand.x, hand.y, hand.z)
      let rotation = Q.RotationYawPitchRoll(hand.yaw, hand.pitch, hand.roll)
      if (hand.grasp > 0) {
        const pack = Q.RotationYawPitchRoll(reload.loaderTilt, reload.loaderPitch, reload.loaderRoll)
        const socket = new V(reload.loaderX, reload.loaderY, reload.loaderZ)
          .add(new V(0, 0, -0.47).applyRotationQuaternion(pack))
          .scaleInPlace(1.07)
          .subtract(new V(-0.203, -0.91, -0.475))
        handShift = V.Lerp(handShift, socket, hand.grasp)
        const grasp = pack.multiply(Q.RotationYawPitchRoll(-0.131, -1.49, -0.122 + 0.23 * hand.turn))
        rotation = Q.Slerp(rotation, grasp, hand.grasp)
      }
      if (useScan) {
        // Articulated front handle and supporting palm use the same socket.
        // The model is in 78 mm units, the glove in decimetres.
        carriage.position.z = 2.258 - 1.131 * draw
        handShift.set(0.203 - 0.799 * 0.78, 0.91 - 0.73 * 0.78, 0.545 + carriage.position.z * 0.78)
        rotation = Q.RotationYawPitchRoll(
          -0.15 + 0.171 * draw,
          -0.418 - 0.159 * draw,
          -0.094 + 0.159 * effort
        )
      }
      left?.pose(
        root,
        handShift,
        rotation,
        hand.open,
        0,
        flare,
        power,
        useScan ? 0.895 + 0.105 * effort : hand.grasp,
        0,
        0,
        useScan ? effort : reload.hold
      )
      gun.hammer.rotation.x = -0.52 * index
      flash(rescue ? 1 : age, shots, aim)
      needle.rotation.z = unsafe
        ? Math.sin(time * 42) * 0.85
        : 1.44 - charge * 2.88 + Math.sin(time * 6) * 0.047
      spark.setEnabled(charge > 0)
      spark.scaling.setAll(0.12 + charge * (emitting ? 0.88 : 0.49))
      cells.forEach((cell, i) => (cell.material = i < charge * 7 || i === 0 ? (unsafe ? red : on) : dark))
      mat
        .setFloat('studio', +!held)
        .setVector3('eye', camera.position)
        .setFloat('energy', charge)
        .setFloat('danger', +unsafe)
      skin.frame(time, undefined, rescue ? 0 : Math.exp(-age * 31))
    }
  }
}
