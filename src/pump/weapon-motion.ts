import { Vector3 as V, Quaternion as Q } from '@babylonjs/core/Maths/math.vector.js'
import { poseCurve } from './pose-curve.ts'
import { reloadMotion } from './reload-motion.ts'
// Offsets in the first-person camera, in metres and radians. These affect
// only the hands. The shot still uses the player's camera ray.
export type Handling = {
  yaw: number
  pitch: number
  strafe: number
  danger: boolean
  dodging: boolean
  doubleDrum?: boolean
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
function smooth(t: number) {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}

// The initial load is caught by the shoulder, followed by a smaller correction.
// Measured from the rising edge of a beam, never from the damage ticks.
const impulse = poseCurve([
  [0, 0],
  [0.064, 1],
  [0.167, -0.21],
  [0.277, 0.092],
  [0.426, 0]
])

export class WeaponMotion {
  private draw = 0
  private speed = 0
  private emitting = false
  private firedAt = -10
  private clock = -1
  private heading = 0
  private elevation = 0
  private until = -1
  private raised = 0
  private brace = 0
  private tension = 0
  private cant = 0
  private trigger = 0
  private thrust = 0
  private tuck = 0
  private walk = 0
  private side = 0
  private cycle = 0

  sample(
    time: number,
    input: Handling,
    moving: number,
    aim: number,
    loading: number,
    age: number,
    resonance?: { charge: number; emitting: boolean }
  ) {
    const cycle = reloadMotion(resonance ? 1 : 1 - loading)
    const reload = cycle.hold
    if (reload > 0) {
      // The keyed point is the right wrist. Rotate around that contact,
      // not the middle of the drum.
      const { pitch, yaw, roll } = cycle.gun
      const offset = new V(0.026, -0.098, -0.1335).applyRotationQuaternion(
        Q.RotationYawPitchRoll(yaw, pitch, roll)
      )
      cycle.gun.x -= offset.x
      cycle.gun.y -= offset.y
      cycle.gun.z -= offset.z
    }
    const first = this.clock < 0 || time < this.clock || time - this.clock > 0.25
    const dt = first ? 0 : time - this.clock
    this.clock = time
    const follow = (value: number, target: number, rate: number) =>
      first ? target : mix(value, target, 1 - Math.exp(-dt * rate))
    // Keep the weapon presented briefly when the target leaves view.
    // Looking across a pair of enemies should not pump the arms up and down.
    if (first) this.until = -1
    const active = !!resonance && (resonance.emitting || resonance.charge > 0)
    if (input.danger || aim > 0.08 || active) this.until = time + 0.48
    const ready = time < this.until || (!resonance && age < 1.04)
    this.raised = follow(this.raised, +ready, ready ? 14 : 5.6)
    this.tuck = follow(this.tuck, +input.dodging, input.dodging ? 19 : 10)
    this.walk = follow(this.walk, moving, 10)
    this.side = follow(this.side, input.strafe, 9)
    this.cycle += (dt * this.walk * Math.PI) / 0.46
    // The hands trail the camera slightly, with a hard limit on a fast turn.
    const relative = this.heading - input.yaw
    this.heading = follow(input.yaw + Math.atan2(Math.sin(relative), Math.cos(relative)), input.yaw, 14)
    this.elevation = follow(this.elevation, input.pitch, 14)
    const pan = Math.tanh((this.heading - input.yaw) * 4)
    const tilt = Math.tanh((this.elevation - input.pitch) * 6)
    const sight = smooth(aim)
    const dash = this.tuck * (1 - sight)
    const high = smooth(this.raised) * (1 - dash)
    const relax = 1 - high
    const sway = (1 - sight) * (1 - reload)
    const breathe = Math.sin(time * 1.91)
    const step = Math.sin(this.cycle)
    const swing = this.walk * (1 - 0.52 * high)
    // The gauge must remain below the reticle even at full focus. Keep
    // the brace through the whole beam, independent of residual cell energy.
    const beam = !!resonance?.emitting
    const charge = resonance?.charge ?? 0
    if (first || !resonance) this.firedAt = -10
    else if (beam && !this.emitting) this.firedAt = time
    this.emitting = beam
    // The sliding grip leads the wrist on the pull. On release its return
    // spring moves even if the player lets go before reaching full charge.
    const target = beam ? 0.11 : smooth((charge - 0.026) / 0.69)
    if (first || !resonance) {
      this.draw = target
      this.speed = 0
    } else {
      // Exact critically damped spring step for a fixed target over dt.
      const rate = beam ? 28 : 19
      const offset = this.draw - target
      const decay = Math.exp(-rate * dt)
      const v = this.speed + rate * offset
      this.draw = target + (offset + v * dt) * decay
      this.speed = (this.speed - rate * v * dt) * decay
    }
    // Cant is driven only on the pull. Decaying tension must not play
    // that gesture backwards when the beam expires.
    const raisedLoad = smooth((charge - 0.11) / 0.83)
    this.cant = follow(this.cant, beam ? 0 : Math.sin(Math.PI * raisedLoad), 11)
    this.trigger = follow(this.trigger, beam ? 0 : smooth(charge * 8), 27)
    this.tension = follow(this.tension, beam ? 1 : raisedLoad, beam ? 15 : 10)
    this.thrust = follow(this.thrust, +beam, beam ? 10 : 7)
    if (resonance) {
      const load = this.tension
      const drive = this.thrust
      const hit = impulse(time - this.firedAt)[0]
      const free = (1 - sight) * (1 - 0.64 * load)
      const set = high + (1 - high) * sight
      const pull = this.cant * (1 - 0.65 * sight)
      const adjust = drive * (1 - 0.61 * sight) * Math.sin(time * 3.93 + 0.53 * breathe)
      const draw = this.draw
      const effort = Math.min(1, 0.53 * draw + 0.43 * load + 0.34 * drive)
      const curl = draw - load + drive * 0.89
      return {
        cycle,
        draw,
        effort,
        trigger: this.trigger,
        x:
          mix(0.099 - 0.015 * high - 0.022 * load - 0.027 * dash, 0.045, sight) +
          0.012 * pull -
          0.009 * curl -
          0.005 * hit +
          free * (0.01 * pan - 0.008 * this.side + 0.007 * step * swing + 0.0018 * breathe),
        y:
          -0.184 +
          0.046 * set +
          0.008 * load +
          0.004 * sight -
          0.016 * dash -
          0.012 * pull +
          0.008 * hit +
          0.003 * drive +
          0.0015 * adjust +
          free *
            (0.003 * Math.sin(time * 1.91 - 0.6) -
              0.008 * tilt -
              0.009 * swing * Math.sin(this.cycle * 2 - 0.65)),
        z:
          0.493 +
          0.026 * set -
          0.038 * load +
          0.043 * drive +
          0.0047 * adjust -
          0.027 * dash -
          0.043 * hit -
          0.014 * curl -
          0.008 * swing * free,
        yaw:
          mix(-0.231 + 0.056 * high + 0.034 * load - 0.16 * dash, -0.132, sight) -
          0.043 * pull +
          0.023 * hit +
          free * (0.036 * pan + 0.014 * step * swing),
        pitch:
          0.114 -
          0.207 * set -
          0.011 * load +
          0.075 * dash -
          0.056 * hit +
          0.046 * pull +
          free * (0.025 * tilt + 0.012 * swing * Math.cos(this.cycle * 2) + 0.004 * breathe),
        roll:
          (-0.147 + 0.083 * high + 0.044 * load - 0.193 * dash) * (1 - sight) -
          0.167 * pull +
          0.069 * hit +
          0.013 * adjust +
          0.042 * curl +
          free * (0.051 * pan + 0.04 * this.side + 0.021 * step * swing + 0.009 * breathe)
      }
    }
    // A second shot refreshes the hold without restarting the arm extension.
    this.brace = follow(this.brace, 1 - smooth((age - 0.33) / 0.42), 25)
    // Low carry, two-handed presentation, then the sight line. Both hands
    // and the cylinder loader use this same frame, including during a roll.
    const x = 0.077 - 0.026 * high - 0.022 * dash - 0.014 * this.brace
    const y = -0.163 + 0.047 * high - 0.022 * dash + 0.014 * this.brace
    const z = 0.476 + 0.046 * high - 0.035 * dash
    return {
      cycle,
      draw: 0,
      effort: 0,
      trigger: 0,
      x:
        mix(x * (1 - sight), cycle.gun.x, reload) +
        sway * (0.012 * pan - 0.009 * this.side + 0.009 * swing * step + 0.0018 * breathe),
      y:
        mix(mix(y, -0.0542, sight), cycle.gun.y, reload) +
        sway *
          (0.003 * Math.sin(time * 1.91 - 0.79) -
            0.009 * tilt -
            0.009 * swing * Math.sin(this.cycle * 2 - 0.65)),
      z: mix(mix(z, 0.52, sight), cycle.gun.z, reload) - sway * (0.011 * swing + 0.006 * Math.abs(pan)),
      yaw:
        mix(
          (-0.102 - 0.09 * relax - 0.204 * dash + 0.028 * this.brace) * (1 - sight),
          cycle.gun.yaw,
          reload
        ) +
        sway * (0.041 * pan + 0.012 * step * swing),
      pitch:
        mix((-0.061 + 0.21 * relax + 0.059 * dash) * (1 - sight), cycle.gun.pitch, reload) +
        sway * (0.034 * tilt + 0.012 * swing * Math.cos(this.cycle * 2) + 0.004 * breathe),
      roll:
        mix((-0.048 - 0.136 * relax - 0.202 * dash) * (1 - sight), cycle.gun.roll, reload) +
        sway * (0.052 * pan + 0.051 * this.side + 0.022 * step * swing + 0.009 * breathe)
    }
  }
}
