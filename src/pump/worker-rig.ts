import { Matrix, Quaternion as Q, Vector3 as V } from '@babylonjs/core/Maths/math.vector.js'

// Model space: up Y, forward -Z. The first 15 pivots are also used by
// collision proxies. All entries, including the corrective joints, are
// skinned and exported. The physics tree deliberately skips the helpers.
export const rig: [string, number, number, number, number][] = [
  ['Spine', 14, 0, 1.18, 0.02],
  ['Head', 17, 0, 1.69, 0],
  ['UpperArm.L', 18, -0.219, 1.58, 0.035],
  ['Forearm.L', 2, -0.349, 1.29, 0.04],
  ['Thigh.L', 14, -0.136, 1.02, 0.02],
  ['Shin.L', 4, -0.159, 0.55, 0.02],
  ['Foot.L', 5, -0.177, 0.14, 0.04],
  ['UpperArm.R', 19, 0.219, 1.58, 0.035],
  ['Forearm.R', 7, 0.349, 1.29, 0.04],
  ['Thigh.R', 14, 0.136, 1.02, 0.02],
  ['Shin.R', 9, 0.159, 0.55, 0.02],
  ['Foot.R', 10, 0.177, 0.14, 0.04],
  ['Hand.L', 3, -0.438, 1.059, -0.061],
  ['Hand.R', 8, 0.438, 1.059, -0.061],
  ['Hips', -1, 0, 1.02, 0.02],
  ['Spine1', 0, 0, 1.328, 0.03],
  ['Chest', 15, 0, 1.465, 0.036],
  ['Neck', 16, 0, 1.625, 0.024],
  ['Clavicle.L', 16, -0.041, 1.586, 0.025],
  ['Clavicle.R', 16, 0.041, 1.586, 0.025],
  ['Toe.L', 6, -0.209, 0.032, -0.107],
  ['Toe.R', 11, 0.209, 0.032, -0.107],
  ['UpperArmTwist.L', 2, -0.297, 1.406, 0.038],
  ['UpperArmTwist.R', 7, 0.297, 1.406, 0.038],
  ['ForearmTwist.L', 3, -0.4024, 1.1514, -0.0206],
  ['ForearmTwist.R', 8, 0.4024, 1.1514, -0.0206],
  ['Elbow.L', 2, -0.349, 1.29, 0.04],
  ['Elbow.R', 7, 0.349, 1.29, 0.04],
  ['Kneecap.L', 4, -0.159, 0.55, 0.02],
  ['Kneecap.R', 9, 0.159, 0.55, 0.02],
  ['Fingers.L', 12, -0.458, 0.984, -0.074],
  ['Fingers.R', 13, 0.458, 0.984, -0.074]
]
export const skinOrder = [
  14, 0, 15, 16, 17, 1, 18, 19, 2, 7, 3, 8, 12, 13, 4, 9, 5, 10, 6, 11, 20, 21, 22, 23, 24, 25, 26, 27, 28,
  29, 30, 31
]
export const parent = rig.map((b) => b[1])
export function place(rest: V, at: V, q: Q) {
  const m = Matrix.Identity()
  q.toRotationMatrix(m)
  m.setTranslation(at.subtract(V.TransformNormal(rest, m)))
  return m
}
export function attach(bind: V[], pose: Matrix[], i: number, q: Q) {
  pose[i] = place(bind[i], V.TransformCoordinates(bind[i], pose[parent[i]]), q)
}

// Isolate only the rotation about the long axis. Taking a fraction of
// elbow flexion here would bend the middle of the sleeve like a hose.
function twist(a: Q, b: Q, axis: V, strength: number) {
  const d = a.conjugate().multiply(b)
  const along = axis.x * d.x + axis.y * d.y + axis.z * d.z
  const radians = 2 * strength * Math.atan2(along * Math.sign(d.w), Math.max(0.18, Math.abs(d.w)))
  return a.multiply(Q.RotationAxis(axis, radians))
}
export function suitJoints(bind: V[], pose: Matrix[], side: number, toe: number, grip: number) {
  const s = side < 0 ? 0 : 1
  const a = s ? 7 : 2
  const q = (i: number) => Q.FromRotationMatrix(pose[i])
  const upper = q(a),
    fore = q(a + 1),
    glove = q(12 + s)
  const sleeve = twist(upper, fore, bind[a + 1].subtract(bind[a]).normalize(), 0.42)
  const cuff = twist(fore, glove, bind[12 + s].subtract(bind[a + 1]).normalize(), 0.65)
  attach(bind, pose, 20 + s, q(a + 4).multiply(Q.RotationAxis(V.Right(), toe)))
  attach(bind, pose, 22 + s, sleeve)
  attach(bind, pose, 24 + s, cuff)
  // The pads cover the outside of the joint; keep the inside seam flexible.
  attach(bind, pose, 26 + s, Q.Slerp(sleeve, fore, 0.49))
  attach(bind, pose, 28 + s, Q.Slerp(q(a + 2), q(a + 3), 0.51))
  attach(bind, pose, 30 + s, glove.multiply(Q.RotationAxis(V.Forward(), -side * grip)))
}
