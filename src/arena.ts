import {
  Engine,
  Scene,
  FreeCamera,
  V,
  Mesh,
  Node,
  node,
  pi,
  paint,
  ball,
  rod,
  studio,
  PointLight,
  hex
} from './graphics'
import { Run, stages } from './game'
import { room, layout, Block, creature } from './world'
import { weapon } from './weapon'
import { move, sphere, surface } from './physics'
import { sound } from './sound'

const ui = (id: string) => document.getElementById(id)!
const flat = (v: V) => new V(v.x, 0, v.z)
const gap = (a: V, b: V) => flat(a.subtract(b)).length()
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const bar = (ratio: number, color = '') =>
  `<i class="bar"><u style="width:${clamp(ratio) * 100}%;${color ? 'background:' + color : ''}"></u></i>`
type Enemy = ReturnType<typeof creature> & {
  kind: number
  hp: number
  max: number
  r: number
  timer: number
  seed: number
  flash: number
}
type Orb = { mesh: Mesh; dir: V; speed: number; kind: number; life: number; bounce: boolean; owner: Enemy }
type Fx = { mesh: Mesh; time: number; velocity?: V }
export class Arena {
  private canvas: HTMLCanvasElement
  private events = new AbortController()
  private world!: Scene
  private hands!: Scene
  private cam!: FreeCamera
  private model!: ReturnType<typeof weapon>
  private flame!: Mesh
  private glow!: PointLight
  private exit!: () => void
  private blocks: Block[] = []
  private objects!: Node
  private enemies: Enemy[] = []
  private orbs: Orb[] = []
  private effects: Fx[] = []
  private boss = false
  private clear = false
  private active = false
  private captured = false
  private keys = new Set<string>()
  private firing = false
  private queued = 0
  private ads = false
  private aim = 0
  private yaw = 0
  private pitch = 0
  private recoil = 0
  private time = 0
  private step = 0
  private dashTime = 0
  private dashDir = V.Zero()
  private sinceWheel = 0
  private sinceSwitch = 0
  private hurt = 0
  private heal = 0
  private mark = 0
  private msg = 0
  private prev = 0
  private shots = 0
  private lockFailed = false
  private get pos() {
    return this.cam.position
  }
  private get stage() {
    return stages[this.run.stage]
  }
  constructor(
    private engine: Engine,
    private run: Run,
    private finish: (won: boolean) => void,
    private reward: () => void,
    private pause: () => void
  ) {
    this.canvas = engine.getRenderingCanvas()!
    this.resize()
    const opts = { signal: this.events.signal }
    window.addEventListener('resize', () => this.resize(), opts)
    window.addEventListener(
      'blur',
      () => {
        if (this.active) this.pause()
      },
      opts
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.active) return
        this.keys.add(e.code)
        if (e.code === 'Tab') e.preventDefault()
        if (e.repeat) return
        if (e.code === 'Tab' || e.code === 'Escape') this.pause()
        if (e.code === 'KeyQ') this.swap()
        if (e.code === 'KeyR') {
          this.run.startReload()
          if (this.run.reload) sound('swap')
        }
        if (e.code.startsWith('Shift') && !this.run.dash) {
          this.dashDir = this.walk()
          if (!this.dashDir.lengthSquared()) this.dashDir = flat(this.direction()).normalize()
          this.run.dash = 2.1 / this.run.scale(5)
          this.dashTime = 0.16
          sound('dash')
        }
        if (e.code === 'KeyE' && this.clear && gap(this.pos, new V(0, 0, 15)) < 3.5) this.enter(true)
      },
      opts
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), opts)
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (document.pointerLockElement === this.canvas) {
          this.captured = true
          this.lockFailed = false
        } else if (this.captured && this.active) this.pause()
        else this.captured = false
      },
      opts
    )
    document.addEventListener(
      'pointerlockerror',
      () => {
        this.lockFailed = true
      },
      opts
    )
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!this.active || (!this.captured && !this.lockFailed)) return
        const k = 0.00235 * (1 - this.aim * 0.39)
        this.yaw += e.movementX * k
        this.pitch = Math.max(-1.37, Math.min(1.37, this.pitch + e.movementY * k))
      },
      opts
    )
    this.canvas.addEventListener(
      'mousedown',
      (e) => {
        if (!this.active) return
        if (!this.captured) this.lock()
        if (e.button === 0) {
          this.firing = true
          this.queued = 0.14
        }
        if (e.button === 2) this.ads = true
      },
      opts
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 0) this.firing = false
        if (e.button === 2) this.ads = false
      },
      opts
    )
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts)
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.active && this.time - this.sinceWheel > 0.27) {
          this.sinceWheel = this.time
          this.swap()
        }
      },
      opts
    )
    this.enter(false)
  }
  private resize() {
    const scale = Math.min(window.devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight)
    this.engine.setSize(Math.floor(innerWidth * scale), Math.floor(innerHeight * scale))
  }
  private lock() {
    try {
      this.canvas.requestPointerLock()?.catch(() => (this.lockFailed = true))
    } catch {
      this.lockFailed = true
    }
  }
  play() {
    this.resize()
    this.active = true
    this.prev = performance.now()
    this.lock()
  }
  stop() {
    this.active = false
    this.keys.clear()
    this.ads = this.firing = this.captured = false
    this.queued = 0
    if (document.pointerLockElement) document.exitPointerLock()
  }
  dispose() {
    this.stop()
    this.events.abort()
    this.world.dispose()
    this.hands.dispose()
  }
  next(index: number) {
    this.run.current = index
    this.enter(this.run.stage === 4)
    if (this.run.gun.evolved) this.message('血肉共生已激活　·　次级弹自动追猎', 2.7)
  }
  private equip() {
    this.hands?.dispose()
    const s = (this.hands = new Scene(this.engine))
    studio(s)
    s.autoClear = false
    s.autoClearDepthAndStencil = true
    const camera = new FreeCamera('hands', V.Zero(), s)
    camera.minZ = 0.035
    camera.fov = 1.02
    this.model = weapon(s, this.run.gun, true)
    this.model.root.scaling.setAll(0.099)
    this.flame = ball(
      this.model.root,
      paint(s, '#ffdf82', 0, 1),
      0,
      0.127,
      [2.35, 4.23, 2.46][this.run.gun.id],
      0.51,
      0.61,
      1.27,
      5
    )
    this.glow = new PointLight('flash', new V(0.13, -0.014, 0.56), s)
    this.glow.diffuse = hex('#ff932c')
    this.glow.range = 0.75
    this.glow.intensity = 0
    this.recoil = 0
  }
  private enter(boss: boolean) {
    const r = this.run
    this.world?.dispose()
    this.boss = boss
    this.clear = false
    this.time = 0
    this.yaw = this.pitch = this.aim = this.hurt = this.heal = this.mark = this.dashTime = this.sinceWheel = 0
    this.shots = 0
    this.queued = 0
    this.firing = this.ads = false
    this.orbs = []
    this.enemies = []
    this.effects = []
    r.reload = r.swap = r.dash = 0
    r.invulnerable = 1
    for (const gun of r.weapons) {
      gun.ammo = gun.spec.ammo
      gun.cooldown = 0
    }
    r.hp = Math.min(r.hp + (boss ? 15 : 24), r.maxHp)
    const s = (this.world = new Scene(this.engine))
    this.objects = node(s)
    this.cam = new FreeCamera('eye', new V(0, 1.64, -11.5), s)
    this.cam.minZ = 0.049
    this.cam.maxZ = 85
    this.blocks = layout(r.stage, boss)
    this.exit = room(s, this.blocks, r.stage, boss)
    if (boss) {
      this.spawn(r.stage, 0, 6)
      if (r.stage >= 1) for (const sign of [-1, 1]) this.spawn(-1, sign * 3.6, 3)
    } else {
      this.spawn(-1, 0, -0.7)
      this.spawn(-2, 2.61, 5.5)
      this.spawn(-1, -3.44, 1.3)
      if (r.stage > 0) this.spawn(-2, -1.4, 9)
      if (r.stage >= 2) this.spawn(-1, 3, -2)
      if (r.stage >= 3) this.spawn(-2, -8, 3)
    }
    this.equip()
    this.message(
      boss
        ? this.stage.tell
        : r.stage === 0
          ? 'WASD 移动　·　左键射击　·　Q 切枪　·　Shift 闪避'
          : '清除守卫　·　击败首领获得强化',
      3.5
    )
    this.updateHud()
  }
  private spawn(kind: number, x: number, z: number) {
    const r = kind < 0 ? 0.69 : kind === 4 ? 2.03 : 1.59
    const hp = kind < 0 ? 60 + this.run.stage * 5 : [460, 580, 680, 855, 1320][kind]
    const obj = creature(this.world, kind, r)
    obj.root.position.set(x, kind < 0 ? 1.45 : 2.32, z)
    this.enemies.push({
      ...obj,
      kind,
      r,
      hp,
      max: hp,
      timer: 1.75 + this.enemies.length * 0.41,
      seed: this.enemies.length * 2.85,
      flash: 0
    })
  }
  private swap() {
    if (this.run.swap) return
    this.run.switch()
    this.sinceSwitch = this.run.swap
    this.queued = 0
    sound('swap')
    this.equip()
  }
  private message(text: string, t = 1.6) {
    ui('note').textContent = text
    this.msg = t
  }
  private direction() {
    const c = Math.cos(this.pitch)
    return new V(Math.sin(this.yaw) * c, -Math.sin(this.pitch), Math.cos(this.yaw) * c)
  }
  private walk() {
    const x = +this.keys.has('KeyD') - +this.keys.has('KeyA'),
      z = +this.keys.has('KeyW') - +this.keys.has('KeyS')
    return new V(
      x * Math.cos(this.yaw) + z * Math.sin(this.yaw),
      0,
      z * Math.cos(this.yaw) - x * Math.sin(this.yaw)
    ).normalize()
  }
  private trace(a: V, b: V, tone: string, d = 0.018) {
    if (V.DistanceSquared(a, b) < 0.001) return
    const mesh = rod(this.objects, paint(this.world, tone, 0, 1), a, b, d, d * 0.39, 5)
    this.effects.push({ mesh, time: 0.088 })
  }
  private burst(pos: V, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const mesh = ball(
        this.objects,
        paint(this.world, color, 0, 1),
        pos.x,
        pos.y,
        pos.z,
        0.046 + Math.random() * 0.083,
        undefined,
        undefined,
        3
      )
      this.effects.push({
        mesh,
        time: Math.random() * 0.23 + 0.1,
        velocity: new V(Math.random() - 0.5, Math.random() - 0.26, Math.random() - 0.5).scale(7)
      })
    }
  }
  private damage(amount: number, orb?: Orb) {
    const r = this.run
    if (r.invulnerable > 0) return
    r.hp = Math.max(0, r.hp - amount)
    r.invulnerable = 0.48
    this.hurt = 0.48
    sound('hurt')
    if (orb?.kind === 0 && orb.owner.hp > 0) {
      orb.owner.hp = Math.min(orb.owner.max, orb.owner.hp + amount * 2)
      this.trace(this.pos, orb.owner.root.position, '#ff374a', 0.12)
    }
  }
  private shoot() {
    const r = this.run,
      w = r.gun,
      g = w.spec,
      aim = this.direction()
    if (!r.fire()) return
    this.queued = 0
    sound(w.id === 1 ? 'blast' : w.id === 0 ? 'shot' : 'auto')
    this.recoil = 1
    let healed = false,
      hit = false
    const muzzle = this.pos
      .add(aim.scale(0.67))
      .add(
        new V(0.16 * Math.cos(this.yaw) * (1 - this.aim), -0.111, -0.16 * Math.sin(this.yaw) * (1 - this.aim))
      )
    const random = (n: number) => (Math.random() - 0.5) * n * 2
    const cast = (origin: V, dir: V, power: number, secondary = false, ignore?: Enemy, bounced = false) => {
      let best = secondary && w.evolved ? -1.01 : 0.987
      let target: Enemy | undefined
      if (secondary ? w.evolved : w.slots.includes(1)) {
        for (const e of this.enemies) {
          if (e === ignore || e.hp <= 0) continue
          const v = e.root.position.subtract(origin),
            len = v.length()
          const dot = V.Dot(v.normalize(), dir)
          if (dot > best && len < surface(origin, v, this.blocks).t) {
            best = dot
            target = e
          }
        }
        if (target)
          dir = V.Lerp(
            dir,
            target.root.position.subtract(origin).normalize(),
            secondary ? 1 : 0.78
          ).normalize()
      }
      const wall = surface(origin, dir, this.blocks)
      let n = wall.t,
        victim: Enemy | undefined
      for (const e of this.enemies) {
        if (e === ignore || e.hp <= 0) continue
        const dist = sphere(origin, dir, e.root.position, e.r)
        if (dist < n) {
          n = dist
          victim = e
        }
      }
      const point = origin.add(dir.scale(n))
      const color = secondary ? (w.evolved ? '#ff4865' : '#b6fa5d') : bounced ? '#55eeff' : '#ffe095'
      this.trace(secondary || bounced ? origin : muzzle, point, color, secondary ? 0.038 : 0.021)
      if (!victim) {
        if (w.slots.includes(3) && !bounced) {
          dir[wall.axis] *= -1
          cast(point.add(dir.scale(0.002)), dir, power, secondary, ignore, true)
        }
        return
      }
      hit = true
      victim.hp -= power
      victim.flash = 0.13
      this.burst(point, color, 2)
      if (!healed && w.slots.includes(0) && r.hp < r.maxHp) {
        r.hp = Math.min(r.maxHp, r.hp + 3)
        healed = true
        this.heal = 0.26
      }
      if (w.slots.includes(2) && !secondary) {
        for (const sign of [-1, 1]) {
          const v = dir.add(new V(sign * 0.35 * dir.z, random(0.155), -sign * 0.35 * dir.x)).normalize()
          cast(point, v, power * 0.45, true, victim)
        }
      }
    }
    const spread = g.spread * (1 - this.aim * 0.46)
    for (let i = 0; i < g.pellets; i++)
      cast(
        this.pos,
        aim.add(new V(random(spread), random(spread), random(spread))).normalize(),
        g.damage * r.scale(1)
      )
    if (hit) {
      this.mark = 0.13
      sound('hit')
    }
    this.pitch = Math.max(-1.37, this.pitch - (w.id === 1 ? 0.035 : w.id === 0 ? 0.019 : 0.006))
  }
  private launch(owner: Enemy, kind: number, origin: V, dir: V, speed: number) {
    const tone = kind < 0 ? '#ff7547' : stages[kind].color
    const mesh = ball(
      this.objects,
      paint(this.world, tone, 0, 1),
      origin.x,
      origin.y,
      origin.z,
      kind === 2 ? 0.61 : 0.366,
      undefined,
      undefined,
      6
    )
    ball(mesh, paint(this.world, '#fff4c9', 0, 1), 0, 0, 0, 0.201, 0.201, 0.456, 4)
    this.orbs.push({ mesh, dir, speed, kind, life: 0, bounce: kind === 3, owner })
  }
  private think(e: Enemy, dt: number) {
    const p = e.root.position
    const toward = flat(this.pos.subtract(p)),
      dist = toward.length()
    toward.normalize()
    const side = new V(toward.z, 0, -toward.x)
    const melee = e.kind === -1,
      isBoss = e.kind >= 0
    const stop = melee ? 1.36 : isBoss ? 6 : 8
    const blocked = surface(p, toward, this.blocks).t < dist
    const swing = Math.sin(this.time * 1.28 + e.seed)
    let motion = toward
      .scale(dist > stop ? 1 : melee ? 0 : dist < stop - 2 ? -0.62 : 0)
      .add(side.scale(melee ? 0.11 * swing : 0.72 * swing))
    if (blocked) motion = motion.add(side.scale(Math.cos(e.seed) >= 0 ? 1 : -1))
    if (e.timer < 0.44 && !melee) motion.scaleInPlace(0.18)
    move(p, motion.scale(dt * (melee ? 2.82 : isBoss ? 1.74 : 1.64)), e.r * 0.82, this.blocks)
    for (const other of this.enemies) {
      if (e === other) continue
      const v = flat(p.subtract(other.root.position))
      if (v.length() < e.r + other.r + 0.2) move(p, v.normalize().scale(dt * 2.62), e.r * 0.82, this.blocks)
    }
    p.y = (isBoss ? e.r + 0.64 : melee ? 1.27 : 1.78) + 0.21 * Math.sin(this.time * 2.6 + e.seed)
    e.shadow.position.x = p.x
    e.shadow.position.z = p.z
    e.root.rotation.y = Math.atan2(-toward.x, -toward.z)
    e.flash = Math.max(0, e.flash - dt)
    e.shell.rotation.z = e.flash * 1.29 + swing * 0.064
    e.halo.rotation.z += dt * (e.timer < 0.55 ? 3.8 : 0.68)
    e.halo.scaling.setAll(1 + (!melee ? clamp(1 - e.timer / 0.65) * 0.34 : 0))
    if (dist < e.r + 0.86) this.damage(isBoss ? 17 : 9)
    if (dist < e.r + 0.55 && this.dashTime <= 0)
      move(this.pos, toward.scale(e.r + 0.55 - dist), 0.39, this.blocks)
    if (melee) return
    e.timer -= dt
    if (e.timer > 0) return
    const kind = e.kind === 4 ? this.shots++ % 4 : e.kind
    const count = kind < 0 ? 1 : [3, 2, 1, 5][kind],
      dir = this.pos.subtract(p).normalize()
    sound('enemy')
    for (let i = 0; i < count; i++) {
      const d = dir.add(side.scale((i - (count - 1) / 2) * (kind === 1 ? 0.48 : 0.195))).normalize()
      this.launch(e, kind, p, d, kind === 1 ? 5.65 : kind === 2 ? 6.7 : isBoss ? 9.35 : 7.45)
    }
    e.timer = isBoss ? (e.kind === 4 ? 1.24 : 1.88) : 2.47
  }
  private advanceShots(dt: number) {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i],
        p = o.mesh.position
      o.life += dt
      if (o.kind === 1 && o.life < 2.45)
        o.dir = V.Lerp(o.dir, this.pos.subtract(p).normalize(), dt * 1.83).normalize()
      const wall = surface(p, o.dir, this.blocks),
        len = o.speed * dt
      let remove = o.life > 5.9
      if (wall.t <= len) {
        p.addInPlace(o.dir.scale(Math.max(0, wall.t - 0.002)))
        if (o.bounce) {
          o.dir[wall.axis] *= -1
          o.bounce = false
        } else remove = true
      } else p.addInPlace(o.dir.scale(len))
      if (gap(p, this.pos) < 0.59 && p.y < 2.05) {
        this.damage(o.kind < 0 ? 8 : 13, o)
        remove = true
      }
      if (o.kind === 2 && (remove || o.life > 1.04 || gap(p, this.pos) < 3.9)) {
        for (let k = 0; k < 9; k++)
          this.launch(o.owner, -2, p, new V(Math.cos((k * pi * 2) / 9), 0, Math.sin((k * pi * 2) / 9)), 6.9)
        remove = true
      }
      if (remove) {
        o.mesh.dispose()
        this.orbs.splice(i, 1)
      }
    }
  }
  private removeDead() {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      if (e.hp > 0) continue
      this.run.xp += e.kind === 4 ? 120 : e.kind >= 0 ? 65 : 12
      this.run.kills++
      this.burst(e.root.position, '#ffa941', 16)
      e.root.dispose()
      e.shadow.dispose()
      this.enemies.splice(i, 1)
    }
    if (this.clear || this.enemies.length) return
    this.clear = true
    this.orbs.forEach((o) => o.mesh.dispose())
    this.orbs = []
    sound('heal')
    if (this.boss) {
      if (this.run.stage >= 4) this.finish(true)
      else this.reward()
    } else {
      this.exit()
      this.message('守卫已清除　·　前往发光的编号门', 3)
    }
  }
  private animate(dt: number, moving: boolean) {
    const r = this.run,
      g = r.gun
    const { root, slide, organ } = this.model
    this.recoil = Math.max(0, this.recoil - dt * (g.id === 2 ? 10 : 5.2))
    this.step += dt * (moving ? 10 : 1.9)
    const sway = moving ? 0.008 : 0.0018
    const reload = Math.sin((pi * r.reload * r.scale(3)) / g.spec.reload)
    const swap = r.swap / (this.sinceSwitch || 1)
    const bob = Math.sin(this.step) * sway * (1 - this.aim)
    root.position.set(
      0.177 * (1 - this.aim) + bob,
      -0.157 + 0.071 * this.aim + Math.cos(this.step * 2) * sway * 0.58 - 0.057 * reload - 0.26 * swap,
      0.466 - 0.052 * this.recoil + 0.032 * reload
    )
    root.rotation.set(
      -0.032 - 0.142 * this.recoil - 0.31 * reload + 0.37 * swap,
      -0.205 * (1 - this.aim) - 0.42 * reload,
      -0.068 * (1 - this.aim) + reload * 0.72 + bob
    )
    slide.rotation.z = g.id === 0 ? (pi * 2 * r.reload * r.scale(3)) / g.spec.reload : 0
    slide.position.x = g.id === 0 ? -0.432 * reload : 0
    slide.rotation.x = g.id === 1 ? 0.53 * reload : 0
    slide.position.z = g.id === 2 ? -0.246 * this.recoil : 0
    organ.scaling.setAll(
      1 + Math.sin(this.time * 5) * (g.evolved ? 0.07 : 0.028) + this.heal * 0.217 + reload * 0.081
    )
    this.flame.setEnabled(this.recoil > 0.74)
    this.glow.intensity = clamp((this.recoil - 0.6) * 2.5) * 3
    this.cam.rotation.set(this.pitch, this.yaw, -bob * 0.59)
    this.cam.fov = 1.19 - this.aim * 0.37 + 0.069 * clamp(this.dashTime * 7)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i]
      fx.time -= dt
      if (fx.velocity) {
        fx.mesh.position.addInPlace(fx.velocity.scale(dt))
        fx.velocity.y -= 12 * dt
      }
      if (fx.time <= 0) {
        fx.mesh.dispose()
        this.effects.splice(i, 1)
      }
    }
  }
  private updateHud() {
    const r = this.run,
      w = r.gun,
      b = this.enemies.find((e) => e.kind >= 0)
    const put = (id: string, html: string) => {
      const el = ui(id)
      if (el.dataset.prev !== html) {
        el.innerHTML = html
        el.dataset.prev = html
      }
    }
    put(
      'zone',
      `<strong>0${r.stage + 1}</strong>　${r.stage === 4 ? '终局' : this.boss ? '首领房' : '勘探遗址'}<small>${this.clear ? '前往编号门 0' + (r.stage + 1) : '剩余敌人　' + this.enemies.length}　/　Tab 查看构筑</small>`
    )
    put('target', b ? this.stage.name + bar(b.hp / b.max, this.stage.color) : '')
    put(
      'health',
      `<b>${r.hp}</b> / ${r.maxHp}${bar(r.hp / r.maxHp)}<small>Shift　${r.dash ? '闪避冷却 ' + r.dash.toFixed(1) + ' s' : '闪避就绪'}</small>`
    )
    put(
      'ammo',
      `${w.evolved ? '<strong>血肉共生　</strong>' : ''}${w.spec.name}　<b>${w.ammo}</b> / ${w.spec.ammo}<small>${w.slots.map((i) => stages[i].gift).join(' · ')}　Q　${r.weapons[1 - r.current].spec.name}</small>`
    )
    put(
      'prompt',
      this.clear && gap(this.pos, new V(0, 0, 15)) < 3.5
        ? '<kbd>E</kbd>　挑战 ' + this.stage.name
        : r.reload
          ? '换弹中…'
          : !w.ammo
            ? 'R 换弹　/　Q 切枪'
            : this.lockFailed
              ? '点击画面锁定鼠标'
              : ''
    )
    ui('hit').style.opacity = this.mark > 0 ? '1' : '0'
    ui('flash').style.boxShadow =
      this.hurt > 0
        ? 'inset 0 0 135px rgba(255,48,24,' + this.hurt * 1.8 + ')'
        : this.heal > 0
          ? 'inset 0 0 95px rgba(0,255,177,' + this.heal * 2 + ')'
          : ''
    if (this.msg <= 0) ui('note').textContent = ''
  }
  frame() {
    const now = performance.now(),
      dt = Math.min(0.05, (now - this.prev) / 1000)
    this.prev = now
    this.time += dt
    this.msg -= dt
    this.hurt -= dt
    this.heal = Math.max(0, this.heal - dt)
    this.mark -= dt
    const r = this.run
    r.tick(dt)
    this.aim += ((this.ads && !r.reload && !r.swap ? 1 : 0) - this.aim) * Math.min(1, dt * 15)
    const walk = this.walk()
    move(
      this.pos,
      this.dashTime > 0
        ? this.dashDir.scale(dt * 24)
        : walk.scale(dt * 5.9 * r.scale(2) * (1 - this.aim * 0.41)),
      0.39,
      this.blocks
    )
    this.dashTime -= dt
    if (this.queued > 0 || (this.firing && r.gun.id === 2)) this.shoot()
    this.queued -= dt
    this.removeDead()
    if (!this.active) return
    for (const e of this.enemies) this.think(e, dt)
    this.advanceShots(dt)
    if (r.hp <= 0) {
      this.finish(false)
      return
    }
    this.animate(dt, walk.lengthSquared() > 0)
    this.updateHud()
    this.world.render()
    this.hands.render()
  }
}
