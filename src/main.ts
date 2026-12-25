import { Engine, portraits } from './graphics'
import { weapon } from './weapon'
import { guns, stages, Weapon, Run, level, points, readProfile, perks, bonuses } from './game'
import { Arena } from './arena'
import { sound, audio } from './sound'

const el = (id: string) => document.getElementById(id)!
const canvas = el('view') as HTMLCanvasElement,
  screen = el('screen'),
  modal = el('modal'),
  hud = el('hud')
const paths = {
  sound: 'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8M18 5q7 7 0 14',
  mute: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  badge: 'M12 2 21 6v9l-9 7-9-7V6z M7 10l5-3 5 3m-10 4 5-3 5 3',
  check: 'M5 12l5 5L20 6',
  go: 'm5 5 7 7-7 7m8-14 7 7-7 7',
  bullet: 'M4 20V8l2-5 2 5v12zM4 16h4M14 20V8l2-5 2 5v12zM14 16h4',
  mode: 'M2 12h5m10 0h5M12 2v5m0 10v5 M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  keyboard: 'M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8'
}
const icon = (key: keyof typeof paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${key === 'check' ? 3 : 1.8}" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
const logo = `<div class="logo"><svg viewBox="0 0 52 52" fill="currentColor"><path d="M1 6 21 15 25 46 5 24 4 18 17 29 16 20 2 13ZM51 6 31 15 27 46 47 24 48 18 35 29 36 20 50 13ZM26 1 31 10 26 14 21 10Z"/></svg><div>深渊回响<small>ABYSS ECHO</small></div></div>`
const title = (t: string) => `<div class="cap"><i></i><h1>${t}</h1><i></i></div>`
const button = (id: string, label: string) =>
  `<button class="start" id="${id}">${label}${icon('go')}</button>`
const click = (id: string, fn: () => void) =>
  (el(id).onclick = () => {
    sound('click')
    fn()
  })
const key = 'abyss-echo.profile.v1'
let saved = true
function load() {
  try {
    return readProfile(localStorage.getItem(key))
  } catch {
    saved = false
    return readProfile(null)
  }
}
const profile = load()
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(profile))
  } catch {
    saved = false
  }
}
let pics: string[] = [],
  selected = [0, 1],
  engine: Engine,
  arena: Arena | undefined,
  run: Run
