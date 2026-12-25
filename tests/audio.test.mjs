import test from 'node:test'
import assert from 'node:assert/strict'
import bank from '../art/station/audio/bank.json' with { type: 'json' }
import { AudioBus } from '../src/pump/audio.ts'

function setup(t) {
  const started = [],
    pans = []
  const unit = () => ({
    connect(target) {
      return target
    },
    disconnect() {},
    gain: { setTargetAtTime() {} }
  })
  class FakeContext {
    currentTime = 0
    sampleRate = 48000
    createGain = unit
    createConvolver = unit
    createDynamicsCompressor() {
      return { ...unit(), threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }
    }
    createStereoPanner() {
      const p = {
        ...unit(),
        pan: {
          value: 0,
          setTargetAtTime(v) {
            this.value = v
          }
        }
      }
      pans.push(p.pan)
      return p
    }
    createBufferSource() {
      return {
        ...unit(),
        playbackRate: { value: 1 },
        start(at) {
          this.at = at
          started.push(this)
        },
        stop(at) {
          this.until = at
        }
      }
    }
    createBuffer(count, size, rate) {
      const channels = Array.from({ length: count }, () => new Float32Array(size))
      return {
        duration: size / rate,
        getChannelData(i) {
          return channels[i]
        }
      }
    }
  }
  globalThis.AudioContext = FakeContext
  globalThis.window = globalThis
  t.after(() => {
    delete globalThis.window
    delete globalThis.AudioContext
  })
  const bus = new AudioBus()
  bus.start()
  return { bus, started, pans, clock: bus.ctx }
}

test('pump starts silently, plays finite samples and cancels on mute', (t) => {
  const { bus, started } = setup(t)
  bus.start()
  assert.equal(started.length, 0)
  for (const cue of Object.keys(bank.cues)) {
    bus.play(cue)
    const sound = started.at(-1)
    assert.ok(
      !sound.loop &&
        sound.buffer.duration > 0 &&
        sound.buffer.duration < (cue === 'vent' || cue === 'intake' ? 14 : 3),
      cue
    )
    assert.ok(
      sound.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.04),
      cue
    )
  }
  assert.equal(started.length, Object.keys(bank.cues).length)
  bus.toggle()
  assert.ok(started.every((s) => s.until < 0.05))
  bus.play('shot')
  assert.equal(started.length, Object.keys(bank.cues).length)
  bus.toggle()
  bus.play('shot')
  assert.equal(started.length, Object.keys(bank.cues).length + 1)
})

test('successive shots vary, hit follows shot and spatial cues follow the listener', (t) => {
  const { bus, started, pans } = setup(t)
  bus.play('shot')
  bus.play('shot')
  assert.notEqual(started[0].buffer, started[1].buffer)
  bus.play('plate', { x: 4, z: 1 })
  assert.ok(started[2].at > started[1].at && started[2].at < 0.12)
  assert.ok(pans[2].value > 0.5)
  bus.listen({ x: 0, z: 0 }, Math.PI)
  bus.play('struggle', { x: 4, z: 1 })
  assert.ok(pans[3].value < -0.5)
  bus.play('charge')
  bus.stop('charge')
  assert.ok(started[4].until < 0.05)
  assert.equal(started[3].until, undefined)
})

test('station starts once, follows turns and stops on mute or pause', (t) => {
  const { bus, started, pans, clock } = setup(t)
  bus.station(0.016, 0)
  assert.ok(pans[0].value < 0 && pans[1].value > 0)
  clock.currentTime = 0.06
  bus.listen({ x: 0, z: 0 }, Math.PI)
  bus.station(0.016, 1)
  assert.equal(started.length, 2)
  assert.ok(started.every((s) => s.loop))
  assert.ok(pans[0].value > 0 && pans[1].value < 0)
  bus.toggle()
  bus.station(0.016, 1)
  assert.ok(started.every((s) => s.until < clock.currentTime + 0.05))
  assert.equal(started.length, 2)
  bus.toggle()
  bus.station(0.016, 1)
  assert.equal(started.length, 4)
  bus.stop()
  assert.ok(started.every((s) => s.until < clock.currentTime + 0.05))
})
test('consecutive distress signals vary and can stop when the shell opens', (t) => {
  const { bus, started } = setup(t)
  const shell = { x: 1, z: 5 }
  bus.play('struggle', shell)
  bus.play('struggle', shell)
  assert.notEqual(started[0].buffer, started[1].buffer)
  bus.stop('struggle', shell)
  assert.ok(started.every((s) => s.until < 0.05))
})

test('silence only the creature that was hit', (t) => {
  const { bus, started } = setup(t)
  const first = { x: 1, z: 3 },
    second = { x: 2, z: 9 }
  bus.play('breath', first)
  bus.play('breath', second)
  bus.stop('breath', first)
  assert.ok(started[0].until < 0.05)
  assert.equal(started[1].until, undefined)
})
