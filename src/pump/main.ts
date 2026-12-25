import { instrumentPanel, manualPage, clockText } from './kit'
import { rest } from './infirmary'
import { mapView } from './chart'
import { fresh, profileOf, storageKey, type Room, type Site, type Relic } from './expedition'
import { Engine } from '../graphics'
import { AudioBus } from './audio'
import { Mission, type Checkpoint } from './mission'
import { sequence, crewSize } from './rules'
const el = (id: string) => document.getElementById(id)!
instrumentPanel()
const canvas = el('view') as HTMLCanvasElement
const cover = el('cover'),
  dialog = el('dialog'),
  hud = el('hud')
const audio = new AudioBus()
let engine: Engine,
  game: Mission | undefined,
  phase: 'title' | 'brief' | 'loading' | 'play' | 'paused' | 'map' | 'hq' | 'end' = 'title'

let profile = fresh(),
  persist = true
try {
  profile = profileOf(localStorage.getItem(storageKey))
} catch {
  persist = false
}
function writeProfile() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(profile))
    persist = true
  } catch {
    persist = false
  }
}
function returnToBase(g: Mission, win: boolean) {
  if (phase !== 'end' || game !== g) return
  const xp = g.run.xp + g.saved + (win ? 2 : 0)
  profile.xp += xp
  if (win) profile.wins++
  writeProfile()
  headquarters(xp)
}
function headquarters(gained = 0) {
  if (game) {
    game.dispose()
    game = undefined
  }
  phase = 'hq'
  cover.hidden = true
  hud.hidden = true
  dialog.hidden = false
  rest(dialog, profile, gained, () => persist, writeProfile)
  el('homeBase').onclick = home
  el('depart').onclick = () => start()
}
function showMap(selected?: Room) {
  const g = game!
  if (phase === 'play') {
    phase = 'map'
    g.stop()
    dialog.hidden = false
    hud.hidden = true
  }
  if (phase !== 'map') return
  const id =
    selected ??
    (!g.routing
      ? g.room
      : g.nestWon && !g.run.cleared('nest')
        ? 'nest'
        : g.run.cleared('radio')
          ? 'boss'
          : g.run.cleared('cache')
            ? 'ward'
            : 'cache')
  dialog.innerHTML = mapView(g, id)
  for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-room]'))
    b.onclick = () => showMap(b.dataset.room as Room)
  for (const b of dialog.querySelectorAll<HTMLButtonElement>('[data-choose]'))
    b.onclick = () => {
      if (g.take(id as Site, b.dataset.choose as Relic)) {
        showMap()
        const cargo = dialog.querySelector('.carried:last-child')
        cargo?.classList.add('taken')
      }
    }
  const travel = document.getElementById('travel')
  if (travel)
    travel.onclick = () => {
      if (g.travel(id)) resume()
    }
  el('returnMap').onclick = resume
}
const renderMute = () => {
  el('mute').innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M11 4 5 9H2v6h3l6 5z ' +
    (audio.muted ? 'M16 9l6 6m0-6-6 6' : 'M15 8q4 4 0 8M18 5q7 7 0 14') +
    '"/></svg>'
}
renderMute()
el('wave').innerHTML = Array.from(
  { length: 20 },
  (_, i) =>
    '<i style="height:' + (6 + 32 * Math.sin(i * 0.49) ** 4) + 'px;animation-delay:-' + i * 0.72 + 's"></i>'
).join('')
el('mute').onclick = () => {
  audio.toggle()
  renderMute()
}
el('full').onclick = () => {
  void (
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  ).catch(() => {})
}
function home() {
  game?.dispose()
  game = undefined
  dialog.hidden = hud.hidden = true
  cover.hidden = false
  phase = 'title'
}
function resume() {
  dialog.hidden = true
  hud.hidden = false
  phase = 'play'
  game!.play()
}
function manual(paused: boolean) {
  phase = 'brief'
  cover.hidden = true
  dialog.hidden = false
  dialog.innerHTML = manualPage(paused)
  el('ok').onclick = paused ? () => pauseMenu() : home
}
function pauseMenu(confirming = false) {
  const g = game!
  phase = 'paused'
  dialog.hidden = false
  dialog.innerHTML = `<section class="halt"><small>07　/　${g.zone}　　${clockText(g.seconds)}</small>
  <h2>${confirming ? '放弃救援？' : '任务暂停'}</h2>
  <p>${confirming ? '本次行动进度和未结算的熟练度将丢失。' : '已救出 ' + g.saved + ' / ' + crewSize + ' 人　　剩余生命 ' + g.health}</p>
  <nav><button id="ok" class="command">继续救援</button>
   ${confirming ? '' : '<button id="book" class="command">救援手册</button>'}
   <button id="back" class="command">${confirming ? '确认放弃' : '返回标题'}</button>
  </nav></section>`
  el('ok').onclick = resume
  if (!confirming) el('book').onclick = () => manual(true)
  el('back').onclick = confirming ? home : () => pauseMenu(true)
}
function help() {
  if (phase !== 'play') return manual(false)
  game!.stop()
  hud.hidden = true
  pauseMenu()
}
function finish(win: boolean) {
  const g = game!
  g.stop()
  phase = 'end'
  hud.hidden = true
  dialog.hidden = false
  const xp = g.run.xp + g.saved + (win ? 2 : 0)
  const clue =
    g.saved === crewSize
      ? '四名工人在撤离点报到。耳机里却传来了第五个声音。'
      : g.saved
        ? '幸存者把一段录像发到了你的终端。'
        : '电台自动接通了入口监控。'
  const record = win
    ? `<div class="record"><p>隔离门　${g.interlock.correct ? '封锁融合体' : '两门开启'}　　供压　${g.supply === 'resonance' ? 'A 快速共振' : 'B 增压左轮'}　　防守　${g.link!.duration} 秒</p>
 <p>${clue}</p><p>录像里，冠体扑向七号。两个心跳短暂地重合，又各自恢复了节律。七号先睁开了眼，接着是肩上的另一只眼。</p>
 <blockquote>“总部，我还在。它也在。”</blockquote>
 <p>七号与精英冠体共生。人类意识仍在，剥离将同时终止双方生命。</p></div>`
    : `<div class="record"><h3>最后通讯　/　${g.zone}</h3><blockquote>“七号，收到请回答。”</blockquote>
 <p>${g.checkpoint ? '已记录病区入口。重试保留当时的装备和救援结果。' : '有肩囊先用左轮打破。没有肩囊、还在挣扎的逐处震开缠绕。钩爪落下前，按移动键配合 Shift 闪避。'}</p></div>`
  dialog.innerHTML = `<section class="desk report"><article class="folio"><small>泵站行动记录　/　07</small>
 <h2>${win ? '记录已上传' : '通讯中断'}</h2>
 <div class="stats">救出工人 <b>${g.saved} / ${crewSize}</b>　 失联 <b>${g.lost}</b>　 行动时间 <b>${clockText(g.seconds)}</b></div>
 ${record}</article><div class="seal">${win ? '已归档' : '失联'}</div>
 <aside class="instructions"><small>深海救援局　/　F1</small><h3>${win ? sequence(g.saved) : '信号丢失'}</h3>
 <p>回总部结算熟练度　<b>＋${xp}</b></p><nav>
 <button id="ok" class="command">${win ? '回总部休整' : g.checkpoint ? '从隔离病区重试' : '重新行动'}</button>
 ${win ? '' : '<button class="command" id="back">结束本局，回总部</button>'}</nav></aside></section>`
  el('ok').onclick = () => (win ? returnToBase(g, true) : start(g.checkpoint))
  if (!win) el('back').onclick = () => returnToBase(g, false)
}
function start(checkpoint?: Checkpoint, opening = false) {
  if (phase === 'loading') return
  phase = 'loading'
  game?.dispose()
  game = undefined
  audio.start()
  audio.play('lock')
  dialog.hidden = true
  try {
    if (!engine) {
      engine = new Engine(canvas, true, { alpha: false, stencil: true })
      engine.runRenderLoop(() => {
        if (phase === 'play') game?.frame()
      })
    }
    game = new Mission(engine, audio, help, finish, checkpoint, opening, profile.levels, () => showMap())
    cover.hidden = true
    resume()
  } catch (e) {
    console.error(e)
    phase = 'brief'
    dialog.hidden = false
    dialog.innerHTML =
      '<section class="halt"><h2>无法启动 3D 场景</h2><p>请使用支持 WebGL 2 的桌面浏览器，并检查硬件加速。</p><button class="command" id="ok">返回</button></section>'
    el('ok').onclick = home
  }
}
el('start').onclick = () => start(undefined, true)
el('manual').onclick = help
el('base').onclick = () => headquarters()
window.addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (phase === 'map' && ['Escape', 'KeyM', 'Tab'].includes(e.code)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    resume()
    return
  }
  if (e.code === 'KeyV') el('mute').click()
  if (phase === 'hq' && e.code === 'Escape') {
    home()
    return
  }
  if ((phase === 'paused' || phase === 'brief') && ['Escape', 'Tab'].includes(e.code)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    el('ok').click()
    return
  }
  if (phase === 'play' || phase === 'loading') return
  const arrow =
    ({ KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight' } as Record<string, string>)[
      e.code
    ] ?? e.code
  const enter = arrow === 'Enter' || arrow === 'NumpadEnter'
  if (!enter && !arrow.startsWith('Arrow')) return
  e.preventDefault()
  e.stopImmediatePropagation()
  const focus = document.activeElement
  if (enter && focus instanceof HTMLButtonElement && !focus.matches('.station')) {
    focus.click()
    return
  }
  if (phase === 'map') {
    const chosen = dialog.querySelector<HTMLButtonElement>('.station.chosen')!
    const actions = [...dialog.querySelectorAll<HTMLButtonElement>('.site button:enabled')]
    if (enter) {
      actions[0]?.focus()
      return
    }
    if (focus?.closest('.site')) {
      if (arrow === 'ArrowLeft' || arrow === 'ArrowRight') chosen.focus()
      else cycle(actions, arrow)
      return
    }
    const horizontal = arrow === 'ArrowLeft' || arrow === 'ArrowRight'
    const sign = arrow === 'ArrowLeft' || arrow === 'ArrowUp' ? -1 : 1
    let best = Infinity,
      next = chosen
    for (const node of dialog.querySelectorAll<HTMLButtonElement>('.station')) {
      const dx = Number(node.dataset.x) - Number(chosen.dataset.x),
        dy = Number(node.dataset.y) - Number(chosen.dataset.y)
      const forward = sign * (horizontal ? dx : dy),
        side = Math.abs(horizontal ? dy : dx)
      const score = forward + side * 2
      if (forward > 0 && score < best) {
        best = score
        next = node
      }
    }
    if (next !== chosen) next.click()
    dialog.querySelector<HTMLButtonElement>('.station.chosen')!.focus()
    return
  }
  const commands = phase === 'title' ? el('home') : dialog
  if (enter) commands.querySelector<HTMLButtonElement>('#depart,#start,#ok')?.click()
  else
    cycle(
      [...commands.querySelectorAll<HTMLButtonElement>('button:enabled:not([aria-disabled="true"])')],
      arrow
    )
})

function cycle(buttons: HTMLButtonElement[], direction: string) {
  if (!buttons.length) return
  const active = document.activeElement instanceof HTMLButtonElement ? document.activeElement : buttons[0]
  const index = buttons.indexOf(active)
  const step = direction === 'ArrowUp' || direction === 'ArrowLeft' ? -1 : 1
  buttons[(Math.max(0, index) + buttons.length + step) % buttons.length].focus()
}