let phase: 'init' | 'home' | 'play' | 'pause' | 'reward' | 'end' = 'init'
function home() {
  phase = 'home'
  arena?.dispose()
  arena = undefined
  screen.hidden = false
  screen.className = ''
  hud.hidden = true
  screen.innerHTML = `<header>${logo}<div class="tools"><button id="stats" class="level" title="角色成长">${icon('badge')}<b>LV. ${String(level(profile)).padStart(2, '0')}<i><u style="width:${level(profile) === 50 ? 100 : profile.xp % 100}%"></u></i></b>${points(profile) ? '<em>＋' + points(profile) + '</em>' : ''}</button>
  <button id="sound" class="icon" title="音效开关">${icon(audio.on ? 'sound' : 'mute')}</button><button class="icon" id="full" title="切换全屏">${icon('full')}</button></div></header>
  <main>${title('武器整备')}<p class="subtitle">选择 <strong>2</strong> 把武器进入地牢，战斗中可自由切换</p>
  <div class="inventory">${guns
    .map((g, i) => {
      const n = selected.indexOf(i)
      return `<button data-id="${i}" aria-pressed="${n >= 0}" class="card ${n >= 0 ? 'chosen' : ''}">
      <span class="tag"><b>${i + 1}</b>${['待选', '主武器', '副武器'][n + 1]}</span>${n >= 0 ? '<span class="corner">' + icon('check') + '</span>' : ''}
      <div class="gun"><img draggable="false" alt="" src="${pics[i]}"></div>
      <div class="detail"><div><h2>${g.name}</h2><p>${g.role}</p></div>
      <div class="stat"><span class="row">${icon('mode')}${g.mode}</span><span class="row">${icon('bullet')}弹容 ${g.ammo} 发</span></div></div></button>`
    })
    .join('')}</div>${button('start', '进入地牢')}</main>
  <footer><button class="row" id="help">${icon('keyboard')} 操作指南 <kbd>H</kbd></button>
  <div class="row"><span class="row"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 选择武器</span><span class="row"><kbd>Enter</kbd> 出发</span></div></footer>`
  click('full', () => {
    ;(document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
    ).catch(() => {})
  })
  click('sound', () => {
    audio.on = !audio.on
    el('sound').innerHTML = icon(audio.on ? 'sound' : 'mute')
    if (audio.on) sound('click')
  })
  click('help', () => help())
  click('stats', stats)
  document.querySelectorAll<HTMLButtonElement>('.card').forEach((b, i) => (b.onclick = () => select(i)))
  ;(el('start') as HTMLButtonElement).disabled = selected.length !== 2
  click('start', start)
}
function select(i: number) {
  sound('click')
  if (selected.includes(i)) selected = selected.filter((n) => n !== i)
  else {
    if (selected.length === 2) selected.pop()
    selected.push(i)
  }
  const focus = document.activeElement?.classList.contains('card')
  home()
  if (focus) document.querySelectorAll<HTMLButtonElement>('.card')[i].focus({ preventScroll: true })
}
function popup(html: string, back = '返回') {
  modal.hidden = false
  modal.innerHTML = '<section class="panel">' + html + button('back', back) + '</section>'
  click('back', () => {
    modal.hidden = true
  })
}
function help() {
  popup(
    `<h2>操作指南</h2><p>清除守卫，靠近亮起的门按 E 挑战首领。每次击败首领，把能力装到一把枪上。将吸血、追踪、分裂装在同一把枪上可触发<strong>血肉共生</strong>。</p>` +
      [
        ['移动 / 转向', 'W A S D / 鼠标'],
        ['射击 / 瞄准', '左键 / 右键'],
        ['切换武器', 'Q / 滚轮'],
        ['手动换弹', 'R'],
        ['闪避', 'Shift'],
        ['进入下一间', 'E'],
        ['查看构筑 / 暂停', 'Tab / Esc']
      ]
        .map(([a, b]) => `<div class="stat">${a}<kbd>${b}</kbd></div>`)
        .join('') +
      '<p>切枪会取消换弹。胜利或阵亡后结算经验，点击等级可分配属性点。请使用桌面键鼠。</p>'
  )
}
function stats() {
  popup(
    `<h2>角色成长　LV. ${level(profile)}</h2><p>经验 ${profile.xp}　可用属性点 <strong>${points(profile)}</strong>　${saved ? '' : '本次进度无法保存'} </p>` +
      perks
        .map(
          (p, i) =>
            `<div class="stat">${p}　＋${bonuses[i]}${i ? '%' : ''}<div class="row">${profile.assigned[i]} / 10 <button class="plus" id="plus${i}" ${points(profile) && profile.assigned[i] < 10 ? '' : 'disabled'}>＋</button></div></div>`
        )
        .join('') +
      '<p>每 100 经验升 1 级，上限 50 级。加点永久生效。</p>'
  )
  perks.forEach((_, i) =>
    click('plus' + i, () => {
      profile.assigned[i]++
      save()
      stats()
    })
  )
  click('back', () => {
    modal.hidden = true
    home()
  })
}
function start() {
  if (selected.length !== 2) return
  run = new Run(selected, profile)
  arena = new Arena(engine, run, finish, reward, pause)
  resume()
}
function resume() {
  screen.hidden = true
  hud.hidden = false
  phase = 'play'
  arena!.play()
}
function overlay() {
  hud.hidden = true
  screen.hidden = false
  screen.className = 'overlay'
  arena!.stop()
}
function slots(w: Weapon, next = false) {
  return (
    '<div class="slots">' +
    [0, 1, 2]
      .map((i) => {
        const id = w.slots[i] ?? (next && i === w.slots.length ? run.stage : -1)
        return id === -1
          ? '<span>空槽</span>'
          : `<span class="${i === w.slots.length ? 'new' : ''}" style="color:${stages[id].color}">${stages[id].gift}${i === w.slots.length ? ' ＋' : ''}</span>`
      })
      .join('') +
    '</div>'
  )
}
function loadout() {
  return run.weapons
    .map((w) => w.spec.name + (w.evolved ? '　<strong>血肉共生</strong>' : '') + slots(w))
    .join('')
}
function pause() {
  if (phase !== 'play') return
  phase = 'pause'
  overlay()
  screen.innerHTML = `<section class="panel"><h2>暂停　/　当前构筑</h2>${loadout()}
    <p>每把枪有 3 个槽位。将吸血、追踪、分裂装在同一把枪上，次级弹会主动追猎敌人。</p>
    ${button('play', '继续战斗')}<button class="smallbtn" id="help">操作指南</button><button class="smallbtn" id="leave">放弃本局并结算</button></section>`
  click('play', resume)
  click('leave', () => finish(false, true))
  click('help', help)
}
async function reward() {
  phase = 'reward'
  overlay()
  const stage = stages[run.stage]
  screen.innerHTML = '<div class="loading">正在解析首领能力…</div>'
  const previews = await portraits(
    engine,
    (scene, id) => {
      const gun = new Weapon(id)
      gun.slots = [...run.weapons.find((w) => w.id === id)!.slots]
      if (gun.slots.length < 3) gun.slots.push(run.stage)
      return weapon(scene, gun).root
    },
    run.weapons.map((w) => w.id)
  )
  let chosen = run.weapons.findIndex((w) => w.slots.length < 3)
  function draw() {
    screen.innerHTML = `<main class="reward">${title(stage.gift)}
    <p class="subtitle">${stage.name} 的能力　/　${stage.effect}<br>下方预览装配效果，确认后本局无法更改。</p>
    <div class="inventory">${run.weapons
      .map((w, i) => {
        const full = w.slots.length === 3
        const preview = full
          ? '槽位已满'
          : run.stage === 2 && w.slots.length === 2
            ? '触发血肉共生 · 次级弹主动追猎'
            : [
                ['精准单发 · 每发最多回复 3 点', '多颗命中合计最多回复 3 点', '连续命中可逐发回复 3 点'][
                  w.id
                ],
                '辅助修正' + (w.id === 1 ? '每颗霰弹' : '弹道'),
                w.id === 1 ? '每次射击最多分裂出 18 发' : '命中后分裂出 2 发',
                w.id === 1 ? '每颗霰弹独立反弹' : w.id === 2 ? '连射弹逐发反弹' : '单发碰壁可反弹一次'
              ][run.stage]
        return `<button class="card ${i === chosen ? 'chosen' : ''}" ${full ? 'disabled' : ''}>${i === chosen ? '<span class="corner">' + icon('check') + '</span>' : ''}<div class="gun"><img src="${previews[i]}"></div><div class="detail"><h2>${w.spec.name}</h2>${slots(w, true)}<small>${preview}</small></div></button>`
      })
      .join(
        ''
      )}</div><p class="summary">血肉共生　/　吸血 ＋ 追踪 ＋ 分裂，需装在同一把枪上</p>${button('confirm', '确认装配')}</main>`
    screen.querySelectorAll<HTMLButtonElement>('.card').forEach(
      (b, i) =>
        (b.onclick = () => {
          chosen = i
          sound('click')
          draw()
        })
    )
    click('confirm', () => {
      if (!run.grant(chosen)) return
      arena!.next(chosen)
      resume()
    })
  }
  draw()
}
function finish(won: boolean, quit = false) {
  if (!run.settle()) return
  phase = 'end'
  overlay()
  save()
  sound(won ? 'heal' : 'hurt')
  screen.innerHTML = `<section class="panel"><h2>${won ? '深渊已净化' : quit ? '已撤离' : '行动失败'}</h2>
  <p>击杀 ${run.kills}　切枪 ${run.switches}（空弹 ${run.emptySwitches}）　换弹 ${run.reloads}</p>
  ${loadout()}<p>LV. ${level(profile)}　<strong>经验 ＋${run.xp}</strong>　可用属性点 ${points(profile)}<br>${saved ? '已保存角色进度。新局会清空枪械强化。' : '本地存储不可用，关闭后角色进度会丢失。'}</p>${button('home', '返回武器库')}</section>`
  click('home', home)
}
window.addEventListener('keydown', (e) => {
  if (e.repeat) return
  if (!modal.hidden) {
    if (e.code === 'Escape') el('back').click()
    return
  }
  if (phase === 'home') {
    if (/^Digit[123]$/.test(e.code)) select(+e.code.slice(-1) - 1)
    if (e.code === 'KeyH') help()
    if (
      e.code === 'Enter' &&
      (!(document.activeElement instanceof HTMLButtonElement) ||
        document.activeElement.classList.contains('card'))
    ) {
      e.preventDefault()
      el('start').click()
    }
  } else if (phase === 'pause' && ['Tab', 'Escape'].includes(e.code)) {
    e.preventDefault()
    e.stopImmediatePropagation()
    resume()
  }
})
async function init() {
  engine = new Engine(canvas, true, {
    alpha: true,
    preserveDrawingBuffer: true,
    stencil: true,
    adaptToDeviceRatio: false
  })
  pics = await portraits(engine, (s, i) => weapon(s, new Weapon(i)).root)
  home()
  engine.runRenderLoop(() => {
    if (phase === 'play') arena!.frame()
  })
}
init().catch((e) => {
  console.error(e)
  screen.textContent = '无法启动 3D 画面，请在支持 WebGL 2 的桌面浏览器中开启硬件加速。'
})
