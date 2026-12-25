import test from 'node:test'
import assert from 'node:assert/strict'
import { WeaponMotion } from '../src/pump/weapon-motion.ts'

import {
  ejectionPhase,
  seatedPhase,
  latchPhase,
  reloadMotion,
  standardDrum,
  doubleDrum
} from '../src/pump/reload-motion.ts'

const calm = { yaw: 0, pitch: 0, strafe: 0, danger: false, dodging: false }
const alert = { ...calm, danger: true }

test('sidearm presents at center, stays up across a short gap and lowers on leaving combat', () => {
  for (const hz of [30, 60, 144]) {
    const gun = new WeaponMotion()
    const at = (n, view) => gun.sample(n / hz, view, 0, 0, 0, 10)
    const idle = at(0, calm)
    let high = idle
    for (let i = 1; i <= hz; i++) high = at(i, alert)
    assert.ok(high.y > idle.y + 0.04 && high.pitch < idle.pitch - 0.15)
    assert.ok(high.x > 0 && high.x < 0.06 && high.x < idle.x)
    let pose
    for (let i = hz + 1; i <= 2 * hz; i++) {
      pose = at(i, calm)
      if (i / hz < 1.4) assert.ok(Math.abs(pose.y - high.y) < 0.006)
    }
    assert.ok(Math.abs(pose.y - idle.y) < 0.007)
  }
})

test('camera inertia is bounded and sight beads stay aligned even at speed', () => {
  const gun = new WeaponMotion()
  const rest = gun.sample(0, alert, 0, 0, 0, 10)
  const pan = gun.sample(1 / 60, { ...alert, yaw: 1.9 }, 0, 0, 0, 10)
  assert.ok(pan.x < rest.x && pan.x > rest.x - 0.018)
  for (let i = 2; i < 130; i++) {
    const pose = gun.sample(
      i / 60,
      { ...alert, yaw: i * 0.15, pitch: Math.sin(i), strafe: 1, dodging: i < 15 },
      1,
      1,
      0,
      10
    )
    assert.ok(Math.abs(pose.x) + Math.abs(pose.roll) + Math.abs(pose.yaw) + Math.abs(pose.pitch) < 1e-6)
    // Luminous front bead, in sidearm.ts mesh units at 0.107 scale.
    assert.ok(Math.abs(pose.y + 0.506 * 0.107) < 0.0001)
  }
})

test('repeat shots keep both arms extended, and dodging tucks the gun back', () => {
  const gun = new WeaponMotion()
  let previous
  for (let n = 0; n <= 40; n++) {
    const pose = gun.sample(n / 60, alert, 0, 0, 0, (n % 20) / 60)
    if (n === 20 || n === 40) {
      assert.ok(Math.abs(pose.x - previous.x) + Math.abs(pose.y - previous.y) < 0.001)
    }
    previous = pose
  }
  const raised = previous
  for (let n = 41; n <= 50; n++) previous = gun.sample(n / 60, { ...alert, dodging: true }, 0, 0, 0, 1)
  assert.ok(previous.y < raised.y - 0.04 && previous.z < raised.z - 0.06)
  for (let n = 51; n <= 88; n++) previous = gun.sample(n / 60, alert, 0, 0, 0, 2)
  assert.ok(previous.pitch < 0 && previous.y > -0.125)
})

