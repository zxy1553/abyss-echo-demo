import { FreeCamera, V, pi } from '../graphics'
import { ease } from './worker-motion'
import type { AudioBus, Cue } from './audio'
import type { carapace } from './shell'

// One continuous helmet-camera take. World simulation and mission timers stay frozen.
const lines = [
  [0.22, 2.44, '七号', '总部，它在追我！'],
  [2.67, 4.74, '总部', '七号，别回头！'],
  [6.46, 8.54, '总部', '七号？听得见吗？'],
  [8.86, 11.63, '七号', '我……还活着？'],
  [11.87, 13.94, '七号', '刚才那东西呢？'],
  [14.11, 16.88, '七号', '总部，七号已抵达泵站。请求救援指令。']
] as const
const sounds: [number, Cue][] = [
  [0.08, 'splash'],
  [0.36, 'step'],
  [0.63, 'step'],
  [0.94, 'splash'],
  [1.19, 'step'],
  [1.39, 'snarl'],
  [1.52, 'step'],
  [1.79, 'splash'],
  [2.15, 'step'],
  [2.45, 'step'],
  [2.78, 'crawl'],
  [3.27, 'crawl'],
  [3.06, 'step'],
  [3.39, 'splash'],
  [3.65, 'hurt'],
  [3.96, 'splash'],
  [4.17, 'growl'],
  [4.91, 'swing'],
  [5.19, 'rupture'],
  [6.42, 'click'],
  [8.08, 'drip'],
  [9.41, 'splash'],
  [11.16, 'latch'],
  [14.1, 'click']
]
const get = (id: string) => document.getElementById(id)!
export const endOfOpening = 17.05
export class Opening {
  time = 0
  private hud = get('prologue')
  private layer = get('blink')
  private subtitle = get('spoken')
  private speaker = get('channel')
  private monitor = get('monitor')
  private readout = get('vitals')
  private cue = 0
  private from = new V(0, 1.62, -8.16)
  constructor(
    private camera: FreeCamera,
    private animal: ReturnType<typeof carapace>,
    private audio: AudioBus,
    private splash: (p: V, t: number) => void
  ) {
    this.from.copyFrom(camera.position)
    animal.root.scaling.setAll(1.09)
    this.hud.style.setProperty('--open', '1')
    this.hud.hidden = false
    this.layer.style.opacity = '1'
    this.subtitle.textContent = this.speaker.textContent = ''
    this.monitor.hidden = true
  }
  close() {
    this.hud.hidden = true
    this.camera.position.copyFrom(this.from)
    this.camera.rotation.setAll(0)
    this.camera.fov = 1.088
    this.animal.root.setEnabled(false)
    this.audio.stop()
  }
  render(dt: number) {
    const t = (this.time += dt)
    const { camera: c, animal: m } = this
    const { sin, cos } = Math
    // Accelerate into the glance, then stumble backwards as the hook rises.
    const glance = ease(t, 1.49, 2.38)
    const stumble = ease(t, 3.45, 4.13)
    const rising = ease(t, 9.51, 12.41)
    const lunge = ease(t, 4.79, 5.33)
    const awake = t > 6
    const stride = t * 11.34
    const run = (1 - stumble) * (1 - 0.58 * glance)
    const drop = stumble * (1 - rising)
    const distance = Math.min(t, 2.16) * 3.31 + Math.max(0, Math.min(t - 2.16, 1.56)) * 1.07
    const sway = (sin(stride) * 0.095 + 0.1 * sin(t * 3.9)) * run
    const pos = c.position
    pos.set(
      0.82 * (1 - glance) + sway - 0.31 * drop,
      1.62 + 0.064 * cos(stride * 2) * run - 1.26 * drop + 0.026 * sin(5 * t) * drop,
      this.from.z + (8.82 - distance) * (1 - stumble)
    )
    const scan = 0.32 * ease(t, 8.35, 9.85) - 0.72 * ease(t, 10, 11.59) + 0.4 * ease(t, 11.73, 13.89)
    c.rotation.set(
      0.062 * run +
        0.023 * sin(stride * 2) * run -
        0.33 * drop +
        (awake ? 0.46 * drop + 0.13 * sin(pi * rising) : -0.18 * lunge),
      pi * (1 - glance) + 0.03 * cos(stride) * run + scan,
      0.041 * sin(stride) * run +
        0.14 * sin(pi * glance) -
        0.51 * drop +
        0.14 * sin(pi * stumble) +
        (awake ? 0.13 * drop : 0)
    )
    c.fov = 1.155 - 0.105 * stumble + 0.038 * rising + 0.09 * lunge
    const hunter = m.root.position
    m.root.setEnabled(!awake)
    if (!awake) {
      const chase = Math.max(0, t - 2.08)
      hunter.set(
        0.36 * sin(t * 3.8) * (1 - stumble) - 0.31 * stumble,
        0.04 * Math.abs(sin(9 * t)) - 0.4 * lunge,
        2.45 - 2.14 * chase - 0.63 * ease(t, 2.05, 3.12) - 1.18 * lunge
      )
      m.root.rotation.y = Math.atan2(hunter.x - pos.x, hunter.z - pos.z)
      const draw = ease(t, 3.72, 4.85)
      m.pose(t, 0.52 + 0.44 * draw, draw - lunge, lunge, 1 - lunge, 0, 0.73 * lunge, 0, t * 10.7)
    }
    this.audio.listen(pos, c.rotation.y)
    if (t < 5.15 || t > 7.94) this.audio.station(dt, 0)
    if (t >= 5.15 && t - dt < 5.15) this.audio.stop()
    while (this.cue < sounds.length && sounds[this.cue][0] <= t) {
      const [, key] = sounds[this.cue++]
      const at = ['snarl', 'crawl', 'growl', 'swing'].includes(key) ? hunter : undefined
      this.audio.play(key, at)
      if (key === 'splash' || key === 'crawl' || key === 'swing') this.splash((at ?? pos).clone(), t)
    }
    const eyelid =
      1 -
      ease(t, 0, 0.48) +
      ease(t, 5.16, 5.21) -
      ease(t, 7.28, 8.52) +
      0.76 * (ease(t, 8.61, 8.8) - ease(t, 8.91, 9.29))
    this.layer.style.opacity = String(eyelid)
    this.monitor.hidden = t < 0.45 || (t >= 5.19 && t < 9.5)
    this.monitor.style.opacity = String(1 - ease(t, 15.7, 16.99))
    this.readout.textContent = awake ? '心率  — —' : '心率  ' + (137 + Math.floor(t * 4))
    const line = lines.find(([inAt, outAt]) => t >= inAt && t < outAt)
    this.speaker.textContent = line?.[2] ?? ''
    this.subtitle.textContent = line?.[3] ?? ''
    this.subtitle.parentElement!.hidden = !line
    this.hud.style.setProperty('--open', String(1 - ease(t, 16.45, 17)))
    return t >= endOfOpening
  }
}
