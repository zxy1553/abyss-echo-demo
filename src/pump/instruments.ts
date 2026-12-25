import { crewSize } from './rules'
const part = (id: string) => document.getElementById(id)!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const marks = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
const mode = (node: HTMLElement, key: string, value: string) => {
  if (node.dataset[key] === value) return false
  node.dataset[key] = value
  return true
}
function number(node: HTMLElement, name: string, value: number, unit = '') {
  const next = value.toFixed(3) + unit
  if (node.style.getPropertyValue(name) !== next) node.style.setProperty(name, next)
}
function read(node: Element, value: string) {
  if (node.textContent === value) return false
  node.textContent = value
  return true
}
function flash(node: Element, frames: Keyframe[], duration: number) {
  if (reduced.matches) return
  node.getAnimations().forEach((a) => {
    if (a.id === 'feedback') a.cancel()
  })
  node.animate(frames, { id: 'feedback', duration, easing: 'cubic-bezier(.16,.68,.26,1)' })
}
const arc = 'M-25.46 25.46 A36 36 0 1 1 25.46 25.46'
export function instruments() {
  part('life').insertAdjacentHTML(
    'beforebegin',
    `<svg aria-hidden="true" viewBox="-50 -50 100 100">
 <path d="${arc}" stroke="#3a423b" stroke-width="3"/>
 <path d="${arc}" id="healthArc" pathLength="100" stroke="currentColor" stroke-dasharray="100" stroke-width="3"/>
 ${marks(41, (i) => `<path d="M0 -32v${i % 5 === 0 ? 5 : 2.4}" transform="rotate(${(i - 20) * 6.75})" stroke="${i < 10 ? '#f58959' : '#f4dcb0'}" stroke-width="1.2"/>`)}
 <path class="needle" d="M-3 -38L0 -26L3 -38Z"/>
 <path class="ecg" d="M-18 18h9l3-3 3 9 4-14 3 8h4l2-3 3 3h5"/>
 <path d="M-5 31H5M0 26V36" stroke="#f6d3a0" stroke-width="2.5"/>
 </svg>`
  )
  part('crew').innerHTML = marks(
    crewSize,
    () =>
      `<svg viewBox="0 0 22 24"><path d="M4 16Q-1 4 11 2Q23 4 18 16L21 20H1Z"/><circle cx="11" cy="11" r="4.5"/><path d="M4 16H1V8h2m15 8h3V8h-2M8 2V.8h6V2"/></svg>`
  )
  for (const side of part('radio').querySelectorAll('i'))
    side.innerHTML = marks(
      12,
      (i) =>
        `<b style="--h:${[2, 3, 5, 3, 10, 6, 12, 5, 8, 3, 4, 2][i]}px;animation-delay:-${i * 0.217}s"></b>`
    )
}
function cylinder(capacity: number) {
  return `<svg viewBox="-50 -50 100 100">
 <defs>
 <radialGradient id="brass" cx=".34" cy=".24" r=".79"><stop stop-color="#ffedaf"/><stop offset=".4" stop-color="#e3ad58"/><stop offset=".81" stop-color="#87501e"/><stop offset="1" stop-color="#f6c477"/></radialGradient>
 <linearGradient id="steel" x2=".25" y2="1"><stop stop-color="#766755"/><stop offset=".3" stop-color="#242627"/><stop offset=".7" stop-color="#37342c"/><stop offset="1" stop-color="#111213"/></linearGradient>
 </defs>
 <circle r="37" fill="url(#steel)" stroke="#91714b" stroke-width=".8"/>
 ${marks(
   capacity,
   (
     i
   ) => `<g transform="rotate(${(i * 360) / capacity}) translate(0 -25) scale(${capacity === 6 ? 1 : 0.67})">
 <circle r="11.5" stroke="#080909" fill="#080b0c"/><circle r="9.7" stroke="#786447" stroke-width="1"/>
 <g class="shellBase"><circle r="9.5" fill="url(#brass)" stroke="#deb269" stroke-width=".7"/>
 <circle r="7.8" stroke="#66401b" stroke-width=".75"/><circle r="3.5" stroke="#67411f" stroke-width="1.4" fill="#ffe4ac"/></g>
 </g>`
 )}
 <path d="M0-13L4-7 11-7 9 0 11 7 4 7 0 13-4 7-11 7-9 0-11-7-4-7Z" stroke="#171710" fill="url(#steel)"/>
 <circle r="4.5" stroke="#d9b579" stroke-width="1.1" fill="#181710"/></svg>`
}
const resonator = `<svg viewBox="-50 -50 100 100">
 <circle r="28" stroke="currentColor" opacity=".45" stroke-width="1"/>
 <g class="winding" stroke="currentColor">${marks(3, (i) => `<path transform="rotate(${i * 120})" d="M0-23C24-22 35 11 2 15Q-12 17-9 4Q-3-9 5-3" stroke-width="2.2"/>`)}</g>
 <circle r="5" fill="currentColor"/>
 ${marks(30, (i) => `<path class="band" transform="rotate(${i * 12})" d="M0-31v-6" stroke-width="4.5"/>`)}
 </svg>`
