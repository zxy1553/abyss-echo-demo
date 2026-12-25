import { rig } from './worker-rig'
import { Engine, FreeCamera, Scene, V, hex } from '../graphics'
import { station } from './station'
import { surfaces } from './material'
import { arms } from './hands'
import { miner, standing, separation } from './creature'

const el = (id: string) => document.getElementById(id)!
const canvas = el('view') as HTMLCanvasElement
const engine = new Engine(canvas, true)
const suit = new Scene(engine)
suit.clearColor = hex('#000000').toColor4(0)
const portrait = new FreeCamera('portrait', V.Zero(), suit)
portrait.minZ = 0.02
const worker = miner(suit, true)
const tools = arms(engine, false)
tools.s.autoClear = true
tools.s.clearColor = suit.clearColor
const room = new Scene(engine)
room.clearColor = hex('#07151b').toColor4()
const lens = new FreeCamera('station', V.Zero(), room)
lens.minZ = 0.035
const { fan } = station(room)
const finish = surfaces(room)
finish.apply()
finish.water()
const pages = [
  ['泵站工人', String(rig.length) + ' 根骨骼　/　挣脱、撑地与奔跑', '演示脱离', '返回受困姿势'],
  ['毁灭 · 左轮', '发蓝钢枪身　/　六膛转轮与外露击锤', '演示换弹', '静置'],
  ['救赎 · 共振仪', '39,070 三角面主体　/　机械表针与蓄力灯', '危险状态', '正常状态'],
  ['失联泵站', '07 号机组　/　进水口与回流管线', '查看电台', '查看入口']
]
let index = 0,
  yaw = 0,
  pitch = 0,
  zoom = 1,
  time = 0,
  variant = false,
  paused = false,
  started = 0
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('nav button'))
function reset() {
  yaw = [-0.68, 1.14, 1.04, 0][index]
  pitch = [0.075, 0.13, 0.19, 0.018][index]
  zoom = 1
}
function select(i: number) {
  index = i
  variant = false
  reset()
  tabs.forEach((t, j) => t.setAttribute('aria-pressed', String(i === j)))
  el('item').textContent = '0' + (i + 1) + ' / 04'
  el('title').textContent = pages[i][0]
  el('details').textContent = pages[i][1]
  el('action').textContent = pages[i][2]
}
tabs.forEach((tab, i) => (tab.onclick = () => select(i)))
el('action').onclick = () => {
  variant = !variant
  started = time
  el('action').textContent = pages[index][variant ? 3 : 2]
  if (index === 3) reset()
}
el('pause').onclick = () => {
  paused = !paused
  el('pause').textContent = paused ? '继续动作' : '暂停动作'
}
el('reset').onclick = reset
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId)
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  yaw += e.movementX * 0.009
  pitch = Math.min(1.22, Math.max(-1.22, pitch + e.movementY * 0.008))
}
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom = Math.max(0.42, Math.min(1.38, zoom * Math.exp(e.deltaY * 0.001)))
}
function orbit(camera: FreeCamera, center: V, r: number) {
  const a = r * zoom
  camera.position.set(
    -a * Math.sin(yaw) * Math.cos(pitch),
    a * Math.sin(pitch),
    -a * Math.cos(yaw) * Math.cos(pitch)
  )
  camera.position.addInPlace(center)
  camera.setTarget(center)
  camera.fov = 0.82
}
select(0)
window.onresize = () => engine.resize()
let lastFall = 0,
  escape = 0
engine.runRenderLoop(() => {
  if (!paused) time += Math.min(0.06, engine.getDeltaTime() * 0.001)
  if (index === 0) {
    const t = variant ? (time - started) % (separation + standing + 1.68) : 0
    orbit(portrait, new V(0, 0.836, -0.27), 3.47)
    // Keep the studio camera on the pelvis, while using the same simulation
    // as a release with an unobstructed floor. Pause also freezes the solver.
    const fall = Math.max(0, t - separation)
    if (fall > 0) {
      if (!lastFall) worker.beginFall([])
      const dt = fall - lastFall
      const rig = worker.dynamics
      rig?.advance(dt)
      escape = rig ? Math.max(0.001, rig.clock) : escape + dt
    } else escape = 0
    lastFall = fall
    worker.pose(time, 1, escape, Math.min(t, separation))
    suit.render()
  } else if (index === 3) {
    lens.position.set(0, variant ? 1.8 : 1.57, variant ? 8.6 : -8.65)
    lens.rotation.set(pitch, yaw, 0)
    lens.fov = 1.02 * zoom
    fan.rotation.z = time * 0.46
    finish.frame(time)
    room.render()
  } else {
    const rescue = index === 2
    const root = rescue ? tools.scan : tools.gun
    const scale = rescue ? 0.091 : 0.11
    orbit(tools.camera, new V(0, -0.29, rescue ? 1.4 : 0.29).scale(scale), scale * (rescue ? 4.95 : 4.4))
    const cycle = 0.5 - 0.5 * Math.cos(time * 2.34)
    tools.update(time, rescue, 0, 0, 0, variant ? cycle : 0, cycle, 0, variant)
    root.rotation.setAll(0)
    root.position.setAll(0)
    tools.s.render()
  }
})
