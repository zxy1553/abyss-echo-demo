import { resonance } from './resonance'
import { Instruments } from './instruments'
import { Expedition, type Room, type Site, type Relic, type Profile, type RunState } from './expedition'
import { well } from './well'
import { drawMini } from './chart'
import { Opening } from './opening'
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import { isolationWard, bays, bayFront, bayGate, corridorGate, wardWalls } from './ward'
import { Interlock, lesson } from './rules'
import { Ray } from '@babylonjs/core/Culling/ray'
import { Engine, Scene, V, FreeCamera, hex, pi, node, rod, paint, Mesh, ball, Node } from '../graphics'
import { width, depth } from '../world'
import { surface, move, sphere } from '../physics'
import { station, stations, walls } from './station'
import { surfaces, halo } from './material'
import { arms } from './hands'
import { latchPhase, reloadDuration } from './reload-motion'
import { leadPlant, launchPivot, lastBond, prepare } from './worker-motion'
import { exitPath, exitTarget, workerRadius, clearRun } from './evacuation'
import { catchDistance, driveDistance, runningStep, secondStep } from './worker-run'
import { recoveryClock } from './worker-dynamics'
import { miner, ease, standing, separation, suitScale, fallTravel } from './creature'
import { grafts } from './grafts'
import { carapace } from './shell'
import {
  Encounter,
  ResonanceCycle,
  chargeTime,
  type Infestation,
  type Part,
  type Supply,
  Uplink,
  linkRadius
} from './rules'
import { gateBlock, threshold } from './lockgate'
import { AudioBus } from './audio'

const el = (id: string) => document.getElementById(id)!
const flat = (v: V) => new V(v.x, 0, v.z)
const dist = (a: V, b: V) => flat(a.subtract(b)).length()
const limit = (x: number) => Math.min(1, Math.max(0, x))
const approach = (a: number, b: number, s: number) => a + (b - a) * limit(s)
export type Checkpoint = {
  run: RunState
  supply: Supply
  first: boolean
  second: boolean
  seconds: number
  health: number
  bay: number
}
enum Stage {
  Pump,
  Gate,
  Hall,
  Lift,
  Inspect,
  Release,
  Corridor,
  Rescue,
  Radio,
  Defense,
  Nest,
  Boss,
  Dispatch
}
const zones = [
  '失联泵站',
  '失联泵站',
  '进水机厅',
  '进水机厅',
  '隔离病区',
  '隔离病区',
  '隔离病区',
  '急救区',
  '急救区',
  '电台防守',
  '孵化池',
  '沉钟井',
  '转运平台'
]
const zoneIds = [1, 1, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7, 8]
type Actor = {
  model: ReturnType<typeof carapace>
  worker?: ReturnType<typeof miner>
  rule: Encounter
  pos: V
  scale: number
  skimmer: boolean
  active: boolean
  open: number
  cycle: number
  wait: number
  flinch: number
  attacked: boolean
  freeing: number
  restraints?: ReturnType<typeof grafts>
  escape: number
  exitYaw: number
  refuge: V
  escapePath: V[]
  dead: number
  yaw: number
  stun: number
  emerge: number
  signalIn: number
  signalTime: number
  breath: number
  stride: number
  gait: number
  retreat: number
  runDistance: number
  bank: number
  gazeTurn: number
  foot: number
  voiceCooldown: number
}
type Hit = { actor: Actor; part: Part; t: number }
export class Mission {
  world: Scene
  view: FreeCamera
  hands: ReturnType<typeof arms>
  private skin: ReturnType<typeof surfaces>
  private wheels: Node[]
  private fan: Node
  private fxRoot: Node
  private fx: { m: Mesh; life: number; v?: V }[] = []
  private abort = new AbortController()
  private keys = new Set<string>()
  private warmup = 0
  private heardReport = false
  private opening?: Opening
  private t = 0
  private prev = 0
  private pitch = 0
  private yaw = 0
  private aiming = false
  private aim = 0
  private focus = 0
  private kick = 0
  private readonly cell = new ResonanceCycle()
  private cd = 0
  private reload = 0
  private swap = 0
  private step = 0
  private hit = 0
  private pain = 0
  private immune = 0
  private dash = 0
  private dashTime = 0
  private dashDir = V.Zero()
  private messageTime = 0
  private tipTime = 0
  private tap = 0
  readonly run: Expedition
  private arena: ReturnType<typeof well>
  private swarm: Actor[] = []
  private crown!: Actor
  private guard!: Actor
  private molt: 'whole' | 'armored' | 'broken' = 'whole'
  private callCooldown = 0
  private readonly instruments = new Instruments()
  private beam: ReturnType<typeof resonance>
  private beamEnd = V.Zero()
  private contact?: { actor: Actor; index: number; point: V }
  private struck?: Actor
  private warnedHost?: Actor
  private lastMap = ''
  private location: Room = 'pump'
  private wave: Stage = Stage.Pump
  private stationObjects: Scene['rootNodes']
  private ward: ReturnType<typeof isolationWard>
  private doors = [0, 0, 0]
  private bayActors: Actor[] = []
  private sentries: Actor[] = []
  private patient!: Actor
  private defenders: Actor[] = []
  checkpoint?: Checkpoint
  private escortsSent = false
  private transit = 0
  private highlight = Matrix.Identity()
  private corridor = new V(0, 1.6, bayFront)
  private crossing = new V(0, 1.6, 5.1)
  private lastCall = 0
  readonly interlock: Interlock
  get zone() {
    return zones[this.wave]
  }
  get seconds() {
    return Math.floor(this.t)
  }
  get onWard() {
    return this.wave >= Stage.Inspect && this.wave <= Stage.Defense
  }

  private valves = [0, 0]
  private gate: Node
  private gateTime = 0
  private blocks = [...walls, gateBlock]
  supply: Supply
  link?: Uplink
  private gateTarget = new V(0, 1.6, threshold + 0.9)
  private pointerError = false
  private locked = false
  private ending = false

  private objective = ''