test('resonator raises for a charge without hiding the target and stays braced until the beam ends', () => {
  const hands = new WeaponMotion()
  const at = (n, charge = 0, emitting = false, aim = 0) =>
    hands.sample(n / 60, calm, 0, aim, 0, 12, { charge, emitting })
  const low = at(0)
  let pose
  for (let n = 1; n <= 74; n++) pose = at(n, Math.min(1, n / 72))
  assert.ok(pose.x < low.x - 0.025 && pose.y > low.y + 0.04)
  const hold = pose
  for (let n = 75; n <= 315; n++) {
    pose = at(n, 1 - (n - 75) / 240, true)
    if (n >= 115) {
      assert.ok(pose.z > hold.z + 0.02 && Math.abs(pose.x - hold.x) < 0.004)
      assert.ok(pose.y < -0.11)
    }
  }
  for (let n = 316; n <= 396; n++) pose = at(n)
  assert.ok(Math.abs(pose.y - low.y) < 0.008)
  const aim = at(397, 0, false, 1)
  assert.ok(aim.x < 0.05 && aim.y < -0.11)
})
test('the pack seats only while aligned, withdraws empty and clears the closing drum', () => {
  const start = reloadMotion(0),
    end = reloadMotion(1)
  assert.equal(start.angle, 0)
  assert.equal(end.angle, 0)
  assert.equal(end.hold, 0)
  assert.equal(end.visible, false)
  assert.ok(Math.abs(end.hand.x) + Math.abs(end.hand.y) + Math.abs(end.hand.z) < 1e-6)
  assert.ok(reloadMotion(ejectionPhase).angle > 1.7)
  assert.ok(reloadMotion(seatedPhase - 0.01).loaded)
  const seated = reloadMotion(seatedPhase)
  assert.ok(seated.visible && !seated.loaded)
  assert.equal(seated.loaderX, seated.drumX)
  assert.equal(seated.loaderY, seated.drumY)
  assert.equal(seated.loaderTilt, 0)
  assert.ok(reloadMotion(0.695).loaderZ < seated.loaderZ - 0.7)
  assert.ok(!reloadMotion(latchPhase).visible && reloadMotion(latchPhase).angle < 0.1)
})
test('the visible chamber and pack patterns repeat on each revolver index', () => {
  for (const [slots, count, turn] of [
    [standardDrum, 6, Math.PI / 3],
    [doubleDrum, 10, (2 * Math.PI) / 5]
  ]) {
    assert.equal(slots.length, count)
    for (const { x, y } of slots) {
      const a = x * Math.cos(turn) - y * Math.sin(turn)
      const b = x * Math.sin(turn) + y * Math.cos(turn)
      assert.ok(slots.some((p) => Math.hypot(p.x - a, p.y - b) < 1e-7))
    }
  }
})

test('support hand follows the pack until insertion, opens before closing and regrips last', () => {
  assert.ok(reloadMotion(0.178).hand.open > 0.72)
  for (let i = 33; i <= 66; i++) {
    const { hand, index } = reloadMotion(i / 100)
    assert.equal(hand.grasp, 1)
    assert.equal(index, 1)
  }
  const pressed = reloadMotion(seatedPhase)
  assert.ok(pressed.hand.turn > 0.75)
  const loose = reloadMotion(0.765)
  assert.equal(loose.hand.grasp, 0)
  assert.ok(loose.hand.open > 0.98 && loose.angle > 1.7)
  assert.ok(reloadMotion(latchPhase).hand.open > 0.45)
  assert.equal(reloadMotion(1).hand.open, 0)
  // There is still forward wrist travel when the pack bottoms out.
  const z = (t) => reloadMotion(t).gun.z
  assert.ok(z(seatedPhase + 0.005) > z(seatedPhase) && z(seatedPhase) > z(seatedPhase - 0.005))
})

test('resonator slide returns under spring tension with one shoulder impulse per beam', () => {
  for (const hz of [30, 60, 144]) {
    const hands = new WeaponMotion()
    const at = (n, charge, emitting = false) => hands.sample(n / hz, alert, 0, 0, 0, 10, { charge, emitting })
    let hold
    for (let n = 0; n <= 2 * hz; n++) hold = at(n, Math.min(1, n / hz))
    assert.ok(hold.draw > 0.99 && hold.effort > 0.93)
    const first = at(2 * hz + 1, 1, true)
    assert.ok(first.draw > 0.73 && first.draw < 1)
    let settled
    for (let n = 2 * hz + 2; n <= 3 * hz; n++) {
      const pose = at(n, 1 - (n - 2 * hz) / hz, true)
      if (n === 2 * hz + 1 + Math.round(hz * 0.064)) assert.ok(pose.z < hold.z - 0.008)
      if (n >= 2.5 * hz) {
        assert.ok(Math.abs(pose.draw - 0.11) < 0.002)
        if (settled) assert.ok(Math.abs(pose.z - settled.z) < 0.002)
        settled = pose
      }
    }
    for (let n = 3 * hz + 1; n <= 4 * hz; n++) {
      settled = at(n, 0)
      // Releasing the beam should not replay the 10-degree charging tilt.
      assert.ok(Math.abs(settled.roll) < 0.094)
    }
    assert.ok(settled.draw < 0.001 && settled.effort < 0.001)
  }
})

test('cancelling a partial charge releases the handle without firing or leaking into the revolver', () => {
  const hands = new WeaponMotion()
  const at = (n, charge) => hands.sample(n / 60, alert, 0, 0, 0, 10, { charge, emitting: false })
  const hold = at(0, 0.58),
    partial = at(1, 0)
  assert.ok(partial.draw < hold.draw && partial.draw > hold.draw * 0.9)
  for (let n = 2; n <= 30; n++) assert.ok(at(n, 0).z >= hold.z - 0.002)
  assert.equal(hands.sample(0.55, alert, 0, 0, 0, 10).draw, 0)
})
