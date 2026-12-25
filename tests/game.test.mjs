import assert from 'node:assert/strict'
import test from 'node:test'
import { Run, fresh, readProfile, level, points } from '../src/game.ts'
test('Switching interrupts a reload without sharing ammunition', () => {
  const r = new Run([0, 1], fresh())
  assert.ok(r.fire())
  assert.equal(r.fire(), false)
  r.startReload()
  assert.equal(r.fire(), false)
  r.switch()
  assert.equal(r.reload, 0)
  assert.equal(r.gun.ammo, 2)
  assert.equal(r.fire(), false)
  r.tick(0.3)
  r.fire()
  r.switch()
  r.tick(0.3)
  assert.equal(r.gun.ammo, 5)
  r.startReload()
  r.tick(2)
  assert.equal(r.gun.ammo, 6)
  assert.equal(r.weapons[1].ammo, 1)
})
test('3+1 evolves one gun, prevents overflow and reaches final stage', () => {
  const r = new Run([0, 2], fresh())
  for (let i = 0; i < 3; i++) assert.ok(r.grant(0))
  assert.ok(r.gun.evolved)
  assert.equal(r.grant(0), false)
  assert.ok(r.grant(1))
  assert.equal(r.stage, 4)
  assert.equal(r.grant(1), false)
})
test('2+2 reaches final stage without cross-weapon evolution', () => {
  const r = new Run([1, 2], fresh())
  for (const i of [1, 0, 1, 0]) assert.ok(r.grant(i))
  assert.equal(r.stage, 4)
  assert.ok(r.weapons.every((w) => !w.evolved && w.slots.length === 2))
})
test('Settlement is idempotent, attributes persist and guns reset', () => {
  const p = fresh(),
    r = new Run([0, 1], p)
  r.grant(1)
  r.xp = 237
  assert.ok(r.settle())
  assert.ok(!r.settle())
  p.assigned[0]++
  const next = new Run([1, 0], readProfile(JSON.stringify(p)))
  assert.equal(next.profile.xp, 237)
  assert.equal(points(next.profile), 1)
  assert.equal(next.hp, 110)
  assert.equal(next.xp, 0)
  assert.ok(next.weapons.every((w) => w.slots.length === 0))
  p.xp = 10000
  assert.equal(level(p), 50)
  assert.deepEqual(readProfile('{broken'), fresh())
})