  actors: Actor[] = []
  playing = false
  health = 100
  ammo = 6
  rescue = false
  charge = 0
  get pos() {
    return this.view.position
  }
  get saved() {
    return this.actors.filter((a) => a.rule.outcome === 'saved' && !a.freeing).length
  }
  get lost() {
    return this.actors.filter((a) => a.rule.outcome === 'lost').length
  }
  get threat() {
    return this.actors.find((a) => a.active && a.rule.alive)
  }
  get done() {
    return (this.wave === Stage.Lift || this.wave === Stage.Radio) && !this.threat
  }
  constructor(
    private engine: Engine,
    private audio: AudioBus,
    private pause: () => void,
    private finish: (won: boolean) => void,
    resume?: Checkpoint,
    opening = false,
    levels: Profile['levels'] = { vitality: 0, focus: 0, sync: 0 },
    private chart: () => void = () => {}
  ) {
    this.run = new Expedition({ ...levels }, resume?.run)
    this.health = this.run.maxHP
    this.interlock = new Interlock(resume?.bay ?? (Math.random() < 0.5 ? 0 : 1))
    this.resize()
    const s = (this.world = new Scene(engine))
    s.clearColor = hex('#07151b').toColor4()
    this.view = new FreeCamera('helmet', new V(0, 1.62, -8.16), s)
    this.view.minZ = 0.049
    this.view.maxZ = 65
    this.view.fov = 1.096
    const fixtures = station(s)
    this.stationObjects = s.rootNodes.filter((n) => n !== this.view)
    this.ward = isolationWard(s)
    this.arena = well(s)
    this.wheels = fixtures.wheels
    this.fan = fixtures.fan
    this.gate = fixtures.gate
    this.fxRoot = node(s)
    this.beam = resonance(this.fxRoot)
    this.spawn(0, -1.5, 'bound', { first: true })
    const side = Math.random() < 0.5 ? -1 : 1
    this.spawn(-side * 2.18, 10.2, 'empty', { skimmer: true })
    this.spawn(side * 2.18, 10.2, 'feeding')
    for (const [x, z] of [
      [-0.8, 5.15],
      [4.7, 7.9],
      [-5, 8.2],
      [0.7, 5.15]
    ])
      this.defenders.push(this.spawn(x * side, z, 'empty', { skimmer: Math.abs(x) > 4 }))
    this.bayActors = bays.map((b, i) =>
      this.spawn(b.x, -0.37, i === this.interlock.occupiedBay ? 'bound' : 'fused')
    )
    this.patient = this.spawn(-side * 2.15, 10.62, 'feeding', { windowSeconds: 10 })
    this.sentries = [
      this.spawn(side * 2.35, 9, 'fused'),
      this.spawn(side * 4.7, 6.45, 'empty', { skimmer: true })
    ]
    this.swarm = [
      this.spawn(-3.3, 2.6, 'empty', { skimmer: true }),
      this.spawn(4, 5.1, 'fused'),
      this.spawn(0, 9, 'empty')
    ]
    this.guard = this.spawn(side * 5, 5, 'empty', { skimmer: true })
    this.crown = this.spawn(0, 5.2, 'empty', { boss: true })
    this.crown.rule.hp = 20
    if (opening && !resume) {
      this.actors[0].model.root.setEnabled(false)
      this.opening = new Opening(this.view, carapace(s, false, 'crown'), audio, (p, t) =>
        this.skin.splash(p, t)
      )
    }
    this.skin = surfaces(s)
    this.skin.apply()
    this.skin.water()
    this.hands = arms(engine)
    this.listen(engine.getRenderingCanvas()!)
    this.radio('七号，收到生命信号。那名工人还活着！', 5.4)
    if (resume) {
      this.supply = resume.supply
      this.t = resume.seconds
      this.health = resume.health
      this.actors[0].rule.outcome = resume.first ? 'saved' : 'lost'
      this.actors[2].rule.outcome = resume.second ? 'saved' : 'lost'
      this.enterWard(true)
    }
    this.audio.listen(this.pos, this.yaw)
  }
  private spawn(
    x: number,
    z: number,
    kind: Infestation,
    { first = false, windowSeconds = 14, skimmer = false, boss = false } = {}
  ) {
    const rule = new Encounter(kind, first, windowSeconds),
      model = carapace(
        this.world,
        kind === 'bound',
        boss ? 'crown' : skimmer ? 'skimmer' : kind === 'fused' ? 'husk' : 'carrier'
      ),
      worker = kind !== 'empty' ? miner(this.world) : undefined
    model.jaw.setEnabled(kind === 'empty')
    const pos = model.root.position
    pos.set(x, 0, z)
    const scale = boss ? 1.24 : worker ? 0.84 : 0.73
    model.root.scaling.setAll(scale)
    if (skimmer) model.root.scaling.set(0.84, 0.47, 0.73)
    model.root.setEnabled(first)
    if (worker) {
      worker.root.parent = model.body
      worker.root.scaling.setAll(suitScale / scale)
      worker.root.position.set(0, 0.29, -0.42)
      worker.root.setEnabled(false)
    }
    this.actors.push({
      model,
      worker,
      rule,
      pos,
      scale,
      skimmer,
      active: first,
      emerge: 0,
      open: 0,
      cycle: 0,
      wait: first ? 0 : rule.occupied ? 2.78 : 0.32,
      flinch: 0,
      attacked: false,
      freeing: 0,
      restraints: worker ? grafts(model.body, rule) : undefined,
      refuge: new V(),
      escapePath: [],
      escape: 0,
      exitYaw: 0,
      dead: 0,
      yaw: 0,
      stun: 0,
      signalIn: kind === 'feeding' ? 0.05 : first ? 0.42 : 1.18,
      signalTime: 0,
      breath: first ? 1.29 : 0.21 + Math.random() * 0.66,
      stride: 0,
      gait: 0,
      retreat: 0,
      runDistance: 0,
      bank: 0,
      gazeTurn: 0,
      foot: 0.18,
      voiceCooldown: 0
    })
    return this.actors[this.actors.length - 1]
  }
  private wake(a: Actor) {
    a.active = true
    a.model.root.setEnabled(true)
    a.emerge = 0.83
    a.pos.y = -3.85
  }
  private resize() {
    const k = Math.min(devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight)
    this.engine.setSize(Math.floor(innerWidth * k), Math.floor(innerHeight * k))
  }
  private lock() {
    try {
      this.engine
        .getRenderingCanvas()!
        .requestPointerLock()
        ?.catch(() => (this.pointerError = true))
    } catch {
      this.pointerError = true
    }
  }
  private listen(canvas: HTMLCanvasElement) {
    const opts = { signal: this.abort.signal }
    window.addEventListener('resize', () => this.resize(), opts)
    document.addEventListener(
      'pointerlockchange',
      () => {
        const locked = document.pointerLockElement === canvas
        if (locked) this.pointerError = false
        if (!locked && this.locked && this.playing) this.pause()
        this.locked = locked
      },
      opts
    )
    document.addEventListener('pointerlockerror', () => (this.pointerError = true), opts)
    window.addEventListener(
      'blur',
      () => {
        if (this.playing) this.pause()
      },
      opts
    )
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!this.playing || this.opening || (!this.locked && !this.pointerError)) return
        const k = 0.00225 * (1 - this.aim * 0.43)
        this.yaw += e.movementX * k
        this.pitch = Math.max(-1.29, Math.min(1.29, this.pitch + e.movementY * k))
      },
      opts
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.playing) return
        if (!this.locked) this.lock()
        if (this.opening || this.transit > 0) return
        if (e.button === 2) this.aiming = true
        if (e.button === 0) {
          if (this.rescue && !this.cell.active && this.wave !== Stage.Inspect) {
            this.cell.start()
            this.audio.sustain()
          }
          if (!this.rescue) this.tap = 0.16
        }
      },
      opts
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 2) this.aiming = false
        if (e.button === 0 && this.cell.active && !this.cell.firing) {
          this.cell.release()
          if (this.cell.firing) this.audio.play('release')
          else {
            this.endStream()
            this.tip('蓄力不足 · 满蓄后松开左键', 1)
          }
        }
      },
      opts
    )
    canvas.addEventListener(
      'wheel',
      () => {
        if (this.playing) this.switch()
      },
      opts
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.playing) return
        if (e.code === 'Tab' || e.code === 'Escape') {
          e.preventDefault()
          this.pause()
          return
        }
        if (this.opening) {
          if (e.code === 'Space' && !e.repeat) {
            e.preventDefault()
            this.enterPump(false)
          }
          return
        }
        if (this.transit > 0) return
        if (e.code === 'KeyM' && !e.repeat) {
          this.chart()
          return
        }
        if (e.code === 'KeyF' && !e.repeat) {
          this.suppress()
          return
        }
        this.keys.add(e.code)
        if (e.repeat) return
        if (
          e.code === 'KeyQ' ||
          (e.code === 'Digit2' && !this.rescue) ||
          (e.code === 'Digit1' && this.rescue)
        )
          this.switch()
        if (e.code === 'KeyE') this.use()
        if (e.code === 'KeyR' && !this.rescue && this.ammo < this.run.rounds && !this.reload && !this.swap) {
          this.reload = reloadDuration
          this.audio.play('reload')
        }
        if (e.code.startsWith('Shift') && this.dash <= 0) {
          this.dash = this.run.has('tendon') ? 1.11 : 1.85
          this.dashTime = 0.17
          this.dashDir = this.walk()
          if (!this.dashDir.lengthSquared()) this.dashDir = flat(this.forward()).normalize()
          this.audio.play('splash')
        }
      },
      opts
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), opts)
  }
  switch() {
    if (this.opening || this.swap > 0 || this.transit > 0) return
    this.endStream()
    this.audio.stop('reload')
    this.tap = this.charge = this.reload = 0
    this.rescue = !this.rescue
    this.swap = 0.24
    this.audio.play('lock')
  }
  private enterPump(surface: boolean) {
    this.opening!.close()
    this.skin.splash(this.pos, -2)
    this.opening = undefined
    el('hud').hidden = false
    const first = this.actors[0]
    if (surface) this.wake(first)
    else first.model.root.setEnabled(true)
    this.audio.listen(this.pos, 0)
  }
  play() {
    this.audio.start()
    el('hud').hidden = !!this.opening
    el('prologue').hidden = !this.opening
    this.playing = true
    this.prev = performance.now()
    this.resize()
    this.lock()
  }
  stop() {
    el('prologue').hidden = true
    this.endStream()
    this.playing = this.locked = this.aiming = false
    this.tap = this.charge = 0
    this.audio.stop()
    this.keys.clear()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  dispose() {
    this.stop()
    this.abort.abort()
    this.hands.s.dispose()
    this.world.dispose()
  }
  private radio(text: string, time = 3.9) {
    el('line').textContent = text
    this.messageTime = time
  }
  private tip(text: string, time = 2.6) {
    el('tip').textContent = text
    this.tipTime = time
  }
  private forward() {
    const c = Math.cos(this.pitch)
    return new V(Math.sin(this.yaw) * c, -Math.sin(this.pitch), Math.cos(this.yaw) * c)
  }
  private walk() {
    const k = (s: string) => +this.keys.has('Key' + s),
      x = k('D') - k('A'),
      z = k('W') - k('S')
    return new V(
      x * Math.cos(this.yaw) + z * Math.sin(this.yaw),
      0,
      z * Math.cos(this.yaw) - x * Math.sin(this.yaw)
    ).normalize()
  }
  private threatInView() {
    const forward = this.forward()
    return this.actors.some((actor) => {
      if (!actor.active || !actor.rule.alive || actor.emerge > 0.41) return false
      const to = actor.pos.subtract(this.pos)
      to.y += (actor.skimmer ? 1.1 : 1.67) * actor.scale
      const distance = to.length()
      if (distance < 0.01) return true
      to.scaleInPlace(1 / distance)
      if (V.Dot(forward, to) < (distance < 3 ? 0.18 : 0.69)) return false
      return surface(this.pos, to, this.blocks).t >= distance - 0.25
    })
  }
  private target(dir: V, firing = false) {
    const wall = surface(this.pos, dir, this.blocks)
    const ray = firing ? new Ray(this.pos, dir, wall.t) : undefined
    let hit: Hit | undefined
    for (const a of this.actors) {
      if (!a.active || !a.rule.alive || a.emerge > 0.41) continue
      const transform = a.model.body.computeWorldMatrix(true)
      const local = (x: number, y: number, z: number) => V.TransformCoordinates(new V(x, y, z), transform)
      const check = (part: Part, center: V, r: number) => {
        const t = sphere(this.pos, dir, center, r * a.scale)
        if (t < wall.t && (!hit || t < hit.t)) hit = { actor: a, part, t }
      }
      if (a.skimmer) {
        check('shell', local(0, 1.51, -0.46), 0.96)
        for (const side of [-1, 1]) check('shell', local(side * 1.46, 1.08, -0.99), 0.61)
        continue
      }
      if (a.rule.phase === 'bound') {
        const sac = a.model.sac
        const center = V.TransformCoordinates(sac.position, transform)
        check('sac', center, 0.57 * sac.scaling.x)
      }
      if (a.rule.occupied && a.worker && a.open > 0.19) {
        const rig = a.worker.root.computeWorldMatrix(true)
        check('person', V.TransformCoordinates(a.worker.head, rig), 0.36)
        check('person', V.TransformCoordinates(a.worker.chest, rig), 0.42)
      }
      // The animated throat sits in front of the rear rigid mesh.
      if (a.rule.phase === 'loose') check('shell', local(0, 1.49, -0.58), 0.79)
      // Preserve aim forgiveness on the shoulder and hostage. Use the actual surface
      // for other bullet impacts, with a fallback inside the mouth and between plates.
      if (ray && hit?.actor !== a) {
        const t = a.model.armorDistance(ray)
        if (t < wall.t) {
          if (!hit || t < hit.t) hit = { actor: a, part: 'shell', t }
          continue
        }
      }
      // Pull the coarse center volume behind the exposed worker.
      check('shell', local(0, 1.47, a.rule.occupied && a.open > 0.19 ? 0.35 : 0), 1.104)
      check('shell', local(0, 2.305, 0), 0.823)
      for (const side of [-1, 1]) check('shell', local(side * (0.714 + 0.437 * a.open), 1.386, -0.11), 0.687)
    }
    return { hit, wall }
  }
  private burst(p: V, col: string, n: number) {
    for (let i = 0; i < n; i++) {
      const m = ball(
        this.fxRoot,
        paint(this.world, col, 0, 1),
        p.x,
        p.y,
        p.z,
        0.015 + Math.random() * 0.05,
        0.084,
        0.042,
        3
      )
      this.fx.push({
        m,
        life: 0.2 + Math.random() * 0.28,
        v: new V(Math.random() - 0.5, Math.random() - 0.12, Math.random() - 0.5).scale(5.3)
      })
    }
  }
  private impactGlow(p: V, color: string, width: number) {
    const m = halo(this.fxRoot, p.x, p.y, p.z, width, width, color, 0.91)
    this.fx.push({ m, life: 0.107 })
  }
  private endStream() {
    this.cell.cancel()
    this.charge = 0
    this.struck = undefined
    this.warnedHost = undefined
    this.audio.stop('charge')
    this.beam.hide()
    if (this.contact) this.contact.actor.restraints!.lit = -1
    this.contact = undefined
  }
  // Use ray distance to the same deforming knots we draw. An occluding
  // wall or another creature blocks the stream. No automatic chain to a distant knot.
  private aimKnot(dir: V, hit: Hit | undefined, wall: number) {
    let best: { actor: Actor; index: number; point: V } | undefined
    let score = Infinity
    for (const actor of this.actors) {
      if (!actor.active || !actor.rule.separable || actor.emerge > 0 || !actor.restraints) continue
      for (const [index, k] of actor.restraints.knots.entries()) {
        if (actor.rule.bonds[index] >= 1 || !k.root.isEnabled()) continue
        const point = k.root.computeWorldMatrix(true).getTranslation()
        const delta = point.subtract(this.pos)
        const depth = V.Dot(delta, dir)
        if (depth <= 0 || depth >= wall || (hit && hit.actor !== actor && hit.t < depth)) continue
        const offset = Math.sqrt(Math.max(0, delta.lengthSquared() - depth * depth))
        const locked = this.contact?.actor === actor && this.contact.index === index
        const radius = 0.18 + Math.min(0.105, depth * 0.014) + (locked ? 0.075 : 0)
        const rank = offset / radius + depth * 0.014
        if (offset <= radius && rank < score) {
          best = { actor, index, point }
          score = rank
        }
      }
    }
    return best
  }
  private stream(dt: number) {
    const dir = this.forward()
    const { hit, wall } = this.target(dir)
    const knot = this.aimKnot(dir, hit, wall.t)
    if (this.contact) this.contact.actor.restraints!.lit = -1
    this.contact = knot
    const duration = chargeTime(this.supply) * this.run.chargeFactor
    this.beamEnd = knot?.point ?? this.pos.add(dir.scale(Math.min(18, hit?.t ?? wall.t)))
    if (knot) {
      this.struck = undefined
      const { actor: a, index, point } = knot
      a.restraints!.lit = index
      // Only direct contact buys time against a feeding parasite.
      a.stun = Math.max(a.stun, 0.21)
      a.cycle = 0
      const snapped = a.rule.resonate(index, dt / (duration * 0.4))
      this.charge = a.rule.bonds[index]
      if (snapped) {
        this.burst(point, '#8af9db', 9)
        this.impactGlow(point, '#5fffe4', 0.55)
        this.audio.play('break', point)
        a.restraints!.lit = -1
        this.contact = undefined
        if (!a.rule.remaining) {
          this.endStream()
          this.resolveHit({ actor: a, part: 'person', t: V.Distance(this.pos, point) }, point, dir, true)
        }
      }
      return
    }
    const target = hit?.actor
    if (!target || target.rule.separable || target.rule.outcome === 'falling' || target === this.warnedHost) {
      this.charge = 0
      this.struck = undefined
      return
    }
    if (this.struck !== target) {
      this.struck = target
      this.charge = 0
    }
    if (this.cd > 0) return
    const continuous = target.rule.phase === 'loose' && target !== this.crown
    this.charge = limit(this.charge + dt / (duration * (continuous ? 0.25 : 1)))
    if (this.charge < 1) return
    if (target.rule.phase === 'bound') this.warnedHost = target
    this.fire(continuous)
    this.charge = 0
  }
  private fire(continuous = false) {
    const pulse = this.rescue
    if (this.transit > 0) return
    if (this.wave === Stage.Inspect || (this.wave === Stage.Release && !this.threat)) {
      this.tap = 0
      if (this.wave === Stage.Inspect) this.tip('隔离门锁闭，观察后靠近门按 E', 1.4)
      return
    }
    if (this.swap > 0 || this.cd > 0 || this.reload > 0) return
    this.tap = 0
    if (!pulse && !this.ammo) {
      this.audio.play('click')
      this.tip('R　换弹　　或　　Q　切至救赎枪')
      return
    }
    this.cd = pulse ? (continuous ? 0 : 0.27) : this.run.has('spur') ? 0.209 : 0.313
    this.kick = continuous ? 0.095 : 1
    if (!pulse) {
      this.ammo--
      this.hands.fire()
    }
    this.audio.listen(this.pos, this.yaw)
    if (!continuous) this.audio.play(pulse ? 'release' : 'shot')
    const dir = this.forward(),
      { hit, wall } = this.target(dir, true)
    const end = this.pos.add(dir.scale(hit?.t ?? wall.t)),
      col = pulse ? '#77fff0' : '#ffbd65'
    if (!hit) {
      if (pulse) this.burst(end, col, 5)
      else {
        const water = wall.axis === 'y' && dir.y < 0
        if (water) this.skin.splash(end, this.t)
        const normal = V.Zero()
        normal[wall.axis] = -Math.sign(dir[wall.axis])
        const pos = end.add(normal.scale(0.032))
        if (!water) this.impactGlow(pos, '#ffaa45', 0.77)
        for (let i = 0; i < (water ? 16 : 12); i++) {
          const speed = new V(Math.random() - 0.5, Math.random() - 0.46, Math.random() - 0.5).scale(
            water ? 3 : 7
          )
          speed[wall.axis] = normal[wall.axis] * (0.55 + Math.random() * (water ? 3.2 : 2.5))
          const tone = water ? (i % 2 ? '#62888e' : '#afc6be') : i % 3 ? '#ffac50' : '#fff2b0'
          const spark = rod(
            this.fxRoot,
            paint(this.world, tone, 0, 1),
            pos,
            pos.add(speed.scale(0.018 + 0.023 * Math.random())),
            water ? 0.026 : 0.004,
            0.013,
            5
          )
          this.fx.push({ m: spark, life: 0.13 + Math.random() * (water ? 0.33 : 0.18), v: speed })
        }
      }
      return
    }
    this.resolveHit(hit, end, dir, pulse, continuous)
  }
  private resolveHit(hit: Hit, end: V, dir: V, pulse: boolean, continuous = false) {
    const col = pulse ? '#77fff0' : '#ffbd65'
    const a = hit.actor,
      rule = a.rule
    if (a.freeing || rule.outcome === 'falling') {
      this.tip('正在分离，掩护工人', 1)
      return
    }
    a.flinch = 1
    if (a.emerge > 0) {
      a.emerge = 0
      a.pos.y = 0
    }
    if (a === this.crown && this.molt === 'armored') {
      a.model.strike(end, 0.52, pulse)
      this.audio.play(pulse ? 'rupture' : 'plate', end)
      if (pulse) {
        this.molt = 'broken'
        a.model.sac.setEnabled(false)
        a.stun = 2.2
        this.wake(this.guard)
        this.radio('它开始适应共振了！换左轮，注意侧面的援兵。')
      } else this.tip('冠甲挡住了子弹，救赎枪蓄满后松开破甲', 2.5)
      return
    }
    if (a === this.crown && this.molt === 'broken' && pulse) {
      a.model.strike(end, 0.62, true)
      this.audio.play('plate', end)
      this.tip('它已适应共振！用左轮消灭冠体', 2.3)
      return
    }
    const result = rule.hit(pulse ? 'pulse' : 'revolver', hit.part, 1, this.supply, continuous ? 1 : 4)
    if (result === 'miss') return
    if (a === this.crown && rule.hp <= 10 && this.molt === 'whole') {
      this.molt = 'armored'
      a.model.sac.setEnabled(true)
      this.audio.play('growl', a.pos)
      this.radio('它长出了新的甲壳。用你的救赎枪震碎它！', 5)
    }
    if (pulse && (result === 'save' || result === 'kill' || result === 'hurt') && this.run.has('echo'))
      this.ammo = this.run.rounds
    if (result === 'kill' && !pulse && this.run.has('marrow')) this.heal(12)
    if (result === 'save' || result === 'loss') this.ambush(a)
    this.tipTime = 0
    if (rule.phase !== 'bound' && a.signalTime > 0) {
      this.audio.stop('struggle', a.pos)
      a.signalTime = 0
    }
    if (!rule.alive || result === 'save' || result === 'open') {
      for (const sound of ['breath', 'snarl', 'growl', 'recoil'] as const) this.audio.stop(sound, a.pos)
      a.breath = result === 'save' ? 0.94 : 2.26
    }
    const weak = result === 'crack' || result === 'open'
    const power = !rule.alive ? 1.48 : weak ? 1.24 : result === 'save' ? 0.57 : 1
    a.model.strike(end, power, pulse)
    this.hit = 0.34
    const marker = el('marker')
    marker.dataset.kind = !rule.alive
      ? 'kill'
      : result === 'warning' || result === 'resist' || result === 'loss'
        ? 'warning'
        : weak
          ? 'weak'
          : pulse
            ? 'pulse'
            : 'shell'
    const origin = end.subtract(dir.scale(0.085))
    if (pulse) this.burst(origin, col, continuous ? 4 : 15)
    else if (weak || hit.part === 'shell') {
      const exposed = !rule.occupied && !weak
      const colors = weak ? ['#ffb337', '#a24414'] : exposed ? ['#a3391c', '#4d1212'] : ['#ffd293', '#492a27']
      const size = Math.min(1, 0.26 + hit.t * 0.132)
      this.impactGlow(origin, weak ? '#ff9225' : exposed ? '#b13313' : '#ffc584', size * (weak ? 1.58 : 1.18))
      // Fragments eject back out of the plate, so a close hit remains visible.
      for (let i = 0; i < (weak ? 26 : 18); i++) {
        const v = new V(Math.random() - 0.5, Math.random() - 0.34, Math.random() - 0.5).scale(8)
        v.subtractInPlace(dir.scale(V.Dot(dir, v) + 0.8 + Math.random() * 2.34))
        const spark = i < (weak ? 13 : exposed ? 3 : 8)
        v.scaleInPlace(0.51 + 0.49 * size)
        const length = (spark ? 0.057 : 0.014) * size * (0.65 + Math.random() * 0.65)
        const tip = origin.add(v.scale(length))
        const diameter = size * (spark ? 0.013 : 0.064) * (0.55 + Math.random() * 0.7)
        const chip = rod(
          this.fxRoot,
          paint(
            this.world,
            spark && !exposed && i % 3 === 0 ? '#fff2bc' : colors[spark ? 0 : 1],
            0,
            spark ? 1 : 0.58
          ),
          origin,
          tip,
          diameter * 0.33,
          diameter,
          4
        )
        this.fx.push({ m: chip, life: spark ? 0.14 + Math.random() * 0.12 : 0.29 + Math.random() * 0.18, v })
      }
    }
    switch (result) {
      case 'resist':
        a.stun = 1.1
        a.cycle = 0
        a.attacked = false
        this.audio.play('plate', end)
        this.tip('已完全融合 · 换左轮消灭', 2.6)
        break
      case 'warning':
        a.stun = 0.8
        this.tip(pulse ? '连接过深，先用左轮击破肩囊' : '工人还活着，避开身体！', 3)
        if (!rule.tutorial) this.radio(pulse ? '再强行分离，他会死。' : '停火！再打中人他就没命了。', 3)
        break
      case 'crack':
        a.model.crack()
        this.tip('外囊已裂，再打一枪')
        this.audio.play('break', end)
        break
      case 'open':
        a.model.sac.setEnabled(false)
        a.stun = rule.tutorial ? 4.4 : 1.58
        a.retreat = 0.48
        a.cycle = 0
        a.attacked = false
        this.audio.play('rupture', end)
        this.radio('找到橙色的缠绕点，逐个震开！')
        break
      case 'save':
        a.stun = 2.35
        a.retreat = 0
        a.freeing = lastBond
        a.breath = separation + 0.48
        a.cycle = 0
        a.attacked = false
        a.exitYaw = this.releaseHeading(a)
        this.radio('缠绕断了！', 0.86)
        break
      case 'loss':
        this.audio.play('growl', a.pos)
        this.radio('生命信号消失了。七号，继续执行任务。')
        a.model.jaw.setEnabled(true)
        a.model.sac.setEnabled(false)
        a.worker!.root.setEnabled(false)
        a.restraints!.update(a.worker!.root, a.worker!.anchors, 0, this.t)
        break
      case 'hurt':
        this.audio.play(rule.occupied ? 'plate' : 'flesh', end)
        if (a.voiceCooldown <= 0 && a.cycle === 0) {
          this.audio.stop('breath', a.pos)
          this.audio.play('recoil', a.pos)
          a.voiceCooldown = 1.08
          a.breath = 1.59
        }
        if (rule.occupied)
          this.tip(rule.phase === 'bound' ? '瞄准壳外鼓动的琥珀色囊泡' : '停止射击！切换救赎枪', 2)
        break
      case 'kill':
        this.audio.play('shatter', end)
        break
    }
    if (!rule.alive) {
      this.burst(origin, pulse ? '#83c6bd' : '#b44a26', 16)
      this.clearRoom()
    }
  }
  private clearRoom() {
    if (!this.threat && this.wave !== Stage.Defense) {
      this.heal(15)
      if (this.wave === Stage.Nest) {
        this.wave = Stage.Dispatch
        this.radio('孵化池安全了。按 M 回收组织。')
        this.chart()
        return
      }
      if (this.wave === Stage.Boss) {
        this.run.clear('boss')
        this.ending = true
        this.finish(true)
        return
      }
      if (this.wave === Stage.Pump) this.run.clear('pump', 1)
      if (this.wave === Stage.Pump)
        this.radio(
          this.lost
            ? '工人没能活下来。有人伸手、又没有肩囊时，直接用救赎枪。'
            : '只够给一条管线供压。A 加快共振，B 增强左轮。选一个开闸。',
          6
        )
      if (this.wave === Stage.Release) {
        this.run.clear('ward', 1)
        this.wave = Stage.Corridor
        this.audio.play('pipe', this.corridor)
        this.radio('中央闸已解锁。穿过通道，最后一名工人在急救区。', 5)
      } else if (this.wave === Stage.Rescue) {
        this.run.clear('aid', 1)
        this.wave = Stage.Radio
        this.radio('急救区已清空。去十字灯下的电台上传记录。', 5)
      } else if (this.wave === Stage.Hall) {
        this.run.clear('hall', 2)
        this.wave = Stage.Lift
        this.radio('北侧控制台接通了。按 M 选路线，先去器械库拿装备。', 6)
      }
    }
  }
  private ambush(a: Actor) {
    if (a !== this.patient || this.escortsSent) return
    this.escortsSent = true
    this.wake(this.sentries[1])
    this.sentries[1].wait = 1.3
  }
  get room(): Room {
    if (this.wave === Stage.Pump || this.wave === Stage.Gate) return 'pump'
    if (this.wave === Stage.Hall || this.wave === Stage.Lift) return 'hall'
    if (this.wave === Stage.Inspect || this.wave === Stage.Release) return 'ward'
    if (this.wave === Stage.Corridor) return 'ward'
    if (this.wave === Stage.Rescue) return 'aid'
    if (this.wave === Stage.Radio || this.wave === Stage.Defense) return 'radio'
    if (this.wave === Stage.Boss) return 'boss'
    return this.location
  }
  get routing() {
    return this.wave === Stage.Lift || this.wave === Stage.Dispatch
  }
  get needsLoot() {
    return this.nestWon && !this.run.cleared('nest')
  }
  get nestWon() {
    return this.wave === Stage.Dispatch && this.location === 'nest'
  }
  private heal(n: number) {
    this.health = Math.min(this.run.maxHP, this.health + n)
  }
  private suppress() {
    if (this.callCooldown > 0 || !this.threat) return
    this.callCooldown = this.run.cooldown
    if (this.run.has('link')) {
      this.heal(18)
      this.ammo = this.run.rounds
    }
    this.audio.play('release')
    let count = 0
    for (const a of this.actors) {
      if (!a.active || !a.rule.alive || a.freeing || dist(this.pos, a.pos) > 9) continue
      count++
      a.cycle = 0
      a.attacked = false
      a.stun = Math.max(a.stun, a === this.crown ? 1.4 : 3)
      a.flinch = 1
      const p = a.pos.add(new V(0, 1, 0))
      a.model.strike(p, 0.72, true)
      this.burst(p, '#60ebc9', 10)
    }
    this.tip(count ? '共生压制　·　' + count + ' 只' : '九米内没有可压制的目标', 1.7)
  }
  take(site: Site, item: Relic) {
    if (
      !this.routing ||
      (this.needsLoot && site !== 'nest') ||
      !this.run.take(site, item, this.saved, this.nestWon)
    )
      return false
    if (item === 'heart') this.heal(30)
    if (item === 'drum') this.ammo = this.run.rounds
    if (item === 'frost') this.patient.rule.windowSeconds += 6
    return true
  }
  travel(id: Room) {
    if (!this.routing || this.needsLoot || !this.run.available(id, this.saved)) return false
    if (id === 'ward') {
      this.transit = 1.36
      this.audio.play('pipe')
      this.tap = this.reload = 0
      return true
    }
    if (id !== 'boss' && id !== 'nest') return false
    this.hideRooms()
    this.location = id
    this.arena.root.setEnabled(true)
    this.arena.nests.setEnabled(id === 'nest')
    this.wave = id === 'nest' ? Stage.Nest : Stage.Boss
    this.pos.set(0, 1.62, -8)
    this.blocks = []
    this.aim =
      this.pitch =
      this.yaw =
      this.dash =
      this.dashTime =
      this.reload =
      this.charge =
      this.cd =
      this.swap =
      this.callCooldown =
        0
    this.ammo = this.run.rounds
    this.rescue = false
    if (id === 'nest') {
      for (const a of this.swarm) this.wake(a)
      this.radio('清掉孵化池里的三只。按 F 可以压制九米内的同类。')
    } else {
      this.wake(this.crown)
      this.radio('沉钟井里的是修格斯的变种，代号冠体。七号，你和它的组织完全一致。', 6)
    }
    return true
  }
  private use() {
    if (this.wave === Stage.Dispatch) {
      this.chart()
      return
    }
    if (this.link || this.transit > 0) return
    if (this.wave === Stage.Corridor || (this.wave === Stage.Release && !this.threat)) return
    if (this.wave === Stage.Inspect) {
      const bay = this.closestBay()
      if (dist(this.pos, bays[bay]) > 2.45) {
        this.tip('靠近要打开的隔离门，按 E')
        return
      }
      for (const i of this.interlock.release(bay)) this.doors[i] = 0.001
      this.wave = Stage.Release
      if (this.interlock.correct) {
        this.ward.quarantine.position.set(bays[1 - bay].x, 3.72, bayFront + 0.19)
        this.ward.quarantine.setEnabled(true)
      }

      this.audio.play('valve', bays[bay])
      this.radio(
        this.interlock.correct
          ? '融合体已封锁。这个还能救，先打肩囊。'
          : '放出了融合体！用左轮对付它，另一扇门里的人还活着。',
        5
      )
      return
    }
    if (this.threat) {
      this.tip('附近仍有活动的寄生体')
      return
    }
    const i = this.nearest()
    if (i < 0 || dist(this.pos, stations[i]) > 2.8) {
      this.tip(this.wave === Stage.Gate ? '穿过中间的闸门' : '靠近标记的位置再操作')
      return
    }
    if (i === 2 && this.wave === Stage.Lift) {
      this.chart()
      return
    }
    if (i === 2 && this.wave === Stage.Radio) {
      this.wave = Stage.Defense
      this.link = new Uplink(this.saved)
      this.audio.play('latch', stations[2])
      this.radio(
        '转身！留在电台五米内。' +
          (this.saved ? '工人提供了密钥，上传缩短 ' + this.saved * 2 + ' 秒。' : '守到上传完成。'),
        4.5
      )
      return
    }
    if (this.wave !== Stage.Pump) return
    this.valves[i] = 0.001
    this.supply = i === 0 ? 'resonance' : 'magnum'
    this.wave = Stage.Gate
    this.audio.play('valve', stations[i])
    this.audio.play('pipe', this.gateTarget, 0.75)
    this.radio((i === 0 ? '共振剥离加快。' : '左轮威力翻倍。') + '从两台泵之间穿过闸门。', 5)
  }
  private nearest() {
    if (this.threat || this.link || (this.wave !== Stage.Pump && !this.done)) return -1
    if (this.done) return 2
    return dist(this.pos, stations[0]) < dist(this.pos, stations[1]) ? 0 : 1
  }
  private closestBay() {
    return dist(this.pos, bays[0]) < dist(this.pos, bays[1]) ? 0 : 1
  }
  private hideRooms() {
    this.ward.root.setEnabled(false)
    this.arena.root.setEnabled(false)
    for (const n of this.stationObjects) n.setEnabled(false)
    for (const a of this.actors) {
      a.active = false
      a.model.root.setEnabled(false)
      a.worker?.root.setEnabled(false)
    }
    for (const f of this.fx) f.m.dispose()
    this.fx = []
  }
  private enterWard(retry = false) {
    this.hideRooms()
    this.ward.root.setEnabled(true)
    this.wave = Stage.Inspect
    this.pos.set(0, 1.62, -11.67)
    this.pitch = this.yaw = this.aim = this.dashTime = this.swap = this.cd = this.tipTime = this.kick = 0
    this.endStream()
    this.aiming = this.rescue = false
    this.dash = this.immune = this.pain = this.hit = this.focus = this.tap = this.charge = 0
    this.ammo = this.run.rounds
    if (this.run.has('frost')) this.patient.rule.windowSeconds = 16
    this.callCooldown = 0
    if (!retry) this.heal(30)
    this.checkpoint = {
      run: structuredClone(this.run.state),
      supply: this.supply,
      first: this.actors[0].rule.outcome === 'saved',
      second: this.actors[2].rule.outcome === 'saved',
      seconds: this.t,
      health: this.health,
      bay: this.interlock.occupiedBay
    }
    this.lastCall = this.t
    this.blocks = [...wardWalls, bayGate(0), bayGate(1), corridorGate]
    for (const a of this.bayActors) {
      a.model.root.setEnabled(true)
      a.model.jaw.setEnabled(false)
      a.model.sac.setEnabled(a.rule.phase === 'bound')
    }
    this.radio('两边都有人形。头灯熄灭、垂着头的已经融合。找还在求救的。', 6)
    this.tip(retry ? '已恢复病区检查点' : '已到检查点　·　生命和弹药已补给', 2.4)
    this.audio.play('latch')
  }
  private advanceWard(dt: number) {
    if (this.wave === Stage.Inspect || this.wave === Stage.Release) {
      const age = this.t - this.lastCall
      if (age >= 4.1) this.lastCall = this.t
      for (const [i, a] of this.bayActors.entries()) {
        if (a.active) continue
        const fused = a.rule.phase === 'fused'
        const signal = !fused ? ease(age, 0.28, 0.69) * (1 - ease(age, 2.63, 3.33)) : 0
        a.open = fused ? 0.76 : 0.29 * signal
        a.model.root.rotation.y = Math.atan2(a.pos.x - this.pos.x, a.pos.z - this.pos.z) * 0.7
        a.model.pose(this.t, a.open, 0.04 + 0.03 * Math.sin(this.t * 2 + i), 0, 0, 0, 0)
        if (fused) this.poseFused(a)
        else if (a.worker) {
          a.worker.root.setEnabled(signal > 0.08)
          a.worker.root.position.z = -0.42 - 0.32 * signal
          a.worker.pose(this.t, signal)
          if (age >= 0.36 && age - dt < 0.36) this.audio.play('struggle', a.pos)
        }
      }
    }
    if (this.interlock.correct && this.ward.quarantine.position.y > 0) {
      const progress = this.doors[this.interlock.occupiedBay]
      this.ward.quarantine.position.y = 3.72 * (1 - ease(progress, 0.08, 0.96))
      if (progress >= 0.96) this.bayActors[1 - this.interlock.occupiedBay].model.root.setEnabled(false)
    }
    if (this.wave === Stage.Corridor && !this.doors[2]) this.doors[2] = 0.001
    for (let i = 0; i < 3; i++) {
      if (!this.doors[i] || this.doors[i] === 1) continue
      this.doors[i] = limit(this.doors[i] + dt / 1.18)
      this.ward.doors[i].position.y = 3.93 * ease(this.doors[i], 0, 1)
      if (this.doors[i] === 1) {
        const block = i === 2 ? corridorGate : bayGate(i)
        this.blocks = this.blocks.filter((b) => b.z !== block.z || b.x !== block.x)
        if (i < 2) {
          const a = this.bayActors[i]
          a.active = true
          a.wait = 0
          a.signalIn = 0.25
        }
      }
    }
    if (this.wave === Stage.Corridor && this.pos.z >= 3.85 && this.doors[2] === 1) {
      this.wave = Stage.Rescue
      this.wake(this.patient)
      this.wake(this.sentries[0])
      this.radio('只剩一个活人了。找到还在挣扎的，别让它吞下去！', 5)
    }
  }
  private guide() {
    const tag = el('guide'),
      first = this.actors[0]
    const show = this.wave === Stage.Pump && first.rule.occupied && first.active
    if (!show) {
      tag.hidden = true
      return
    }
    const exposed = first.rule.phase === 'exposed'
    if (exposed && first.open < 0.32) {
      tag.hidden = true
      return
    }
    const firstIntact = first.rule.bonds.findIndex((v) => v < 1)
    const index = this.contact?.actor === first ? this.contact.index : firstIntact
    const target = exposed
      ? first.restraints!.knots[index].root.computeWorldMatrix(true).getTranslation()
      : first.model.sac.computeWorldMatrix(true).getTranslation()
    const point = V.Project(
      target,
      this.highlight,
      this.world.getTransformMatrix(),
      this.view.viewport.toGlobal(innerWidth, innerHeight)
    )
    if (
      point.z < 0 ||
      point.z > 1 ||
      point.x < 16 ||
      point.x > innerWidth - 16 ||
      point.y < 16 ||
      point.y > innerHeight - 16
    ) {
      tag.hidden = true
      return
    }
    tag.hidden = false
    // Once the two markers meet, keep the action and let the reticle carry the timing.
    const acquired = exposed && this.contact?.actor === first
    tag.classList.toggle(
      'aligned',
      acquired || Math.hypot(point.x - innerWidth / 2, point.y - innerHeight / 2) < 50
    )
    if (acquired) {
      point.x = innerWidth / 2
      point.y = innerHeight / 2
    }
    tag.dataset.stage = exposed ? 'save' : 'sac'
    tag.classList.toggle(
      'left',
      point.x > innerWidth - 199 || (exposed && point.x > 199 && point.x < innerWidth / 2 - 8)
    )
    tag.style.transform = 'translate(' + point.x + 'px,' + point.y + 'px)'
    const text = exposed
      ? this.rescue
        ? acquired
          ? '持续共振'
          : this.cell.firing
            ? '移向亮点'
            : this.cell.ready
              ? '松开左键释放'
              : this.cell.active
                ? '蓄力中'
                : '按住左键蓄力'
        : 'Q  换救赎枪'
      : this.rescue
        ? 'Q  换左轮'
        : '左键 · 破囊'
    const label = tag.querySelector('span')!
    if (label.textContent !== text) label.textContent = text
  }
  private advance(dt: number) {
    if (this.transit > 0) {
      const before = this.transit
      this.transit = Math.max(0, this.transit - dt)
      if (before > 0.72 && this.transit <= 0.72) this.enterWard()
    }
    if (this.onWard) this.advanceWard(dt)
    if (this.wave === Stage.Gate) {
      this.gateTime += dt
      this.gate.position.y = 4.86 * ease(this.gateTime, 0.12, 1.94)
      if (this.gateTime >= 1.94) {
        this.blocks = walls
        if (this.pos.z >= threshold - 0.6) {
          this.wave = Stage.Hall
          this.wake(this.actors[1])
          this.wake(this.actors[2])
          this.radio('低趴的张开镰爪时，往侧面闪！另一只在吞人，直接用救赎枪！', 5.6)
        }
      }
    }
    if (this.arena.root.isEnabled()) this.arena.iris.rotation.z = 0.077 * this.t
    if (this.wave === Stage.Defense && this.link && !this.heardReport && this.link.elapsed >= 6.5) {
      this.heardReport = true
      this.radio(
        this.saved
          ? '七号，有个工人说，他在进水口捡到了你的头盔。'
          : '七号，你的心率从进站起就没了。还能听见我吗？',
        4.1
      )
    }
    if (this.wave === Stage.Defense && this.link) {
      if (this.link.step(dt, dist(this.pos, stations[2]))) {
        this.wake(this.defenders[this.link.sent - 1])
      }
      if (this.link.complete) {
        this.run.clear('radio', 2)
        this.location = 'radio'
        for (const a of this.defenders) {
          a.active = false
          a.model.root.setEnabled(false)
        }
        this.wave = Stage.Dispatch
        this.heal(20)
        this.chart()
      }
    }
  }
  private hurt() {
    if (this.immune > 0 || this.dashTime > 0) return
    this.health = Math.max(0, this.health - (this.run.has('shell') ? 13 : 18))
    this.immune = 0.88
    this.pain = 0.39
    this.audio.play('hurt')
    if (this.cell.active && !this.cell.firing) {
      this.endStream()
      this.tip('共振中断，闪避后继续')
    }
    if (!this.health) {
      this.ending = true
      this.finish(false)
    }
  }
  // A pinned shell can face a pillar with too little space even to unfold
  // the arms. Turn towards the closest open side while still tearing free.
  // Keep the actual blockers in the physics world for glancing collisions.
  private releaseHeading(a: Actor) {
    let best = a.yaw,
      room = 0
    for (const offset of [0, 0.32, -0.32, 0.64, -0.64, 0.96, -0.96, 1.28, -1.28, 1.6, -1.6, 2, -2, Math.PI]) {
      const yaw = a.yaw + offset
      const forward = new V(-Math.sin(yaw), 0, -Math.cos(yaw))
      const extent = Math.min(
        ...[-0.49, -0.16, 0.19].map((side) => {
          const start = new V(a.pos.x + side * Math.cos(yaw), 1, a.pos.z - side * Math.sin(yaw))
          return surface(start, forward, this.blocks).t
        })
      )
      if (extent >= a.scale * 1.24 + 1.48) return yaw
      if (extent > room) {
        room = extent
        best = yaw
      }
    }
    return best
  }
  private release(a: Actor) {
    const worker = a.worker!.root
    worker.computeWorldMatrix(true)
    worker.setParent(null)
    worker.rotationQuaternion = null
    worker.rotation.set(0, a.exitYaw, 0)
    worker.scaling.setAll(suitScale)
    worker.position.y = 0
    a.worker!.beginFall([
      ...this.blocks,
      { x: width + 1, z: 0, r: 1, rz: depth },
      { x: -width - 1, z: 0, r: 1, rz: depth },
      { x: 0, z: depth + 1, r: width, rz: 1 },
      { x: 0, z: -depth - 1, r: width, rz: 1 }
    ])
    a.escape = 0.001
    a.freeing = 0
    a.model.jaw.setEnabled(true)
    a.refuge.set(
      a.pos.x > 0 ? 8.35 : -8.35,
      0,
      (this.onWard ? this.sentries.includes(a) || a === this.patient : a.pos.z > threshold) ? 13.22 : -13.86
    )
  }
  private landed(a: Actor) {
    if (!a.rule.land()) return
    this.audio.play('save', a.worker!.root.position)
    this.heal(22)
    if (a.rule.detach()) {
      this.audio.play('shatter', a.pos)
      this.radio('拉出来了！寄生体也跟着碎了。')
      this.clearRoom()
      return
    }
    this.radio(
      this.saved === 1
        ? '他挣脱了！小心，空壳还在动。'
        : this.saved === 2
          ? '收到生命信号。等一下……他为什么在躲你？'
          : '工人已脱离，别让空壳靠近。'
    )
  }
  private poseFused(a: Actor) {
    const w = a.worker!
    w.root.setEnabled(true)
    w.root.position.set(0, 0.08, -0.49)
    w.pose(0, 0.6, 0, 0, 0, 0, 1)
    a.restraints!.update(w.root, w.anchors, 1, this.t)
  }
  private tickActor(a: Actor, dt: number) {
    if (!a.active) return
    if (a.emerge > 0) {
      const before = a.emerge
      a.emerge = Math.max(0, a.emerge - dt)
      a.pos.y = -3.85 * ease(a.emerge, 0, 0.83)
      if (before > 0.6 && a.emerge <= 0.6) {
        this.audio.play('splash', a.pos)
        this.skin.splash(a.pos, this.t)
      }
      a.yaw = Math.atan2(a.pos.x - this.pos.x, a.pos.z - this.pos.z)
      a.model.root.rotation.y = a.yaw
      if (a.rule.phase === 'fused') {
        a.open = 0.76
        this.poseFused(a)
      } else if (a.rule.phase === 'feeding' && a.worker) {
        a.open = 1
        a.worker.root.setEnabled(true)
        a.worker.root.position.z = -0.76
        a.worker.pose(this.t, 1, 0, 0, 0, 0, 0, true)
      }
      a.model.pose(this.t, a.open, 0, 0, 0, 0, 0)
      return
    }
    if (a.escape && a.worker && a.worker.root.isEnabled()) {
      const worker = a.worker.root
      const rig = a.worker.dynamics
      const prev = a.escape
      const startHits = rig?.hits.length ?? 0
      const wasAirborne = rig && rig.landed < 0
      if (rig) {
        const start = rig.travel.clone()
        rig.advance(dt)
        worker.position.addInPlace(rig.travel.subtract(start))
        for (let i = 0; i < 2; i++)
          a.worker.handTimes[i] = rig.hands[i] < 0 ? -1 : recoveryClock(rig.hands[i] - rig.landed)
      }
      // The get-up clip is relative to ground contact. Its root begins at
      // the simulated pelvis. It never transports the body during free fall.
      const t = (a.escape = rig ? Math.max(0.001, rig.clock) : prev + dt)
      if (t > 0.69) {
        const advance = fallTravel(t) - fallTravel(Math.max(prev, 0.69))
        const forward = new V(-Math.sin(worker.rotation.y), 0, -Math.cos(worker.rotation.y))
        move(worker.position, forward.scale(advance), workerRadius, this.blocks)
      }
      // A pinned shell may release someone directly behind a pump. Pick
      // the visible side before turning, rather than running into its face.
      if (t >= 0.64 && (!a.escapePath.length || !clearRun(worker.position, a.escapePath[0], this.blocks))) {
        a.escapePath = exitPath(worker.position, a.refuge, this.blocks, width, depth)
      }
      const entry = a.escapePath.length ? exitTarget(worker.position, a.escapePath, this.blocks) : a.refuge
      const v = entry.subtract(worker.position)
      const remaining = dist(a.refuge, worker.position)
      const heading = Math.atan2(-v.x, -v.z)
      const target = a.exitYaw
      const turn = Math.atan2(Math.sin(heading - target), Math.cos(heading - target))
      // Pick a side before rising, and keep looking over that shoulder
      // when the exit bearing crosses the +/-pi wrap during a turn.
      if (t < 0.78) a.gazeTurn = Math.max(-1.35, Math.min(1.35, turn))
      // Split a large change of heading over both contacts. A half turn
      // about one flat foot would wind up the knee and sweep the rear boot
      // sideways while the worker still has weight on it.
      const bearing =
        Math.abs(turn) > 2.8 && turn * a.gazeTurn < 0 ? turn + Math.sign(a.gazeTurn) * 2 * Math.PI : turn
      const firstTurn = Math.max(-1.24, Math.min(1.24, bearing))
      const desired =
        target +
        firstTurn * ease(t, 1.397, 1.863) +
        (bearing - firstTurn) * ease(a.runDistance, 0.36, catchDistance + 0.77 * secondStep)
      const delta = desired - worker.rotation.y
      const previousYaw = worker.rotation.y
      worker.rotation.y += Math.max(
        -dt * 6.08,
        Math.min(dt * 6.08, Math.atan2(Math.sin(delta), Math.cos(delta)))
      )
      // Turn about the planted boot. Move the pivot between feet while
      // the trailing boot swings through. Neither pivot counts as a stride.
      if (t >= leadPlant && a.runDistance < catchDistance + secondStep) {
        const pivot = launchPivot(t, a.runDistance)
        const at = (yaw: number) => V.TransformNormal(pivot, Matrix.RotationY(yaw))
        move(worker.position, at(previousYaw).subtract(at(worker.rotation.y)), workerRadius, this.blocks)
      }
      const start = worker.position.clone()
      // The head and ribcage lead the turn. Bank into the new direction
      // gradually, and open the stride only after both boots have pushed off.
      const bend = Math.atan2(Math.sin(heading - worker.rotation.y), Math.cos(heading - worker.rotation.y))
      a.bank += (Math.tanh(bend * 2.4) - a.bank) * (1 - Math.exp(-dt * 6.5))
      const stride =
        (driveDistance(t) - driveDistance(prev)) *
        (1 - 0.082 * Math.abs(a.bank)) *
        (1 + 0.033 * Math.sin(a.runDistance * 1.14) + 0.018 * Math.sin(a.runDistance * 2.67))
      const headingNow = new V(-Math.sin(worker.rotation.y), 0, -Math.cos(worker.rotation.y))
      const straight = v.normalize()
      const direction = V.Lerp(headingNow, straight, ease(a.runDistance, 1.19, 1.75)).normalize()
      if (stride > 0)
        move(
          worker.position,
          direction.scale(Math.min(dist(start, entry), stride)),
          workerRadius,
          this.blocks
        )
      const last = a.runDistance
      a.runDistance += dist(start, worker.position)
      a.worker.pose(this.t, 1, t, 0, a.runDistance, a.gazeTurn, 0, false, undefined, a.bank)
      if (wasAirborne && rig.landed >= 0) {
        this.landed(a)
        const contact = rig.hits.find((hit) => hit.time === rig.landed)
        if (contact) {
          this.audio.play('splash', contact.at)
          this.skin.splash(contact.at, this.t)
        }
      }
      for (const hit of rig?.hits.slice(startHits) ?? []) {
        if (![5, 10, 12, 13].includes(hit.id)) continue
        const water = hit.at
        const knee = hit.id === 5 || hit.id === 10
        for (let i = 0; i < (knee ? 18 : 10); i++) {
          const a = i * 2.4
          const speed = knee ? 0.7 + Math.random() * 1.44 : 0.46 + Math.random() * 0.91
          const radius = 0.006 + Math.random() * 0.009
          const bead = ball(
            this.fxRoot,
            paint(this.world, '#75abb1', 0.67, 0.19),
            water.x + 0.071 * Math.cos(a),
            0.036,
            water.z + 0.071 * Math.sin(a),
            radius,
            radius * 1.7,
            radius,
            3
          )
          this.fx.push({
            m: bead,
            life: 0.22 + 0.17 * Math.random(),
            v: new V(speed * Math.cos(a), (knee ? 1.05 : 0.71) + Math.random() * 1.04, speed * Math.sin(a))
          })
        }
      }
      // Footfall cues follow the same stride phase as the foot solver.
      const step = (distance: number) => runningStep(distance).index
      const planted = prev < leadPlant && t >= leadPlant
      if ((planted || step(last) !== step(a.runDistance)) && remaining > 0.5) {
        const contact = a.worker.soles[planted ? 0 : step(a.runDistance) % 2]
        this.audio.play('step', contact.clone())
        this.skin.splash(contact, this.t)
      }
      if (remaining < 0.26 || t > standing + 8) worker.setEnabled(false)
    }
    a.flinch = Math.max(0, a.flinch - dt / (a.rule.alive ? 0.79 : 0.56))
    if (a.freeing) a.freeing += dt
    if (!a.rule.alive) {
      if (a.dead >= 1.45) return
      a.dead += dt
      const collapse = ease(a.dead, 0.19, 0.81)
      a.pos.y = -4.9 * Math.max(0, a.dead - 0.38) ** 2
      a.model.root.rotation.z = collapse * 0.37
      a.model.pose(this.t, a.open, 0, 0, 0, a.flinch, 0, collapse)
      if (a.dead >= 0.64 && a.dead - dt < 0.64) {
        this.skin.splash(a.pos, this.t)
        this.audio.play('sink', a.pos)
      }
      if (a.dead >= 1.38) a.model.root.setEnabled(false)
      return
    }
    const wasUrgent = a.rule.absorption >= 0.65
    if (a.rule.digest(a.stun > 0 ? 0 : dt)) {
      this.audio.stop('struggle', a.pos)
      this.audio.play('rupture', a.pos)
      this.radio('头灯灭了。他已经和它长成一体，只能用左轮了。', 4.5)
      this.ambush(a)
      a.wait = 0
      a.signalTime = 0
    } else if (!wasUrgent && a.rule.absorption >= 0.65) {
      a.signalIn = 0
    }
    a.wait -= dt
    a.stun -= dt
    a.voiceCooldown -= dt
    a.breath -= dt
    const toward = flat(this.pos.subtract(a.pos)),
      distance = toward.length()
    toward.normalize()
    if (a.freeing)
      a.yaw += (a.exitYaw - a.yaw) * Math.min(1, dt / Math.max(0.001, separation - a.freeing + dt))
    if (!a.freeing && (a.skimmer ? a.cycle < 0.19 : a.cycle < 0.86 || a.cycle > 1.91))
      a.yaw = Math.atan2(-toward.x, -toward.z)
    a.model.root.rotation.y = a.yaw
    const feeding = a.rule.phase === 'feeding'
    const fused = a.rule.phase === 'fused'
    const loose = a.rule.phase === 'loose'
    let reach = a.freeing || a.rule.phase === 'exposed' ? 1 : loose ? 0.65 : 0
    let sweep = 0,
      lift = 0,
      walking = 0
    if (feeding || a.rule.phase === 'bound') {
      a.signalIn -= dt
      a.signalTime -= dt
      if (a.signalIn <= 0) {
        this.audio.play('struggle', a.pos)
        a.signalTime = 2.1
        a.signalIn = feeding ? 3.8 : 6.2 + Math.random() * 2.2
      }
      if (a.signalTime > 0 || a.flinch > 0.5) reach = 1
    }
    // A brief check in the enemy's stride. Never freeze input or cancel its attack.
    const motion = dt * (1 - 0.86 * ease(a.flinch, 0.58, 0.89))
    if (a.retreat > 0 && !a.freeing) {
      const step = Math.min(dt, a.retreat)
      move(a.pos, toward.scale((-step * 2.38 * a.retreat) / 0.48), 0.81 * a.scale, this.blocks)
      a.retreat -= step
    }
    if (!feeding && a.stun <= 0 && (a.wait <= 0 || this.wave === Stage.Hall)) {
      const range = a === this.crown ? 4.28 : a.skimmer ? 5.35 : loose ? 2.56 : 3.23
      const blocked = surface(new V(a.pos.x, 1, a.pos.z), toward, this.blocks).t < distance
      if (!a.cycle && (distance > range || blocked)) {
        let dir = toward.clone()
        const lane = this.bayActors.includes(a)
        const channel = this.onWard && !lane
        if (
          lane &&
          a.pos.z > bayFront - 0.94 &&
          this.pos.z < bayFront &&
          Math.abs(a.pos.x - this.pos.x) > 1.9
        ) {
          dir = flat(new V(Math.sign(a.pos.x) * 4.95, 0, bayFront - 1.18).subtract(a.pos)).normalize()
        } else if (
          lane &&
          a.pos.z < bayFront - 0.94 &&
          this.pos.z > bayFront &&
          Math.abs(a.pos.x - this.pos.x) > 1.9
        ) {
          dir = flat(new V(Math.sign(this.pos.x) * 4.95, 0, bayFront - 1.1).subtract(a.pos)).normalize()
        } else if (channel && a.pos.z > 4.85 && this.pos.z < 4.5 && Math.abs(a.pos.x) > 1.08) {
          dir = flat(new V(0, 0, 5.18).subtract(a.pos)).normalize()
        } else if (
          channel &&
          Math.abs(a.pos.x) < 1.3 &&
          a.pos.z >= bayFront - 0.9 &&
          this.pos.z < bayFront - 0.9
        ) {
          dir = flat(new V(0, 0, bayFront - 1.22).subtract(a.pos)).normalize()
        } else if (blocked) dir.addInPlace(new V(toward.z, 0, -toward.x).scale(1.73)).normalize()
        const speed =
          a.wait > 0
            ? 0.52
            : loose
              ? this.link
                ? 2.92
                : 2.39
              : a.rule.phase === 'exposed'
                ? 0.63
                : a.rule.tutorial
                  ? 0.84 + 0.32 * ease(this.t, 0.65, 2.4)
                  : 1.16
        const step = motion * speed * (1 + 0.15 * Math.sin(a.stride * 2))
        const before = a.pos.clone()
        move(a.pos, dir.scale(step), 0.81 * a.scale, this.blocks)
        const moved = dist(before, a.pos)
        walking = limit(moved / Math.max(0.0001, dt * speed))
        const strideLength = loose ? 0.94 : 0.52
        a.stride += (Math.PI * moved) / strideLength
        a.foot -= moved
        if (a.foot <= 0) {
          this.audio.play('crawl', a.pos)
          this.skin.splash(a.pos, this.t)
          a.foot += strideLength
        }
      } else {
        if (a.cycle === 0) {
          this.audio.stop('breath', a.pos)
          this.audio.stop('snarl', a.pos)
          this.audio.play('growl', a.pos)
          a.breath = 2.45
        }
        if (a.skimmer) {
          // Plant both claws and commit to the telegraphed heading, even when the player sidesteps.
          const prev = a.cycle
          a.cycle += motion
          const dash = (u: number) => ease(u, 0.93, 1.42)
          lift = ease(a.cycle, 0, 0.71) * (1 - ease(a.cycle, 0.94, 1.18))
          sweep = ease(a.cycle, 0.92, 1.21) * (1 - ease(a.cycle, 1.35, 1.82))
          reach = 0.42 + 0.56 * lift
          if (prev < 0.93 && a.cycle >= 0.93) {
            this.audio.play('swing', a.pos)
            this.skin.splash(a.pos, this.t)
          }
          if (a.cycle > 0.93 && prev < 1.42) {
            const dir = new V(-Math.sin(a.yaw), 0, -Math.cos(a.yaw))
            const forward = V.Dot(toward, dir) * distance
            const lateral = Math.abs(toward.x * dir.z - toward.z * dir.x) * distance
            const travel = (dash(a.cycle) - dash(prev)) * 4.36
            const step =
              lateral < 1.19 && forward > 0 ? Math.min(travel, Math.max(0, forward - 1.67)) : travel
            move(a.pos, dir.scale(step), 0.74, this.blocks)
            a.stride += step * 3.32
            walking = 1
            if (!a.attacked && forward > 0 && lateral < 1.17 && !blocked && dist(a.pos, this.pos) < 2.16) {
              a.attacked = true
              this.hurt()
            }
          }
          if (a.cycle > 2.56) {
            a.cycle = 0
            a.attacked = false
          }
        } else {
          a.cycle += motion * (loose ? 1.34 : 1)
          lift = limit(a.cycle / 0.85) * limit((1.4 - a.cycle) / 0.28)
          sweep = limit((a.cycle - 1.02) / 0.17) * limit((1.86 - a.cycle) / 0.57)
          if (a.cycle < 1.57) reach = 1
          if (a.cycle >= 1.17 && !a.attacked) {
            a.attacked = true
            const lateral = Math.abs(toward.x * Math.cos(a.yaw) - toward.z * Math.sin(a.yaw)) * distance
            // The maw points down local -Z. Positive dot means the player is in front.
            const ahead = -toward.x * Math.sin(a.yaw) - toward.z * Math.cos(a.yaw)
            this.audio.play('swing', a.pos)
            if (distance < range + 0.34 && !blocked && ahead > 0.15 && lateral < 1.32 * a.scale) this.hurt()
          }
          if (a.cycle > 2.4) {
            a.cycle = 0
            a.attacked = false
          }
        }
      }
    }
    // Give the worker's movement a gap in the creature's breathing cycle.
    const signaling = (feeding || a.rule.phase === 'bound') && (a.signalIn < 1.55 || a.signalTime > 1)
    if (a.breath <= 0 && !a.cycle && !signaling) {
      this.audio.play(loose && (walking || a.stun > 0) ? 'snarl' : 'breath', a.pos)
      a.breath = 2.68 + Math.random() * 1.22
    }
    for (const o of this.actors) {
      if (a === o || !o.active || !o.rule.alive) continue
      const sep = flat(a.pos.subtract(o.pos))
      if (sep.length() < 2.12) move(a.pos, sep.normalize().scale(dt * 2.46), a.scale * 0.81, this.blocks)
    }
    if (distance < 1.91 * a.scale && !this.dashTime)
      move(this.pos, toward.scale(1.91 * a.scale - distance), 0.4, this.blocks)
    // A narrow gap gives the bound worker a chance to signal without fully exposing them.
    if (a.rule.phase === 'bound') reach *= 0.174
    if (feeding) reach = 1 - 0.27 * a.rule.absorption
    if (fused) reach = 0.76 + 0.12 * sweep
    a.open = approach(a.open, reach, dt * 6.6)
    const advance = a.skimmer ? 0 : sweep * Math.min(1.45, Math.max(0, distance / a.scale - 1.82))
    a.gait = approach(a.gait, walking, dt * 13)
    a.model.pose(this.t, a.open, lift, sweep, a.gait, a.flinch, advance, 0, a.stride)
    if (fused) this.poseFused(a)
    if ((a.rule.occupied || a.freeing) && a.worker) {
      a.worker.root.setEnabled(a.open > 0.01)
      const reveal = ease(a.open, 0.12, 0.97)
      const u = Math.min(separation, a.freeing || a.rule.restored * lastBond)
      const sinking = a.rule.initial === 'feeding' ? a.rule.absorption * (1 - ease(u, 0, 0.65)) : 0
      // Hold the waist up while the lining carries the worker. Only pull
      // the upper body clear here. Free fall starts when the last bond tears.
      const unhook = ease(u, lastBond, separation)
      const recoil = ease(u, 0.22, 0.62) - 0.87 * ease(u, 0.62, 0.875)
      const release = limit((u - lastBond) / (separation - lastBond))
      const draw = 0.37 * recoil + 0.18 * ease(u, 1.051, lastBond) + 0.25 * unhook + 0.12 * release * release
      a.worker.root.position.set(
        -0.21 * draw + 0.034 * Math.sin(this.t * 4.6) * reveal * (1 - unhook),
        0.29 * (1 - ease(u, prepare, separation)) + 0.015 * Math.sin(unhook * Math.PI) - 0.21 * sinking,
        -0.32 - 0.44 * reveal - draw + 0.21 * sinking
      )
      // Cancel the shell's local recoil progressively, while still attached.
      // On the release frame the suit is already in the simulation frame.
      if (a.freeing) {
        const body = a.model.body
        const suit = a.worker.root
        const inverse = body.rotation.toQuaternion().conjugate()
        const neutral = suit.position.subtract(body.position).applyRotationQuaternion(inverse)
        V.LerpToRef(suit.position, neutral, unhook, suit.position)
        suit.rotationQuaternion = Quaternion.Slerp(Quaternion.Identity(), inverse, unhook)
      }
      a.worker.pose(this.t, reveal, 0, u, 0, 0, sinking, feeding, a.rule.bonds)
      a.restraints!.update(a.worker.root, a.worker.anchors, reveal, this.t)
      if (u >= separation) this.release(a)
    }
  }

  private hud() {
    const near = this.nearest()
    const first = this.actors[0],
      a = this.actors.find((e) => e.active && e.rule.occupied)
    let action = ''
    const direction = el('direction')
    let point = near < 0 ? this.threat?.pos : stations[near]
    let label = near < 0 ? '异响' : near === 2 ? '电台' : '阀门 ' + (near ? 'B' : 'A')
    if (this.wave === Stage.Inspect) {
      const i = this.closestBay()
      point = bays[i]
      label = '隔离门 0' + (i + 1)
      action =
        dist(this.pos, bays[i]) <= 2.45
          ? '[ E ]  开启 ' + (i === 0 ? '左侧 01' : '右侧 02') + ' 隔离门'
          : '找头灯还亮着、伸手求救的人'
      if (Math.abs(this.pos.x) < 0.8) {
        point = undefined
      }
    } else if (this.wave === Stage.Release && !this.threat) {
      action = '隔离门开启中，退后准备接应'
      point = undefined
    } else if (this.wave === Stage.Corridor) {
      const through = this.pos.z > bayFront - 0.9 && Math.abs(this.pos.x) < 1.7
      point = through ? this.crossing : this.corridor
      label = '急救区'
      const inside = Math.abs(this.pos.x) > 2 && this.pos.z > bayFront - 0.86
      if (inside) {
        point = new V(Math.sign(this.pos.x) * 4.95, 1.4, bayFront - 1.22)
        label = '病房出口'
      }
      action = inside ? '先离开病房，转向中央通道' : '穿过中央通道，进入急救区'
    } else if (this.wave === Stage.Lift) {
      label = '线路台'
      action =
        dist(this.pos, stations[2]) < 2.8 ? '[ E ]  查看泵站路线' : '[ M ]  选路线，搜刮支路或前往隔离病区'
    } else if (this.wave === Stage.Dispatch) {
      point = undefined
      action = this.needsLoot ? '[ M ]  先回收一个器官，再前往下一站' : '[ M ]  查看路线，选择下一站'
    } else if (this.wave === Stage.Boss) {
      action = !this.crown.rule.alive
        ? '清除残余寄生体'
        : this.molt === 'armored'
          ? '冠甲闭合 · 持续共振破甲'
          : this.molt === 'whole'
            ? '击退冠体 · F 压制同类'
            : '冠甲破碎 · 用左轮击杀冠体，清理援兵'
    } else if (this.wave === Stage.Nest) {
      action = '清理孵化池 · 击杀后回收器官'
    } else if (this.link) {
      const outside = dist(this.pos, stations[2]) > linkRadius
      action =
        (outside ? '返回电台五米内　' : '守住电台　') +
        Math.floor((100 * this.link.elapsed) / this.link.duration) +
        '%'
      if (outside) {
        point = stations[2]
        label = '电台'
      }
    } else if (this.wave === Stage.Gate) {
      point = this.gateTarget
      label = '北闸'
      action = '穿过北闸，进入进水机厅'
    } else if (near >= 0) {
      action = near === 2 ? '到北侧电台上传记录' : '选择阀门　A 加快共振　/　B 左轮增伤'
      if (dist(this.pos, stations[near]) < 2.8)
        action =
          near === 2
            ? '[ E ]  启动上传'
            : near === 0
              ? '[ E ]  阀门 A　提高共振频率'
              : '[ E ]  阀门 B　左轮伤害翻倍'
    } else if (this.actors.some((e) => e.active && e.rule.outcome === 'falling')) {
      action = '掩护工人挣脱'
    } else if (first.rule.occupied && this.wave === Stage.Pump) {
      action = lesson(first.rule, this.rescue, this.cell.active)
    } else if (a?.rule.phase === 'feeding') {
      const urgent = a.rule.absorption >= 0.65
      action =
        (urgent ? '快被吞没了！' : '正在吞噬 · ') +
        (this.rescue
          ? (this.cell.firing ? '逐处震开缠绕　' : '蓄满松手震开缠绕　') + a.rule.remaining + ' 处'
          : '按 Q 换救赎枪')
    } else if (a?.rule.phase === 'exposed') {
      action = lesson(a.rule, this.rescue, this.cell.active)
    } else if (this.wave === Stage.Release && a) {
      action = '击破肩囊，换救赎枪救人'
    } else if (this.actors.some((e) => e.active && e.rule.phase === 'fused')) {
      action = '已融合，无法剥离 · 用左轮消灭'
    } else action = a ? '辨认宿主，解除寄生' : '清除寄生体'
    if (this.transit > 0) action = '正在前往隔离病区'
    if (point) {
      const angle = Math.atan2(point.x - this.pos.x, point.z - this.pos.z) - this.yaw
      const bearing = Math.atan2(Math.sin(angle), Math.cos(angle))
      direction.hidden = label === '异响' && Math.abs(bearing) < 0.87
      direction.textContent =
        (bearing < -0.41 ? '◀  ' : bearing > 0.41 ? '▶  ' : '◆  ') +
        label +
        '  ' +
        Math.ceil(dist(this.pos, point)) +
        ' m'
    } else direction.hidden = true
    if (action !== this.objective) {
      this.objective = action
      el('objective').textContent = action
    }
    const focusHit = this.rescue ? this.target(this.forward()).hit : undefined
    const aimed = focusHit?.actor

    const unsafe = aimed?.rule.phase === 'bound'

    const set = (id: string, value: string) => {
      if (el(id).textContent !== value) el(id).textContent = value
    }
    set(
      'prompt',
      this.pointerError
        ? '点击画面以捕获鼠标'
        : this.reload
          ? ''
          : this.cell.ready && !unsafe && this.wave !== Stage.Pump
            ? '松开左键 · 释放共振'
            : this.cell.active
              ? aimed?.rule.phase === 'fused'
                ? '已融合 · 共振只能暂时震晕'
                : unsafe
                  ? '连接过深 · 停止分离'
                  : aimed?.rule.separable && !this.contact && this.wave !== Stage.Pump
                    ? '沿着发光的缠绕点移动'
                    : ''
              : this.hit > 0
                ? ''
                : !this.rescue && !this.ammo
                  ? '[ R ] 换弹　 /　 [ Q ] 切枪'
                  : this.tipTime > 0
                    ? el('tip').textContent || ''
                    : near >= 0 && dist(this.pos, stations[near]) < 2.8
                      ? action
                      : ''
    )
    const zone = '0' + zoneIds[this.wave] + '　/　' + this.zone
    set('area', zone)
    el('transit').hidden = this.transit <= 0
    el('transit').style.opacity = String(limit(Math.min(1.36 - this.transit, this.transit) * 3))
    const lessonBar = el('lesson')
    lessonBar.hidden = this.wave !== Stage.Pump || !this.threat
    if (!lessonBar.hidden)
      lessonBar.dataset.step =
        first.rule.phase === 'bound'
          ? '1'
          : first.rule.occupied || first.rule.outcome === 'falling'
            ? '2'
            : '3'
    const cacheKey = [this.room, this.run.state.cleared.length, this.saved].join()
    if (cacheKey !== this.lastMap) {
      this.lastMap = cacheKey
      el('mini').innerHTML = drawMini(this.run, this.room, this.saved)
    }
    this.instruments.update({
      health: this.health,
      max: this.run.maxHP,
      dash: this.dash,
      dashTime: this.run.has('tendon') ? 1.11 : 1.85,
      sync: this.callCooldown,
      cooldown: this.run.cooldown,
      rescue: this.rescue,
      charge: this.cell.energy,
      stream: this.cell.firing,
      winding: this.cell.phase === 'charging',
      primed: this.cell.ready,
      seconds: this.cell.remaining,
      progress: this.charge,
      contact: !!this.contact,
      ammo: this.ammo,
      capacity: this.run.rounds,
      reload: this.reload / reloadDuration,
      kick: this.kick,
      aim: this.aim,
      unsafe,
      freeing: this.actors.some((e) => e.freeing),
      saved: this.saved,
      lost: this.lost,
      message: this.messageTime,
      tool: this.rescue
        ? this.supply === 'resonance'
          ? '快速共振'
          : '救赎 · 共振仪'
        : this.supply === 'magnum'
          ? '增压左轮'
          : '毁灭 · 左轮'
    })
    const marker = el('marker')
    marker.style.opacity = String(limit(this.hit / 0.18))
    if (this.hit > 0) marker.style.setProperty('--size', String(0.84 + 0.51 * ease(this.hit, 0.092, 0.23)))
    el('wound').style.opacity = String(limit(this.pain * 2.5))
    return unsafe
  }
  frame() {
    if (!this.playing || this.ending) return
    const now = performance.now(),
      dt = Math.min(0.065, (now - this.prev) / 1000)
    this.prev = now
    if (this.opening) {
      // Let the station shaders and material textures finish before exposing frame one.
      if (this.opening.time === 0 && this.warmup < 3 && !this.world.isReady()) {
        this.warmup += dt
        this.view.rotation.y = pi
        this.skin.frame(0, this.wheels)
        this.world.render()
        return
      }
      if (!this.opening.render(dt)) {
        const t = this.opening.time
        this.fan.rotation.z = t * 0.32
        this.skin.frame(t, this.wheels, 0, false)
        this.world.render()
        return
      }
      this.enterPump(true)
    }
    this.t += dt
    this.pain -= dt
    this.immune -= dt
    this.hit -= dt
    this.tipTime -= dt
    this.messageTime -= dt
    this.kick = Math.max(0, this.kick - dt * 5.9)
    this.swap = Math.max(0, this.swap - dt)
    this.cd -= dt
    this.dash -= dt
    this.callCooldown -= dt
    if (this.reload > 0) {
      const close = reloadDuration * (1 - latchPhase)
      if (this.reload > close && this.reload - dt <= close) this.audio.play('latch')
      this.reload = Math.max(0, this.reload - dt)
      if (!this.reload) this.ammo = this.run.rounds
    }
    const w = this.transit > 0 ? V.Zero() : this.walk(),
      stepping = w.lengthSquared() > 0
    if (stepping) {
      this.step -= dt
      if (this.step <= 0) {
        this.step = 0.46
        this.audio.play('step')
      }
    }
    this.aim = approach(this.aim, this.aiming && !this.reload ? 1 : 0, dt * 14)
    const speed = this.cell.active ? 1.43 : this.aiming ? 2.51 : 4.78
    move(this.pos, this.dashTime > 0 ? this.dashDir.scale(dt * 18) : w.scale(dt * speed), 0.409, this.blocks)
    this.pos.x = Math.min(8.68, Math.max(-8.68, this.pos.x))
    this.pos.z = Math.min(12.64, Math.max(-13.07, this.pos.z))
    this.dashTime = Math.max(0, this.dashTime - dt)
    if (this.cell.active && this.swap <= 0) {
      const wasReady = this.cell.ready
      const slice = this.cell.advance(dt, chargeTime(this.supply) * this.run.chargeFactor)
      const exhausted = !this.cell.active
      if (!wasReady && this.cell.ready) this.audio.play('ready')
      if (slice > 0 || this.cell.firing) this.stream(slice)
      if (exhausted) {
        this.endStream()
        if (this.threat) this.tip('共振耗尽 · 重新按住左键蓄力', 1.3)
      }
    }
    if (this.tap > 0) {
      this.fire()
      this.tap -= dt
    }
    this.audio.listen(this.pos, this.yaw)
    this.audio.station(dt, this.wave)
    this.advance(dt)
    if (this.ending || !this.playing) return
    for (const actor of this.actors) this.tickActor(actor, dt)
    if (this.ending) return
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]
      f.life -= dt
      if (f.v) {
        f.m.position.addInPlace(f.v.scale(dt))
        f.v.y -= dt * 11
        f.m.scaling.setAll(limit(f.life * 6))
      }
      if (f.m.name === 'bloom') f.m.visibility = limit(f.life / 0.107) ** 2
      if (f.life <= 0) {
        f.m.dispose()
        this.fx.splice(i, 1)
      }
    }
    for (let i = 0; i < 2; i++)
      if (this.valves[i]) {
        this.valves[i] = limit(this.valves[i] + dt * 0.81)
        this.wheels[i].rotation.z = pi * 2.75 * (1 - (1 - this.valves[i]) ** 3)
      }
    this.view.rotation.set(this.pitch - this.kick * 0.021, this.yaw, 0)
    const subject = this.actors.find((e) => e.active && (e.freeing || (this.cell.active && e.rule.separable)))
    const focus =
      subject &&
      this.rescue &&
      !this.dashTime &&
      !this.actors.some((e) => e !== subject && e.active && e.rule.alive)
        ? ease(dist(this.pos, subject.pos), 3.9, 6.2) * (1 - ease(subject.freeing, 1.27, separation))
        : 0
    this.focus = approach(this.focus, focus, dt * 6)
    this.view.fov = 1.088 - Math.max(this.aim * 0.31, this.focus * 0.245) + this.dashTime * 0.45
    this.hands.update(
      this.t,
      this.rescue,
      this.kick,
      this.aim,
      this.swap / 0.24,
      this.reload / reloadDuration,
      this.cell.energy,
      +stepping,
      this.hud(),
      this.cell.firing,
      {
        yaw: this.yaw,
        pitch: this.pitch,
        strafe: w.x * Math.cos(this.yaw) - w.z * Math.sin(this.yaw),
        danger: this.threatInView(),
        dodging: this.dashTime > 0,
        doubleDrum: this.run.has('drum')
      }
    )
    if (this.cell.firing && this.swap <= 0) {
      this.beam.trace(
        this.pos,
        this.forward(),
        this.yaw,
        Math.tan(this.view.fov / 2) / Math.tan(this.hands.camera.fov / 2),
        this.hands.muzzle(),
        this.beamEnd,
        this.t,
        !!this.contact
      )
    } else this.beam.hide()
    if (!this.onWard) this.fan.rotation.z += dt * (0.32 + 0.48 * this.wave)
    this.skin.contacts(this.actors)
    this.skin.frame(this.t, this.wheels, 0, this.onWard, this.arena.root.isEnabled())
    this.world.render()
    this.guide()
    this.hands.s.render()
  }
}
