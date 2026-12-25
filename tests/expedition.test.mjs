import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Expedition,
  rooms,
  network,
  profileOf,
  points,
  learn,
  fresh,
  relics
} from '../src/pump/expedition.ts'

function start(seed = 0) {
  return new Expedition(fresh().levels, { seed, cleared: [], parts: 0, items: [] })
}
test('All eight F1 layouts have connected rooms, distinct coordinates and a route to the well', () => {
  const layouts = new Set()
  for (let seed = 0; seed < 8; seed++) {
    const nodes = network(seed)
    layouts.add(JSON.stringify(nodes))
    assert.deepEqual(nodes.map((n) => n.room).sort(), Object.keys(rooms).sort())
    assert.equal(new Set(nodes.map((n) => n.x + ',' + n.y)).size, nodes.length)
    const visited = new Set()
    for (const n of nodes) {
      if (n.from) {
        assert.ok(visited.has(n.from))
        const parent = nodes.find((p) => p.room === n.from)
        assert.equal(Math.abs(n.x - parent.x) + Math.abs(n.y - parent.y), 1)
      } else assert.equal(n.room, 'pump')
      visited.add(n.room)
    }
    const r = start(seed)
    assert.equal(r.available('boss', 4), false)
    for (const id of ['pump', 'hall', 'ward', 'aid', 'radio', 'boss']) {
      assert.equal(r.available(id, 0), true)
      r.clear(id)
    }
    assert.equal(r.xp, 5)
  }
  assert.equal(layouts.size, 8)
})
test('Side rewards check access, rescue count, victory and price exactly once', () => {
  for (let seed = 0; seed < 32; seed++) {
    const r = start(seed)
    const take = (id, saved = 2, win = false) => r.take(id, r.offers[id][0], saved, win)
    assert.deepEqual(Object.values(r.offers).flat().sort(), Object.keys(relics).sort())
    assert.equal(take('cache'), false)
    r.clear('pump')
    r.clear('hall')
    assert.equal(take('cache'), true)
    assert.equal(take('cache'), false)
    assert.equal(take('nest'), false)
    assert.equal(take('nest', 2, true), true)
    assert.equal(take('nest', 2, true), false)
    assert.equal(r.state.parts, 3)
    assert.equal(take('shrine', 1), false)
    assert.equal(take('shrine'), true)
    r.state.parts = 2
    assert.equal(take('shop'), false)
    r.clear('ward', 1)
    assert.equal(r.clear('ward', 1), false)
    assert.equal(take('shop'), true)
    assert.equal(r.state.parts, 0)
    assert.equal(r.state.items.length, 4)
  }
})
test('Checkpoint retries reproduce the original offers and isolate inventory', () => {
  const r = start(165)
  r.clear('pump', 1)
  r.clear('hall', 2)
  r.take('cache', r.offers.cache[0], 2, false)
  const copy = new Expedition(fresh().levels, r.state)
  assert.deepEqual(copy.offers, r.offers)
  copy.take('nest', r.offers.nest[0], 2, true)
  assert.equal(copy.state.items.length, 2)
  assert.equal(r.state.items.length, 1)
  assert.equal(r.state.parts, 3)
  assert.equal(r.cleared('nest'), false)
})
test('HQ training only spends earned points, caps levels, and survives invalid local saves', () => {
  const p = fresh()
  assert.equal(learn(p, 'focus'), false)
  p.xp = 20
  for (let i = 0; i < 3; i++) assert.equal(learn(p, 'sync'), true)
  assert.equal(learn(p, 'sync'), false)
  learn(p, 'vitality')
  learn(p, 'focus')
  assert.equal(points(p), 0)
  assert.deepEqual(profileOf(JSON.stringify(p)), p)
  assert.deepEqual(profileOf('{?'), fresh())
  const bad = profileOf('{"xp":4,"levels":{"vitality":1,"focus":1,"sync":1}}')
  assert.equal(points(bad), 0)
  const r = new Expedition(p.levels)
  assert.equal(r.cooldown, 8)
  assert.equal(r.maxHP, 110)
  assert.equal(r.chargeFactor, 0.92)
  assert.equal(r.rounds, 6)
})
