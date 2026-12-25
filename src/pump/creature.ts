import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { Scene, node, V } from '../graphics'
import { headlamp } from './headlamp'
import { halo } from './material'
import { equipment } from './equipment'
import { unpack } from './asset'
import worker from '../../art/station/worker-rigged.glb'

import { WorkerDynamics, releasePose, mixPose, unhookPose } from './worker-dynamics'
import { driveDistance } from './worker-run'
import { workerMotion, prepare } from './worker-motion'
export { ease, standing, separation, suitScale, stepLength, fallTravel } from './worker-motion'
const suit = unpack(worker)
const point = V.TransformCoordinates
const launch = releasePose(suit.bind)

export function miner(s: Scene, studio = false) {
  const root = node(s)
  const { mat } = equipment(root, suit, 'diver')
  mat.setFloat('studio', +studio)
  const lamp = headlamp(root)
  const palms = [new V(), new V()]
  const soles = [new V(), new V()]
  const shadow = halo(root, 0, 0.02, 0, 1.48, 1.27, '#000000', 0.78, false)
  shadow.rotation.x = Math.PI / 2
  const head = new V(),
    chest = new V()
  const anchors = [new V(), new V(), new V(), new V()]
  let dynamics: WorkerDynamics | undefined
  const handTimes = [-1, -1]
  function beginFall(walls: { x: number; z: number; r: number; rz?: number }[]) {
    dynamics = new WorkerDynamics(suit.bind, { origin: root.position, yaw: root.rotation.y, walls })
    handTimes.fill(-1)
  }
  const real = new Array<number>(suit.bind.length * 4),
    dual = new Array<number>(suit.bind.length * 4)
  function upload(joints: Matrix[]) {
    for (let i = 0; i < joints.length; i++) {
      const q = Quaternion.FromRotationMatrix(joints[i])
      const v = joints[i].getTranslation()
      const d = new Quaternion(v.x, v.y, v.z, 0).multiply(q).scaleInPlace(0.5)
      q.toArray(real, i * 4)
      d.toArray(dual, i * 4)
    }
    mat.setArray4('realBones', real).setArray4('dualBones', dual)
  }
  function pose(
    time: number,
    open: number,
    escape = 0,
    freeing = 0,
    runDistance = driveDistance(escape),
    turn = 0.6,
    absorption = 0,
    struggling = false,
    bonds?: number[],
    corner = 0
  ) {
    let joints: Matrix[],
      repair = 1
    if (escape > 0 && dynamics && dynamics.recovery === 0) {
      joints = dynamics.skin()
    } else {
      const motion = workerMotion(
        suit.bind,
        anchors,
        time,
        open,
        escape,
        freeing,
        runDistance,
        turn,
        absorption,
        struggling,
        true,
        corner
      )
      joints = motion.joints
      repair = motion.repair
      if (escape > 0 && dynamics) {
        joints = mixPose(suit.bind, dynamics.skin(), joints, dynamics.recovery)
        if (dynamics.recovery >= 1) dynamics = undefined
      } else if (!escape && freeing > prepare) {
        joints = unhookPose(suit.bind, joints, launch, freeing)
        for (const [index, id] of [2, 7, 13].entries())
          anchors[index].copyFrom(point(suit.bind[id], joints[id]))
        anchors[3].copyFrom(point(new V(0.158, 0.82, -0.06), joints[9]))
      }
    }
    const helmet = joints[1],
      chestBone = joints[16]
    if (bonds) mat.setArray4('cleared', bonds)
    else mat.setArray4('cleared', [repair, repair, repair, repair])
    mat.setFloat('repair', bonds ? Math.min(...bonds) : repair).setFloat('absorption', absorption)
    mat.setVector3('eye', s.activeCamera!.position)
    upload(joints)
    const flicker = absorption > 0.65 && Math.sin(19 * time) < -0.2
    lamp.aim(helmet, absorption >= 1 ? 0 : flicker ? 0.08 : 1)
    if (escape > 0) {
      const world = root.computeWorldMatrix(true)
      for (let i = 0; i < 2; i++) {
        const ankle = point(new V(i ? 0.177 : -0.177, 0, -0.085), joints[i ? 11 : 6])
        V.TransformCoordinatesToRef(ankle, world, soles[i])
        if (escape >= 1.68) continue
        const glove = point(new V(i ? 0.445 : -0.445, 0.998, -0.068), joints[12 + i])
        V.TransformCoordinatesToRef(glove, world, palms[i])
      }
    }
    head.copyFrom(point(new V(0, 1.853, -0.043), helmet))
    chest.copyFrom(point(new V(0, 1.432, -0.032), chestBone))
    const back = chest.z * 1.75
    shadow.position.z = back * 0.29
    shadow.scaling.z = 1 + 0.38 * Math.abs(back)
    shadow.setEnabled(escape > 0)
  }
  pose(0, 0)
  return {
    root,
    head,
    chest,
    pose,
    anchors,
    palms,
    soles,
    lightSpot: lamp.hit,
    beginFall,
    handTimes,
    get dynamics() {
      return dynamics
    }
  }
}
