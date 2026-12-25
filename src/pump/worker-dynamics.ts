import {
  Body,
  Box,
  ContactMaterial,
  Material,
  GSSolver,
  HingeConstraint,
  Plane,
  PointToPointConstraint,
  Quaternion as Q,
  RotationalEquation,
  RotationalMotorEquation,
  Sphere,
  Vec3 as P,
  World
} from 'cannon-es'
import { Matrix, Quaternion, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'
import { attach, parent, place, skinOrder, suitJoints } from './worker-rig.ts'
export { parent }
import { ease, prepare, separation, suitScale } from './worker-motion.ts'

// Local frame is fixed at the mouth on release. Distances in metres, masses
// in kg. The two sets of local axes differ: the GLB has splayed A-pose arms,
// while a physics segment points along its own -Y with the hinge about X.
const vec = (x = 0, y = 0, z = 0) => new P(x, y, z)
const X = vec(1),
  Y = vec(0, 1),
  Z = vec(0, 0, 1)
const rx = (a: number) => new Q().setFromAxisAngle(X, a)
const rot = (pitch: number, roll = 0, yaw = 0) => new Q().setFromEuler(pitch, yaw, roll, 'YXZ')
const point = (v: V) => vec(v.x, v.y, v.z)
const bab = (p: P) => new V(p.x, p.y, p.z)
const asQuat = (q: Q) => new Quaternion(q.x, q.y, q.z, q.w)
const bodyParent = [14, 0, 0, 2, 14, 4, 5, 0, 7, 14, 9, 10, 3, 8, -1]
export const order = [14, 0, 1, 2, 3, 12, 7, 8, 13, 4, 5, 6, 9, 10, 11]
const ends: Record<number, number> = { 2: 3, 3: 12, 4: 5, 5: 6, 7: 8, 8: 13, 9: 10, 10: 11 }
const masses = [23, 5.6, 2.4, 1.6, 8.2, 4.25, 1.65, 2.4, 1.6, 8.2, 4.25, 1.65, 0.72, 0.72, 12]
const h = 1 / 180
const groundGroup = 1 << 16
type Wall = { x: number; z: number; r: number; rz?: number }
type Drive = {
  id: number
  axes: RotationalMotorEquation[]
  stop: RotationalEquation
  mid: P
  twist?: RotationalEquation
  torque: number
}
type Profile = { center: P; basis: Q; shapes: [P, number][] }
export type Options = {
  origin?: V
  yaw?: number
  walls?: Wall[]
  speed?: number
  lift?: number
  side?: number
  gravity?: number
}

function segment(i: number, bind: V[]): Profile {
  const shapes: [P, number][] = []
  const sphere = (x: number, y: number, z: number, r: number) => shapes.push([vec(x, y, z), r])
  let center = vec(),
    basis = new Q()
  if (i in ends) {
    const delta = point(bind[ends[i]].subtract(bind[i])).scale(suitScale)
    basis.setFromVectors(delta.unit(), vec(0, -1))
    const length = delta.length()
    if (i === 5 || i === 10) sphere(0, 0, 0, 0.091)
    const r = i === 2 || i === 7 ? 0.074 : i === 3 || i === 8 ? 0.059 : i === 4 || i === 9 ? 0.098 : 0.078
    const count = Math.ceil(length / (r * 1.3))
    for (let j = 0; j < count; j++) sphere(0, (-length * (j + 0.5)) / count, 0, r)
    center = vec(0, -length * 0.5)
  } else if (i === 14) {
    center = vec(0, 0.035)
    for (const s of [-1, 1]) sphere(0.084 * s, 0.038, 0, 0.118)
  } else if (i === 0) {
    center = vec(0, 0.232)
    for (const s of [-1, 1]) {
      sphere(0.063 * s, 0.114, 0, 0.118)
      sphere(0.083 * s, 0.295, 0, 0.134)
    }
  } else if (i === 1) {
    center = vec(0, 0.167, -0.042)
    sphere(0, 0.197, -0.045, 0.147)
    sphere(0, 0.107, -0.084, 0.1)
  } else if (i === 6 || i === 11) {
    center = vec(0, -0.059, -0.078)
    for (const z of [0.034, -0.063, -0.163]) sphere(0, -0.065, z, 0.064)
  } else {
    center = vec(0, -0.067, 0)
    basis = rot(0, 0, (i === 12 ? -1 : 1) * 1.46)
    sphere(0, -0.041, 0, 0.041)
    sphere(0, -0.105, 0, 0.035)
  }
  return { basis, shapes, center }
}
// Parent-relative flexion at release, reaching down and yielding on impact.
// These are motor set points. No body has its position or velocity reset.
function reflex(i: number, t: number, contact: number) {
  const s = i === 2 || i === 3 || i === 4 || i === 5 || i === 6 || i === 12 ? -1 : 1
  const reach = ease(t, s < 0 ? 0.012 : 0.12, s < 0 ? 0.265 : 0.369)
  const load = ease(contact, 0, 0.14),
    brace = ease(contact, 0.16, 0.512)
  switch (i) {
    case 14:
      return rot(-0.39, -0.056)
    case 0:
      return rot(
        -0.46 - 0.117 * ease(t, 0.012, 0.246) + 0.175 * load + 0.015 * brace,
        0.048 - 0.094 * load,
        0.086 - 0.14 * reach
      )
    case 1:
      return rot(0.42 - 0.159 * load + 0.279 * brace, 0.035, 0.115)
    case 2:
    case 7:
      return rot(
        (s < 0 ? 1.528 : 1.178) +
          (s < 0 ? 0.262 : 0.612) * reach +
          0.259 * ease(t, 0.12, 0.32) -
          0.698 * load +
          0.35 * brace,
        s * 0.23,
        s * 0.075
      )
    case 3:
    case 8:
      return rot((s < 0 ? 0.47 : 0.96) - (s < 0 ? 0.22 : 0.68) * reach + 1.6 * load - 1.55 * brace)
    case 12:
    case 13:
      return rot(0.28 + 0.76 * reach - 0.194 * load + 0.13 * brace)
    case 4:
    case 9:
      return rot(
        (s < 0 ? 1.15 : 0.49) +
          (s < 0 ? -0.07 : 0.46) * reach -
          0.31 * ease(t, 0.05, 0.27) +
          (s < 0 ? 0.56 : 0.675) * load +
          0.39 * ease(contact, 0.03, 0.205),
        s * 0.084
      )
    case 5:
    case 10:
      return rot(
        (s < 0 ? -1.43 : -1.68) - (s < 0 ? 0.67 : 0.39) * reach + 0.25 * ease(t, 0.06, 0.24) - 0.2 * load
      )
    default:
      return rot(0.23 - 0.595 * reach - 0.17 * load)
  }
}

// Half-angle stops in the parent's anatomical frame. Hinges get one
// rotational degree of freedom, ball joints also limit axial twist.
function limits(i: number): [number, number, number, number] {
  switch (i) {
    case 0:
      return [-1.08, 0.36, 0.47, 145]
    case 1:
      return [-0.69, 0.9, 0.95, 22]
    case 2:
    case 7:
      return [-0.72, 2.69, 1.15, 54]
    case 3:
    case 8:
      return [0.025, 2.41, 0, 29]
    case 4:
    case 9:
      return [-0.44, 2.13, 0.65, 92]
    case 5:
    case 10:
      return [-2.39, -0.035, 0, 67]
    case 6:
    case 11:
      return [-0.56, 0.58, 0.24, 14]
    default:
      return [-0.8, 1.28, 0.46, 7]
  }
}

// Reconstruct translations from the bind chain. Solver tolerances can move
// two joint anchors a few mm apart, but must never stretch a rendered bone.
function palette(bind: V[], hip: V, orientation: (i: number) => Quaternion) {
  const pose: Matrix[] = []
  // The chest proxy spans the clavicles and neck. Follow that transform
  // exactly in flight, so contact with a wall cannot separate the sleeves.
  for (const i of order) {
    const at = i === 14 ? hip : V.TransformCoordinates(bind[i], pose[bodyParent[i]])
    pose[i] = place(bind[i], at, orientation(i))
  }
  for (let i = 15; i <= 19; i++) pose[i] = pose[0]
  for (const side of [-1, 1]) suitJoints(bind, pose, side, 0, 0)
  return pose
}
const releaseHeight = 1.137
const spin = vec(-1.97, 0.07, 0.04)
const descent = -0.839
const pivotDepth = 0.12
// The last tug used to ease to zero, immediately followed by the full
// angular velocity of free fall. Match the tangent at the instant of
// release, leaving horizontal translation to the shell in mission.ts.
export function unhookPose(bind: V[], from: Matrix[], launch: Matrix[], t: number) {
  const weight = ease(t, prepare, separation)
  const pose = mixPose(bind, from, launch, weight)
  const lead = Math.min(t - separation, 0) * weight * weight
  const hip = V.TransformCoordinates(bind[14], pose[14])
  const pivotSpeed = descent - spin.x * pivotDepth
  const leadIn = Matrix.Translation(-hip.x, -hip.y, -hip.z)
    .multiply(Matrix.RotationYawPitchRoll(spin.y * lead, spin.x * lead, spin.z * lead))
    .multiply(Matrix.Translation(hip.x, hip.y + (pivotSpeed * lead) / suitScale, hip.z))
  return pose.map((bone) => bone.multiply(leadIn))
}

export function releasePose(bind: V[]) {
  const rotations: Q[] = []
  return palette(bind, new V(0, releaseHeight / suitScale, 0), (i) => {
    const goal = reflex(i, 0, 0)
    rotations[i] = i === 14 ? goal : rotations[bodyParent[i]].mult(goal)
    return asQuat(rotations[i].mult(segment(i, bind).basis))
  })
}
export function mixPose(bind: V[], from: Matrix[], to: Matrix[], t: number) {
  const hip = V.Lerp(V.TransformCoordinates(bind[14], from[14]), V.TransformCoordinates(bind[14], to[14]), t)
  const pose: Matrix[] = []
  for (const i of skinOrder) {
    const q = Quaternion.Slerp(
      Quaternion.FromRotationMatrix(from[i]),
      Quaternion.FromRotationMatrix(to[i]),
      t
    )
    if (parent[i] < 0) pose[i] = place(bind[i], hip, q)
    else attach(bind, pose, i, q)
  }
  return pose
}

// Only retime the authored get-up, after the hands absorb the impact.
// The physics continues on its real clock. Match 1x at both ends so the
// next animation frame can simply advance by dt after the solver retires.
export function recoveryClock(age: number) {
  return 0.4 + age + 0.19 * ease(age, 0.109, 0.566)
}

export class WorkerDynamics {
  readonly world = new World()
  readonly frame: Matrix
  readonly bodies: Body[] = []
  readonly profiles: Profile[]
  readonly drives: Drive[] = []
  readonly floor: Body
  readonly bind: V[]
  // World displacement is accumulated at the same frequency as collision
  // impulses so changing the display rate cannot shift the landing site.
  readonly travel = V.Zero()
  get clock() {
    return this.landed < 0 ? Math.min(0.4, this.elapsed) : recoveryClock(this.elapsed - this.landed)
  }
  readonly hands = [-1, -1]
  readonly hits: { id: number; at: V; time: number }[] = []
  readonly surfaces = new Set<number>()
  elapsed = 0
  landed = -1
  private stable = 0
  private remainder = 0
  constructor(bind: V[], options: Options = {}) {
    this.bind = bind
    this.profiles = bind.slice(0, masses.length).map((_, i) => segment(i, bind))
    const w = this.world
    w.gravity.set(0, options.gravity ?? -9.81, 0)
    ;(w.solver as GSSolver).iterations = 22
    w.defaultContactMaterial.friction = 0.56
    w.defaultContactMaterial.restitution = 0.019
    w.defaultContactMaterial.contactEquationStiffness = 2e6
    w.defaultContactMaterial.contactEquationRelaxation = 3
    this.floor = new Body({ mass: 0, shape: new Plane(), collisionFilterGroup: groundGroup })
    this.floor.quaternion.setFromAxisAngle(X, -Math.PI / 2)
    this.floor.position.y = -0.012
    w.addBody(this.floor)
    const origin = options.origin ?? V.Zero()
    this.frame = Matrix.RotationY(options.yaw ?? 0)
    this.frame.setTranslation(origin)
    const local = rot(0, 0, -(options.yaw ?? 0))
    // Wet walls offer little purchase. Hands can slide down without the
    // suit hanging suspended between two colliders.
    const suit = new Material('suit'),
      wallSurface = new Material('wall')
    w.addContactMaterial(new ContactMaterial(suit, wallSurface, { friction: 0.08, restitution: 0 }))
    for (const wall of options.walls ?? []) {
      const wallBody = new Body({
        mass: 0,
        material: wallSurface,
        shape: new Box(vec(wall.r, 2, wall.rz ?? wall.r)),
        collisionFilterGroup: groundGroup
      })
      local.vmult(vec(wall.x - origin.x, 1, wall.z - origin.z), wallBody.position)
      wallBody.quaternion.copy(local)
      w.addBody(wallBody)
    }
    for (const i of order) {
      const id = bodyParent[i],
        p = this.profiles[i],
        base = this.bodies[id]
      const body = new Body({
        mass: masses[i],
        material: suit,
        linearDamping: 0.09,
        angularDamping: 0.63,
        collisionFilterGroup: 1 << i
      })
      this.bodies[i] = body
      for (const [center, radius] of p.shapes) body.addShape(new Sphere(radius), center.vsub(p.center))
      body.quaternion.copy(base ? base.quaternion.mult(reflex(i, 0, 0)) : reflex(i, 0, 0))
      const start = base
        ? base.pointToWorldFrame(this.offset(id, i))
        : vec(0, releaseHeight + (options.lift ?? 0), 0)
      body.position.copy(start.vadd(body.quaternion.vmult(p.center)))
      // Transfer the final pitch of the chest into linear velocities.
      // The head tips forward while the boots trail behind the hips.
      body.velocity.set(options.side ?? -0.11, descent, -(options.speed ?? 0.907))
      body.angularVelocity.copy(spin)
      const radius = body.position.vsub(vec(0, releaseHeight + (options.lift ?? 0), -pivotDepth))
      body.velocity.vadd(body.angularVelocity.cross(radius), body.velocity)
      w.addBody(body)
      if (!base) continue
      const [min, max, twist, torque] = limits(i)
      const pivotA = this.offset(id, i),
        pivotB = p.center.negate()
      const c = twist
        ? new PointToPointConstraint(base, pivotA, body, pivotB)
        : new HingeConstraint(base, body, { pivotA, pivotB, axisA: X, axisB: X, collideConnected: false })
      c.collideConnected = false
      const limit = (angle: number) => {
        const e = new RotationalEquation(base, body)
        e.maxAngle = angle
        e.maxForce = 0
        c.equations.push(e)
        return e
      }
      const stop = limit((max - min) / 2)
      const mid = rx((max + min) * 0.5).vmult(Y)
      const axes = (twist ? [X, Y, Z] : [X]).map((axis) => {
        const motor = new RotationalMotorEquation(base, body, torque)
        motor.axisA.copy(axis)
        c.equations.push(motor)
        return motor
      })
      this.drives.push({ id: i, axes, stop, mid, twist: twist ? limit(twist) : undefined, torque })
      for (const eq of c.equations) eq.setSpookParams(2e7, 3, h)
      w.addConstraint(c)
    }
  }
  private offset(i: number, child: number) {
    const d = point(this.bind[child].subtract(this.bind[i])).scale(suitScale)
    return this.profiles[i].basis.vmult(d).vsub(this.profiles[i].center)
  }
  private tick() {
    const time = this.elapsed
    const contact = this.landed < 0 ? 0 : time - this.landed
    const yieldAtImpact = 1 - 0.682 * ease(contact, 0, 0.04) * (1 - ease(contact, 0.085, 0.21))
    for (const d of this.drives) {
      const a = this.bodies[bodyParent[d.id]],
        b = this.bodies[d.id]
      a.quaternion.vmult(d.mid, d.stop.axisA)
      b.quaternion.vmult(Y, d.stop.axisB)
      if (d.twist) {
        a.quaternion.vmult(X, d.twist.axisA)
        b.quaternion.vmult(X, d.twist.axisB)
      }
      const goal = a.quaternion.mult(reflex(d.id, time, contact))
      const error = goal.mult(b.quaternion.conjugate())
      const gain = (error.w < 0 ? 1 : -1) * 2 * (contact > 0 && contact < 0.16 ? 10 : 17)
      for (let k = 0; k < d.axes.length; k++) {
        const motor = d.axes[k]
        motor.maxForce = d.torque * yieldAtImpact
        motor.minForce = -motor.maxForce
        a.quaternion.vmult(k === 0 ? X : k === 1 ? Y : Z, motor.axisA)
        motor.axisB.copy(motor.axisA)
        const n = motor.axisA
        motor.targetVelocity = gain * (error.x * n.x + error.y * n.y + error.z * n.z)
      }
    }
    const before = this.pivot(14)
    this.world.step(h)
    this.elapsed += h
    // Once braced, the backwards reaction of the pelvis is a change
    // of posture over the hands, not a reversal of the whole character.
    const delta = this.pivot(14).subtract(before)
    if (delta.z > 0 && this.hands.every((t) => t >= 0)) delta.z *= 1 - ease(contact, 0.092, 0.204)
    const shift = V.TransformNormal(delta, this.frame)
    shift.y = 0
    this.travel.addInPlace(shift.scale(1 - this.recovery))
    let supported = 0
    for (const c of this.world.contacts) {
      const floorA = c.bi === this.floor
      if (!floorA && c.bj !== this.floor) continue
      const other = floorA ? c.bj : c.bi
      const id = this.bodies.indexOf(other)
      if (id === 6) supported |= 1
      if (id === 11) supported |= 2
      if (id < 0 || this.surfaces.has(id)) continue
      this.surfaces.add(id)
      if (id === 12 || id === 13) this.hands[id - 12] = this.elapsed
      const at = V.TransformCoordinates(bab(this.floor.position.vadd(floorA ? c.ri : c.rj)), this.frame)
      this.hits.push({ id, at, time: this.elapsed })
      if (this.landed < 0 && ![6, 11].includes(id)) this.landed = this.elapsed
    }
    // A wall can stop the forward pitch. Count a stable two-foot landing
    // too, but never a passing toe scrape or a collision in midair.
    if (this.landed < 0) {
      this.stable = supported === 3 && this.bodies[14].velocity.length() < 0.7 ? this.stable + h : 0
      if (this.stable >= 0.105) this.landed = this.elapsed
    }
  }
  advance(dt: number) {
    this.remainder += dt
    while (this.remainder + 1e-10 >= h) {
      this.tick()
      this.remainder -= h
    }
  }
  // Blend only after ground support. Keep physical momentum during the
  // transfer, then integrate the planted-foot motion from the actual landing.
  get recovery() {
    return this.landed < 0 ? 0 : ease(this.elapsed - this.landed, 0.126, 0.566)
  }
  skin() {
    return palette(this.bind, new V(0, this.pivot(14).y / suitScale, 0), (i) => this.orientation(i))
  }
  pivot(i: number) {
    return bab(this.bodies[i].pointToWorldFrame(this.profiles[i].center.negate()))
  }
  orientation(i: number) {
    return asQuat(this.bodies[i].quaternion.mult(this.profiles[i].basis))
  }
}