function skill(id: string, ready: string, seconds: number, total: number) {
  const box = part(id)
  const charging = seconds > 0
  if (mode(box, 'cooling', charging ? 'yes' : 'no') && !charging)
    flash(box, [{ color: '#fff3c1', transform: 'scale(1.08)' }, {}], 350)
  read(
    box.querySelector('span')!,
    charging ? (id === 'cool' ? seconds.toFixed(1) : String(Math.ceil(seconds))) + ' s' : ready
  )
  number(box, '--remaining', Math.max(0, seconds / total))
}
type Reading = {
  health: number
  max: number
  dash: number
  dashTime: number
  sync: number
  cooldown: number
  rescue: boolean
  charge: number
  stream: boolean
  winding: boolean
  primed: boolean
  seconds: number
  progress: number
  contact: boolean
  ammo: number
  capacity: number
  reload: number
  kick: number
  aim: number
  unsafe: boolean
  freeing: boolean
  saved: number
  lost: number
  message: number
  tool: string
}
export class Instruments {
  private before?: Reading
  private turns = 0
  private slots: Element[] = []
  private line = ''
  private task = ''
  update(s: Reading) {
    const prev = this.before
    this.before = s
    const health = part('life'),
      gauge = health.parentElement!
    if (!prev || prev.health !== s.health || prev.max !== s.max) {
      const pct = Math.max(0, s.health / s.max)
      number(gauge, '--angle', 270 * pct - 135, 'deg')
      number(gauge, '--spent', 100 * (1 - pct))
      mode(gauge, 'low', pct <= 0.3 ? 'yes' : 'no')
      read(health, String(s.health))
      if (prev)
        flash(
          gauge,
          [
            { transform: 'translateX(-4px)' },
            { transform: 'translateX(3px)', filter: 'brightness(1.6)' },
            {}
          ],
          340
        )
    }
    skill('skill', '共生压制', s.sync, s.cooldown)
    skill('cool', '闪避', s.dash, s.dashTime)
    const task = part('objective')
    const objective = task.textContent!.replace(/\d+%/g, '%')
    if (this.task !== objective) {
      this.task = objective
      flash(task, [{ opacity: 0.55, transform: 'translateX(-.5em)', color: '#ffc570' }, {}], 400)
    }
    if (!prev || s.saved !== prev.saved || s.lost !== prev.lost) {
      const tally = part('tally')
      read(tally, '获救 ' + s.saved + '/' + crewSize + (s.lost ? '　失救 ' + s.lost : ''))
      Array.from(part('crew').children).forEach((icon, i) => {
        const state = i < s.saved ? 'saved' : i >= crewSize - s.lost ? 'lost' : 'pending'
        if (icon.getAttribute('class') !== state) {
          icon.setAttribute('class', state)
          if (prev) flash(icon, [{ transform: 'scale(1.9)', filter: 'brightness(2.5)' }, {}], 760)
        }
      })
      if (prev)
        flash(
          tally,
          [{ color: s.saved > prev.saved ? '#88ffda' : '#ff8462', transform: 'translateY(-4px)' }, {}],
          900
        )
    }
    const radio = part('radio')
    radio.hidden = s.message <= 0
    if (!radio.hidden) {
      const line = part('line').textContent!
      if (this.line !== line) {
        this.line = line
        flash(part('line'), [{ opacity: 0.3, transform: 'translateY(.4em)' }, {}], 300)
      }
      number(radio, '--fade', Math.min(1, s.message * 3))
    } else this.line = ''
    const rescue = s.rescue
    const dial = part('rounds'),
      panel = dial.parentElement!.parentElement!
    const change = !prev || rescue !== prev.rescue || s.capacity !== prev.capacity
    if (change) {
      mode(panel, 'type', rescue ? 'rescue' : 'revolver')
      dial.innerHTML = rescue ? resonator : cylinder(s.capacity)
      this.slots = Array.from(dial.querySelectorAll(rescue ? '.band' : '.shellBase'))
      this.turns = 0
      number(dial, '--turn', 0, 'deg')
      if (prev)
        flash(
          panel,
          [
            { transform: 'translateY(22%)', opacity: 0.3 },
            { transform: 'translateY(-3%)', offset: 0.75 },
            {}
          ],
          320
        )
    }
    read(part('tool'), s.tool)
    const count = rescue ? Math.floor(s.charge * 100) : s.ammo
    const amount = part('amount')
    if (
      read(
        amount,
        rescue ? (s.stream ? (Math.ceil(s.seconds * 10) / 10).toFixed(1) + 's' : count + '%') : String(count)
      ) &&
      !rescue &&
      prev
    )
      flash(amount, [{ color: '#ffd786', transform: 'translateY(-.12em)' }, {}], 220)

    mode(amount, 'max', rescue ? '' : ' / ' + s.capacity)
    const hint = part('weaponHint')
    read(
      hint,
      rescue
        ? s.unsafe
          ? '连接过深'
          : s.contact
            ? '正在剥离'
            : s.stream
              ? '持续共振'
              : s.primed
                ? '松开左键释放'
                : s.winding
                  ? '正在蓄力'
                  : '按住左键蓄力'
        : s.reload > 0
          ? '装填中'
          : s.ammo
            ? '右键瞄准'
            : 'R　换弹'
    )
    mode(panel, 'ready', rescue && (s.primed || s.contact) && !s.unsafe ? 'yes' : 'no')
    mode(panel, 'warn', rescue ? (s.unsafe ? 'yes' : 'no') : !s.ammo ? 'yes' : 'no')
    if (change || s.ammo !== prev.ammo || s.charge !== prev.charge) {
      const filled = rescue ? Math.floor(s.charge * this.slots.length) : s.ammo
      this.slots.forEach((node, i) => node.classList.toggle('live', i < filled))
      if (!rescue && !change && s.ammo < prev.ammo) {
        this.turns += 360 / s.capacity
        number(dial, '--turn', this.turns, 'deg')
      }
    }
    if (s.reload > 0 && (!prev || !prev.reload)) this.turns += 360
    if (s.reload > 0 || prev?.reload) {
      number(dial, '--turn', this.turns - 360 * s.reload, 'deg')
      mode(dial, 'loading', s.reload > 0 ? 'yes' : 'no')
    }
    const reticle = part('reticle')
    mode(
      reticle,
      'state',
      s.reload > 0 ? 'reload' : !rescue ? 'shot' : s.unsafe ? 'unsafe' : s.contact ? 'ready' : 'pulse'
    )
    if (s.primed && !prev?.primed)
      flash(
        part('focusRing'),
        [
          { transform: 'scale(1.9)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1, offset: 0.6 },
          { opacity: 0 }
        ],
        400
      )
    if (!prev || s.freeing !== prev.freeing) reticle.style.opacity = s.freeing ? '.2' : '1'
    number(part('sight'), '--spread', 1 + s.kick * 0.72 - s.aim * 0.32)
    number(reticle, '--fill', 360 * (s.reload > 0 ? 1 - s.reload : s.stream ? s.progress : s.charge), 'deg')
    if (!change && rescue && prev.contact && !s.contact && s.progress >= 0.99)
      flash(
        part('focusRing'),
        [
          { transform: 'scale(.8)', opacity: 1 },
          { transform: 'scale(1.9)', opacity: 0 }
        ],
        420
      )
  }
}
