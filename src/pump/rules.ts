export type Part = 'sac' | 'shell' | 'person'
export type Tool = 'revolver' | 'pulse'
export const CHARGE = 1.2
export type Supply = 'resonance' | 'magnum' | undefined
export const chargeTime = (supply: Supply) => (supply === 'resonance' ? 0.8 : CHARGE)
export const beamDuration = 4
// A full charge is held until release. A second click cannot extend a discharge.
export class ResonanceCycle {
  phase: 'idle' | 'charging' | 'ready' | 'emitting' = 'idle'
  energy = 0
  remaining = 0
  get active() {
    return this.phase !== 'idle'
  }
  get firing() {
    return this.phase === 'emitting'
  }
  get ready() {
    return this.phase === 'ready'
  }
  release() {
    if (this.ready) {
      this.phase = 'emitting'
      this.remaining = beamDuration
    } else if (!this.firing) this.cancel()
  }
  start() {
    if (!this.active) this.phase = 'charging'
  }
  cancel() {
    this.phase = 'idle'
    this.energy = this.remaining = 0
  }
  advance(dt: number, windup: number) {
    if (this.phase === 'charging') {
      this.energy += dt / windup
      if (this.energy >= 1 - 1e-8) {
        this.energy = 1
        this.phase = 'ready'
      }
    }
    if (!this.firing) return 0
    const slice = Math.min(this.remaining, dt)
    this.remaining -= slice
    this.energy = this.remaining / beamDuration
    if (this.remaining < 1e-8) this.cancel()
    return slice
  }
}
export const linkRadius = 5
export class Uplink {
  elapsed = 0
  sent = 0
  readonly duration: number
  constructor(saved: number) {
    // Survivors provide access codes, shortening the exposed tail of the upload.
    this.duration = 21 - 2 * saved
  }
  get complete() {
    return this.elapsed >= this.duration
  }
  step(dt: number, distance: number) {
    if (distance > linkRadius || this.complete) return false
    this.elapsed = Math.min(this.duration, this.elapsed + dt)
    if (this.sent < 4 && this.elapsed >= [0, 3.4, 7.9, 10.25][this.sent]) {
      this.sent++
      return true
    }
    return false
  }
}
export type Infestation = 'bound' | 'feeding' | 'empty' | 'fused'

export class Encounter {
  phase: 'bound' | 'feeding' | 'fused' | 'exposed' | 'loose' | 'dead'
  // Only workers alive on arrival count towards the rescue total.
  outcome: 'waiting' | 'falling' | 'saved' | 'lost' | 'empty' | 'remnant'
  // The order matches the two shoulders, wrist and thigh on the worker rig.
  readonly bonds = [0, 0, 0, 0]
  get separable() {
    return this.phase === 'exposed' || this.phase === 'feeding'
  }
  get remaining() {
    return this.bonds.filter((v) => v < 1).length
  }
  get restored() {
    return this.bonds.reduce((sum, v) => sum + v, 0) / this.bonds.length
  }
  resonate(index: number, amount: number) {
    if (!this.separable || !Number.isInteger(index) || !(this.bonds[index] < 1) || !(amount > 0)) return false
    this.bonds[index] = Math.min(1, this.bonds[index] + amount)
    return this.bonds[index] === 1
  }
  land() {
    if (this.outcome !== 'falling') return false
    this.outcome = 'saved'
    return true
  }
  hp: number
  sac: number
  warned = false
  elapsed = 0
  constructor(
    readonly initial: Infestation,
    public tutorial = false,
    public windowSeconds = 14
  ) {
    this.phase = initial === 'empty' ? 'loose' : initial
    this.outcome = initial === 'empty' ? 'empty' : initial === 'fused' ? 'remnant' : 'waiting'
    this.hp = this.occupied ? 6 : 4
    this.sac = initial === 'bound' ? (tutorial ? 1 : 2) : 0
  }
  get absorption() {
    return this.phase === 'fused' ? 1 : this.elapsed / this.windowSeconds
  }
  digest(dt: number) {
    if (this.phase !== 'feeding') return false
    this.elapsed = Math.min(this.windowSeconds, this.elapsed + dt)
    if (this.elapsed < this.windowSeconds) return false
    this.phase = 'fused'
    this.outcome = 'lost'
    this.hp = Math.min(this.hp, 4)
    return true
  }
  // Interrupting a meal tears the immature parasite apart when the worker pulls free.
  detach() {
    if (this.initial !== 'feeding' || this.outcome !== 'saved' || !this.alive) return false
    this.hp = 0
    this.phase = 'dead'
    return true
  }
  get occupied() {
    return this.outcome === 'waiting'
  }
  get alive() {
    return this.phase !== 'dead'
  }
  hit(tool: Tool, part: Part, charge = 1, supply?: Supply, pulseDamage = 4) {
    if (!this.alive || this.outcome === 'falling' || (tool === 'pulse' && charge < 1)) return 'miss'
    if (this.phase === 'fused' && tool === 'pulse') return 'resist'
    if (tool === 'revolver' && part === 'sac' && this.phase === 'bound') {
      this.sac = Math.max(0, this.sac - (supply === 'magnum' ? 2 : 1))
      if (this.sac > 0) return 'crack'
      this.phase = 'exposed'
      return 'open'
    }
    if (this.occupied) {
      if (tool === 'pulse' && this.separable) {
        if (this.remaining || part !== 'person') return 'miss'
        this.outcome = 'falling'
        this.phase = 'loose'
        this.hp = Math.min(this.hp, 4)
        return 'save'
      }
      // No fatal first mistake. The training host always rejects an unsafe pulse.
      if (tool === 'pulse' || part === 'person') {
        if (!this.warned || (this.tutorial && tool === 'pulse')) {
          this.warned = true
          return 'warning'
        }
        this.phase = 'loose'
        this.outcome = 'lost'
        this.hp = 3
        return 'loss'
      }
    }
    this.hp -= tool === 'pulse' ? pulseDamage : supply === 'magnum' ? 2 : 1
    if (this.hp <= 0) {
      this.phase = 'dead'
      if (this.occupied) {
        this.outcome = 'lost'
        return 'loss'
      }
      return 'kill'
    }
    return 'hurt'
  }
}
export const crewSize = 4
export const sequence = (saved: number) => (saved === crewSize ? '众声' : saved > 0 ? '回声' : '静默')

export class Interlock {
  selected: number | undefined
  constructor(readonly occupiedBay: number) {}
  get correct() {
    return this.selected === this.occupiedBay
  }
  release(bay: number) {
    if (this.selected !== undefined || (bay !== 0 && bay !== 1)) return []
    this.selected = bay
    return this.correct ? [bay] : [bay, this.occupiedBay]
  }
}

export function lesson(e: Encounter, pulse: boolean, active = false) {
  if (!e.occupied) return ''
  if (e.phase === 'bound') return pulse ? '按 Q 切回左轮，先打肩囊' : '壳里有人，瞄准发亮的肩囊'
  if (!pulse) return '按 Q 切至救赎枪，别再开火'
  return (active ? '逐处震开缠绕　' : '按住左键蓄力，逐处震开　') + e.remaining + ' 处'
}
